import { getDb } from '../database/connection'
import { getActiveScope } from '../database/repositories/accountRepo'
import { getAllSettings } from '../database/repositories/settingsRepo'
import { Word } from '../../shared/types'
import { getLocalDateString } from '../utils/date'

export function getTodayNewWords(
  limit = 10,
  level?: string,
  chapter?: string,
  pack?: string
): Word[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const today = getLocalDateString()

  let startingEase = 2.5
  try {
    const rawEase = Number(getAllSettings().srsStartingEase)
    if (!Number.isNaN(rawEase)) {
      startingEase = Math.max(1.5, Math.min(3.0, rawEase))
    }
  } catch {
    startingEase = 2.5
  }

  let existingSql = `
    SELECT 
      w.*,
      p.status,
      p.repetitions,
      p.ease_factor,
      p.interval_days,
      p.due_date,
      p.lapses,
      p.first_seen,
      p.last_reviewed
    FROM words w
    JOIN progress p ON p.word_id = w.id
    WHERE w.account_id = ? AND w.language = ?
      AND substr(p.first_seen, 1, 10) = ?
  `
  const existingParams: any[] = [accountId, language, today]
  if (level && level !== 'ALL') {
    existingSql += ` AND w.level = ?`
    existingParams.push(level)
  }
  if (chapter && chapter !== 'ALL') {
    existingSql += ` AND TRIM(COALESCE(w.chapter, '')) = ?`
    existingParams.push(chapter.trim())
  }
  if (pack && pack !== 'ALL') {
    existingSql += ` AND COALESCE(NULLIF(w.pack, ''), 'General') = ?`
    existingParams.push(pack)
  }
  existingSql += `
    ORDER BY
      CASE
        WHEN w.is_custom = 1 AND TRIM(COALESCE(w.chapter, '')) != '' THEN 0
        WHEN w.is_custom = 1 THEN 1
        WHEN TRIM(COALESCE(w.chapter, '')) != '' THEN 2
        ELSE 3
      END,
      w.id DESC
  `

  const existing = db.prepare(existingSql).all(...existingParams) as Word[]

  const introduceFresh = (rows: Word[]) => {
    if (rows.length === 0) return
    const now = new Date().toISOString()
    const insertProgress = db.prepare(`
      INSERT INTO progress (word_id, status, repetitions, ease_factor, interval_days, due_date, lapses, first_seen)
      VALUES (?, 'learning', 0, ?, 0, ?, 0, ?)
    `)
    const updateStats = db.prepare(`
      INSERT INTO daily_stats (account_id, language, date, new_words)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(account_id, language, date) DO UPDATE SET new_words = new_words + ?
    `)
    const tx = db.transaction((items: Word[]) => {
      for (const r of items) {
        insertProgress.run(r.id, startingEase, today, now)
      }
      updateStats.run(accountId, language, today, items.length, items.length)
    })
    tx(rows)
    for (const item of rows) {
      item.status = 'learning'
      item.repetitions = 0
      item.ease_factor = startingEase
      item.interval_days = 0
      item.due_date = today
      item.first_seen = now
    }
  }

  // Always surface newly added Book Chapter / custom words even if starter words already filled today's quota
  if (existing.length >= limit) {
    let priorityFreshSql = `
      SELECT w.*
      FROM words w
      WHERE w.account_id = ? AND w.language = ?
        AND w.id NOT IN (SELECT word_id FROM progress)
        AND w.is_custom = 1
    `
    const priorityParams: any[] = [accountId, language]
    if (level && level !== 'ALL') {
      priorityFreshSql += ` AND w.level = ?`
      priorityParams.push(level)
    }
    if (chapter && chapter !== 'ALL') {
      priorityFreshSql += ` AND TRIM(COALESCE(w.chapter, '')) = ?`
      priorityParams.push(chapter.trim())
    }
    if (pack && pack !== 'ALL') {
      priorityFreshSql += ` AND COALESCE(NULLIF(w.pack, ''), 'General') = ?`
      priorityParams.push(pack)
    }
    priorityFreshSql += ` ORDER BY CASE WHEN TRIM(COALESCE(w.chapter, '')) != '' THEN 0 ELSE 1 END, w.id DESC LIMIT ?`
    priorityParams.push(limit)

    const priorityFresh = db.prepare(priorityFreshSql).all(...priorityParams) as Word[]
    if (priorityFresh.length > 0) {
      introduceFresh(priorityFresh)
      return [...priorityFresh, ...existing].slice(0, limit)
    }
    return existing.slice(0, limit)
  }

  const need = limit - existing.length

  let freshSql = `
    SELECT w.*
    FROM words w
    WHERE w.account_id = ? AND w.language = ?
      AND w.id NOT IN (SELECT word_id FROM progress)
  `
  const freshParams: any[] = [accountId, language]
  if (level && level !== 'ALL') {
    freshSql += ` AND w.level = ?`
    freshParams.push(level)
  }
  if (chapter && chapter !== 'ALL') {
    freshSql += ` AND TRIM(COALESCE(w.chapter, '')) = ?`
    freshParams.push(chapter.trim())
  }
  if (pack && pack !== 'ALL') {
    freshSql += ` AND COALESCE(NULLIF(w.pack, ''), 'General') = ?`
    freshParams.push(pack)
  }
  freshSql += `
    ORDER BY
      CASE
        WHEN w.is_custom = 1 AND TRIM(COALESCE(w.chapter, '')) != '' THEN 0
        WHEN w.is_custom = 1 THEN 1
        WHEN TRIM(COALESCE(w.chapter, '')) != '' THEN 2
        ELSE 3
      END,
      w.id DESC
    LIMIT ?
  `
  freshParams.push(need)

  const fresh = db.prepare(freshSql).all(...freshParams) as Word[]
  introduceFresh(fresh)

  return [...fresh, ...existing].slice(0, limit)
}

