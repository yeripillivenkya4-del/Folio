import { ContextEvaluationResult } from '../../shared/types'
import { getAllSettings } from '../database/repositories/settingsRepo'

const COMPLEX_CONNECTORS = [
  'because', 'although', 'while', 'whereas', 'though', 'despite', 'since',
  'inasmuch', 'provided', 'consequently', 'furthermore', 'nevertheless', 'wherein'
]

function stemWord(word: string): string {
  return word
    .toLowerCase()
    .replace(/(ing|ed|s|es|ly|tion|ist|ic|ism)$/, '')
}

async function generateCollegiateModel(
  word: string,
  meaning: string,
  pos: string
): Promise<string> {
  const cleanWord = word.trim().toLowerCase()
  // 1. Check live dictionary for real-world exemplar
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 2000)
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleanWord)}`,
      { signal: controller.signal }
    )
    clearTimeout(timer)
    if (res.ok) {
      const data = await res.json()
      if (Array.isArray(data)) {
        for (const m of data[0]?.meanings || []) {
          for (const d of m?.definitions || []) {
            if (d?.example && typeof d.example === 'string' && d.example.length > 20) {
              return `Collegiate Exemplar: "${d.example.trim()}"`
            }
          }
        }
      }
    }
  } catch {
    // Continue to dynamic synthesis
  }

  // 2. Synthesize dynamic grammatical model based on actual POS & meaning
  const cleanMeaning = (meaning || '').replace(/\.$/, '').trim().toLowerCase()
  const p = (pos || 'noun').toLowerCase()
  const contextSnippet = cleanMeaning ? `the reality of ${cleanMeaning}` : 'the underlying principle'

  if (p.includes('noun')) {
    return `Collegiate Exemplar: "In scholarly literature, the ${cleanWord} is frequently analyzed with respect to ${contextSnippet}."`
  } else if (p.includes('adj')) {
    return `Collegiate Exemplar: "The author maintained a ${cleanWord} perspective, illustrating ${contextSnippet} with precision."`
  } else if (p.includes('verb')) {
    return `Collegiate Exemplar: "Researchers sought to ${cleanWord} the primary factors, thereby clarifying ${contextSnippet}."`
  } else if (p.includes('adv')) {
    return `Collegiate Exemplar: "The phenomena proceeded ${cleanWord}, reflecting ${contextSnippet} across every observation."`
  }

  return `Collegiate Exemplar: "The study examined how ${cleanWord} exemplifies ${contextSnippet}."`
}

export async function evaluateSentence(
  targetWord: string,
  userSentence: string,
  targetPos: string = 'noun',
  targetMeaning: string = ''
): Promise<ContextEvaluationResult> {
  const cleanWord = targetWord.trim().toLowerCase()
  const cleanSentence = userSentence.trim()
  const stem = stemWord(cleanWord)

  // 1. Check if word is present
  const wordsInSentence = cleanSentence
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)

  const hasWord = wordsInSentence.some(
    (w) => w === cleanWord || (stem.length >= 4 && w.startsWith(stem))
  )

  if (!hasWord) {
    return {
      targetWord: cleanWord,
      userSentence: cleanSentence,
      score: 15,
      rating: 'Needs Revision',
      isGrammaticallyCorrect: false,
      isPosAppropriate: false,
      posFeedback: `The target word "${targetWord}" (or a derived form) was not found in your sentence.`,
      thematicMatch: false,
      thematicFeedback: `Make sure to incorporate "${targetWord}" directly into your sentence.`,
      complexityScore: 1,
      improvements: [
        `Write a complete sentence that includes the word "${targetWord}".`,
        `Refer to its meaning: "${targetMeaning || 'Check definition'}" for context.`
      ],
      collegiateAlternative: await generateCollegiateModel(cleanWord, targetMeaning, targetPos)
    }
  }

  // 2. Syntax & Grammar checks
  const improvements: string[] = []
  let score = 50
  let isGrammaticallyCorrect = true
  let isPosAppropriate = true
  let posFeedback = `Correctly positioned as a ${targetPos}.`

  // Punctuation & Capitalization
  if (!/^[A-Z"']/.test(cleanSentence)) {
    improvements.push('Begin your sentence with a capital letter.')
    score -= 5
  }
  if (!/[.!?]["']?$/.test(cleanSentence)) {
    improvements.push('Conclude your sentence with appropriate end punctuation (. ! ?).')
    score -= 5
  }

  // Length check
  if (wordsInSentence.length < 5) {
    improvements.push('Expand your sentence to at least 6-8 words to provide richer context.')
    score -= 15
    isGrammaticallyCorrect = false
  } else if (wordsInSentence.length >= 10) {
    score += 15
  }

  // Part of speech heuristics
  const targetPosNorm = targetPos.toLowerCase()
  const wordIdx = wordsInSentence.findIndex(
    (w) => w === cleanWord || (stem.length >= 4 && w.startsWith(stem))
  )
  const prevWord = wordIdx > 0 ? wordsInSentence[wordIdx - 1] : ''
  const nextWord = wordIdx < wordsInSentence.length - 1 ? wordsInSentence[wordIdx + 1] : ''

  if (targetPosNorm.includes('noun')) {
    const determiners = ['the', 'a', 'an', 'this', 'that', 'his', 'her', 'their', 'every', 'no', 'any', 'such']
    if (determiners.includes(prevWord) || ['is', 'was', 'became', 'remained'].includes(nextWord)) {
      score += 10
      posFeedback = `Accurate nominal usage: properly introduced with a modifier or functioning as a subject/predicate.`
    }
  } else if (targetPosNorm.includes('adj')) {
    const linkingVerbs = ['is', 'was', 'were', 'seemed', 'became', 'remains', 'felt', 'looks']
    if (linkingVerbs.includes(prevWord) || (nextWord && !['and', 'or', 'but'].includes(nextWord))) {
      score += 10
      posFeedback = `Effective adjectival usage: appropriately qualifying a noun or following a predicate verb.`
    }
  }

  // 3. Thematic Collocation Match
  let thematicMatch = false
  let thematicFeedback = 'Try introducing vocabulary related to the word\'s core definition.'
  const detectedCollocations: string[] = []

  if (targetMeaning) {
    const meaningKeywords = targetMeaning
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((k) => k.length >= 4 && !['person', 'someone', 'having', 'which', 'state', 'being', 'about'].includes(k))

    for (const kw of meaningKeywords) {
      if (wordsInSentence.some((w) => w.includes(kw) || kw.includes(w))) {
        thematicMatch = true
        detectedCollocations.push(kw)
      }
    }
  }

  if (thematicMatch) {
    score += 15
    thematicFeedback = `Superb contextual anchoring: incorporated related thematic concepts (${detectedCollocations.join(', ')}).`
  } else {
    improvements.push(`Strengthen the context by including words that show you understand "${targetMeaning.slice(0, 50)}...".`)
  }

  // 4. Complexity & Connectors
  let complexityScore = 4
  const foundConnectors = COMPLEX_CONNECTORS.filter((c) => cleanSentence.toLowerCase().includes(c))
  if (foundConnectors.length > 0) {
    complexityScore += 3
    score += 10
  }
  if (cleanSentence.includes(';') || cleanSentence.includes('—') || cleanSentence.includes(',')) {
    complexityScore += 2
    score += 5
  }
  complexityScore = Math.min(10, complexityScore)

  // Determine Rating
  score = Math.min(100, Math.max(20, score))
  let rating: 'Masterful' | 'Strong' | 'Developing' | 'Needs Revision' = 'Developing'
  if (score >= 85) rating = 'Masterful'
  else if (score >= 70) rating = 'Strong'
  else if (score >= 50) rating = 'Developing'
  else rating = 'Needs Revision'

  // Model Collegiate Alternative
  const collegiateAlternative = await generateCollegiateModel(cleanWord, targetMeaning, targetPos)

  // Optional AI Enrichment if configured
  try {
    const settings = getAllSettings()
    if (settings.aiApiKey && cleanSentence.length > 10) {
      const apiKey = settings.aiApiKey.trim()
      const rawBase = (settings.aiBaseUrl || '').trim().replace(/\/+$/, '')
      const model = (settings.aiModel || '').trim() || 'google/gemma-3-12b-it'
      const endpoint = rawBase
        ? (rawBase.endsWith('/chat/completions') ? rawBase : `${rawBase}/chat/completions`)
        : 'https://integrate.api.nvidia.com/v1/chat/completions'

      const prompt = `Evaluate this student's sentence using the vocabulary word "${targetWord}" (Meaning: "${targetMeaning}", Part of Speech: "${targetPos}").
