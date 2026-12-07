import { getDb } from '../connection'
import { getActiveScope } from './accountRepo'
import {
  StatsOverview,
  DailyStat,
  Achievement,
  ReviewForecastData,
  StudyPlan,
  CustomMilestone,
  MilestoneMetricType,
  ModeStat,
  DimensionBreakdownItem,
  DimensionStatsBreakdown
} from '../../../shared/types'
import { getLocalDateString } from '../../utils/date'
import { getAllSettings } from './settingsRepo'
import { buildAchievementsFromOverview, computeCustomMilestoneProgress } from '../../../shared/achievements'

export function getStreak(): number {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const rows = db
    .prepare(
      'SELECT date FROM daily_stats WHERE account_id = ? AND language = ? AND (reviews > 0 OR new_words > 0) ORDER BY date DESC'
    )
    .all(accountId, language) as { date: string }[]

  if (rows.length === 0) return 0

  let streak = 0
  const cursor = new Date()

  for (const r of rows) {
    const target = getLocalDateString(cursor)
    if (r.date === target) {
      streak++
      cursor.setDate(cursor.getDate() - 1)
    } else if (streak === 0) {
      // Check if user did it yesterday (hasn't done today's yet)
      const yesterday = new Date()
      yesterday.setDate(yesterday.getDate() - 1)
      if (r.date === getLocalDateString(yesterday)) {
        streak++
        cursor.setDate(cursor.getDate() - 2)
      } else {
        break
      }
    } else {
      break
    }
  }

  return streak
}

export function getOverview(): StatsOverview {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const today = getLocalDateString()

  const totalWordsRow = db
    .prepare('SELECT COUNT(*) as cnt FROM words WHERE account_id = ? AND language = ?')
    .get(accountId, language) as { cnt: number }
  const totalWords = totalWordsRow?.cnt || 0

  const learnedRow = db.prepare(`
    SELECT COUNT(*) as cnt
    FROM progress p
    JOIN words w ON w.id = p.word_id
    WHERE w.account_id = ? AND w.language = ?
      AND p.status IN ('learning', 'review', 'mastered')
  `).get(accountId, language) as { cnt: number }
  const wordsLearned = learnedRow?.cnt || 0

  const masteredRow = db.prepare(`
    SELECT COUNT(*) as cnt
    FROM progress p
    JOIN words w ON w.id = p.word_id
    WHERE w.account_id = ? AND w.language = ?
      AND p.status = 'mastered'
  `).get(accountId, language) as { cnt: number }
  const wordsMastered = masteredRow?.cnt || 0

  const dueRow = db.prepare(`
    SELECT COUNT(*) as cnt
    FROM progress p
    JOIN words w ON w.id = p.word_id
    WHERE w.account_id = ? AND w.language = ?
      AND p.due_date <= ?
  `).get(accountId, language, today) as { cnt: number }
  const wordsDueToday = dueRow?.cnt || 0

  const todayLearnedRow = db.prepare(`
    SELECT COUNT(*) as cnt
    FROM progress p
    JOIN words w ON w.id = p.word_id
    WHERE w.account_id = ? AND w.language = ?
      AND substr(p.first_seen, 1, 10) = ?
  `).get(accountId, language, today) as { cnt: number }
  const wordsLearnedToday = todayLearnedRow?.cnt || 0

  const reviewsAgg = db.prepare(`
    SELECT SUM(reviews) as totalRev, SUM(correct) as totalCorr
    FROM daily_stats
    WHERE account_id = ? AND language = ?
  `).get(accountId, language) as { totalRev: number | null; totalCorr: number | null }
  
  const totalReviews = reviewsAgg?.totalRev || 0
  const totalCorrect = reviewsAgg?.totalCorr || 0
  const overallAccuracy = totalReviews > 0 ? Math.round((totalCorrect / totalReviews) * 100) : 100

  const streakDays = getStreak()

  const favRow = db
    .prepare('SELECT COUNT(*) as cnt FROM words WHERE account_id = ? AND language = ? AND is_favorite = 1')
    .get(accountId, language) as { cnt: number }
  const favoritesCount = favRow?.cnt || 0

  // Calculate XP & Level
  const xp = (totalReviews * 10) + (wordsMastered * 50) + (streakDays * 25) + (favoritesCount * 5)
  const levelInfo = computeLevel(xp)

  return {
    totalWords,
    wordsLearned,
    wordsMastered,
    wordsDueToday,
    wordsLearnedToday,
    streakDays,
    overallAccuracy,
    totalReviews,
    xp,
    level: levelInfo.level,
    levelTitle: levelInfo.title,
    levelProgress: levelInfo.progress,
    favoritesCount
  }
}

