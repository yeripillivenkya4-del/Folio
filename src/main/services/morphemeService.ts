import { getDb } from '../database/connection'
import { getActiveScope } from '../database/repositories/accountRepo'
import { getAllSettings } from '../database/repositories/settingsRepo'
import { getEtymologyRoots } from '../database/repositories/wordRepo'
import {
  MorphemeSegment,
  RootFamilyTreeData,
  RootTreeNode,
  RootTreeEdge,
  MorphemePuzzle,
  AnkiExportResult,
  Word
} from '../../shared/types'
import { decomposeEtymologyRoots } from './rootDecomposerService'

// Curated etymological affix dictionary with Greek/Latin morphemes
const COMMON_PREFIXES: Record<string, { meaning: string; origin: string }> = {
  miso: { meaning: 'hate, disgust', origin: 'Greek' },
  mis: { meaning: 'hate, wrong, bad', origin: 'Greek/Old English' },
  philo: { meaning: 'love, affinity for', origin: 'Greek' },
  phil: { meaning: 'love, affinity', origin: 'Greek' },
  anti: { meaning: 'against, opposite', origin: 'Greek' },
  ant: { meaning: 'against', origin: 'Greek' },
  ante: { meaning: 'before, in front', origin: 'Latin' },
  post: { meaning: 'after, behind', origin: 'Latin' },
  pre: { meaning: 'before, in advance', origin: 'Latin' },
  pro: { meaning: 'forward, in favor of', origin: 'Latin/Greek' },
  retro: { meaning: 'backward, behind', origin: 'Latin' },
  sub: { meaning: 'under, beneath', origin: 'Latin' },
  super: { meaning: 'above, over, beyond', origin: 'Latin' },
  supra: { meaning: 'above, transcendent', origin: 'Latin' },
  inter: { meaning: 'between, among', origin: 'Latin' },
  intra: { meaning: 'within, inside', origin: 'Latin' },
  intro: { meaning: 'inward, within', origin: 'Latin' },
  extra: { meaning: 'outside, beyond', origin: 'Latin' },
  extro: { meaning: 'outward', origin: 'Latin' },
  trans: { meaning: 'across, through', origin: 'Latin' },
  circum: { meaning: 'around, surrounding', origin: 'Latin' },
  peri: { meaning: 'around, enclosing', origin: 'Greek' },
  syn: { meaning: 'together, with', origin: 'Greek' },
  sym: { meaning: 'together, with', origin: 'Greek' },
  con: { meaning: 'together, with', origin: 'Latin' },
  com: { meaning: 'together, completely', origin: 'Latin' },
  col: { meaning: 'together, with', origin: 'Latin' },
  cor: { meaning: 'together, with', origin: 'Latin' },
  contra: { meaning: 'against, counter', origin: 'Latin' },
  counter: { meaning: 'opposite, opposing', origin: 'Latin' },
  de: { meaning: 'down, away, reversal', origin: 'Latin' },
  dis: { meaning: 'apart, away, not', origin: 'Latin' },
  dif: { meaning: 'apart, away', origin: 'Latin' },
  ex: { meaning: 'out, former, thoroughly', origin: 'Latin/Greek' },
  e: { meaning: 'out, away', origin: 'Latin' },
  in: { meaning: 'in, into, or not', origin: 'Latin' },
  im: { meaning: 'in, into, or not', origin: 'Latin' },
  il: { meaning: 'not, into', origin: 'Latin' },
  ir: { meaning: 'not', origin: 'Latin' },
  un: { meaning: 'not, reversal', origin: 'Old English' },
  non: { meaning: 'not, without', origin: 'Latin' },
  a: { meaning: 'without, not', origin: 'Greek' },
  an: { meaning: 'without, lacking', origin: 'Greek' },
  auto: { meaning: 'self, same', origin: 'Greek' },
  hetero: { meaning: 'different, other', origin: 'Greek' },
  homo: { meaning: 'same, alike', origin: 'Greek' },
  hyper: { meaning: 'over, excessive', origin: 'Greek' },
  hypo: { meaning: 'under, deficient', origin: 'Greek' },
  poly: { meaning: 'many, multiple', origin: 'Greek' },
  multi: { meaning: 'many, much', origin: 'Latin' },
  mono: { meaning: 'one, single', origin: 'Greek' },
  uni: { meaning: 'one, single', origin: 'Latin' },
  bi: { meaning: 'two, twice', origin: 'Latin' },
  di: { meaning: 'two, double', origin: 'Greek' },
  tri: { meaning: 'three, thrice', origin: 'Greek/Latin' },
  pan: { meaning: 'all, whole', origin: 'Greek' },
  omni: { meaning: 'all, everywhere', origin: 'Latin' },
  bene: { meaning: 'good, well', origin: 'Latin' },
  mal: { meaning: 'bad, evil', origin: 'Latin' },
  male: { meaning: 'bad, ill', origin: 'Latin' },
  eu: { meaning: 'good, pleasant', origin: 'Greek' },
  dys: { meaning: 'bad, difficult, abnormal', origin: 'Greek' },
  tele: { meaning: 'distant, far off', origin: 'Greek' },
  ambi: { meaning: 'both, around', origin: 'Latin' },
  amphi: { meaning: 'both sides, around', origin: 'Greek' }
}

