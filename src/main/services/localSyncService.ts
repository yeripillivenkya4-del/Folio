import http from 'http'
import os from 'os'
import { getDb } from '../database/connection'
import { getActiveScope } from '../database/repositories/accountRepo'
import { SyncSnapshot, SyncMergeResult, LocalSyncServerStatus, Word, DailyStat } from '../../shared/types'

let syncServer: http.Server | null = null
let activePort = 47890
let activePin = ''
let lastSyncAt: string | undefined
let lastPeer: string | undefined
let onSyncCompletedCb: (() => void) | null = null

function getLanUrls(port: number): string[] {
  const urls: string[] = []
  const nets = os.networkInterfaces()
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        urls.push(`http://${net.address}:${port}`)
      }
    }
  }
  return urls
}

export function buildSyncSnapshot(): SyncSnapshot {
  const db = getDb()
  const { accountId, language } = getActiveScope()

  const words = db
    .prepare(`
      SELECT w.*, p.status, p.repetitions, p.ease_factor, p.interval_days, p.due_date, p.lapses, p.first_seen, p.last_reviewed
      FROM words w
      LEFT JOIN progress p ON p.word_id = w.id
      WHERE w.account_id = ? AND w.language = ?
    `)
    .all(accountId, language) as Word[]

  const chapters = db
    .prepare('SELECT name, subtitle, book_name FROM chapters WHERE account_id = ? AND language = ?')
    .all(accountId, language) as Array<{ name: string; subtitle?: string; book_name?: string }>

  const dailyStats = db
    .prepare('SELECT date, new_words, reviews, correct, minutes FROM daily_stats WHERE account_id = ? AND language = ?')
    .all(accountId, language) as DailyStat[]

  const stories = db
    .prepare('SELECT title, theme, level, content, created_at FROM user_stories WHERE account_id = ? AND language = ?')
    .all(accountId, language) as Array<{ title: string; theme: string; level: string; content: string; created_at?: string }>

  const studyPlans = db
    .prepare('SELECT title, target_date, target_words, book_name FROM study_plans WHERE account_id = ? AND language = ?')
    .all(accountId, language) as Array<{ title: string; target_date: string; target_words: number; book_name?: string }>

  const milestones = db
    .prepare('SELECT title, metric_type, target_value FROM custom_milestones WHERE account_id = ? AND language = ?')
    .all(accountId, language) as Array<{ title: string; metric_type: any; target_value: number }>

  return {
    version: 1,
    deviceName: os.hostname() || 'Windows Desktop',
    exportedAt: new Date().toISOString(),
    language,
    words,
    chapters,
    dailyStats,
    stories,
    studyPlans,
    milestones
  }
}