function computeLevel(xp: number): { level: number; title: string; progress: number } {
  const rankTitles = ['Novice', 'Apprentice', 'Wordsmith', 'Scholar', 'Linguist', 'Master', 'Lexicographer', 'Polyglot', 'Luminary']
  const safeXp = Math.max(0, xp)
  const level = Math.floor(Math.sqrt(safeXp / 75)) + 1
  const currentMin = 75 * Math.pow(level - 1, 2)
  const nextMin = 75 * Math.pow(level, 2)
  const span = Math.max(1, nextMin - currentMin)
  const progress = Math.min(100, Math.max(0, Math.round(((safeXp - currentMin) / span) * 100)))
  const title = rankTitles[Math.min(level - 1, rankTitles.length - 1)]
  return { level, title, progress }
}

export function getAchievements(): Achievement[] {
  return buildAchievementsFromOverview(getOverview())
}

export function getDailyActivity(days = 14): DailyStat[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const result: DailyStat[] = []

  // Ensure last N days are populated even if empty
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const dateStr = getLocalDateString(d)

    const row = db.prepare(`
      SELECT date, new_words, reviews, correct, minutes
      FROM daily_stats
      WHERE account_id = ? AND language = ? AND date = ?
    `).get(accountId, language, dateStr) as DailyStat | undefined

    result.push({
      date: dateStr,
      new_words: row?.new_words || 0,
      reviews: row?.reviews || 0,
      correct: row?.correct || 0,
      minutes: row?.minutes || 0
    })
  }

  return result
}

export function getStatusDistribution(): { status: string; count: number }[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const rows = db.prepare(`
    SELECT 
      COALESCE(p.status, 'new') as status,
      COUNT(w.id) as count
    FROM words w
    LEFT JOIN progress p ON p.word_id = w.id
    WHERE w.account_id = ? AND w.language = ?
    GROUP BY COALESCE(p.status, 'new')
  `).all(accountId, language) as { status: string; count: number }[]

  const order = ['new', 'learning', 'review', 'mastered']
  return order.map(st => {
    const found = rows.find(r => r.status === st)
    return {
      status: st,
      count: found ? found.count : 0
    }
  })
}

export function logStudyMinutes(minutes: number): number {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const today = getLocalDateString()
  const mins = Math.max(1, Math.round(minutes))

  db.prepare(`
    INSERT INTO daily_stats (account_id, language, date, new_words, reviews, correct, minutes)
    VALUES (?, ?, ?, 0, 0, 0, ?)
    ON CONFLICT(account_id, language, date) DO UPDATE SET
      minutes = minutes + excluded.minutes
  `).run(accountId, language, today, mins)

  const row = db
    .prepare('SELECT minutes FROM daily_stats WHERE account_id = ? AND language = ? AND date = ?')
    .get(accountId, language, today) as { minutes: number } | undefined
  return row?.minutes || mins
}