const COMMON_SUFFIXES: Record<string, { meaning: string; origin: string }> = {
  ist: { meaning: 'one who practices or holds a belief', origin: 'Greek' },
  ism: { meaning: 'doctrine, system, state of being', origin: 'Greek' },
  ity: { meaning: 'state, quality, or degree', origin: 'Latin' },
  ty: { meaning: 'condition, state', origin: 'Latin' },
  tion: { meaning: 'action, process, or state', origin: 'Latin' },
  sion: { meaning: 'action, state, result', origin: 'Latin' },
  ance: { meaning: 'action, state, quality', origin: 'Latin' },
  ence: { meaning: 'action, state, quality', origin: 'Latin' },
  ment: { meaning: 'action, result, means', origin: 'Latin' },
  ness: { meaning: 'state, quality of', origin: 'Old English' },
  ship: { meaning: 'state, condition, office', origin: 'Old English' },
  hood: { meaning: 'state, condition', origin: 'Old English' },
  ous: { meaning: 'full of, having the quality of', origin: 'Latin' },
  ose: { meaning: 'full of, characterized by', origin: 'Latin' },
  ic: { meaning: 'pertaining to, of the nature of', origin: 'Greek/Latin' },
  ical: { meaning: 'relating to, characterized by', origin: 'Greek/Latin' },
  al: { meaning: 'relating to, connected with', origin: 'Latin' },
  ar: { meaning: 'relating to, resembling', origin: 'Latin' },
  ive: { meaning: 'tending to, performing', origin: 'Latin' },
  able: { meaning: 'capable of being, worthy of', origin: 'Latin' },
  ible: { meaning: 'capable of being', origin: 'Latin' },
  ate: { meaning: 'to make, cause, or having the form of', origin: 'Latin' },
  ize: { meaning: 'to make, cause to become', origin: 'Greek' },
  ise: { meaning: 'to make, cause to become', origin: 'Greek' },
  ify: { meaning: 'to make, cause to be', origin: 'Latin' },
  fy: { meaning: 'to make, produce', origin: 'Latin' },
  ology: { meaning: 'branch of study or science', origin: 'Greek' },
  logy: { meaning: 'study of, speaking of', origin: 'Greek' },
  phobia: { meaning: 'irrational fear or aversion', origin: 'Greek' },
  phile: { meaning: 'one who loves or has an affinity for', origin: 'Greek' },
  mania: { meaning: 'madness, intense obsession', origin: 'Greek' },
  cide: { meaning: 'killing, killer', origin: 'Latin' },
  oid: { meaning: 'resembling, like', origin: 'Greek' },
  ly: { meaning: 'in the manner of, like', origin: 'Old English' },
  y: { meaning: 'characterized by, condition of', origin: 'Greek/Latin' }
}