export function mergeSyncSnapshot(incoming: SyncSnapshot): SyncMergeResult {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const targetLang = (incoming.language || language).toLowerCase()

  let addedWords = 0
  let updatedWords = 0
  let mergedChapters = 0
  let mergedStories = 0

  const tx = db.transaction(() => {
    // 1. Merge chapters
    const insertChapter = db.prepare(`
      INSERT OR IGNORE INTO chapters (account_id, language, name, subtitle, book_name, sort_order)
      VALUES (?, ?, ?, ?, ?, 0)
    `)
    for (const ch of incoming.chapters || []) {
      if (!ch?.name?.trim()) continue
      const res = insertChapter.run(accountId, targetLang, ch.name.trim(), ch.subtitle || '', ch.book_name || '')
      mergedChapters += res.changes
    }

    // 2. Merge words + SRS progress (conflict-free: freshest review / richer metadata wins)
    const findWord = db.prepare(`
      SELECT w.*, p.status, p.repetitions, p.ease_factor, p.interval_days, p.due_date, p.lapses, p.first_seen, p.last_reviewed
      FROM words w
      LEFT JOIN progress p ON p.word_id = w.id
      WHERE w.account_id = ? AND w.language = ? AND LOWER(w.word) = LOWER(?)
      LIMIT 1
    `)
    const insertWord = db.prepare(`
      INSERT INTO words (account_id, language, word, phonetic, part_of_speech, meaning, translation, example, level, pack, is_custom, is_favorite, notes, chapter, roots, related_words, mnemonic, morphemes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)
    `)
    const upsertProgress = db.prepare(`
      INSERT INTO progress (word_id, status, repetitions, ease_factor, interval_days, due_date, lapses, first_seen, last_reviewed)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(word_id) DO UPDATE SET
        status = excluded.status,
        repetitions = excluded.repetitions,
        ease_factor = excluded.ease_factor,
        interval_days = excluded.interval_days,
        due_date = excluded.due_date,
        lapses = excluded.lapses,
        first_seen = COALESCE(progress.first_seen, excluded.first_seen),
        last_reviewed = excluded.last_reviewed
    `)

    for (const w of incoming.words || []) {
      const cleanWord = (w?.word || '').trim()
      if (!cleanWord) continue

      if (w.chapter?.trim()) {
        const res = insertChapter.run(accountId, targetLang, w.chapter.trim(), '', '')
        mergedChapters += res.changes
      }

      const existing = findWord.get(accountId, targetLang, cleanWord) as Word | undefined
      if (!existing) {
        const info = insertWord.run(
          accountId,
          targetLang,
          targetLang === 'en' ? cleanWord.toLowerCase() : cleanWord,
          w.phonetic || '',
          w.part_of_speech || 'noun',
          w.meaning || `Word: ${cleanWord}`,
          w.translation || '',
          w.example || '',
          w.level || 'B1',
          w.pack || 'General',
          w.is_favorite ? 1 : 0,
          w.notes || '',
          w.chapter || '',
          w.roots || '',
          w.related_words || '',
          w.mnemonic || '',
          w.morphemes || ''
        )
        const newId = Number(info.lastInsertRowid)
        upsertProgress.run(
          newId,
          w.status || 'new',
          w.repetitions || 0,
          w.ease_factor ?? 2.5,
          w.interval_days || 0,
          w.due_date || null,
          w.lapses || 0,
          w.first_seen || null,
          w.last_reviewed || null
        )
        addedWords++
      } else {
        const pick = (a?: string, b?: string) => (a && a.trim() ? a : b || '')
        const mergedFav = existing.is_favorite || w.is_favorite ? 1 : 0
        db.prepare(`
          UPDATE words SET
            phonetic = ?, part_of_speech = ?, meaning = ?, translation = ?, example = ?,
            level = ?, pack = ?, is_favorite = ?, notes = ?, chapter = ?, roots = ?,
            related_words = ?, mnemonic = ?, morphemes = ?
          WHERE id = ?
        `).run(
          pick(existing.phonetic, w.phonetic),
          pick(existing.part_of_speech, w.part_of_speech),
          pick(existing.meaning, w.meaning),
          pick(existing.translation, w.translation),
          pick(existing.example, w.example),
          pick(existing.level, w.level),
          pick(existing.pack, w.pack),
          mergedFav,
          pick(existing.notes, w.notes),
          pick(existing.chapter, w.chapter),
          pick(existing.roots, w.roots),
          pick(existing.related_words, w.related_words),
          pick(existing.mnemonic, w.mnemonic),
          pick(existing.morphemes, w.morphemes),
          existing.id
        )

        const incTime = w.last_reviewed ? Date.parse(w.last_reviewed) : 0
        const curTime = existing.last_reviewed ? Date.parse(existing.last_reviewed) : 0
        const incomingFresher = incTime > curTime || (incTime === curTime && (w.repetitions || 0) > (existing.repetitions || 0))
        if (incomingFresher) {
          upsertProgress.run(
            existing.id,
            w.status || existing.status || 'new',
            w.repetitions ?? existing.repetitions ?? 0,
            w.ease_factor ?? existing.ease_factor ?? 2.5,
            w.interval_days ?? existing.interval_days ?? 0,
            w.due_date ?? existing.due_date ?? null,
            w.lapses ?? existing.lapses ?? 0,
            w.first_seen ?? existing.first_seen ?? null,
            w.last_reviewed ?? existing.last_reviewed ?? null
          )
        }
        updatedWords++
      }
    }

    // 3. Merge daily stats (keep highest recorded metrics per date)
    const upsertStat = db.prepare(`
      INSERT INTO daily_stats (account_id, language, date, new_words, reviews, correct, minutes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(account_id, language, date) DO UPDATE SET
        new_words = MAX(daily_stats.new_words, excluded.new_words),
        reviews = MAX(daily_stats.reviews, excluded.reviews),
        correct = MAX(daily_stats.correct, excluded.correct),
        minutes = MAX(daily_stats.minutes, excluded.minutes)
    `)
    for (const d of incoming.dailyStats || []) {
      if (!d?.date) continue
      upsertStat.run(accountId, targetLang, d.date, d.new_words || 0, d.reviews || 0, d.correct || 0, d.minutes || 0)
    }

    // 4. Merge stories by title
    const checkStory = db.prepare('SELECT id FROM user_stories WHERE account_id = ? AND language = ? AND title = ? LIMIT 1')
    const insertStory = db.prepare('INSERT INTO user_stories (account_id, language, title, theme, level, content) VALUES (?, ?, ?, ?, ?, ?)')
    for (const s of incoming.stories || []) {
      if (!s?.title || !s?.content) continue
      if (!checkStory.get(accountId, targetLang, s.title)) {
        insertStory.run(accountId, targetLang, s.title, s.theme || 'Synced', s.level || 'B2', s.content)
        mergedStories++
      }
    }

    // 5. Merge study plans & milestones by title
    const checkPlan = db.prepare('SELECT id FROM study_plans WHERE account_id = ? AND language = ? AND title = ? LIMIT 1')
    const insertPlan = db.prepare('INSERT INTO study_plans (account_id, language, title, target_date, target_words, book_name) VALUES (?, ?, ?, ?, ?, ?)')
    for (const p of incoming.studyPlans || []) {
      if (!p?.title) continue
      if (!checkPlan.get(accountId, targetLang, p.title)) {
        insertPlan.run(accountId, targetLang, p.title, p.target_date, p.target_words, p.book_name || '')
      }
    }

    const checkMilestone = db.prepare('SELECT id FROM custom_milestones WHERE account_id = ? AND language = ? AND title = ? LIMIT 1')
    const insertMilestone = db.prepare('INSERT INTO custom_milestones (account_id, language, title, metric_type, target_value) VALUES (?, ?, ?, ?, ?)')
    for (const m of incoming.milestones || []) {
      if (!m?.title) continue
      if (!checkMilestone.get(accountId, targetLang, m.title)) {
        insertMilestone.run(accountId, targetLang, m.title, m.metric_type, m.target_value)
      }
    }
  })

  tx()
  return {
    addedWords,
    updatedWords,
    mergedChapters,
    mergedStories,
    syncedAt: new Date().toISOString()
  }
}