Student Sentence: "${cleanSentence}"

Respond strictly with valid JSON:
{
  "score": 0-100,
  "rating": "Masterful" | "Strong" | "Developing" | "Needs Revision",
  "isGrammaticallyCorrect": true | false,
  "posFeedback": "one concise sentence on part of speech correctness",
  "thematicFeedback": "one concise sentence on whether context reflects the definition",
  "improvements": ["actionable tip 1", "actionable tip 2"],
  "collegiateAlternative": "elevated, elegant academic sentence using ${targetWord}"
}
No markdown formatting.`

      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 4500)
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.2,
          max_tokens: 300
        }),
        signal: controller.signal
      })
      clearTimeout(timeout)

      if (res.ok) {
        const json = await res.json()
        const raw = json.choices?.[0]?.message?.content?.trim() || ''
        const cleanJson = raw.replace(/^```json/i, '').replace(/^```/, '').replace(/```$/, '').trim()
        const parsed = JSON.parse(cleanJson)
        if (parsed.score !== undefined) {
          return {
            targetWord: cleanWord,
            userSentence: cleanSentence,
            score: Number(parsed.score),
            rating: parsed.rating || rating,
            isGrammaticallyCorrect: Boolean(parsed.isGrammaticallyCorrect),
            isPosAppropriate: true,
            posFeedback: parsed.posFeedback || posFeedback,
            thematicMatch: true,
            thematicFeedback: parsed.thematicFeedback || thematicFeedback,
            complexityScore,
            improvements: Array.isArray(parsed.improvements) ? parsed.improvements : improvements,
            collegiateAlternative: parsed.collegiateAlternative || collegiateAlternative,
            detectedCollocations,
            aiGenerated: true
          }
        }
      }
    }
  } catch {
    // Graceful fallback to heuristic evaluation
  }

  return {
    targetWord: cleanWord,
    userSentence: cleanSentence,
    score,
    rating,
    isGrammaticallyCorrect,
    isPosAppropriate,
    posFeedback,
    thematicMatch,
    thematicFeedback,
    complexityScore,
    improvements: improvements.slice(0, 3),
    collegiateAlternative,
    detectedCollocations,
    aiGenerated: false
  }
}
