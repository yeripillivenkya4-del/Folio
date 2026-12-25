import { getDb } from '../database/connection'
import { getActiveScope } from '../database/repositories/accountRepo'
import { translateBatch, translateTextPair } from './dictionaryService'
import { Word, WordConstellationData, WordConstellationNode } from '../../shared/types'

interface DatamuseItem {
  word?: string
  score?: number
}

async function queryDatamuse(param: string, cleanWord: string, max: number, signal: AbortSignal): Promise<string[]> {
  try {
    const url = `https://api.datamuse.com/words?${param}=${encodeURIComponent(cleanWord)}&max=${max}`
    const res = await fetch(url, { signal })
    if (!res.ok) return []
    const rows = (await res.json()) as DatamuseItem[]
    return rows
      .map((r) => String(r.word || '').trim().toLowerCase())
      .filter((w) => w.length >= 2 && w !== cleanWord && !/[^\p{L}'-]/u.test(w))
  } catch {
    return []
  }
}

export async function fetchWordConstellation(rawWord: string): Promise<WordConstellationData> {
  const cleanWord = (rawWord || '').trim().toLowerCase()
  const db = getDb()
  const { accountId, language } = getActiveScope()

  const centerEntry = db
    .prepare(`
      SELECT w.*, p.status, p.repetitions, p.ease_factor, p.interval_days, p.due_date, p.lapses
      FROM words w
      LEFT JOIN progress p ON p.word_id = w.id
      WHERE w.account_id = ? AND w.language = ? AND LOWER(w.word) = ?
      LIMIT 1
    `)
    .get(accountId, language, cleanWord) as Word | undefined

  const allLibraryWords = db
    .prepare('SELECT id, word, meaning, roots FROM words WHERE account_id = ? AND language = ?')
    .all(accountId, language) as Array<{ id: number; word: string; meaning: string; roots: string | null }>

  const libMap = new Map<string, { id: number; meaning: string; roots: string }>()
  for (const w of allLibraryWords) {
    libMap.set(w.word.toLowerCase(), {
      id: w.id,
      meaning: w.meaning || '',
      roots: w.roots || ''
    })
  }

  const seen = new Set<string>([cleanWord])
  const nodes: WordConstellationNode[] = []

  const pushNode = (wordStr: string, relation: WordConstellationNode['relation']) => {
    const lower = wordStr.trim().toLowerCase()
    if (!lower || seen.has(lower)) return
    seen.add(lower)
    const match = libMap.get(lower)
    nodes.push({
      word: lower,
      relation,
      inLibrary: Boolean(match),
      wordId: match?.id,
      meaning: match?.meaning,
      roots: match?.roots
    })
  }

  // 1. Add SQLite shared-root siblings first (local etymology links)
  if (centerEntry?.roots && centerEntry.roots.trim()) {
    const rootTokens = centerEntry.roots
      .split(/[;,](?![^(]*\))/)
      .map((t) => t.replace(/\([^)]*\)/g, '').split(/[:=]/)[0].trim().toLowerCase())
      .filter((t) => t.length >= 2)

    for (const w of allLibraryWords) {
      if (w.word.toLowerCase() === cleanWord || !w.roots) continue
      const lowerRoots = w.roots.toLowerCase()
      if (rootTokens.some((rt) => lowerRoots.includes(rt))) {
        pushNode(w.word, 'root')
      }
    }
  }

  // Also include explicit user-defined related_words if present
  if (centerEntry?.related_words && centerEntry.related_words.trim()) {
    const relatedTokens = centerEntry.related_words
      .split(/[;,]/)
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length >= 2 && !/[^\p{L}'-]/u.test(t))
    for (const rt of relatedTokens) {
      pushNode(rt, 'root')
    }
  }

  // 2. Fetch live associations (English Datamuse directly, or bridge through English for non-English target languages)
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 7500)

  try {
    let dmSeed = cleanWord
    if (language !== 'en') {
      const enBridge = await translateTextPair(cleanWord, language, 'en').catch(() => '')
      dmSeed = enBridge.split(/\s+/)[0]?.toLowerCase() || ''
    }

    if (dmSeed) {
      const [syns, ants, trgs, homs] = await Promise.all([
        queryDatamuse('rel_syn', dmSeed, 8, controller.signal),
        queryDatamuse('rel_ant', dmSeed, 6, controller.signal),
        queryDatamuse('rel_trg', dmSeed, 7, controller.signal),
        language === 'en' ? queryDatamuse('sl', dmSeed, 4, controller.signal) : Promise.resolve([])
      ])

      if (language === 'en') {
        for (const s of syns) pushNode(s, 'synonym')
        for (const a of ants) pushNode(a, 'antonym')
        for (const t of trgs) pushNode(t, 'association')
        for (const h of homs) pushNode(h, 'sound')
      } else {
        const toTranslate = [...syns.slice(0, 5), ...ants.slice(0, 3), ...trgs.slice(0, 4)]
        const translated = await translateBatch(toTranslate, 'en', language).catch(() => [])
        const sCount = Math.min(5, syns.length)
        const aCount = Math.min(3, ants.length)
        translated.forEach((tr, idx) => {
          const single = tr.trim()
          if (!single || single.includes(' ')) return
          if (idx < sCount) pushNode(single, 'synonym')
          else if (idx < sCount + aCount) pushNode(single, 'antonym')
          else pushNode(single, 'association')
        })
      }
    }
  } finally {
    clearTimeout(timeout)
  }

  return {
    centerWord: cleanWord,
    inLibrary: Boolean(centerEntry),
    libraryEntry: centerEntry,
    nodes
  }
}
