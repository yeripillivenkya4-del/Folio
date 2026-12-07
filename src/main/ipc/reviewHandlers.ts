import { ipcMain } from 'electron'
import { CH } from '../../shared/channels'
import { getDb } from '../database/connection'
import { calculateNext, statusFor } from '../services/srsService'
import { getCustomDrillWords } from '../services/dailyWordService'
import { getAllSettings } from '../database/repositories/settingsRepo'
import * as reviewRepo from '../database/repositories/reviewRepo'

export function registerReviewHandlers(): void {
  ipcMain.handle(CH.REVIEW_SUBMIT, (_event, wordId: number, quality: number, mode = 'flashcard') => {
    const db = getDb()
    const p = db.prepare('SELECT * FROM progress WHERE word_id = ?').get(wordId) as any

    let defaultEase = 2.5
    try {
      const configured = Number(getAllSettings().srsStartingEase)
      if (!Number.isNaN(configured)) {
        defaultEase = Math.max(1.5, Math.min(3.0, configured))
      }
    } catch {
      defaultEase = 2.5
    }

    const currentRepetitions = p?.repetitions ?? 0
    const currentEase = p?.ease_factor ?? defaultEase
    const currentInterval = p?.interval_days ?? 0

    const next = calculateNext(
      {
        repetitions: currentRepetitions,
        easeFactor: currentEase,
        intervalDays: currentInterval
      },
      quality
    )

    const newStatus = statusFor(next.repetitions, next.intervalDays)
    const now = new Date().toISOString()
    const lapsesInc = quality < 3 ? 1 : 0

    if (p) {
      db.prepare(`
        UPDATE progress
        SET repetitions = ?,
            ease_factor = ?,
            interval_days = ?,
            due_date = ?,
            status = ?,
            last_reviewed = ?,
            lapses = lapses + ?
        WHERE word_id = ?
      `).run(
        next.repetitions,
        next.easeFactor,
        next.intervalDays,
        next.dueDate,
        newStatus,
        now,
        lapsesInc,
        wordId
      )
    } else {
      db.prepare(`
        INSERT INTO progress (word_id, status, repetitions, ease_factor, interval_days, due_date, lapses, first_seen, last_reviewed)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        wordId,
        newStatus,
        next.repetitions,
        next.easeFactor,
        next.intervalDays,
        next.dueDate,
        lapsesInc,
        now,
        now
      )
    }

    reviewRepo.logReview(wordId, quality, mode)
    reviewRepo.updateDailyReviewStats(quality)

    return {
      wordId,
      ...next,
      status: newStatus
    }
  })

  ipcMain.handle(CH.REVIEW_HISTORY, (_event, limit?: number) => {
    return reviewRepo.getRecentReviews(limit || 20)
  })

  ipcMain.handle(
    CH.REVIEW_CUSTOM_DRILL,
    (_event, options?: { level?: string; chapter?: string; pack?: string; status?: string; limit?: number }) => {
      return getCustomDrillWords(options)
    }
  )
}
