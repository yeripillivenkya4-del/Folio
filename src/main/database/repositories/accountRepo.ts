import { getDb } from '../connection'
import { LanguageTrackSummary, UserAccount } from '../../../shared/types'
import { DEFAULT_SETTINGS } from '../../../shared/constants'
import { getDefaultSpeechLangForTarget, resolveLanguageOption, SUPPORTED_LANGUAGES } from '../../../shared/languages'
import { getLocalDateString } from '../../utils/date'

export interface ActiveScope {
  accountId: number
  language: string
}

function slugifyUsername(raw: string): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return clean || `learner_${Date.now().toString(36)}`
}

function setAccountSettingRow(accountId: number, key: string, value: string): void {
  const db = getDb()
  db.prepare(`
    INSERT INTO account_settings (account_id, key, value)
    VALUES (?, ?, ?)
    ON CONFLICT(account_id, key) DO UPDATE SET value = excluded.value
  `).run(accountId, key, value)
}

export function getActiveAccountId(): number {
  const db = getDb()
  const row = db.prepare(`SELECT value FROM settings WHERE key = 'activeAccountId'`).get() as
    | { value: string }
    | undefined
  const parsed = row ? parseInt(row.value, 10) : NaN
  if (!Number.isNaN(parsed)) {
    const exists = db.prepare('SELECT id FROM accounts WHERE id = ?').get(parsed) as { id: number } | undefined
    if (exists) return exists.id
  }

  const first = db.prepare('SELECT id FROM accounts ORDER BY id ASC LIMIT 1').get() as { id: number } | undefined
  if (first) {
    db.prepare(`
      INSERT INTO settings (key, value) VALUES ('activeAccountId', ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(String(first.id))
    return first.id
  }
  return 1
}

export function getActiveScope(): ActiveScope {
  const db = getDb()
  const accountId = getActiveAccountId()
  const row = db.prepare('SELECT target_language FROM accounts WHERE id = ?').get(accountId) as
    | { target_language: string }
    | undefined
  const lang = resolveLanguageOption(row?.target_language || DEFAULT_SETTINGS.targetLanguage).code
  return { accountId, language: lang }
}

export function listAccounts(): UserAccount[] {
  const db = getDb()
  const rows = db
    .prepare(`
      SELECT
        a.id,
        a.username,
        a.display_name as displayName,
        COALESCE(a.avatar_color, '#18181b') as avatarColor,
        COALESCE(a.native_language, 'English') as nativeLanguage,
        COALESCE(a.target_language, 'en') as targetLanguage,
        a.created_at as createdAt,
        (SELECT COUNT(*) FROM words w WHERE w.account_id = a.id) as wordCount,
        (
          SELECT COUNT(*)
          FROM words w
          INNER JOIN progress p ON p.word_id = w.id
          WHERE w.account_id = a.id AND p.status IN ('learning', 'review', 'mastered')
        ) as learnedCount,
        (SELECT COUNT(DISTINCT language) FROM words w WHERE w.account_id = a.id) as languagesCount
      FROM accounts a
      ORDER BY a.id ASC
    `)
    .all() as UserAccount[]

  return rows
}

export function getActiveAccount(): UserAccount {
  const activeId = getActiveAccountId()
  const all = listAccounts()
  return all.find((a) => a.id === activeId) || all[0]
}

export function createAccount(input: {
  username?: string
  displayName: string
  avatarColor?: string
  nativeLanguage?: string
  targetLanguage?: string
  dailyNewWordsGoal?: number
  selectedLevel?: string
  reuseDefaultIfFresh?: boolean
}): UserAccount {
  const db = getDb()
  const displayName = (input.displayName || '').trim() || 'Learner'
  const nativeLanguage = (input.nativeLanguage || DEFAULT_SETTINGS.nativeLanguage).trim() || 'English'
  const targetMeta = resolveLanguageOption(input.targetLanguage || DEFAULT_SETTINGS.targetLanguage)
  const avatarColor = (input.avatarColor || '#18181b').trim() || '#18181b'

  // If onboarding runs on the untouched default slot #1 (named 'learner' with 0 words), update it cleanly instead of leaving an unused ghost profile
  const accountsCount = (db.prepare('SELECT COUNT(*) as cnt FROM accounts').get() as { cnt: number }).cnt
  const wordsCount = (db.prepare('SELECT COUNT(*) as cnt FROM words WHERE account_id = 1').get() as { cnt: number }).cnt
  const onboardingDone = db.prepare(`SELECT value FROM settings WHERE key = 'onboardingCompleted'`).get() as
    | { value: string }
    | undefined

  let targetAccountId: number

  if (input.reuseDefaultIfFresh && accountsCount === 1 && wordsCount === 0 && onboardingDone?.value === 'false') {
    const baseUser = slugifyUsername(input.username || displayName)
    db.prepare(`
      UPDATE accounts
      SET username = ?, display_name = ?, avatar_color = ?, native_language = ?, target_language = ?
      WHERE id = 1
    `).run(baseUser, displayName, avatarColor, nativeLanguage, targetMeta.code)
    targetAccountId = 1
  } else {
    const baseUser = slugifyUsername(input.username || displayName)
    let candidate = baseUser
    let suffix = 2
    while (db.prepare('SELECT id FROM accounts WHERE LOWER(username) = ?').get(candidate.toLowerCase())) {
      candidate = `${baseUser}_${suffix}`
      suffix++
    }

    const res = db
      .prepare(`
        INSERT INTO accounts (username, display_name, avatar_color, native_language, target_language)
        VALUES (?, ?, ?, ?, ?)
      `)
      .run(candidate, displayName, avatarColor, nativeLanguage, targetMeta.code)

    targetAccountId = Number(res.lastInsertRowid)
  }

  setAccountSettingRow(targetAccountId, 'nativeLanguage', nativeLanguage)
  setAccountSettingRow(targetAccountId, 'targetLanguage', targetMeta.code)
  setAccountSettingRow(targetAccountId, 'speechLang', targetMeta.speechLang)

  if (input.dailyNewWordsGoal && !Number.isNaN(input.dailyNewWordsGoal)) {
    const goal = Math.max(1, Math.min(100, Math.round(input.dailyNewWordsGoal)))
    setAccountSettingRow(targetAccountId, 'dailyNewWordsGoal', String(goal))
  }
  if (input.selectedLevel) {
    setAccountSettingRow(targetAccountId, 'selectedLevel', input.selectedLevel)
  }

  db.prepare(`
    INSERT INTO settings (key, value) VALUES ('activeAccountId', ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(String(targetAccountId))
  db.prepare(`
    INSERT INTO settings (key, value) VALUES ('onboardingCompleted', 'true')
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run()

  return listAccounts().find((a) => a.id === targetAccountId)!
}

export function switchAccount(accountId: number): UserAccount {
  const db = getDb()
  const existing = db.prepare('SELECT id FROM accounts WHERE id = ?').get(accountId) as { id: number } | undefined
  if (!existing) {
    throw new Error(`Account #${accountId} was not found.`)
  }
  db.prepare(`
    INSERT INTO settings (key, value) VALUES ('activeAccountId', ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(String(accountId))
  return getActiveAccount()
}

export function updateAccount(
  accountId: number,
  patch: Partial<{ displayName: string; avatarColor: string; nativeLanguage: string; targetLanguage: string }>
): UserAccount {
  const db = getDb()
  const current = db.prepare('SELECT * FROM accounts WHERE id = ?').get(accountId) as
    | {
        id: number
        username: string
        display_name: string
        avatar_color: string
        native_language: string
        target_language: string
      }
    | undefined
  if (!current) {
    throw new Error(`Account #${accountId} was not found.`)
  }

  const displayName = patch.displayName?.trim() || current.display_name
  const avatarColor = patch.avatarColor?.trim() || current.avatar_color
  const nativeLanguage = patch.nativeLanguage?.trim() || current.native_language
  const nextTargetCode = patch.targetLanguage
    ? resolveLanguageOption(patch.targetLanguage).code
    : current.target_language

  db.prepare(`
    UPDATE accounts
    SET display_name = ?, avatar_color = ?, native_language = ?, target_language = ?
    WHERE id = ?
  `).run(displayName, avatarColor, nativeLanguage, nextTargetCode, accountId)

  if (patch.nativeLanguage) {
    setAccountSettingRow(accountId, 'nativeLanguage', nativeLanguage)
  }
  if (patch.targetLanguage) {
    setAccountSettingRow(accountId, 'targetLanguage', nextTargetCode)
    setAccountSettingRow(accountId, 'speechLang', getDefaultSpeechLangForTarget(nextTargetCode))
  }

  return listAccounts().find((a) => a.id === accountId)!
}

export function deleteAccount(accountId: number): { deleted: boolean; nextActiveAccount: UserAccount } {
  const db = getDb()
  const all = listAccounts()
  if (all.length <= 1) {
    throw new Error('Cannot delete the only remaining user account.')
  }
  if (!all.some((a) => a.id === accountId)) {
    throw new Error(`Account #${accountId} was not found.`)
  }

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM words WHERE account_id = ?').run(accountId)
    db.prepare('DELETE FROM chapters WHERE account_id = ?').run(accountId)
    db.prepare('DELETE FROM collections WHERE account_id = ?').run(accountId)
    db.prepare('DELETE FROM daily_stats WHERE account_id = ?').run(accountId)
    db.prepare('DELETE FROM speed_match_scores WHERE account_id = ?').run(accountId)
    db.prepare('DELETE FROM user_stories WHERE account_id = ?').run(accountId)
    db.prepare('DELETE FROM rss_feeds WHERE account_id = ?').run(accountId)
    db.prepare('DELETE FROM study_plans WHERE account_id = ?').run(accountId)
    db.prepare('DELETE FROM custom_milestones WHERE account_id = ?').run(accountId)
    db.prepare('DELETE FROM tutor_sessions WHERE account_id = ?').run(accountId)
    db.prepare('DELETE FROM account_settings WHERE account_id = ?').run(accountId)
    db.prepare('DELETE FROM accounts WHERE id = ?').run(accountId)
  })
  tx()

  const activeNow = getActiveAccountId()
  if (activeNow === accountId || !listAccounts().some((a) => a.id === activeNow)) {
    const next = listAccounts()[0]
    switchAccount(next.id)
  }

  return { deleted: true, nextActiveAccount: getActiveAccount() }
}

export function switchTargetLanguage(languageInput: string): {
  account: UserAccount
  targetLanguage: string
  languageName: string
  speechLang: string
} {
  const db = getDb()
  const accountId = getActiveAccountId()
  const meta = resolveLanguageOption(languageInput)

  db.prepare(`UPDATE accounts SET target_language = ? WHERE id = ?`).run(meta.code, accountId)
  setAccountSettingRow(accountId, 'targetLanguage', meta.code)
  setAccountSettingRow(accountId, 'speechLang', meta.speechLang)

  // Save track in per-account settings history so empty newly-switched languages still appear in language switcher tracks
  const tracksRow = db
    .prepare(`SELECT value FROM account_settings WHERE account_id = ? AND key = 'knownLanguages'`)
    .get(accountId) as { value: string } | undefined
  const known = new Set(
    (tracksRow?.value || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  )
  known.add(meta.code)
  setAccountSettingRow(accountId, 'knownLanguages', Array.from(known).join(','))

  return {
    account: getActiveAccount(),
    targetLanguage: meta.code,
    languageName: meta.name,
    speechLang: meta.speechLang
  }
}

export function getLanguageTracks(accountId?: number): LanguageTrackSummary[] {
  const db = getDb()
  const accId = accountId || getActiveAccountId()
  const acc = db.prepare('SELECT target_language FROM accounts WHERE id = ?').get(accId) as
    | { target_language: string }
    | undefined
  const activeLang = resolveLanguageOption(acc?.target_language || 'en').code
  const today = getLocalDateString()

  const rows = db
    .prepare(`
      SELECT
        w.language as language,
        COUNT(w.id) as totalWords,
        SUM(CASE WHEN p.status IS NOT NULL AND p.status != 'new' THEN 1 ELSE 0 END) as learnedWords,
        SUM(CASE WHEN p.status = 'mastered' THEN 1 ELSE 0 END) as masteredWords,
        SUM(CASE WHEN p.due_date IS NOT NULL AND p.due_date <= ? THEN 1 ELSE 0 END) as dueWords
      FROM words w
      LEFT JOIN progress p ON p.word_id = w.id
      WHERE w.account_id = ?
      GROUP BY w.language
    `)
    .all(today, accId) as Array<{
      language: string
      totalWords: number
      learnedWords: number | null
      masteredWords: number | null
      dueWords: number | null
    }>

  const byLang = new Map<string, LanguageTrackSummary>()
  for (const r of rows) {
    const meta = resolveLanguageOption(r.language)
    byLang.set(meta.code, {
      language: meta.code,
      languageName: meta.name,
      nativeName: meta.nativeName,
      speechLang: meta.speechLang,
      totalWords: r.totalWords,
      learnedWords: r.learnedWords || 0,
      masteredWords: r.masteredWords || 0,
      dueWords: r.dueWords || 0,
      isActive: meta.code === activeLang
    })
  }

  // Also include languages explicitly switched/added by user even before adding words
  const tracksRow = db
    .prepare(`SELECT value FROM account_settings WHERE account_id = ? AND key = 'knownLanguages'`)
    .get(accId) as { value: string } | undefined
  const extraCodes = [activeLang, ...((tracksRow?.value || '').split(',').map((s) => s.trim()).filter(Boolean))]
  for (const code of extraCodes) {
    const meta = resolveLanguageOption(code)
    if (!byLang.has(meta.code)) {
      byLang.set(meta.code, {
        language: meta.code,
        languageName: meta.name,
        nativeName: meta.nativeName,
        speechLang: meta.speechLang,
        totalWords: 0,
        learnedWords: 0,
        masteredWords: 0,
        dueWords: 0,
        isActive: meta.code === activeLang
      })
    }
  }

  // Sort active first, then by totalWords DESC, then supported order
  const orderMap = new Map(SUPPORTED_LANGUAGES.map((l, idx) => [l.code, idx]))
  return Array.from(byLang.values()).sort((a, b) => {
    if (a.isActive !== b.isActive) return a.isActive ? -1 : 1
    if (b.totalWords !== a.totalWords) return b.totalWords - a.totalWords
    return (orderMap.get(a.language) ?? 999) - (orderMap.get(b.language) ?? 999)
  })
}

export function completeOnboarding(): void {
  const db = getDb()
  db.prepare(`
    INSERT INTO settings (key, value) VALUES ('onboardingCompleted', 'true')
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run()
}
