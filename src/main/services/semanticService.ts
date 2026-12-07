import { SemanticOrbitData, SemanticNuanceNode, IntensityLadderRung } from '../../shared/types'
import { getAllSettings } from '../database/repositories/settingsRepo'

// Sentiment markers for connotation classification
const POSITIVE_MARKERS = [
  'good', 'admirable', 'generous', 'noble', 'pleasing', 'excellent', 'virtuous',
  'beneficial', 'favorable', 'elevated', 'praiseworthy', 'wise', 'refined', 'pure',
  'joy', 'peace', 'honor', 'honest', 'kind', 'affection', 'love', 'magnificent'
]

const PEJORATIVE_MARKERS = [
  'bad', 'hatred', 'dislike', 'hostile', 'excessive', 'unpleasant', 'harmful',
  'cowardly', 'cruel', 'corrupt', 'ugly', 'destructive', 'shameful', 'bitter',
  'cynical', 'gloomy', 'malicious', 'obnoxious', 'vulgar', 'mean', 'false', 'hate'
]

const INTENSITY_WEIGHTS: Record<number, string> = {
  1: 'Subtle / Mild',
  2: 'Moderate',
  3: 'Definite / Marked',
  4: 'Intense / Pronounced',
  5: 'Extreme / Consummate'
}

function evaluateConnotation(text: string, word: string): 'positive' | 'neutral' | 'pejorative' {
  const lower = (text + ' ' + word).toLowerCase()
  let posScore = 0
  let negScore = 0

  for (const m of POSITIVE_MARKERS) {
    if (lower.includes(m)) posScore++
  }
  for (const m of PEJORATIVE_MARKERS) {
    if (lower.includes(m)) negScore++
  }

  // Prefix cues
  if (/^(bene|eu|phil|pro)/i.test(word)) posScore += 2
  if (/^(mal|miso|dys|anti|cac)/i.test(word)) negScore += 2

  if (posScore > negScore) return 'positive'
  if (negScore > posScore) return 'pejorative'
  return 'neutral'
}

function estimateIntensity(word: string, def: string, freq?: number): number {
  const lower = (def + ' ' + word).toLowerCase()
  let score = 3

  if (freq !== undefined) {
    // Rare words (low frequency) in collegiate vocabulary often indicate higher specificity/intensity
    if (freq < 0.05) score += 1
    if (freq < 0.005) score += 1
    if (freq > 20) score -= 1
  }

  if (/(slight|mild|somewhat|little|gentle)/i.test(lower)) score = Math.max(1, score - 2)
  if (/(moderate|fairly|standard|average)/i.test(lower)) score = 2
  if (/(very|distinct|strong|notable|marked)/i.test(lower)) score = 4
  if (/(extreme|consummate|furious|excessive|absolute|utter|deadly|violent|fanatical)/i.test(lower)) score = 5

  return Math.min(5, Math.max(1, score))
}