export function getReviewForecast(): ReviewForecastData {
  const db = getDb()
  const { accountId, language } = getActiveScope()

  const forecast: Array<{ date: string; label: string; dueCount: number }> = []
  for (let offset = 0; offset < 7; offset++) {
    const d = new Date()
    d.setDate(d.getDate() + offset)
    const dateStr = getLocalDateString(d)

    // Fold any overdue cards into Today (offset === 0)
    const row = offset === 0
      ? (db.prepare(`
          SELECT COUNT(*) as cnt
          FROM progress p
          JOIN words w ON w.id = p.word_id
          WHERE w.account_id = ? AND w.language = ?
            AND p.due_date IS NOT NULL AND p.due_date <= ?
        `).get(accountId, language, dateStr) as { cnt: number })
      : (db.prepare(`
          SELECT COUNT(*) as cnt
          FROM progress p
          JOIN words w ON w.id = p.word_id
          WHERE w.account_id = ? AND w.language = ?
            AND p.due_date = ?
        `).get(accountId, language, dateStr) as { cnt: number })

    const label = offset === 0 ? 'Today' : offset === 1 ? 'Tmrw' : dateStr.slice(5)
    forecast.push({
      date: dateStr,
      label,
      dueCount: row?.cnt || 0
    })
  }

  const healthAgg = db.prepare(`
    SELECT
      AVG(p.ease_factor) as avgEase,
      AVG(p.interval_days) as avgInterval,
      SUM(CASE WHEN p.lapses >= 2 OR p.ease_factor < 2.1 THEN 1 ELSE 0 END) as atRisk
    FROM progress p
    JOIN words w ON w.id = p.word_id
    WHERE w.account_id = ? AND w.language = ? AND p.repetitions > 0
  `).get(accountId, language) as { avgEase: number | null; avgInterval: number | null; atRisk: number | null }

  const avgEaseFactor = Number((healthAgg?.avgEase ?? 2.5).toFixed(2))
  const avgIntervalDays = Math.round(healthAgg?.avgInterval ?? 0)
  const atRiskCount = healthAgg?.atRisk ?? 0

  const intervalBuckets = [
    { label: '0–1d', min: 0, max: 1 },
    { label: '2–3d', min: 2, max: 3 },
    { label: '4–7d', min: 4, max: 7 },
    { label: '8–14d', min: 8, max: 14 },
    { label: '15–21d', min: 15, max: 21 },
    { label: '22d+', min: 22, max: 999999 }
  ]

  const bucketStmt = db.prepare(`
    SELECT
      COUNT(r.id) as totalReviews,
      SUM(CASE WHEN r.quality >= 3 THEN 1 ELSE 0 END) as passedReviews,
      COUNT(DISTINCT p.word_id) as wordCount
    FROM progress p
    JOIN words w ON w.id = p.word_id
    LEFT JOIN review_log r ON r.word_id = p.word_id
    WHERE w.account_id = ? AND w.language = ?
      AND COALESCE(p.interval_days, 0) BETWEEN ? AND ?
  `)

  const retentionCurve = intervalBuckets.map((b) => {
    const agg = bucketStmt.get(accountId, language, b.min, b.max) as {
      totalReviews: number
      passedReviews: number | null
      wordCount: number
    }
    const accuracy =
      agg && agg.totalReviews > 0
        ? Math.round(((agg.passedReviews || 0) / agg.totalReviews) * 100)
        : 0
    return {
      dayLabel: b.label,
      spacedRetention: accuracy,
      unreviewedDecay: agg?.wordCount || 0
    }
  })

  return {
    forecast,
    retentionHealth: {
      avgEaseFactor,
      avgIntervalDays,
      atRiskCount,
      retentionCurve
    }
  }
}

