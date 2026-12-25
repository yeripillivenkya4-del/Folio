import { CEFRLevel } from './types'

const EASY_CORE_WORDS = new Set([
  'hello', 'book', 'water', 'food', 'house', 'home', 'good', 'bad', 'big', 'small',
  'happy', 'sad', 'run', 'walk', 'eat', 'drink', 'sleep', 'work', 'study', 'read',
  'write', 'speak', 'listen', 'friend', 'family', 'school', 'day', 'night', 'time', 'year'
])

/**
 * Estimates CEFR level (A1–C2) using optional corpus frequency (per million)
 * and morphological/length complexity heuristics.
 */
export function estimateCefrLevel(word: string, frequencyPerMillion?: number): CEFRLevel {
  const clean = (word || '').trim().toLowerCase()
  if (!clean) return 'B1'
  if (EASY_CORE_WORDS.has(clean)) return 'A1'

  if (typeof frequencyPerMillion === 'number' && !Number.isNaN(frequencyPerMillion) && frequencyPerMillion >= 0) {
    if (frequencyPerMillion >= 30) return 'A1'
    if (frequencyPerMillion >= 8) return 'A2'
    if (frequencyPerMillion >= 2.5) return 'B1'
    if (frequencyPerMillion >= 0.8) return 'B2'
    if (frequencyPerMillion >= 0.15) return 'C1'
    return 'C2'
  }

  // Morphological & length heuristic when frequency is unavailable
  const len = clean.replace(/[^a-z]/g, '').length
  const hasAdvancedAffix = /(ology|phobia|centric|ism|ist|ous|tion|sion|ity|ment|ness|ance|ence|able|ible|ize|ify|phile|graph|scope)$/i.test(clean)
  const hasClassicalPrefix = /^(mis|mal|bene|omni|pan|poly|pseudo|retro|proto|crypto|hyper|hypo|eu|dys|anti|contra|circum)/i.test(clean)

  if (hasClassicalPrefix && len >= 9) return 'C2'
  if ((hasClassicalPrefix && len >= 7) || (hasAdvancedAffix && len >= 10) || len >= 12) return 'C1'
  if (hasAdvancedAffix || len >= 8) return 'B2'
  if (len >= 6) return 'B1'
  if (len >= 4) return 'A2'
  return 'A1'
}