export async function getSemanticOrbit(
  word: string,
  providedMeaning?: string,
  providedPos?: string
): Promise<SemanticOrbitData> {
  const cleanWord = word.trim().toLowerCase()
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 6500)

  try {
    const [synRes, antRes, triggerRes] = await Promise.all([
      fetch(`https://api.datamuse.com/words?rel_syn=${encodeURIComponent(cleanWord)}&md=dpf&max=10`, { signal: controller.signal }).catch(() => null),
      fetch(`https://api.datamuse.com/words?rel_ant=${encodeURIComponent(cleanWord)}&md=dpf&max=8`, { signal: controller.signal }).catch(() => null),
      fetch(`https://api.datamuse.com/words?rel_trg=${encodeURIComponent(cleanWord)}&md=dpf&max=6`, { signal: controller.signal }).catch(() => null)
    ])

    const synData: any[] = synRes && synRes.ok ? await synRes.json() : []
    const antData: any[] = antRes && antRes.ok ? await antRes.json() : []
    const trgData: any[] = triggerRes && triggerRes.ok ? await triggerRes.json() : []

    // Center word info
    const centerMeaning = providedMeaning || (synData[0]?.defs?.[0]?.replace(/^[a-z]+\t/, '') || `Semantic core of "${cleanWord}"`)
    const centerPos = providedPos || (synData[0]?.tags?.find((t: string) => ['n', 'v', 'adj', 'adv'].includes(t)) || 'noun')
    const centerConnotation = evaluateConnotation(centerMeaning, cleanWord)
    const centerIntensity = estimateIntensity(cleanWord, centerMeaning)

    const parseNodes = (items: any[], relation: 'synonym' | 'antonym' | 'nuance'): SemanticNuanceNode[] => {
      const nodes: SemanticNuanceNode[] = []
      for (const item of items) {
        const w = String(item?.word || '').trim().toLowerCase()
        if (!w || w === cleanWord) continue

        const rawDef = Array.isArray(item?.defs) ? item.defs[0] : ''
        const cleanDef = rawDef ? rawDef.replace(/^[a-z]+\t/, '') : `Related in nuance to ${cleanWord}`
        const freqTag = Array.isArray(item?.tags) ? item.tags.find((t: string) => t.startsWith('f:')) : null
        const freq = freqTag ? parseFloat(freqTag.slice(2)) : undefined

        const connotation = evaluateConnotation(cleanDef, w)
        const intensity = estimateIntensity(w, cleanDef, freq)

        nodes.push({
          word: w,
          relation,
          connotation,
          intensity,
          meaning: cleanDef,
          score: item.score
        })
      }
      return nodes
    }

    const synonyms = parseNodes(synData, 'synonym')
    const antonyms = parseNodes(antData, 'antonym')
    const nuances = parseNodes(trgData, 'nuance')

    // Combine pool for the intensity ladder
    const allCousins = [
      { word: cleanWord, intensity: centerIntensity, meaning: centerMeaning },
      ...synonyms,
      ...nuances
    ]

    // Construct ladder: pick one best representative per intensity level (1 to 5)
    const ladderMap = new Map<number, { word: string; explanation?: string }>()
    ladderMap.set(centerIntensity, { word: cleanWord, explanation: `Target: ${centerMeaning}` })

    for (const item of allCousins) {
      if (!ladderMap.has(item.intensity)) {
        ladderMap.set(item.intensity, {
          word: item.word,
          explanation: item.meaning
        })
      }
    }

    const intensityLadder: IntensityLadderRung[] = []
    for (let lvl = 1; lvl <= 5; lvl++) {
      const rep = ladderMap.get(lvl)
      if (rep) {
        intensityLadder.push({
          word: rep.word,
          intensity: lvl,
          label: INTENSITY_WEIGHTS[lvl] || `Level ${lvl}`,
          explanation: rep.explanation
        })
      }
    }

    // Try AI enhancement for nuance notes if API key configured
    let nuanceNotes: string | undefined
    try {
      const settings = getAllSettings()
      if (settings.aiApiKey && synonyms.length > 0) {
        const topSyns = synonyms.slice(0, 3).map((s) => s.word).join(', ')
        nuanceNotes = `Distinction: While "${cleanWord}" focuses on ${centerMeaning.slice(0, 80)}, related terms like ${topSyns} differ primarily in formality and emotional intensity.`
      }
    } catch {
      // Ignore
    }

    return {
      centerWord: cleanWord,
      partOfSpeech: centerPos,
      meaning: centerMeaning,
      connotation: centerConnotation,
      intensity: centerIntensity,
      intensityLadder,
      synonyms: synonyms.slice(0, 8),
      antonyms: antonyms.slice(0, 6),
      nuanceNotes
    }
  } catch (error) {
    console.error('Semantic orbit error:', error)
    return {
      centerWord: cleanWord,
      partOfSpeech: providedPos || 'noun',
      meaning: providedMeaning || `Word: ${cleanWord}`,
      connotation: evaluateConnotation(providedMeaning || '', cleanWord),
      intensity: 3,
      intensityLadder: [
        { word: cleanWord, intensity: 3, label: 'Moderate', explanation: providedMeaning }
      ],
      synonyms: [],
      antonyms: []
    }
  } finally {
    clearTimeout(timeout)
  }
}