export function getStudyPlans(): StudyPlan[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const rows = db
    .prepare(
      `SELECT id, title, target_date, target_words, COALESCE(book_name, '') as book_name, created_at
       FROM study_plans
       WHERE account_id = ? AND language = ?
       ORDER BY target_date ASC, id DESC`
    )
    .all(accountId, language) as Array<{
      id: number
      title: string
      target_date: string
      target_words: number
      book_name: string
      created_at: string
    }>

  const todayStr = getLocalDateString()
  const todayDate = new Date(`${todayStr}T00:00:00`)
  const dailyGoal = Math.max(1, getAllSettings().dailyNewWordsGoal || 10)

  const globalLearnedRow = db
    .prepare(`
      SELECT COUNT(*) as cnt
      FROM progress p
      JOIN words w ON w.id = p.word_id
      WHERE w.account_id = ? AND w.language = ?
        AND p.status IN ('learning', 'review', 'mastered')
    `)
    .get(accountId, language) as { cnt: number }
  const totalLearnedAll = globalLearnedRow?.cnt || 0

  const scopedLearnedStmt = db.prepare(`
    SELECT COUNT(DISTINCT w.id) as cnt
    FROM words w
    INNER JOIN progress p ON p.word_id = w.id
    LEFT JOIN chapters c ON TRIM(c.name) = TRIM(w.chapter) AND c.account_id = w.account_id AND c.language = w.language
    WHERE w.account_id = ? AND w.language = ?
      AND p.status IN ('learning', 'review', 'mastered')
      AND (
        LOWER(COALESCE(c.book_name, '')) = LOWER(?)
        OR LOWER(COALESCE(w.chapter, '')) LIKE LOWER(?)
        OR LOWER(COALESCE(w.pack, '')) = LOWER(?)
      )
  `)

  return rows.map((row) => {
    const targetDt = new Date(`${row.target_date}T00:00:00`)
    const diffMs = targetDt.getTime() - todayDate.getTime()
    const daysRemaining = Number.isNaN(diffMs) ? 1 : Math.max(0, Math.ceil(diffMs / 86400000))

    let completedWords = totalLearnedAll
    const scope = row.book_name.trim()
    if (scope) {
      const scoped = scopedLearnedStmt.get(accountId, language, scope, `%${scope}%`, scope) as { cnt: number }
      completedWords = scoped?.cnt || 0
    }

    const remainingWords = Math.max(0, row.target_words - completedWords)
    const effectiveDays = Math.max(1, daysRemaining)
    const requiredPerDay = remainingWords === 0 ? 0 : Math.ceil(remainingWords / effectiveDays)

    let paceStatus: StudyPlan['paceStatus'] = 'on-track'
    if (remainingWords === 0) {
      paceStatus = 'completed'
    } else if (requiredPerDay <= Math.max(1, Math.floor(dailyGoal * 0.75))) {
      paceStatus = 'ahead'
    } else if (requiredPerDay > dailyGoal) {
      paceStatus = 'behind'
    }

    return {
      ...row,
      daysRemaining,
      completedWords,
      remainingWords,
      requiredPerDay,
      paceStatus
    }
  })
}