const COMMON_ROOT_BASES: Record<string, { meaning: string; origin: string }> = {
  gam: { meaning: 'marriage', origin: 'Greek (gamos)' },
  gamos: { meaning: 'marriage', origin: 'Greek' },
  gyn: { meaning: 'woman, female', origin: 'Greek (gyne)' },
  gyne: { meaning: 'woman, female', origin: 'Greek' },
  andr: { meaning: 'man, male', origin: 'Greek (andros)' },
  andros: { meaning: 'man, male', origin: 'Greek' },
  anthrop: { meaning: 'human, mankind', origin: 'Greek (anthropos)' },
  anthropos: { meaning: 'human, mankind', origin: 'Greek' },
  misein: { meaning: 'to hate', origin: 'Greek' },
  ego: { meaning: 'I, self', origin: 'Latin' },
  alter: { meaning: 'other', origin: 'Latin' },
  vert: { meaning: 'to turn', origin: 'Latin (vertere)' },
  vers: { meaning: 'to turn', origin: 'Latin (vertere)' },
  dexter: { meaning: 'right hand, skillful', origin: 'Latin' },
  sinister: { meaning: 'left hand, evil, clumsy', origin: 'Latin' },
  gauche: { meaning: 'left hand, awkward', origin: 'French' },
  droit: { meaning: 'right hand, adroit', origin: 'French' },
  somn: { meaning: 'sleep', origin: 'Latin (somnus)' },
  somnus: { meaning: 'sleep', origin: 'Latin' },
  ambul: { meaning: 'to walk', origin: 'Latin (ambulare)' },
  sopor: { meaning: 'deep sleep', origin: 'Latin' },
  mor: { meaning: 'death', origin: 'Latin (mors)' },
  mort: { meaning: 'death', origin: 'Latin (mors)' },
  viv: { meaning: 'alive, life', origin: 'Latin (vivere)' },
  vit: { meaning: 'life', origin: 'Latin (vita)' },
  bio: { meaning: 'life', origin: 'Greek (bios)' },
  geo: { meaning: 'earth', origin: 'Greek (ge)' },
  chron: { meaning: 'time', origin: 'Greek (chronos)' },
  path: { meaning: 'feeling, suffering, disease', origin: 'Greek (pathos)' },
  phil: { meaning: 'love', origin: 'Greek (philos)' },
  soph: { meaning: 'wise, wisdom', origin: 'Greek (sophia)' },
  theo: { meaning: 'god, deity', origin: 'Greek (theos)' },
  the: { meaning: 'god, deity', origin: 'Greek (theos)' },
  cred: { meaning: 'to believe, trust', origin: 'Latin (credere)' },
  dict: { meaning: 'to speak, say', origin: 'Latin (dicere)' },
  voc: { meaning: 'voice, to call', origin: 'Latin (vox)' },
  vok: { meaning: 'voice, to call', origin: 'Latin (vocare)' },
  loqu: { meaning: 'to speak', origin: 'Latin (loqui)' },
  locut: { meaning: 'to speak', origin: 'Latin (loqui)' },
  spec: { meaning: 'to look, see', origin: 'Latin (specere)' },
  spect: { meaning: 'to look, see', origin: 'Latin (spectare)' },
  vid: { meaning: 'to see', origin: 'Latin (videre)' },
  vis: { meaning: 'to see', origin: 'Latin (videre)' },
  aud: { meaning: 'to hear', origin: 'Latin (audire)' },
  audi: { meaning: 'to hear', origin: 'Latin (audire)' },
  sens: { meaning: 'to feel, perceive', origin: 'Latin (sentire)' },
  sent: { meaning: 'to feel, perceive', origin: 'Latin (sentire)' },
  tang: { meaning: 'to touch', origin: 'Latin (tangere)' },
  tact: { meaning: 'to touch', origin: 'Latin (tangere)' },
  cap: { meaning: 'head', origin: 'Latin (caput)' },
  capit: { meaning: 'head', origin: 'Latin (caput)' },
  ped: { meaning: 'foot (Latin) or child (Greek)', origin: 'Latin/Greek' },
  pod: { meaning: 'foot', origin: 'Greek (pous)' },
  corp: { meaning: 'body', origin: 'Latin (corpus)' },
  man: { meaning: 'hand', origin: 'Latin (manus)' },
  manu: { meaning: 'hand', origin: 'Latin (manus)' },
  luc: { meaning: 'light', origin: 'Latin (lux)' },
  lum: { meaning: 'light', origin: 'Latin (lumen)' },
  phot: { meaning: 'light', origin: 'Greek (phos)' },
  photo: { meaning: 'light', origin: 'Greek (phos)' }
}

