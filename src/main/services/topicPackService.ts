import { getDb } from '../database/connection'
import { getActiveScope } from '../database/repositories/accountRepo'
import { addWord } from '../database/repositories/wordRepo'
import { lookupWord, translateBatch, translateTextPair } from './dictionaryService'
import { resolveLanguageOption } from '../../shared/languages'
import { Word } from '../../shared/types'

export interface GenerateTopicPackOptions {
  topic: string
  packName?: string
  level?: string
  chapter?: string
  count?: number
  language?: string
}

export interface GenerateTopicPackResult {
  pack: string
  topic: string
  language: string
  addedWords: Word[]
  skippedCount: number
}

interface DatamuseCandidate {
  word?: string
  score?: number
  tags?: string[]
}

function extractFrequency(tags?: string[]): number {
  if (!Array.isArray(tags)) return 50
  const freqTag = tags.find((t) => t.startsWith('f:'))
  if (!freqTag) return 50
  const parsed = parseFloat(freqTag.slice(2))
  return Number.isNaN(parsed) ? 50 : parsed
}

async function discoverNonEnglishCandidates(
  cleanTopic: string,
  targetLangCode: string,
  targetCount: number,
  isAdvanced: boolean,
  knownSet: Set<string>,
  signal: AbortSignal
): Promise<string[]> {
  // Translate user topic to English so Datamuse discovers rich domain concepts accurately
  const englishTopic = (await translateTextPair(cleanTopic, targetLangCode, 'en').catch(() => '')) || cleanTopic
  const encodedEn = encodeURIComponent(englishTopic)

  const [byTopicRes, byMeaningRes, wikiSearchRes] = await Promise.allSettled([
    fetch(`https://api.datamuse.com/words?topics=${encodedEn}&md=f&max=${targetCount * 3}`, { signal }),
    fetch(`https://api.datamuse.com/words?ml=${encodedEn}&md=f&max=${targetCount * 3}`, { signal }),
    fetch(
      `https://${encodeURIComponent(targetLangCode)}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanTopic)}&utf8=&format=json&srlimit=6`,
      {
        headers: { Accept: 'application/json', 'User-Agent': 'LexiLearnDesktop/1.0' },
        signal
      }
    )
  ])

  const englishMap = new Map<string, number>()
  const collectDm = async (settled: PromiseSettledResult<Response>) => {
    if (settled.status !== 'fulfilled' || !settled.value.ok) return
    const json = (await settled.value.json()) as DatamuseCandidate[]
    if (!Array.isArray(json)) return
    for (const item of json) {
      const w = String(item.word || '').trim().toLowerCase()
      if (w.length >= 3 && !/[^a-z'-]/.test(w) && !englishMap.has(w)) {
        englishMap.set(w, extractFrequency(item.tags))
      }
    }
  }

  await collectDm(byTopicRes)
  await collectDm(byMeaningRes)

  const sortedEnglish = Array.from(englishMap.entries())
    .sort((a, b) => {
      if (!isAdvanced) return 0
      if (Math.abs(a[1] - b[1]) > 0.5) return a[1] - b[1]
      return b[0].length - a[0].length
    })
    .map(([w]) => w)
    .slice(0, targetCount * 2)

  const candidates: string[] = []
  const seenLocal = new Set<string>()
  const pushCandidate = (rawWord: string) => {
    const clean = rawWord.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '').trim()
    if (clean.length < 2 || /\s{2,}/.test(clean)) return
    // Keep single words (or compact reflexives) valid for target language lookup
    if (clean.includes(' ')) return
    const lower = clean.toLowerCase()
    if (knownSet.has(lower) || seenLocal.has(lower)) return
    seenLocal.add(lower)
    candidates.push(clean)
  }

  if (sortedEnglish.length > 0) {
    const translated = await translateBatch(sortedEnglish, 'en', targetLangCode)
    for (const item of translated) {
      pushCandidate(item)
    }
  }

  // Also mine authentic target-language tokens from `<lang>.wikipedia.org` search snippets
  if (wikiSearchRes.status === 'fulfilled' && wikiSearchRes.value.ok && candidates.length < targetCount * 2) {
    try {
      const wikiJson = (await wikiSearchRes.value.json()) as any
      const hits: Array<{ title?: string; snippet?: string }> = wikiJson?.query?.search || []
      for (const hit of hits) {
        const plain = `${hit.title || ''} ${String(hit.snippet || '').replace(/<[^>]+>/g, ' ')}`
        const tokens = plain.match(/\p{L}{4,}/gu) || []
        for (const tok of tokens) {
          pushCandidate(tok)
          if (candidates.length >= targetCount * 3) break
        }
      }
    } catch {
      // Ignore parse errors
    }
  }

  return candidates.slice(0, targetCount * 2)
}

