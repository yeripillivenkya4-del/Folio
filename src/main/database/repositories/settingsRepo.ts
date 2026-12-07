import { getDb } from '../connection'
import { DEFAULT_SETTINGS } from '../../../shared/constants'
import { getDefaultSpeechLangForTarget, resolveLanguageOption } from '../../../shared/languages'
import { UserSettings } from '../../../shared/types'
import { getActiveAccountId, switchTargetLanguage } from './accountRepo'

const GLOBAL_META_KEYS = new Set(['activeAccountId', 'onboardingCompleted'])

export function getSetting(key: string): string | null {
  const db = getDb()
  if (GLOBAL_META_KEYS.has(key)) {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined
    return row ? row.value : null
  }
  const accountId = getActiveAccountId()
  const accRow = db
    .prepare('SELECT value FROM account_settings WHERE account_id = ? AND key = ?')
    .get(accountId, key) as { value: string } | undefined
  if (accRow) return accRow.value

  // Fallback to legacy global settings if present
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined
  return row ? row.value : null
}

export function setSetting(key: string, value: string): void {
  const db = getDb()
  if (GLOBAL_META_KEYS.has(key)) {
    db.prepare(`
      INSERT INTO settings (key, value)
      VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(key, value)
    return
  }

  const accountId = getActiveAccountId()
  if (key === 'targetLanguage') {
    switchTargetLanguage(value)
    return
  }

  db.prepare(`
    INSERT INTO account_settings (account_id, key, value)
    VALUES (?, ?, ?)
    ON CONFLICT(account_id, key) DO UPDATE SET value = excluded.value
  `).run(accountId, key, value)

  if (key === 'nativeLanguage') {
    db.prepare('UPDATE accounts SET native_language = ? WHERE id = ?').run(value.trim(), accountId)
  }
}

export function getAllSettings(): UserSettings {
  const db = getDb()
  const accountId = getActiveAccountId()

  const rows = db
    .prepare('SELECT key, value FROM account_settings WHERE account_id = ?')
    .all(accountId) as { key: string; value: string }[]

  const accRow = db
    .prepare('SELECT native_language, target_language FROM accounts WHERE id = ?')
    .get(accountId) as { native_language: string; target_language: string } | undefined

  const globalRows = db
    .prepare(`SELECT key, value FROM settings WHERE key IN ('onboardingCompleted', 'activeAccountId')`)
    .all() as { key: string; value: string }[]

  const map: Record<string, string> = {}
  for (const r of rows) {
    map[r.key] = r.value
  }
  const globalMap: Record<string, string> = {}
  for (const g of globalRows) {
    globalMap[g.key] = g.value
  }

  const targetLanguage = resolveLanguageOption(
    map['targetLanguage'] || accRow?.target_language || DEFAULT_SETTINGS.targetLanguage
  ).code

  const defaultSpeechForLang = getDefaultSpeechLangForTarget(targetLanguage)

  return {
    dailyNewWordsGoal: map['dailyNewWordsGoal']
      ? parseInt(map['dailyNewWordsGoal'], 10)
      : DEFAULT_SETTINGS.dailyNewWordsGoal,
    selectedLevel: map['selectedLevel'] || DEFAULT_SETTINGS.selectedLevel,
    theme: (map['theme'] as UserSettings['theme']) || DEFAULT_SETTINGS.theme,
    nativeLanguage: map['nativeLanguage'] || accRow?.native_language || DEFAULT_SETTINGS.nativeLanguage,
    targetLanguage,
    onboardingCompleted: globalMap['onboardingCompleted'] === 'true',
    reminderTime: map['reminderTime'] || DEFAULT_SETTINGS.reminderTime,
    enableAudioAutoplay:
      map['enableAudioAutoplay'] !== undefined
        ? map['enableAudioAutoplay'] === 'true'
        : DEFAULT_SETTINGS.enableAudioAutoplay,
    autoLaunch:
      map['autoLaunch'] !== undefined
        ? map['autoLaunch'] === 'true'
        : DEFAULT_SETTINGS.autoLaunch,
    speechLang: map['speechLang'] || defaultSpeechForLang,
    speechRate: map['speechRate'] ? parseFloat(map['speechRate']) : DEFAULT_SETTINGS.speechRate,
    speechVoice: map['speechVoice'] || DEFAULT_SETTINGS.speechVoice,
    focusMinutes: map['focusMinutes'] ? parseInt(map['focusMinutes'], 10) : DEFAULT_SETTINGS.focusMinutes,
    breakMinutes: map['breakMinutes'] ? parseInt(map['breakMinutes'], 10) : DEFAULT_SETTINGS.breakMinutes,
    aiBaseUrl: map['aiBaseUrl'] ?? DEFAULT_SETTINGS.aiBaseUrl,
    aiApiKey: map['aiApiKey'] ?? DEFAULT_SETTINGS.aiApiKey,
    aiModel: map['aiModel'] ?? DEFAULT_SETTINGS.aiModel,
    quickCaptureShortcut: map['quickCaptureShortcut'] ?? DEFAULT_SETTINGS.quickCaptureShortcut,
    srsStartingEase: map['srsStartingEase']
      ? parseFloat(map['srsStartingEase'])
      : DEFAULT_SETTINGS.srsStartingEase,
    customStopwords: map['customStopwords'] ?? DEFAULT_SETTINGS.customStopwords
  }
}
