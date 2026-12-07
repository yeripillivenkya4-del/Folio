import { getDb } from '../connection'
import { getActiveScope } from './accountRepo'
import { ReviewLog } from '../../../shared/types'
import { getLocalDateString } from '../../utils/date'

export function logReview(wordId: number, quality: number, mode: string): void {
  const db = getDb()
  db.prepare(`
    INSERT INTO review_log (word_id, quality, mode, reviewed_at)
    VALUES (?, ?, ?, CURRENT_TIMESTAMP)
  `).run(wordId, quality, mode)
}

export function getRecentReviews(limit = 20): ReviewLog[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  return db.prepare(`
    SELECT r.*, w.word, w.meaning
    FROM review_log r
    JOIN words w ON w.id = r.word_id
    WHERE w.account_id = ? AND w.language = ?
    ORDER BY r.reviewed_at DESC
    LIMIT ?
  `).all(accountId, language, limit) as ReviewLog[]
}

export function updateDailyReviewStats(quality: number): void {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const today = getLocalDateString()
  const isCorrect = quality >= 3 ? 1 : 0

  db.prepare(`
    INSERT INTO daily_stats (account_id, language, date, reviews, correct)
    VALUES (?, ?, ?, 1, ?)
    ON CONFLICT(account_id, language, date) DO UPDATE SET
      reviews = reviews + 1,
      correct = correct + ?
  `).run(accountId, language, today, isCorrect, isCorrect)
}