export function createStudyPlan(
  title: string,
  targetDate: string,
  targetWords: number,
  bookName = ''
): StudyPlan {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const cleanTitle = title.trim()
  const safeTargetWords = Math.max(1, Math.round(targetWords))

  const res = db
    .prepare(
      'INSERT INTO study_plans (account_id, language, title, target_date, target_words, book_name) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(accountId, language, cleanTitle, targetDate.trim(), safeTargetWords, bookName.trim())

  const id = Number(res.lastInsertRowid)
  return getStudyPlans().find((p) => p.id === id)!
}

export function deleteStudyPlan(id: number): boolean {
  const db = getDb()
  const res = db.prepare('DELETE FROM study_plans WHERE id = ?').run(id)
  return res.changes > 0
}

export function getCustomMilestones(): CustomMilestone[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const rows = db
    .prepare(
      'SELECT id, title, metric_type, target_value, created_at FROM custom_milestones WHERE account_id = ? AND language = ? ORDER BY id DESC'
    )
    .all(accountId, language) as Array<{
      id: number
      title: string
      metric_type: MilestoneMetricType
      target_value: number
      created_at: string
    }>

  const overview = getOverview()
  const minsRow = db
    .prepare('SELECT COALESCE(SUM(minutes), 0) as totalMins FROM daily_stats WHERE account_id = ? AND language = ?')
    .get(accountId, language) as {
    totalMins: number
  }
  const totalMinutes = minsRow?.totalMins || 0

  return rows.map((row) => {
    const { currentValue, unlocked } = computeCustomMilestoneProgress(
      row.metric_type,
      row.target_value,
      overview,
      totalMinutes
    )

    return {
      ...row,
      currentValue,
      unlocked
    }
  })
}

export function createCustomMilestone(
  title: string,
  metricType: MilestoneMetricType,
  targetValue: number
): CustomMilestone {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const res = db
    .prepare('INSERT INTO custom_milestones (account_id, language, title, metric_type, target_value) VALUES (?, ?, ?, ?, ?)')
    .run(accountId, language, title.trim(), metricType, Math.max(1, Math.round(targetValue)))

  const id = Number(res.lastInsertRowid)
  return getCustomMilestones().find((m) => m.id === id)!
}

export function deleteCustomMilestone(id: number): boolean {
  const db = getDb()
  const res = db.prepare('DELETE FROM custom_milestones WHERE id = ?').run(id)
  return res.changes > 0
}

export function getModeStats(): ModeStat[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const rows = db
    .prepare(`
      SELECT
        COALESCE(NULLIF(TRIM(r.mode), ''), 'flashcard') as mode,
        COUNT(*) as total,
        SUM(CASE WHEN r.quality >= 3 THEN 1 ELSE 0 END) as passed
      FROM review_log r
      JOIN words w ON w.id = r.word_id
      WHERE w.account_id = ? AND w.language = ?
      GROUP BY COALESCE(NULLIF(TRIM(r.mode), ''), 'flashcard')
      ORDER BY total DESC
    `)
    .all(accountId, language) as Array<{ mode: string; total: number; passed: number | null }>

  return rows.map((r) => {
    const passed = r.passed || 0
    return {
      mode: r.mode,
      total: r.total,
      passed,
      accuracyPercent: r.total > 0 ? Math.round((passed / r.total) * 100) : 0
    }
  })
}

export function getDimensionStats(): DimensionStatsBreakdown {
  const db = getDb()
  const { accountId, language } = getActiveScope()

  const queryDimension = (keyExpr: string): DimensionBreakdownItem[] => {
    const rows = db
      .prepare(`
        SELECT
          ${keyExpr} as keyName,
          COUNT(DISTINCT w.id) as total,
          COUNT(DISTINCT CASE WHEN p.status IS NOT NULL AND p.status != 'new' THEN w.id END) as learned,
          COUNT(DISTINCT CASE WHEN p.status = 'mastered' THEN w.id END) as mastered,
          COUNT(r.id) as totalReviews,
          SUM(CASE WHEN r.quality >= 3 THEN 1 ELSE 0 END) as passedReviews
        FROM words w
        LEFT JOIN progress p ON p.word_id = w.id
        LEFT JOIN review_log r ON r.word_id = w.id
        WHERE w.account_id = ? AND w.language = ?
        GROUP BY ${keyExpr}
        ORDER BY total DESC, keyName ASC
      `)
      .all(accountId, language) as Array<{
        keyName: string
        total: number
        learned: number
        mastered: number
        totalReviews: number
        passedReviews: number | null
      }>

    return rows.map((r) => ({
      key: r.keyName,
      total: r.total,
      learned: r.learned || 0,
      mastered: r.mastered || 0,
      accuracyPercent:
        r.totalReviews > 0 ? Math.round(((r.passedReviews || 0) / r.totalReviews) * 100) : 0
    }))
  }

  return {
    byLevel: queryDimension("COALESCE(NULLIF(TRIM(w.level), ''), 'A1')"),
    byPack: queryDimension("COALESCE(NULLIF(TRIM(w.pack), ''), 'General')"),
    byPos: queryDimension("LOWER(COALESCE(NULLIF(TRIM(w.part_of_speech), ''), 'noun'))")
  }
}