export function getLocalSyncServerStatus(): LocalSyncServerStatus {
  return {
    running: Boolean(syncServer && syncServer.listening),
    port: activePort,
    pin: activePin,
    urls: syncServer && syncServer.listening ? getLanUrls(activePort) : [],
    lastSyncAt,
    lastPeer
  }
}

export async function startLocalSyncServer(
  port = 47890,
  onSyncCompleted?: () => void
): Promise<LocalSyncServerStatus> {
  if (onSyncCompleted) onSyncCompletedCb = onSyncCompleted
  if (syncServer && syncServer.listening) {
    return getLocalSyncServerStatus()
  }

  activePort = port
  activePin = String(Math.floor(100000 + Math.random() * 900000))

  syncServer = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-sync-pin')

    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      res.end()
      return
    }

    if (req.method === 'GET' && req.url === '/ping') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ ok: true, app: 'LexiLearn', device: os.hostname() }))
      return
    }

    if (req.method === 'POST' && req.url === '/sync') {
      const pin = String(req.headers['x-sync-pin'] || '').trim()
      if (pin !== activePin) {
        res.writeHead(401, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Invalid 6-digit Sync PIN' }))
        return
      }

      const chunks: Buffer[] = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', () => {
        try {
          const incoming = JSON.parse(Buffer.concat(chunks).toString('utf8')) as SyncSnapshot
          const mergeStats = mergeSyncSnapshot(incoming)
          const updatedSnapshot = buildSyncSnapshot()

          lastSyncAt = new Date().toISOString()
          lastPeer = incoming.deviceName || 'Android Device'
          if (onSyncCompletedCb) onSyncCompletedCb()

          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ mergeStats, snapshot: updatedSnapshot }))
        } catch (err: any) {
          res.writeHead(400, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: err?.message || 'Invalid sync payload' }))
        }
      })
      return
    }

    res.writeHead(404, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: 'Not found' }))
  })

  await new Promise<void>((resolve, reject) => {
    syncServer!.once('error', reject)
    syncServer!.listen(activePort, '0.0.0.0', () => resolve())
  })

  return getLocalSyncServerStatus()
}

export async function stopLocalSyncServer(): Promise<LocalSyncServerStatus> {
  if (syncServer) {
    await new Promise<void>((resolve) => syncServer!.close(() => resolve()))
    syncServer = null
  }
  return getLocalSyncServerStatus()
}
