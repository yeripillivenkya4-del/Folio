import { readFile } from 'fs/promises'
import { basename, extname } from 'path'
import { dialog, BrowserWindow } from 'electron'
import { getDb } from '../database/connection'
import { getActiveScope } from '../database/repositories/accountRepo'
import { getAllSettings } from '../database/repositories/settingsRepo'
import { BookScanResult, ScannedVocabCandidate } from '../../shared/types'

// Common English function words excluded from vocabulary discovery scans
const STOPWORDS = new Set([
  'about', 'above', 'after', 'again', 'against', 'all', 'almost', 'alone', 'along', 'already',
  'also', 'although', 'always', 'among', 'and', 'another', 'any', 'anyone', 'anything', 'are',
  'around', 'away', 'back', 'because', 'been', 'before', 'being', 'below', 'between', 'both',
  'but', 'called', 'came', 'can', 'cannot', 'come', 'could', 'did', 'does', 'doing', 'done',
  'down', 'during', 'each', 'either', 'else', 'enough', 'even', 'ever', 'every', 'everyone',
  'everything', 'far', 'few', 'first', 'for', 'found', 'from', 'further', 'get', 'give', 'goes',
  'going', 'gone', 'good', 'got', 'great', 'had', 'has', 'have', 'having', 'her', 'here', 'hers',
  'herself', 'him', 'himself', 'his', 'how', 'however', 'into', 'its', 'itself', 'just', 'keep',
  'kind', 'knew', 'know', 'known', 'large', 'last', 'later', 'least', 'less', 'let', 'like',
  'likely', 'little', 'long', 'look', 'made', 'make', 'making', 'many', 'may', 'maybe', 'mean',
  'might', 'more', 'most', 'mostly', 'much', 'must', 'myself', 'near', 'need', 'never', 'new',
  'next', 'night', 'none', 'nor', 'not', 'nothing', 'now', 'often', 'once', 'one', 'only', 'onto',
  'other', 'others', 'our', 'ours', 'ourselves', 'out', 'over', 'own', 'part', 'people', 'perhaps',
  'place', 'put', 'quite', 'rather', 'really', 'right', 'said', 'same', 'saw', 'say', 'says',
  'see', 'seem', 'seemed', 'seems', 'seen', 'several', 'shall', 'she', 'should', 'show', 'since',
  'small', 'some', 'someone', 'something', 'sometimes', 'soon', 'still', 'such', 'sure', 'take',
  'taken', 'than', 'that', 'the', 'their', 'theirs', 'them', 'themselves', 'then', 'there',
  'these', 'they', 'thing', 'things', 'think', 'this', 'those', 'though', 'thought', 'three',
  'through', 'thus', 'time', 'today', 'together', 'too', 'took', 'toward', 'towards', 'two',
  'under', 'until', 'upon', 'use', 'used', 'using', 'very', 'want', 'was', 'way', 'ways', 'well',
  'went', 'were', 'what', 'whatever', 'when', 'where', 'whereas', 'wherever', 'whether', 'which',
  'while', 'who', 'whom', 'whose', 'why', 'will', 'with', 'within', 'without', 'word', 'words',
  'work', 'world', 'would', 'year', 'years', 'yet', 'you', 'your', 'yours', 'yourself'
])

export function scanTextForVocabulary(
  rawText: string,
  title = 'Imported Excerpt',
  options?: { minLength?: number; maxResults?: number }
): BookScanResult {
  const minLength = Math.max(2, Math.min(20, options?.minLength ?? 5))
  const maxResults = options?.maxResults === 0 ? 0 : Math.max(1, options?.maxResults ?? 60)

  const db = getDb()
  const { accountId, language } = getActiveScope()
  const existingRows = db
    .prepare('SELECT LOWER(word) as w FROM words WHERE account_id = ? AND language = ?')
    .all(accountId, language) as Array<{ w: string }>
  const knownSet = new Set(existingRows.map((r) => r.w))

  const userStopwords = new Set<string>()
  try {
    const rawCustom = getAllSettings().customStopwords || ''
    for (const token of rawCustom.split(/[\s,;]+/)) {
      const clean = token.trim().toLowerCase()
      if (clean.length >= 2) userStopwords.add(clean)
    }
  } catch {
    // Settings table unavailable before init
  }

  const normalized = rawText.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ')
  const sentences = normalized
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12)

  const counts = new Map<string, { frequency: number; sampleSentence: string }>()
  let totalWordsScanned = 0

  for (const sentence of sentences) {
    const tokens = sentence.match(/\p{L}{2,}/gu) || []
    for (const rawToken of tokens) {
      totalWordsScanned++
      const word = rawToken.toLowerCase()
      if (word.length < minLength) continue
      if ((language === 'en' && STOPWORDS.has(word)) || userStopwords.has(word) || knownSet.has(word)) continue

      const entry = counts.get(word)
      if (!entry) {
        counts.set(word, {
          frequency: 1,
          sampleSentence: sentence.slice(0, 220)
        })
      } else {
        entry.frequency++
      }
    }
  }

  const sorted = Array.from(counts.entries())
    .map(([word, info]) => ({
      word,
      frequency: info.frequency,
      sampleSentence: info.sampleSentence
    }))
    .sort((a, b) => {
      // Balance word richness and recurrence in the text
      if (b.frequency !== a.frequency) return b.frequency - a.frequency
      return b.word.length - a.word.length
    })
  const candidates: ScannedVocabCandidate[] = maxResults > 0 ? sorted.slice(0, maxResults) : sorted

  return {
    title,
    totalWordsScanned,
    uniqueCandidates: counts.size,
    candidates
  }
}

export async function scanPdfBufferForVocabulary(
  buffer: Buffer,
  title = 'PDF Document',
  options?: { minLength?: number; maxResults?: number }
): Promise<BookScanResult> {
  // Dynamic require so pdf-parse loads smoothly in Node/Electron main process
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const pdfParse = require('pdf-parse')
  const parsed = await pdfParse(buffer)
  const text: string = String(parsed?.text || '')
  if (!text.trim()) {
    throw new Error('No selectable text could be extracted from this PDF.')
  }
  return scanTextForVocabulary(text, title, options)
}

export async function pickAndScanBookFile(
  parentWin?: BrowserWindow,
  options?: { minLength?: number; maxResults?: number }
): Promise<BookScanResult | null> {
  const result = await dialog.showOpenDialog(parentWin || BrowserWindow.getFocusedWindow()!, {
    title: 'Select Book, Chapter, or PDF Excerpt',
    properties: ['openFile'],
    filters: [
      { name: 'Books & Documents', extensions: ['pdf', 'txt', 'md'] }
    ]
  })

  if (result.canceled || result.filePaths.length === 0) {
    return null
  }

  const filePath = result.filePaths[0]
  const fileTitle = basename(filePath)
  const ext = extname(filePath).toLowerCase()

  if (ext === '.pdf') {
    const buffer = await readFile(filePath)
    return scanPdfBufferForVocabulary(buffer, fileTitle, options)
  }

  const content = await readFile(filePath, 'utf-8')
  return scanTextForVocabulary(content, fileTitle, options)
}