const SORTED_PREFIX_KEYS = Object.keys(COMMON_PREFIXES).sort((a, b) => b.length - a.length)
const SORTED_SUFFIX_KEYS = Object.keys(COMMON_SUFFIXES).sort((a, b) => b.length - a.length)
const SORTED_ROOT_BASE_KEYS = Object.keys(COMMON_ROOT_BASES).sort((a, b) => b.length - a.length)

const MAX_DISSECT_CACHE = 1000
const dissectCache = new Map<string, MorphemeSegment[]>()

/**
 * Dissects an English word into color-coded morpheme segments:
 * [Prefix] + [Root Base(s)] + [Suffix(es)]
 */
export function dissectWordMorphemes(
  rawWord: string,
  storedRoots?: string,
  meaning?: string
): MorphemeSegment[] {
  const word = (rawWord || '').trim().toLowerCase()
  if (!word || word.length < 2) return []

  const cacheKey = `${word}|${storedRoots || ''}|${meaning || ''}`
  const cached = dissectCache.get(cacheKey)
  if (cached) return cached

  const segments: MorphemeSegment[] = []
  let remaining = word

  // 1. First extract any explicitly recorded roots in SQLite
  const explicitRootTokens: Array<{ name: string; meaning: string }> = []
  if (storedRoots && storedRoots.trim()) {
    const rawTokens = storedRoots.split(/[;,](?![^(]*\))/)
    for (const t of rawTokens) {
      const match = /^([^(]+)(?:\(([^)]+)\))?/.exec(t.trim())
      if (match) {
        explicitRootTokens.push({
          name: match[1].trim().toLowerCase(),
          meaning: (match[2] || '').trim()
        })
      }
    }
  }

  // 2. Check for Prefix
  let foundPrefix: { key: string; info: { meaning: string; origin: string } } | null = null

  for (const p of SORTED_PREFIX_KEYS) {
    if (remaining.startsWith(p) && remaining.length - p.length >= 2) {
      foundPrefix = { key: p, info: COMMON_PREFIXES[p] }
      break
    }
  }

  if (foundPrefix) {
    segments.push({
      type: 'prefix',
      text: foundPrefix.key,
      meaning: foundPrefix.info.meaning,
      origin: foundPrefix.info.origin
    })
    remaining = remaining.slice(foundPrefix.key.length)
  }

  // 3. Check for Suffix from the end
  let foundSuffix: { key: string; info: { meaning: string; origin: string } } | null = null

  for (const s of SORTED_SUFFIX_KEYS) {
    if (remaining.endsWith(s) && remaining.length - s.length >= 2) {
      foundSuffix = { key: s, info: COMMON_SUFFIXES[s] }
      break
    }
  }

  let suffixSegment: MorphemeSegment | null = null
  if (foundSuffix) {
    suffixSegment = {
      type: 'suffix',
      text: `-${foundSuffix.key}`,
      meaning: foundSuffix.info.meaning,
      origin: foundSuffix.info.origin
    }
    remaining = remaining.slice(0, remaining.length - foundSuffix.key.length)
  }

  // 4. Resolve the Root Base(s) from remaining text
  if (remaining.length > 0) {
    // Check against explicit roots first
    let rootMatched = false
    for (const er of explicitRootTokens) {
      if (er.name && (remaining.includes(er.name) || er.name.includes(remaining))) {
        segments.push({
          type: 'root',
          text: remaining,
          meaning: er.meaning || COMMON_ROOT_BASES[er.name]?.meaning || 'core root base',
          origin: COMMON_ROOT_BASES[er.name]?.origin || 'Greek/Latin'
        })
        rootMatched = true
        break
      }
    }

    if (!rootMatched) {
      // Check known dictionary of root bases
      let baseMatch: { key: string; info: { meaning: string; origin: string } } | null = null
      for (const bk of SORTED_ROOT_BASE_KEYS) {
        if (remaining.includes(bk) || bk.includes(remaining)) {
          baseMatch = { key: bk, info: COMMON_ROOT_BASES[bk] }
          break
        }
      }

      if (baseMatch) {
        segments.push({
          type: 'root',
          text: remaining,
          meaning: baseMatch.info.meaning,
          origin: baseMatch.info.origin
        })
      } else {
        segments.push({
          type: 'root',
          text: remaining,
          meaning: explicitRootTokens[0]?.meaning || meaning || 'stem origin',
          origin: explicitRootTokens[0]?.name ? 'Greek/Latin' : 'Base Stem'
        })
      }
    }
  }

  // Append suffix if found
  if (suffixSegment) {
    segments.push(suffixSegment)
  }

  if (dissectCache.size >= MAX_DISSECT_CACHE) {
    const firstKey = dissectCache.keys().next().value
    if (firstKey !== undefined) dissectCache.delete(firstKey)
  }
  dissectCache.set(cacheKey, segments)

  return segments
}