export async function generateLiveTopicPack(
  options: GenerateTopicPackOptions
): Promise<GenerateTopicPackResult> {
  const cleanTopic = (options.topic || '').trim()
  if (!cleanTopic) {
    throw new Error('Please provide a topic or subject to generate words for.')
  }

  const scope = getActiveScope()
  const targetLangCode = resolveLanguageOption(options.language || scope.language).code
  const targetCount = Math.max(3, Math.min(25, Math.round(options.count || 10)))
  const packSlug = (options.packName || cleanTopic)
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}0-9]+/gu, '-')
    .replace(/^-|-$/g, '') || 'custom-topic'
  const level = options.level && options.level !== 'ALL' ? options.level : 'B2'
  const chapter = (options.chapter || '').trim()

  const db = getDb()
  const existingRows = db
    .prepare('SELECT LOWER(word) as w FROM words WHERE account_id = ? AND language = ?')
    .all(scope.accountId, targetLangCode) as Array<{ w: string }>
  const knownSet = new Set(existingRows.map((r) => r.w))

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 16000)

  try {
    let candidatePool: string[] = []
    let skippedCount = 0
    const isAdvanced = level === 'C1' || level === 'C2'

    if (targetLangCode === 'en') {
      const encodedTopic = encodeURIComponent(cleanTopic)
      const [byTopicRes, byMeaningRes] = await Promise.allSettled([
        fetch(`https://api.datamuse.com/words?topics=${encodedTopic}&md=f&max=${targetCount * 3}`, {
          signal: controller.signal
        }),
        fetch(`https://api.datamuse.com/words?ml=${encodedTopic}&md=f&max=${targetCount * 3}`, {
          signal: controller.signal
        })
      ])

      const candidateMap = new Map<string, number>()
      const collect = async (settled: PromiseSettledResult<Response>) => {
        if (settled.status !== 'fulfilled' || !settled.value.ok) return
        const json = (await settled.value.json()) as DatamuseCandidate[]
        if (!Array.isArray(json)) return
        for (const item of json) {
          const w = String(item.word || '').trim().toLowerCase()
          if (w.length >= 3 && !/[^a-z'-]/.test(w)) {
            if (!candidateMap.has(w)) {
              candidateMap.set(w, extractFrequency(item.tags))
            }
          }
        }
      }

      await collect(byTopicRes)
      await collect(byMeaningRes)

      const uniqueNew = Array.from(candidateMap.entries())
        .filter(([w]) => !knownSet.has(w))
        .sort((a, b) => {
          if (!isAdvanced) return 0
          if (Math.abs(a[1] - b[1]) > 0.5) return a[1] - b[1]
          return b[0].length - a[0].length
        })
        .map(([w]) => w)

      skippedCount = Math.max(0, candidateMap.size - uniqueNew.length)
      candidatePool = uniqueNew.slice(0, targetCount * 2)
    } else {
      candidatePool = await discoverNonEnglishCandidates(
        cleanTopic,
        targetLangCode,
        targetCount,
        isAdvanced,
        knownSet,
        controller.signal
      )
    }

    const addedWords: Word[] = []

    const batchSize = 4
    for (let i = 0; i < candidatePool.length && addedWords.length < targetCount; i += batchSize) {
      const slice = candidatePool.slice(i, i + batchSize)
      const looked = await Promise.all(
        slice.map((w) => lookupWord(w, targetLangCode).catch(() => null))
      )
      for (const entry of looked) {
        if (!entry || !entry.meaning || addedWords.length >= targetCount) continue
        const rawForm = entry.word.trim()
        const lowerKey = rawForm.toLowerCase()
        if (knownSet.has(lowerKey)) {
          skippedCount++
          continue
        }
        knownSet.add(lowerKey)
        const inserted = addWord({
          account_id: scope.accountId,
          language: targetLangCode,
          word: targetLangCode === 'en' ? lowerKey : rawForm,
          phonetic: entry.phonetic || '',
          part_of_speech: entry.part_of_speech || 'noun',
          meaning: entry.meaning,
          translation: entry.translation || '',
          example: entry.example || '',
          related_words: entry.synonyms || '',
          level,
          pack: packSlug,
          chapter
        })
        addedWords.push(inserted)
      }
    }

    return {
      pack: packSlug,
      topic: cleanTopic,
      language: targetLangCode,
      addedWords,
      skippedCount
    }
  } finally {
    clearTimeout(timeout)
  }
}
