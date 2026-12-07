import { ReaderAnalysisResult, ExtractedReadingWord, CEFRLevel } from '../../shared/types'
import { estimateCefrLevel } from './rootDecomposerService'

export function countSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '')
  if (!clean) return 1
  if (clean.length <= 3) return 1
  const modified = clean
    .replace(/(?:[^laeiouy]|ed|es|e)$/, '')
    .replace(/^y/, '')
  const matches = modified.match(/[aeiouy]{1,2}/g)
  return matches ? Math.max(1, matches.length) : 1
}

const STOPWORDS = new Set([
  'the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'i', 'it', 'for', 'not',
  'on', 'with', 'he', 'as', 'you', 'do', 'at', 'this', 'but', 'his', 'by', 'from',
  'they', 'we', 'say', 'her', 'she', 'or', 'an', 'will', 'my', 'one', 'all', 'would',
  'there', 'their', 'what', 'so', 'up', 'out', 'if', 'about', 'who', 'get', 'which',
  'go', 'me', 'when', 'make', 'can', 'like', 'time', 'no', 'just', 'him', 'know',
  'take', 'people', 'into', 'year', 'your', 'good', 'some', 'could', 'them', 'see',
  'other', 'than', 'then', 'now', 'look', 'only', 'come', 'its', 'over', 'think',
  'also', 'back', 'after', 'use', 'two', 'how', 'our', 'work', 'first', 'well', 'way',
  'even', 'new', 'want', 'because', 'any', 'these', 'give', 'day', 'most', 'us',
  'is', 'are', 'was', 'were', 'been', 'has', 'had', 'did', 'does'
])

export function analyzeReadingPassage(
  text: string,
  userWords: Array<{
    word: string
    status?: any
    meaning?: string
    level?: string
    phonetic?: string
    roots?: string
    translation?: string
  }> = []
): ReaderAnalysisResult {
  const clean = text.trim()
  if (!clean) {
    return {
      totalWords: 0,
      uniqueWords: 0,
      readingTimeMinutes: 0,
      cefrLevel: 'A1',
      fleschScore: 100,
      coveragePercent: 0,
      extractedWords: []
    }
  }

  // Create fast map of user vocabulary
  const userMap = new Map<string, typeof userWords[0]>()
  for (const uw of userWords) {
    if (uw?.word) {
      userMap.set(uw.word.trim().toLowerCase(), uw)
    }
  }

  // Extract sentences and words
  const sentences = clean.split(/[.!?]+\s+/).filter(Boolean)
  const sentenceCount = Math.max(1, sentences.length)

  const rawWords = clean
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)

  const totalWords = rawWords.length
  if (totalWords === 0) {
    return {
      totalWords: 0,
      uniqueWords: 0,
      readingTimeMinutes: 0,
      cefrLevel: 'A1',
      fleschScore: 100,
      coveragePercent: 0,
      extractedWords: []
    }
  }

  // Frequency map
  const freqMap = new Map<string, number>()
  let totalSyllables = 0
  let knownWordsCount = 0

  for (const w of rawWords) {
    const count = freqMap.get(w) || 0
    freqMap.set(w, count + 1)
    totalSyllables += countSyllables(w)
    if (userMap.has(w)) {
      knownWordsCount++
    }
  }

  const uniqueWords = freqMap.size
  const readingTimeMinutes = Math.max(1, Math.ceil(totalWords / 220))

  // Flesch Reading Ease Formula: 206.835 - 1.015 * (words/sentence) - 84.6 * (syllables/word)
  const wordsPerSentence = totalWords / sentenceCount
  const syllablesPerWord = totalSyllables / totalWords
  const rawFlesch = 206.835 - 1.015 * wordsPerSentence - 84.6 * syllablesPerWord
  const fleschScore = Math.min(100, Math.max(0, Math.round(rawFlesch)))

  // Determine estimated CEFR
  let cefrLevel: CEFRLevel = 'B1'
  if (fleschScore >= 90) cefrLevel = 'A1'
  else if (fleschScore >= 75) cefrLevel = 'A2'
  else if (fleschScore >= 60) cefrLevel = 'B1'
  else if (fleschScore >= 45) cefrLevel = 'B2'
  else if (fleschScore >= 30) cefrLevel = 'C1'
  else cefrLevel = 'C2'

  const coveragePercent = Math.min(100, Math.round((knownWordsCount / totalWords) * 100))

  // Extract candidate collegiate vocabulary: non-stopwords with length >= 5 or already in library
  const candidateEntries: Array<{ word: string; count: number; score: number }> = []
  for (const [w, count] of freqMap.entries()) {
    if (w.length < 4 || STOPWORDS.has(w) || /^\d+$/.test(w)) continue

    // Heuristic interest score: length + rarity + presence in user library
    let interestScore = w.length * 2 + count
    if (userMap.has(w)) interestScore += 10
    if (w.length >= 8) interestScore += 5
    if (/[aeiou]{3,}|ph|th|ch|rh|ps/i.test(w)) interestScore += 3 // Greek/Latin root markers

    candidateEntries.push({ word: w, count, score: interestScore })
  }

  // Sort candidates by interest score descending
  candidateEntries.sort((a, b) => b.score - a.score)

  const extractedWords: ExtractedReadingWord[] = candidateEntries.slice(0, 30).map((entry) => {
    const uw = userMap.get(entry.word)
    return {
      word: entry.word,
      frequency: entry.count,
      inLibrary: Boolean(uw),
      status: uw?.status,
      meaning: uw?.meaning,
      level: uw?.level || estimateCefrLevel(entry.word),
      phonetic: uw?.phonetic,
      roots: uw?.roots,
      translation: uw?.translation
    }
  })

  return {
    totalWords,
    uniqueWords,
    readingTimeMinutes,
    cefrLevel,
    fleschScore,
    coveragePercent,
    extractedWords
  }
}