/**
 * Generates an advanced mnemonic / memory peg hook for any word.
 * Uses AI if configured in settings; otherwise algorithmic morphological hook synthesis.
 */
export async function generateWordMnemonic(
  word: string,
  meaning: string,
  roots?: string,
  notes?: string
): Promise<string> {
  const cleanWord = (word || '').trim()
  if (!cleanWord) return ''

  const settings = getAllSettings()
  const apiKey = (settings.aiApiKey || '').trim()
  const rawBase = (settings.aiBaseUrl || '').trim()

  // 1. If AI is configured, query live AI provider for a creative 1-sentence mnemonic hook
  if (apiKey || rawBase) {
    try {
      const prompt = `Create a punchy, memorable, vivid 1-to-2 sentence vocabulary mnemonic (memory peg) for the English word "${cleanWord}".
Meaning: "${meaning}"
${roots ? `Etymology Roots: ${roots}` : ''}
${notes ? `Context: ${notes}` : ''}
Focus on word association, visual imagery, and morphological breakdown so a student can recall it instantly. Return ONLY the mnemonic text without extra greeting.`

      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 6000)

      try {
        let endpoint = rawBase || 'https://api.openai.com/v1'
        const isGemini = endpoint.includes('generativelanguage.googleapis.com')
        if (isGemini) {
          const sep = endpoint.includes('?') ? '&' : '?'
          endpoint = `${endpoint}${sep}key=${apiKey}`
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.7, maxOutputTokens: 120 }
            })
          })
          if (res.ok) {
            const data = (await res.json()) as any
            const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim()
            if (txt) return txt.replace(/^["']|["']$/g, '').trim()
          }
        } else {
          const url = endpoint.endsWith('/chat/completions') ? endpoint : `${endpoint}/chat/completions`
          const headers: Record<string, string> = { 'Content-Type': 'application/json' }
          if (apiKey) headers.Authorization = `Bearer ${apiKey}`
          const res = await fetch(url, {
            method: 'POST',
            headers,
            signal: controller.signal,
            body: JSON.stringify({
              model: (settings.aiModel || '').trim() || 'gpt-4o-mini',
              temperature: 0.7,
              max_tokens: 120,
              messages: [{ role: 'user', content: prompt }]
            })
          })
          if (res.ok) {
            const data = (await res.json()) as any
            const txt = data?.choices?.[0]?.message?.content?.trim()
            if (txt) return txt.replace(/^["']|["']$/g, '').trim()
          }
        }
      } finally {
        clearTimeout(timer)
      }
    } catch {
      // Fallback to algorithmic synthesis below
    }
  }

  // 2. High-precision Algorithmic Morpheme Synthesis (Zero external dependencies)
  const morphemes = dissectWordMorphemes(cleanWord, roots, meaning)
  const breakdownStr = morphemes.map((m) => `${m.text} (${m.meaning})`).join(' + ')

  const cleanMeaning = meaning.replace(/\.$/, '')
  const firstMorpheme = morphemes[0]
  const secondMorpheme = morphemes[1]

  if (firstMorpheme && secondMorpheme) {
    return `🧠 Memory Peg: ${breakdownStr} → Connect "${firstMorpheme.text}" [${firstMorpheme.meaning}] with "${secondMorpheme.text}" [${secondMorpheme.meaning}] to remember: "${cleanMeaning}".`
  }

  if (firstMorpheme) {
    return `🧠 Memory Peg: Built from root "${firstMorpheme.text}" meaning "${firstMorpheme.meaning}" → "${cleanMeaning}".`
  }

  return `🧠 Memory Peg: Sound association with "${cleanWord}" → remember key trait: "${cleanMeaning}".`
}