export function getDueReviews(): Word[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const today = getLocalDateString()

  return db.prepare(`
    SELECT 
      w.*,
      p.status,
      p.repetitions,
      p.ease_factor,
      p.interval_days,
      p.due_date,
      p.lapses,
      p.first_seen,
      p.last_reviewed
    FROM progress p 
    JOIN words w ON w.id = p.word_id
    WHERE w.account_id = ? AND w.language = ?
      AND p.due_date <= ?
    ORDER BY p.due_date ASC, p.word_id ASC
  `).all(accountId, language, today) as Word[]
}

export function getCustomDrillWords(options?: {
  level?: string
  chapter?: string
  pack?: string
  status?: string
  limit?: number
}): Word[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const limit = Math.max(1, Math.min(200, Math.round(options?.limit || 20)))
  let sql = `
    SELECT
      w.*,
      p.status,
      p.repetitions,
      p.ease_factor,
      p.interval_days,
      p.due_date,
      p.lapses,
      p.first_seen,
      p.last_reviewed
    FROM words w
    LEFT JOIN progress p ON p.word_id = w.id
    WHERE w.account_id = ? AND w.language = ?
  `
  const params: any[] = [accountId, language]
  if (options?.level && options.level !== 'ALL') {
    sql += ` AND w.level = ?`
    params.push(options.level)
  }
  if (options?.chapter && options.chapter !== 'ALL') {
    sql += ` AND TRIM(COALESCE(w.chapter, '')) = ?`
    params.push(options.chapter.trim())
  }
  if (options?.pack && options.pack !== 'ALL') {
    sql += ` AND COALESCE(NULLIF(w.pack, ''), 'General') = ?`
    params.push(options.pack)
  }
  if (options?.status && options.status !== 'ALL') {
    if (options.status === 'starred') {
      sql += ` AND w.is_favorite = 1`
    } else if (options.status === 'new') {
      sql += ` AND (p.status IS NULL OR p.status = 'new')`
    } else {
      sql += ` AND p.status = ?`
      params.push(options.status)
    }
  }
  sql += ` ORDER BY COALESCE(p.lapses, 0) DESC, RANDOM() LIMIT ?`
  params.push(limit)
  return db.prepare(sql).all(...params) as Word[]
}
