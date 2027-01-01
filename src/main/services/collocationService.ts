import { CollocationItem, CollocationMiningData, MinedExample } from '../../shared/types'
import { getActiveScope } from '../database/repositories/accountRepo'

interface DatamuseWord {
  word?: string
  score?: number
}

async function fetchDatamuseList(query: string, signal: AbortSignal): Promise<string[]> {
  try {
    const res = await fetch(`https://api.datamuse.com/words?${query}`, { signal })
    if (!res.ok) return []
    const json = (await res.json()) as DatamuseWord[]
    return json
      .map((item) => String(item.word || '').trim().toLowerCase())
      .filter((w) => w.length >= 2 && !/[^\p{L}'-]/u.test(w))
  } catch {
    return []
  }
}

async function fetchLiveUsageExamples(
  cleanWord: string,
  targetLang: string,
  signal: AbortSignal
): Promise<MinedExample[]> {
  const examples: MinedExample[] = []
  const seen = new Set<string>()
  const escaped = cleanWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const wordRe = new RegExp(`(?<!\\p{L})${escaped}(?!\\p{L})`, 'iu')

  const pushExample = (sentence: string, source: string) => {
    const clean = sentence.replace(/\s+/g, ' ').trim()
    if (clean.length < 20 || !wordRe.test(clean)) return
    const key = clean.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    examples.push({ sentence: clean, source })
  }

  // 1. Dictionary / Wiktionary multi-meaning examples
  try {
    if (targetLang === 'en') {
      const res = await fetch(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleanWord)}`,
        { signal }
      )
      if (res.ok) {
        const data = (await res.json()) as any[]
        if (Array.isArray(data)) {
          for (const entry of data.slice(0, 2)) {
            for (const meaning of entry.meanings || []) {
              for (const def of meaning.definitions || []) {
                if (def.example) {
                  pushExample(String(def.example), 'Dictionary')
                }
              }
            }
          }
        }
      }
    } else {
      const res = await fetch(
        `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(cleanWord)}`,
        { headers: { Accept: 'application/json', 'User-Agent': 'LexiLearn/1.0' }, signal }
      )
      if (res.ok) {
        const data = (await res.json()) as Record<string, any[]>
        const sections = data?.[targetLang] || []
        for (const sec of sections) {
          for (const def of sec.definitions || []) {
            for (const ex of def.examples || []) {
              const plain = String(ex).replace(/<[^>]+>/g, '').trim()
              if (plain) pushExample(plain, 'Wiktionary')
            }
          }
        }
      }
    }
  } catch {
    // Continue with Wikipedia search snippets
  }

  // 2. Language-specific Wikipedia search snippets containing real-world usage
  try {
    const wikiHost = `${encodeURIComponent(targetLang || 'en')}.wikipedia.org`
    const wikiUrl = `https://${wikiHost}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(`"${cleanWord}"`)}&utf8=&format=json&srlimit=6`
    const res = await fetch(wikiUrl, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'LexiLearn/1.0 (Collocation & Usage Miner)'
      },
      signal
    })
    if (res.ok) {
      const data = (await res.json()) as any
      const hits: Array<{ title: string; snippet: string }> = data?.query?.search || []
      for (const hit of hits) {
        const plain = String(hit.snippet || '')
          .replace(/<[^>]+>/g, '')
          .replace(/&quot;/g, '"')
          .replace(/&amp;/g, '&')
          .replace(/&#039;|&apos;/g, "'")
          .replace(/\s+/g, ' ')
          .trim()
        if (plain) {
          pushExample(`${plain}…`, `Wikipedia (${targetLang.toUpperCase()}) · ${hit.title}`)
        }
      }
    }
  } catch {
    // Graceful fallback if offline
  }

  return examples.slice(0, 10)
}

const COLLOCATION_CACHE_TTL_MS = 15 * 60 * 1000
const COLLOCATION_CACHE_MAX = 150
const collocationCache = new Map<string, { value: CollocationMiningData; expiresAt: number }>()
const inFlightCollocations = new Map<string, Promise<CollocationMiningData>>()

export async function mineCollocationsAndExamples(rawWord: string): Promise<CollocationMiningData> {
  const cleanWord = (rawWord || '').trim()
  if (!cleanWord) {
    return { word: '', collocations: [], examples: [] }
  }

  const { language } = getActiveScope()
  const cacheKey = `${language}:${cleanWord.toLowerCase()}`

  const cached = collocationCache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value
  }
  if (cached) collocationCache.delete(cacheKey)

  const pending = inFlightCollocations.get(cacheKey)
  if (pending) return pending

  const encoded = encodeURIComponent(cleanWord.toLowerCase())
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 9000)

  const task = (async (): Promise<CollocationMiningData> => {
    try {
      const [jjb, jja, bgb, bga, examples] = await Promise.all([
        language === 'en' ? fetchDatamuseList(`rel_jjb=${encoded}&max=8`, controller.signal) : Promise.resolve([]),
        language === 'en' ? fetchDatamuseList(`rel_jja=${encoded}&max=8`, controller.signal) : Promise.resolve([]),
        language === 'en' ? fetchDatamuseList(`rel_bgb=${encoded}&max=8`, controller.signal) : Promise.resolve([]),
        language === 'en' ? fetchDatamuseList(`rel_bga=${encoded}&max=8`, controller.signal) : Promise.resolve([]),
        fetchLiveUsageExamples(cleanWord, language, controller.signal)
      ])

      const collocations: CollocationItem[] = []
      const seenPhrase = new Set<string>()
      const lowerWord = cleanWord.toLowerCase()

      const addPhrase = (phrase: string, partnerWord: string, kind: CollocationItem['kind']) => {
        if (partnerWord.toLowerCase() === lowerWord || seenPhrase.has(phrase.toLowerCase())) return
        seenPhrase.add(phrase.toLowerCase())
        collocations.push({ phrase, partnerWord, kind })
      }

      for (const adj of jjb) addPhrase(`${adj} ${lowerWord}`, adj, 'adjective')
      for (const noun of jja) addPhrase(`${lowerWord} ${noun}`, noun, 'noun')
      for (const prev of bgb) addPhrase(`${prev} ${lowerWord}`, prev, 'preceding')
      for (const next of bga) addPhrase(`${lowerWord} ${next}`, next, 'following')

      // For non-English languages, extract real frequent bigram neighbor words from authentic Wikipedia snippets
      if (language !== 'en' && examples.length > 0) {
        const escaped = lowerWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        const adjPairRe = new RegExp(`(\\p{L}{3,})\\s+${escaped}\\b|\\b${escaped}\\s+(\\p{L}{3,})`, 'giu')
        for (const ex of examples) {
          let m: RegExpExecArray | null
          while ((m = adjPairRe.exec(ex.sentence)) !== null) {
            if (m[1]) addPhrase(`${m[1]} ${cleanWord}`, m[1], 'preceding')
            if (m[2]) addPhrase(`${cleanWord} ${m[2]}`, m[2], 'following')
          }
        }
      }

      const result: CollocationMiningData = {
        word: cleanWord,
        collocations: collocations.slice(0, 24),
        examples
      }
      if (collocationCache.size >= COLLOCATION_CACHE_MAX) {
        const oldest = collocationCache.keys().next().value
        if (oldest !== undefined) collocationCache.delete(oldest)
      }
      collocationCache.set(cacheKey, { value: result, expiresAt: Date.now() + COLLOCATION_CACHE_TTL_MS })
      return result
    } finally {
      clearTimeout(timeout)
      inFlightCollocations.delete(cacheKey)
    }
  })()

  inFlightCollocations.set(cacheKey, task)
  return task
}