/**
 * Builds a visual radial root family tree with SVG coordinates and nodes for interactive canvas/mind map.
 */
export function buildRootFamilyTree(
  rootName: string,
  rootMeaning: string,
  words: Word[]
): RootFamilyTreeData {
  const cleanRoot = (rootName || '').trim().toLowerCase()
  const cleanMeaning = (rootMeaning || '').trim()

  const centerX = 420
  const centerY = 280

  const nodes: RootTreeNode[] = []
  const edges: RootTreeEdge[] = []

  // 1. Center Root Node
  const rootNodeId = `root_${cleanRoot}`
  nodes.push({
    id: rootNodeId,
    label: cleanRoot,
    subLabel: cleanMeaning ? `Core: ${cleanMeaning}` : 'Root Origin',
    type: 'root',
    meaning: cleanMeaning,
    x: centerX,
    y: centerY
  })

  if (words.length === 0) {
    return {
      root: cleanRoot,
      meaning: cleanMeaning,
      nodes,
      edges
    }
  }

  // 2. Position words in an aesthetic radial orbit around the root
  const count = words.length
  const radius = count <= 3 ? 190 : count <= 6 ? 230 : 270

  words.forEach((w, idx) => {
    // Angle distributed evenly
    const angle = (2 * Math.PI * idx) / count - Math.PI / 2
    const nodeX = Math.round(centerX + radius * Math.cos(angle))
    const nodeY = Math.round(centerY + radius * Math.sin(angle))
    const wordNodeId = `word_${w.id}`

    const morphemes = dissectWordMorphemes(w.word, w.roots, w.meaning)
    const morphText = morphemes.map((m) => m.text).join(' + ')

    nodes.push({
      id: wordNodeId,
      label: w.word,
      subLabel: morphText || w.part_of_speech || 'word',
      type: 'word',
      meaning: w.meaning,
      phonetic: w.phonetic,
      partOfSpeech: w.part_of_speech,
      wordId: w.id,
      x: nodeX,
      y: nodeY,
      morphemes
    })

    edges.push({
      id: `edge_${rootNodeId}_${wordNodeId}`,
      from: rootNodeId,
      to: wordNodeId,
      label: morphemes.find((m) => m.type === 'prefix')?.text || undefined
    })
  })

  return {
    root: cleanRoot,
    meaning: cleanMeaning,
    nodes,
    edges
  }
}

/**
 * Generates an interactive Morpheme Builder Puzzle series for the Quiz Arena.
 */
export async function generateMorphemePuzzles(
  count = 6,
  chapterFilter?: string
): Promise<MorphemePuzzle[]> {
  const db = getDb()
  const { accountId, language } = getActiveScope()

  let sql = `
    SELECT w.*
    FROM words w
    WHERE w.account_id = ? AND w.language = ?
  `
  const params: any[] = [accountId, language]

  if (chapterFilter && chapterFilter !== 'ALL') {
    sql += ` AND TRIM(w.chapter) = ?`
    params.push(chapterFilter.trim())
  }

  sql += ` ORDER BY RANDOM() LIMIT ?`
  params.push(Math.max(4, count * 3))

  const candidateWords = db.prepare(sql).all(...params) as Word[]
  if (candidateWords.length === 0) return []

  const puzzles: MorphemePuzzle[] = []

  // 1. Dynamically incorporate real roots saved by user in active database
  let dynamicUserRoots: MorphemeSegment[] = []
  try {
    const userRoots = getEtymologyRoots(chapterFilter && chapterFilter !== 'ALL' ? chapterFilter : undefined)
    dynamicUserRoots = userRoots.map((r) => ({
      type: 'root',
      text: r.root.toLowerCase(),
      meaning: r.meaning || 'root origin',
      origin: 'Greek/Latin'
    }))
  } catch {
    // Graceful fallback if database repo is in transition
  }

  const distractorPool: MorphemeSegment[] = [
    ...dynamicUserRoots,
    { type: 'prefix', text: 'phil-', meaning: 'love of', origin: 'Greek' },
    { type: 'prefix', text: 'anti-', meaning: 'against', origin: 'Greek' },
    { type: 'prefix', text: 'mis-', meaning: 'hate, bad', origin: 'Greek' },
    { type: 'prefix', text: 'intro-', meaning: 'inward', origin: 'Latin' },
    { type: 'prefix', text: 'extro-', meaning: 'outward', origin: 'Latin' },
    { type: 'prefix', text: 'sub-', meaning: 'under', origin: 'Latin' },
    { type: 'root', text: 'gamos', meaning: 'marriage', origin: 'Greek' },
    { type: 'root', text: 'gyne', meaning: 'woman', origin: 'Greek' },
    { type: 'root', text: 'andros', meaning: 'man', origin: 'Greek' },
    { type: 'root', text: 'anthropos', meaning: 'human', origin: 'Greek' },
    { type: 'root', text: 'vertere', meaning: 'to turn', origin: 'Latin' },
    { type: 'root', text: 'somnus', meaning: 'sleep', origin: 'Latin' },
    { type: 'root', text: 'ambulare', meaning: 'to walk', origin: 'Latin' },
    { type: 'suffix', text: '-ist', meaning: 'one who practices', origin: 'Greek' },
    { type: 'suffix', text: '-ic', meaning: 'nature of', origin: 'Greek' },
    { type: 'suffix', text: '-ous', meaning: 'full of', origin: 'Latin' },
    { type: 'suffix', text: '-y', meaning: 'quality / state', origin: 'Greek' }
  ]

  for (const w of candidateWords) {
    if (puzzles.length >= count) break
    const segments = dissectWordMorphemes(w.word, w.roots, w.meaning)
    if (segments.length < 2) continue

    // Select up to 3 distractors in O(1) expected time without sorting the entire pool
    const correctTexts = new Set(segments.map((s) => s.text.toLowerCase().replace(/^-/, '')))
    const distractors: MorphemeSegment[] = []
    const usedIndices = new Set<number>()
    const poolLen = distractorPool.length
    let attempts = 0
    while (distractors.length < 3 && attempts < poolLen * 3) {
      attempts++
      const idx = Math.floor(Math.random() * poolLen)
      if (usedIndices.has(idx)) continue
      usedIndices.add(idx)
      const cand = distractorPool[idx]
      if (!correctTexts.has(cand.text.toLowerCase().replace(/^-/, ''))) {
        distractors.push(cand)
      }
    }

    puzzles.push({
      id: `morpheme_puzzle_${w.id}_${Date.now()}`,
      targetWord: w.word,
      meaning: w.meaning,
      phonetic: w.phonetic,
      translation: w.translation,
      clue: `Assemble the morphemes (Prefix + Root + Suffix) that mean: "${w.meaning}"`,
      correctSegments: segments,
      distractorSegments: distractors
    })
  }

  return puzzles
}

/**
 * Exports user vocabulary into standard, styled Anki TSV format with tags and morpheme formatting.
 */
export async function exportAnkiDeck(options?: {
  chapter?: string
  pack?: string
}): Promise<AnkiExportResult> {
  const db = getDb()
  const { accountId, language } = getActiveScope()

  let sql = `
    SELECT w.*
    FROM words w
    WHERE w.account_id = ? AND w.language = ?
  `
  const params: any[] = [accountId, language]

  if (options?.chapter && options.chapter !== 'ALL') {
    sql += ` AND TRIM(w.chapter) = ?`
    params.push(options.chapter.trim())
  }
  if (options?.pack && options.pack !== 'ALL') {
    sql += ` AND COALESCE(NULLIF(w.pack, ''), 'General') = ?`
    params.push(options.pack.trim())
  }

  sql += ` ORDER BY w.id ASC`
  const rows = db.prepare(sql).all(...params) as Word[]

  const lines: string[] = [
    '#separator:tab',
    '#html:true',
    '#tags column:5',
    'Front\tBack\tMorphemes\tMnemonic\tTags'
  ]

  for (const w of rows) {
    const morphemes = dissectWordMorphemes(w.word, w.roots, w.meaning)
    const morphHtml = morphemes
      .map(
        (m) =>
          `<span style="display:inline-block;padding:2px 8px;margin:2px;border-radius:4px;background:#27272a;color:#fafafa;font-family:monospace;font-size:12px;"><strong>${m.text}</strong>: ${m.meaning}</span>`
      )
      .join(' ')

    const front = `<div style="text-align:center;font-size:26px;font-weight:bold;color:#18181b;">${w.word}</div>${
      w.phonetic ? `<div style="text-align:center;color:#71717a;font-family:monospace;font-size:14px;margin-top:4px;">${w.phonetic}</div>` : ''
    }`

    const back = `<div style="font-size:18px;font-weight:600;color:#09090b;margin-bottom:8px;">${w.meaning}</div>${
      w.translation ? `<div style="font-size:15px;color:#2563eb;margin-bottom:8px;">${w.translation}</div>` : ''
    }${
      w.example ? `<div style="font-size:14px;font-style:italic;color:#52525b;border-left:3px solid #d4d4d8;padding-left:8px;margin:8px 0;">&ldquo;${w.example}&rdquo;</div>` : ''
    }`

    const mnemonicStr = w.mnemonic || `Morpheme analysis: ${morphemes.map((m) => `${m.text} (${m.meaning})`).join(' + ')}`
    const mnemonicHtml = `<div style="background:#f4f4f5;border-radius:6px;padding:8px 12px;font-size:13px;color:#3f3f46;border:1px solid #e4e4e7;margin-top:8px;">${mnemonicStr}</div>`

    const tags = [
      'LexiLearn',
      w.chapter ? `Chapter::${w.chapter.replace(/\s+/g, '_')}` : '',
      w.level ? `CEFR::${w.level}` : '',
      w.pack ? `Pack::${w.pack.replace(/\s+/g, '_')}` : ''
    ]
      .filter(Boolean)
      .join(' ')

    lines.push(`${front}\t${back}\t${morphHtml}\t${mnemonicHtml}\t${tags}`)
  }

  const cleanName = options?.chapter && options.chapter !== 'ALL'
    ? `LexiLearn_${options.chapter.replace(/[^a-zA-Z0-9_-]/g, '_')}_Anki.tsv`
    : `LexiLearn_Vocabulary_Anki_${new Date().toISOString().slice(0, 10)}.tsv`

  return {
    tsvContent: lines.join('\n'),
    filename: cleanName,
    wordCount: rows.length
  }
}
