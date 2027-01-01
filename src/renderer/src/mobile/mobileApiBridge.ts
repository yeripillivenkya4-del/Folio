import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { estimateCefrLevel } from '../../../shared/cefr'
import {
  Word,
  UserSettings,
  AccountProfile,
  StatsOverview,
  DailyStat,
  Achievement,
  ChapterSummary,
  PackSummary,
  CustomFolder,
  RootEntry,
  QuizQuestion,
  ContextStory,
  SemanticOrbitData,
  ContextEvaluationResult,
  ReaderAnalysisResult,
  MorphemeSegment,
  RootFamilyTreeData,
  MorphemePuzzle,
  AnkiExportResult,
  StudyPlan,
  CustomMilestone,
  MilestoneMetricType,
  TutorSession,
  TutorMessage,
  ReviewForecastData,
  SyncSnapshot,
  SyncMergeResult
} from '../../../shared/types'
import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { estimateCefrLevel } from '../../../shared/cefr'
import { DEFAULT_SETTINGS, CEFR_LEVELS } from '../../../shared/constants'
import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { estimateCefrLevel } from '../../../shared/cefr'
import { resolveLanguageOption } from '../../../shared/languages'
import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { estimateCefrLevel } from '../../../shared/cefr'
import { buildAchievementsFromOverview, computeCustomMilestoneProgress } from '../../../shared/achievements'
import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { estimateCefrLevel } from '../../../shared/cefr'
import { resolveAiProviderConfig } from '../../../shared/aiProvider'

const STORAGE_KEY = 'lexilearn_mobile_db_v1'

interface MobileDbState {
  nextId: number
  activeAccountId: number
  onboardingCompleted: boolean
  accounts: AccountProfile[]
  settingsByAccount: Record<number, UserSettings>
  words: Word[]
  chapters: Array<{ id: number; account_id: number; language: string; name: string; subtitle: string; book_name: string }>
  folders: Array<{ id: number; account_id: number; language: string; name: string; description: string }>
  folderLinks: Array<{ folderId: number; wordId: number }>
  dailyStats: Array<DailyStat & { account_id: number; language: string }>
  reviewLogs: Array<{ id: number; word_id: number; quality: number; mode: string; reviewed_at: string }>
  speedScores: Array<{ id: number; account_id: number; language: string; score: number; pairs_matched: number; time_seconds: number; created_at: string }>
  stories: Array<{ id: number; account_id: number; language: string; title: string; theme: string; level: string; content: string; created_at: string }>
  rssFeeds: Array<{ id: number; account_id: number; language: string; name: string; url: string }>
  studyPlans: Array<StudyPlan & { account_id: number; language: string }>
  milestones: Array<CustomMilestone & { account_id: number; language: string }>
  tutorSessions: TutorSession[]
}

function todayStr(offsetDays = 0): string {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function createInitialState(): MobileDbState {
  return {
    nextId: 2,
    activeAccountId: 1,
    onboardingCompleted: false,
    accounts: [
      {
        id: 1,
        username: 'learner',
        displayName: 'Learner',
        avatarColor: '#18181b',
        nativeLanguage: DEFAULT_SETTINGS.nativeLanguage,
        targetLanguage: DEFAULT_SETTINGS.targetLanguage,
        createdAt: new Date().toISOString()
      }
    ],
    settingsByAccount: {
      1: { ...DEFAULT_SETTINGS }
    },
    words: [],
    chapters: [],
    folders: [],
    folderLinks: [],
    dailyStats: [],
    reviewLogs: [],
    speedScores: [],
    stories: [],
    rssFeeds: [],
    studyPlans: [],
    milestones: [],
    tutorSessions: []
  }
}

function resolveMobilePackForChapter(
  state: MobileDbState,
  accountId: number,
  language: string,
  chapterName: string,
  explicitPack?: string
): string {
  const cleanPack = (explicitPack || '').trim()
  if (cleanPack && cleanPack !== 'Custom' && cleanPack !== 'General') {
    return cleanPack
  }
  const cleanCh = chapterName.trim()
  if (cleanCh) {
    const counts = new Map<string, number>()
    for (const w of state.words) {
      if (
        (w.account_id || 1) === accountId &&
        (w.language || 'en') === language &&
        (w.chapter || '').trim() === cleanCh &&
        w.pack &&
        w.pack !== 'Custom' &&
        w.pack !== 'General'
      ) {
        const p = w.pack.trim()
        counts.set(p, (counts.get(p) || 0) + 1)
      }
    }
    let bestPack = ''
    let bestCount = 0
    for (const [p, c] of counts.entries()) {
      if (c > bestCount) {
        bestPack = p
        bestCount = c
      }
    }
    if (bestPack) return bestPack

    const ch = state.chapters.find(
      (c) => (c.account_id || 1) === accountId && (c.language || 'en') === language && c.name === cleanCh
    )
    const book = (ch?.book_name || '').trim()
    if (book && book !== 'Custom' && book !== 'General') return book
  }
  return cleanPack || 'Custom'
}

function loadState(): MobileDbState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && Array.isArray(parsed.accounts)) {
        // Align any chapter words whose pack defaulted to Custom/General or chapter book_name with their chapter's dominant sibling pack
        if (Array.isArray(parsed.words) && Array.isArray(parsed.chapters)) {
          let changed = false
          for (const w of parsed.words) {
            const chName = (w.chapter || '').trim()
            const pk = (w.pack || '').trim()
            if (!chName) continue
            const accId = w.account_id || 1
            const lang = w.language || 'en'
            const chObj = parsed.chapters.find(
              (c: { account_id?: number; language?: string; name: string; book_name?: string }) =>
                (c.account_id || 1) === accId && (c.language || 'en') === lang && c.name === chName
            )
            const isBookOrDefault = !pk || pk === 'Custom' || pk === 'General' || (chObj?.book_name && pk === chObj.book_name.trim())
            if (isBookOrDefault) {
              const resolved = resolveMobilePackForChapter(parsed, accId, lang, chName, '')
              if (resolved !== pk && resolved !== 'Custom' && resolved !== 'General') {
                w.pack = resolved
                changed = true
              }
            }
          }
          if (changed) saveState(parsed)
        }
        return parsed
      }
    }
  } catch {
    // Ignore storage parse error
  }
  const init = createInitialState()
  saveState(init)
  return init
}

let pendingSaveState: MobileDbState | null = null
let pendingSaveTimer: number | null = null
let flushHookInstalled = false

function flushPendingSave(): void {
  if (pendingSaveTimer !== null) {
    window.clearTimeout(pendingSaveTimer)
    pendingSaveTimer = null
  }
  if (pendingSaveState) {
    const target = pendingSaveState
    pendingSaveState = null
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(target))
    } catch {
      // Ignore quota errors
    }
  }
}

function saveState(state: MobileDbState): void {
  pendingSaveState = state
  if (typeof window === 'undefined') {
    flushPendingSave()
    return
  }
  if (!flushHookInstalled) {
    flushHookInstalled = true
    window.addEventListener('pagehide', flushPendingSave)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushPendingSave()
    })
  }
  if (pendingSaveTimer !== null) return
  pendingSaveTimer = window.setTimeout(flushPendingSave, 60)
}

function getScope(state: MobileDbState) {
  const acc = state.accounts.find((a) => a.id === state.activeAccountId) || state.accounts[0]
  const accountId = acc?.id || 1
  const settings = state.settingsByAccount[accountId] || { ...DEFAULT_SETTINGS }
  const language = (settings.targetLanguage || acc?.targetLanguage || 'en').toLowerCase()
  return { accountId, language, settings, acc }
}

function scopedWords(state: MobileDbState): Word[] {
  const { accountId, language } = getScope(state)
  return state.words.filter((w) => (w.account_id || 1) === accountId && (w.language || 'en') === language)
}

async function callMobileAi(
  settings: UserSettings,
  systemPrompt: string,
  userPrompt: string
): Promise<string | null> {
  const apiKey = (settings.aiApiKey || '').trim()
  const rawBase = (settings.aiBaseUrl || '').trim()
  if (!apiKey && !rawBase) return null

  const cfg = resolveAiProviderConfig(apiKey, rawBase, settings.aiModel)
  const endpoint = cfg.baseUrl.endsWith('/chat/completions') ? cfg.baseUrl : `${cfg.baseUrl}/chat/completions`

  const postChat = async (targetModel: string): Promise<{ ok: boolean; status: number; text: string }> => {
    const isGemma = targetModel.toLowerCase().includes('gemma')
    const messages = isGemma
      ? [{ role: 'user', content: `${systemPrompt}\n\n${userPrompt}` }]
      : [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
    const payload = { model: targetModel, temperature: 0.7, messages }
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`

    if (Capacitor.isNativePlatform()) {
      const res = await CapacitorHttp.post({
        url: endpoint,
        headers,
        data: payload,
        connectTimeout: 12000,
        readTimeout: 12000
      })
      const content =
        typeof res.data === 'string'
          ? res.data
          : String(res.data?.choices?.[0]?.message?.content || '')
      return { ok: res.status >= 200 && res.status < 300, status: res.status, text: content.trim() }
    }

    const res = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(payload) })
    const j = res.ok ? await res.json().catch(() => null) : null
    return {
      ok: res.ok,
      status: res.status,
      text: String(j?.choices?.[0]?.message?.content || '').trim()
    }
  }

  try {
    let result = await postChat(cfg.model)
    if (!result.ok && cfg.isNvidia && (result.status === 404 || result.status === 410)) {
      for (const fallback of ['nvidia/nemotron-3.5-bolt-e4b', 'nvidia/nemotron-3.5-lightning-30b-a3b', 'google/gemma-3-4b-it', 'z-ai/glm-5.3-flash']) {
        if (fallback === cfg.model) continue
        const attempt = await postChat(fallback)
        if (attempt.ok && attempt.text) {
          result = attempt
          break
        }
      }
    }
    return result.ok && result.text ? result.text : null
  } catch {
    return null
  }
}

async function mobileFetchText(url: string): Promise<string> {
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.get({
      url,
      headers: { 'User-Agent': 'LexiLearnMobile/1.0' },
      connectTimeout: 8000,
      readTimeout: 8000
    })
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`HTTP ${res.status}`)
    }
    return typeof res.data === 'string' ? res.data : JSON.stringify(res.data)
  }
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return await res.text()
}

function stripHtml(html: string): string {
  return String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

function parseRootTokens(rootsStr: string): Array<{ bare: string; full: string; meaning: string }> {
  return (rootsStr || '')
    .split(/[;,](?![^(]*\))/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((full) => {
      const m = /^([^(]+)(?:\(([^)]+)\))?/.exec(full)
      const bare = (m ? m[1] : full).trim().toLowerCase()
      const meaning = (m?.[2] || '').trim()
      return { bare, full, meaning }
    })
}

const PREFIX_MAP: Record<string, { meaning: string; origin: string }> = {
  miso: { meaning: 'hate, disgust', origin: 'Greek' },
  mis: { meaning: 'hate, wrong', origin: 'Greek/Old English' },
  philo: { meaning: 'love, affinity', origin: 'Greek' },
  phil: { meaning: 'love', origin: 'Greek' },
  anti: { meaning: 'against', origin: 'Greek' },
  ante: { meaning: 'before', origin: 'Latin' },
  post: { meaning: 'after', origin: 'Latin' },
  pre: { meaning: 'before', origin: 'Latin' },
  pro: { meaning: 'forward, for', origin: 'Latin/Greek' },
  sub: { meaning: 'under', origin: 'Latin' },
  super: { meaning: 'above, beyond', origin: 'Latin' },
  inter: { meaning: 'between', origin: 'Latin' },
  intro: { meaning: 'inward', origin: 'Latin' },
  extro: { meaning: 'outward', origin: 'Latin' },
  trans: { meaning: 'across', origin: 'Latin' },
  syn: { meaning: 'together', origin: 'Greek' },
  sym: { meaning: 'together', origin: 'Greek' },
  con: { meaning: 'together', origin: 'Latin' },
  dis: { meaning: 'apart, not', origin: 'Latin' },
  un: { meaning: 'not', origin: 'Old English' },
  auto: { meaning: 'self', origin: 'Greek' },
  poly: { meaning: 'many', origin: 'Greek' },
  mono: { meaning: 'one', origin: 'Greek' },
  bene: { meaning: 'good', origin: 'Latin' },
  mal: { meaning: 'bad', origin: 'Latin' },
  eu: { meaning: 'good', origin: 'Greek' },
  dys: { meaning: 'bad, difficult', origin: 'Greek' }
}

const SUFFIX_MAP: Record<string, { meaning: string; origin: string }> = {
  ist: { meaning: 'one who practices', origin: 'Greek' },
  ism: { meaning: 'belief or state', origin: 'Greek' },
  ity: { meaning: 'state or quality', origin: 'Latin' },
  tion: { meaning: 'action or state', origin: 'Latin' },
  ous: { meaning: 'full of', origin: 'Latin' },
  ical: { meaning: 'relating to', origin: 'Greek/Latin' },
  ic: { meaning: 'pertaining to', origin: 'Greek/Latin' },
  logy: { meaning: 'study of', origin: 'Greek' },
  able: { meaning: 'capable of', origin: 'Latin' },
  ible: { meaning: 'capable of', origin: 'Latin' },
  ment: { meaning: 'result or action', origin: 'Latin' },
  ness: { meaning: 'state of', origin: 'Old English' }
}

const PREFIX_KEYS = Object.keys(PREFIX_MAP).sort((a, b) => b.length - a.length)
const SUFFIX_KEYS = Object.keys(SUFFIX_MAP).sort((a, b) => b.length - a.length)

function dissectLocal(rawWord: string, storedRoots?: string, meaning?: string): MorphemeSegment[] {
  const word = (rawWord || '').trim().toLowerCase()
  if (!word || word.length < 2) return []
  const segs: MorphemeSegment[] = []
  let rem = word

  for (const p of PREFIX_KEYS) {
    if (rem.startsWith(p) && rem.length - p.length >= 2) {
      segs.push({ type: 'prefix', text: p, ...PREFIX_MAP[p] })
      rem = rem.slice(p.length)
      break
    }
  }

  let suf: MorphemeSegment | null = null
  for (const s of SUFFIX_KEYS) {
    if (rem.endsWith(s) && rem.length - s.length >= 2) {
      suf = { type: 'suffix', text: `-${s}`, ...SUFFIX_MAP[s] }
      rem = rem.slice(0, rem.length - s.length)
      break
    }
  }

  if (rem) {
    const tokens = parseRootTokens(storedRoots || '')
    const matched = tokens.find((t) => rem.includes(t.bare) || t.bare.includes(rem))
    segs.push({
      type: 'root',
      text: rem,
      meaning: matched?.meaning || tokens[0]?.meaning || meaning || 'core root',
      origin: matched || tokens.length > 0 ? 'Greek/Latin' : 'Base Stem'
    })
  }

  if (suf) segs.push(suf)
  return segs
}

const MOBILE_TRANSLATE_CACHE = new Map<string, { value: string; expiresAt: number }>()
const MOBILE_TRANSLATE_INFLIGHT = new Map<string, Promise<string>>()

async function translateLive(text: string, sl: string, tl: string): Promise<string> {
  const clean = text.trim()
  if (!clean || !tl || sl === tl) return ''
  const key = `${sl}:${tl}:${clean.toLowerCase()}`

  const cached = MOBILE_TRANSLATE_CACHE.get(key)
  if (cached && cached.expiresAt > Date.now()) return cached.value
  if (cached) MOBILE_TRANSLATE_CACHE.delete(key)

  const pending = MOBILE_TRANSLATE_INFLIGHT.get(key)
  if (pending) return pending

  const task = (async (): Promise<string> => {
    let result = ''
    try {
      const res = await fetch(
        `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=${encodeURIComponent(sl)}|${encodeURIComponent(tl)}`
      )
      if (res.ok) {
        const data = await res.json()
        const tr = String(data?.responseData?.translatedText || '').trim()
        if (tr && tr.toLowerCase() !== clean.toLowerCase() && !/MYMEMORY WARNING/i.test(tr)) {
          result = tr
        }
      }
    } catch {
      // Fallback below
    }
    if (!result) {
      try {
        const res = await fetch(
          `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(clean)}`
        )
        if (res.ok) {
          const data = await res.json()
          const joined = (Array.isArray(data?.[0]) ? data[0] : []).map((s: any) => String(s?.[0] || '')).join('').trim()
          if (joined && joined.toLowerCase() !== clean.toLowerCase()) {
            result = joined
          }
        }
      } catch {
        // Ignore
      }
    }
    if (result) {
      if (MOBILE_TRANSLATE_CACHE.size >= 300) {
        const oldest = MOBILE_TRANSLATE_CACHE.keys().next().value
        if (oldest !== undefined) MOBILE_TRANSLATE_CACHE.delete(oldest)
      }
      MOBILE_TRANSLATE_CACHE.set(key, { value: result, expiresAt: Date.now() + 30 * 60 * 1000 })
    }
    return result
  })().finally(() => {
    MOBILE_TRANSLATE_INFLIGHT.delete(key)
  })

  MOBILE_TRANSLATE_INFLIGHT.set(key, task)
  return task
}

export function installMobileApiBridge(): void {
  if (typeof window === 'undefined' || window.api) return

  let state = loadState()
  const persist = () => saveState(state)
  const allocId = () => {
    const id = state.nextId++
    return id
  }

  const recordDaily = (field: 'new_words' | 'reviews' | 'correct' | 'minutes', delta = 1) => {
    const { accountId, language } = getScope(state)
    const today = todayStr()
    let row = state.dailyStats.find((d) => d.account_id === accountId && d.language === language && d.date === today)
    if (!row) {
      row = { account_id: accountId, language, date: today, new_words: 0, reviews: 0, correct: 0, minutes: 0 }
      state.dailyStats.push(row)
    }
    row[field] = (row[field] || 0) + delta
  }

  const mobileApi = {
    getTodayWords: async (limit = 10, level?: string, chapter?: string, pack?: string) => {
      let list = scopedWords(state)
      if (level && level !== 'ALL') list = list.filter((w) => w.level === level)
      if (chapter && chapter !== 'ALL') list = list.filter((w) => (w.chapter || '').trim() === chapter.trim())
      if (pack && pack !== 'ALL') list = list.filter((w) => (w.pack || 'General') === pack)
      return list.slice(0, limit)
    },

    getDueReviews: async () => {
      const today = todayStr()
      return scopedWords(state).filter((w) => !w.due_date || w.due_date <= today)
    },

    searchWords: async (q = '', level?: string, status?: string, pack?: string, chapter?: string) => {
      const clean = q.trim().toLowerCase()
      return scopedWords(state).filter((w) => {
        if (level && level !== 'ALL' && w.level !== level) return false
        if (status && status !== 'ALL' && (w.status || 'new') !== status) return false
        if (pack && pack !== 'ALL' && (w.pack || 'General') !== pack) return false
        if (chapter && chapter !== 'ALL' && (w.chapter || '').trim() !== chapter.trim()) return false
        if (clean) {
          const hay = `${w.word} ${w.meaning} ${w.translation || ''} ${w.roots || ''} ${w.chapter || ''}`.toLowerCase()
          if (!hay.includes(clean)) return false
        }
        return true
      })
    },

    addWord: async (wordData: Partial<Word>): Promise<Word> => {
      const { accountId, language } = getScope(state)
      const cleanWord = (wordData.word || '').trim()
      const existing = scopedWords(state).find((w) => w.word.toLowerCase() === cleanWord.toLowerCase())
      if (existing) {
        Object.assign(existing, {
          ...wordData,
          word: existing.word,
          roots: wordData.roots ? wordData.roots : existing.roots,
          chapter: wordData.chapter ? wordData.chapter : existing.chapter
        })
        persist()
        return existing
      }
      if (wordData.chapter?.trim()) {
        const chName = wordData.chapter.trim()
        if (!state.chapters.some((c) => c.account_id === accountId && c.language === language && c.name === chName)) {
          state.chapters.push({ id: allocId(), account_id: accountId, language, name: chName, subtitle: '', book_name: '' })
        }
      }
      const created: Word = {
        id: allocId(),
        account_id: accountId,
        language,
        word: language === 'en' ? cleanWord.toLowerCase() : cleanWord,
        phonetic: wordData.phonetic || '',
        part_of_speech: wordData.part_of_speech || 'noun',
        meaning: wordData.meaning || '',
        translation: wordData.translation || '',
        example: wordData.example || '',
        level: wordData.level?.trim() || estimateCefrLevel(cleanWord),
        pack: resolveMobilePackForChapter(state, accountId, language, wordData.chapter || '', wordData.pack),
        chapter: wordData.chapter || '',
        roots: wordData.roots || '',
        related_words: wordData.related_words || '',
        mnemonic: wordData.mnemonic || '',
        is_custom: 1,
        is_favorite: 0,
        status: 'new',
        repetitions: 0,
        ease_factor: 2.5,
        interval_days: 0,
        due_date: todayStr(),
        lapses: 0,
        created_at: new Date().toISOString()
      }
      state.words.unshift(created)
      recordDaily('new_words', 1)
      persist()
      return created
    },

    updateWord: async (wordData: Partial<Word> & { id: number }) => {
      const target = state.words.find((w) => w.id === wordData.id)
      if (!target) return null
      const nextChapter = wordData.chapter !== undefined ? wordData.chapter : target.chapter
      const nextPack =
        wordData.pack !== undefined || wordData.chapter !== undefined
          ? resolveMobilePackForChapter(
              state,
              target.account_id || 1,
              target.language || 'en',
              nextChapter || '',
              wordData.pack ?? target.pack
            )
          : target.pack
      Object.assign(target, wordData, { pack: nextPack })
      persist()
      return target
    },

    deleteWord: async (id: number) => {
      const before = state.words.length
      state.words = state.words.filter((w) => w.id !== id)
      state.folderLinks = state.folderLinks.filter((l) => l.wordId !== id)
      persist()
      return state.words.length < before
    },

    lookupWord: (() => {
      const mobileLookupCache = new Map<string, { value: any; expiresAt: number }>()
      const mobileInFlightLookups = new Map<string, Promise<any>>()
      const TTL_MS = 15 * 60 * 1000
      const MAX_ENTRIES = 200

      return async (word: string, overrideLang?: string) => {
        const clean = word.trim().toLowerCase()
        if (!clean) return null
        const { language, settings } = getScope(state)
        const sl = resolveLanguageOption(overrideLang || language).code
        const nativeMeta = resolveLanguageOption(settings.nativeLanguage || 'Telugu')
        const tl = nativeMeta.code !== sl ? nativeMeta.code : ''
        const cacheKey = `${sl}:${tl}:${clean}`

        const cached = mobileLookupCache.get(cacheKey)
        if (cached && cached.expiresAt > Date.now()) {
          return cached.value
        }
        if (cached) mobileLookupCache.delete(cacheKey)

        const pending = mobileInFlightLookups.get(cacheKey)
        if (pending) return pending

        const task = (async () => {
          let meaning = ''
          let phonetic = ''
          let part_of_speech = 'noun'
          let example = ''
          let synonyms: string[] = []

      if (sl === 'en') {
        try {
          const r = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`)
          if (r.ok) {
            const d = await r.json()
            const e = d?.[0]
            phonetic = e?.phonetic || e?.phonetics?.find((p: any) => p.text)?.text || ''
            const m = e?.meanings?.[0]
            part_of_speech = m?.partOfSpeech || 'noun'
            meaning = stripHtml(m?.definitions?.[0]?.definition || '')
            for (const meaningGroup of e?.meanings || []) {
              if (example) break
              for (const defItem of meaningGroup?.definitions || []) {
                if (defItem?.example) {
                  example = stripHtml(defItem.example)
                  break
                }
              }
            }
            synonyms = m?.synonyms?.slice(0, 4) || []
          }
        } catch {
          // Fallback to Wiktionary/Datamuse
        }
      }

      if (!meaning || !example) {
        try {
          const r = await fetch(`https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(clean)}`)
          if (r.ok) {
            const d = await r.json()
            const sections = d?.[sl] || d?.en || []
            for (const sec of sections) {
              if (!meaning) {
                part_of_speech = String(sec.partOfSpeech || 'noun').toLowerCase()
                meaning = stripHtml(sec.definitions?.[0]?.definition || '')
              }
              if (!example) {
                for (const defItem of sec?.definitions || []) {
                  const rawEx =
                    (Array.isArray(defItem?.examples) ? defItem.examples[0] : '') ||
                    (Array.isArray(defItem?.parsedExamples) ? defItem.parsedExamples[0]?.example : '')
                  if (rawEx) {
                    example = stripHtml(rawEx)
                    break
                  }
                }
              }
              if (meaning && example) break
            }
          }
        } catch {
          // Ignore
        }
      }

      if (!example && sl === 'en') {
        try {
          const r = await fetch(
            `https://api.tatoeba.org/unstable/sentences?lang=eng&q=${encodeURIComponent(clean)}&sort=relevance`
          )
          if (r.ok) {
            const d = await r.json()
            const texts = (d?.data || [])
              .map((item: any) => String(item?.text || '').trim())
              .filter((t: string) => t.length >= 12 && t.length <= 160)
            if (texts.length > 0) {
              example = texts.find((t: string) => t.length >= 25 && t.length <= 130) || texts[0]
            }
          }
        } catch {
          // Ignore
        }
      }

      if (!example && sl === 'en') {
        try {
          const r = await fetch(
            `https://tatoeba.org/en/api_v0/search?from=eng&query=${encodeURIComponent(clean)}&orphans=no&unapproved=no`
          )
          if (r.ok) {
            const d = await r.json()
            const texts = (d?.results || [])
              .map((item: any) => String(item?.text || '').trim())
              .filter((t: string) => t.length >= 12 && t.length <= 160)
            if (texts.length > 0) {
              example = texts.find((t: string) => t.length >= 25 && t.length <= 130) || texts[0]
            }
          }
        } catch {
          // Ignore
        }
      }

      let freq: number | undefined
      if (sl === 'en') {
        try {
          const r = await fetch(`https://api.datamuse.com/words?sp=${encodeURIComponent(clean)}&md=df,f&max=1`)
          if (r.ok) {
            const d = await r.json()
            const rawDef = d?.[0]?.defs?.[0]
            if (!meaning && rawDef) meaning = rawDef.replace(/^[a-z]+\t/, '').trim()
            const fTag = (d?.[0]?.tags || []).find((t: string) => typeof t === 'string' && t.startsWith('f:'))
            if (fTag) {
              const parsedFreq = parseFloat(fTag.slice(2))
              if (!Number.isNaN(parsedFreq)) freq = parsedFreq
            }
          }
        } catch {
          // Ignore
        }
      }

      const translation = tl ? await translateLive(clean, sl, tl) : ''
      if (!meaning && translation) meaning = `Term corresponding to "${translation}"`
      if (!meaning) return null

          return {
            word: clean,
            phonetic,
            part_of_speech,
            meaning,
            example,
            translation: translation || undefined,
            synonyms: synonyms.join(', ') || undefined,
            level: estimateCefrLevel(clean, freq)
          }
        })()
          .then((result) => {
            if (result) {
              if (mobileLookupCache.size >= MAX_ENTRIES) {
                const oldest = mobileLookupCache.keys().next().value
                if (oldest !== undefined) mobileLookupCache.delete(oldest)
              }
              mobileLookupCache.set(cacheKey, { value: result, expiresAt: Date.now() + TTL_MS })
            }
            return result
          })
          .finally(() => {
            mobileInFlightLookups.delete(cacheKey)
          })

        mobileInFlightLookups.set(cacheKey, task)
        return task
      }
    })(),

    translateWord: async (text: string) => {
      const { language, settings } = getScope(state)
      const tl = resolveLanguageOption(settings.nativeLanguage || 'Telugu').code
      return translateLive(text, language, tl)
    },

    getWordById: async (id: number) => state.words.find((w) => w.id === id),

    toggleFavorite: async (id: number) => {
      const w = state.words.find((x) => x.id === id)
      if (!w) return false
      w.is_favorite = w.is_favorite ? 0 : 1
      persist()
      return Boolean(w.is_favorite)
    },

    saveWordNotes: async (id: number, notes: string) => {
      const w = state.words.find((x) => x.id === id)
      if (!w) return false
      w.notes = notes
      persist()
      return true
    },

    bulkActionWords: async (wordIds: number[], action: { type: string; value?: any }) => {
      let count = 0
      const idSet = new Set(wordIds)
      if (action.type === 'delete') {
        const before = state.words.length
        state.words = state.words.filter((w) => !idSet.has(w.id))
        count = before - state.words.length
      } else {
        for (const w of state.words) {
          if (!idSet.has(w.id)) continue
          if (action.type === 'star') { w.is_favorite = 1; count++ }
          else if (action.type === 'unstar') { w.is_favorite = 0; count++ }
          else if (action.type === 'assign-chapter') { w.chapter = String(action.value || ''); count++ }
          else if (action.type === 'add-folder' && action.value) {
            const fid = Number(action.value)
            if (!state.folderLinks.some((l) => l.folderId === fid && l.wordId === w.id)) {
              state.folderLinks.push({ folderId: fid, wordId: w.id })
            }
            count++
          }
        }
      }
      persist()
      return count
    },

    submitReview: async (id: number, quality: number, mode = 'flashcard') => {
      const w = state.words.find((x) => x.id === id)
      if (!w) return null
      const reps = w.repetitions || 0
      const ease = w.ease_factor || 2.5
      let nextInterval = 1
      let nextReps = reps
      if (quality < 3) {
        nextReps = 0
        nextInterval = 1
        w.lapses = (w.lapses || 0) + 1
      } else {
        nextReps = reps + 1
        if (nextReps === 1) nextInterval = 1
        else if (nextReps === 2) nextInterval = 3
        else nextInterval = Math.max(1, Math.round((w.interval_days || 1) * ease))
      }
      const nextEase = Math.max(1.3, Number((ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))).toFixed(2)))
      w.repetitions = nextReps
      w.interval_days = nextInterval
      w.ease_factor = nextEase
      w.due_date = todayStr(nextInterval)
      w.last_reviewed = new Date().toISOString()
      w.status = nextReps >= 5 && nextInterval >= 21 ? 'mastered' : nextReps >= 2 ? 'review' : 'learning'

      state.reviewLogs.push({ id: allocId(), word_id: id, quality, mode, reviewed_at: new Date().toISOString() })
      recordDaily('reviews', 1)
      if (quality >= 3) recordDaily('correct', 1)
      persist()
      return { ...w }
    },

    getReviewHistory: async (limit = 20) => state.reviewLogs.slice(-limit).reverse(),
    getCustomDrillWords: async (opts?: any) => mobileApi.searchWords('', opts?.level, opts?.status, opts?.pack, opts?.chapter),

    generateQuiz: async (opts: any): Promise<QuizQuestion[]> => {
      const pool = await mobileApi.searchWords('', opts?.level, 'ALL', opts?.pack, opts?.chapter)
      if (pool.length === 0) return []
      return pool.slice(0, opts?.count || 5).map((w, idx) => {
        const distractors = pool.filter((x) => x.id !== w.id).slice(0, 3)
        const options = [{ id: w.id, text: w.meaning }, ...distractors.map((d) => ({ id: d.id, text: d.meaning }))]
          .sort(() => Math.random() - 0.5)
        return {
          id: `q_${w.id}_${idx}`,
          wordId: w.id,
          type: opts.mode === 'mixed' ? 'mcq' : opts.mode,
          prompt: w.word,
          word: w,
          options,
          correctAnswer: w.meaning
        }
      })
    },

    generateStory: async (opts?: any): Promise<ContextStory> => {
      const words = (await mobileApi.searchWords('', opts?.level, 'ALL', 'ALL', opts?.chapter)).slice(0, opts?.count || 6)
      const { settings, language } = getScope(state)
      const wantAi = opts?.mode === 'ai' || (opts?.mode !== 'examples' && Boolean(settings.aiApiKey?.trim()))
      if (wantAi && words.length > 0) {
        const wordList = words.map((w) => `${w.word} (${w.meaning})`).join(', ')
        const aiText = await callMobileAi(
          settings,
          `Write a short engaging ${language} reading passage (2-3 paragraphs) weaving in these vocabulary words naturally: ${wordList}.`,
          opts?.topicHint ? `Topic: ${opts.topicHint}` : 'Write an engaging story using those words.'
        )
        if (aiText) {
          const paragraphs = aiText.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
          return {
            id: `story_${Date.now()}`,
            title: opts?.topicHint || (opts?.chapter && opts.chapter !== 'ALL' ? `${opts.chapter} Story` : 'AI Context Story'),
            theme: opts?.topicHint || 'AI Generated',
            level: opts?.level || 'B1',
            paragraphs: paragraphs.length > 0 ? paragraphs : [aiText],
            targetWords: words,
            isCustom: false,
            sourceType: 'ai'
          }
        }
      }
      return {
        id: `story_${Date.now()}`,
        title: opts?.chapter && opts.chapter !== 'ALL' ? `${opts.chapter} Context` : 'Vocabulary Context Reader',
        theme: 'Your Deck',
        level: opts?.level || 'Mixed',
        paragraphs: words.length > 0 ? words.map((w) => w.example || `${w.word}: ${w.meaning}`) : ['Add words to your library to generate context stories.'],
        targetWords: words,
        isCustom: false,
        sourceType: 'examples'
      }
    },

    fetchOnlineArticle: async (topic = 'learning'): Promise<ContextStory> => {
      const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topic)}`)
      const data = res.ok ? await res.json() : {}
      return {
        id: `wiki_${Date.now()}`,
        title: data?.title || topic,
        theme: 'Wikipedia',
        level: 'B2',
        paragraphs: [data?.extract || `No article found for "${topic}".`],
        targetWords: [],
        isCustom: false,
        sourceType: 'wikipedia'
      }
    },

    fetchArticleFromUrl: async (url: string) => {
      const cleanUrl = url.trim().startsWith('http') ? url.trim() : `https://${url.trim()}`
      const html = await mobileFetchText(cleanUrl)
      const doc = new DOMParser().parseFromString(html, 'text/html')
      const title = doc.querySelector('title')?.textContent?.trim() || cleanUrl
      doc.querySelectorAll('script, style, nav, footer, header, aside, noscript').forEach((el) => el.remove())
      const paragraphs = Array.from(doc.querySelectorAll('p, article p, main p'))
        .map((p) => (p.textContent || '').replace(/\s+/g, ' ').trim())
        .filter((t) => t.length >= 30)
      const content = (paragraphs.length > 0 ? paragraphs.join('\n\n') : stripHtml(doc.body?.innerHTML || '')).slice(0, 12000)
      return {
        title,
        content,
        paragraphs: content.split(/\n{2,}/).filter(Boolean),
        url: cleanUrl,
        sourceType: 'url'
      }
    },
    getRssFeeds: async () => state.rssFeeds.filter((r) => r.account_id === getScope(state).accountId),
    addRssFeed: async (name: string, url: string) => {
      const { accountId, language } = getScope(state)
      const item = { id: allocId(), account_id: accountId, language, name, url }
      state.rssFeeds.push(item)
      persist()
      return item
    },
    deleteRssFeed: async (id: number) => {
      state.rssFeeds = state.rssFeeds.filter((r) => r.id !== id)
      persist()
      return true
    },
    fetchRssFeedItems: async (url: string, feedName = '') => {
      try {
        const xml = await mobileFetchText(url)
        const doc = new DOMParser().parseFromString(xml, 'text/xml')
        const items = Array.from(doc.querySelectorAll('item, entry')).slice(0, 20)
        return items.map((el) => {
          const title = el.querySelector('title')?.textContent?.trim() || 'Untitled'
          const linkEl = el.querySelector('link')
          const link = linkEl?.getAttribute('href') || linkEl?.textContent?.trim() || ''
          const desc = el.querySelector('description, summary, content')?.textContent || ''
          const pubDate = el.querySelector('pubDate, published, updated')?.textContent?.trim() || ''
          return {
            title,
            link,
            summary: stripHtml(desc).slice(0, 260),
            pubDate,
            feedName
          }
        })
      } catch {
        return []
      }
    },

    getWordConstellation: async (word: string) => {
      const clean = word.trim().toLowerCase()
      const res = await fetch(`https://api.datamuse.com/words?rel_syn=${encodeURIComponent(clean)}&max=10`).catch(() => null)
      const rows = res && res.ok ? await res.json() : []
      const libSet = new Set(scopedWords(state).map((w) => w.word.toLowerCase()))
      return {
        centerWord: clean,
        nodes: rows.map((r: any) => ({
          word: r.word,
          relation: 'synonym',
          inLibrary: libSet.has(String(r.word).toLowerCase())
        }))
      }
    },

    getLeechWords: async (minLapses = 2, maxEase = 2.1) =>
      scopedWords(state).filter((w) => (w.lapses || 0) >= minLapses || ((w.repetitions || 0) > 0 && (w.ease_factor ?? 2.5) <= maxEase)),

    rescueWord: async (wordId: number) => {
      const w = state.words.find((x) => x.id === wordId)
      if (!w) return false
      w.lapses = 0
      w.ease_factor = 2.5
      w.due_date = todayStr()
      persist()
      return true
    },

    getUserStories: async () => {
      const { accountId, language } = getScope(state)
      return state.stories
        .filter((s) => s.account_id === accountId && s.language === language)
        .map((s) => ({
          id: s.id,
          title: s.title,
          theme: s.theme,
          level: s.level,
          paragraphs: s.content.split(/\n\s*\n/).filter(Boolean),
          targetWords: [],
          isCustom: true
        }))
    },

    saveUserStory: async (title: any, theme?: string, level?: string, content?: string) => {
      const { accountId, language } = getScope(state)
      const payload = typeof title === 'object' ? title : { title, theme, level, content }
      const text = Array.isArray(payload.paragraphs) ? payload.paragraphs.join('\n\n') : String(payload.content || '')
      const item = {
        id: allocId(),
        account_id: accountId,
        language,
        title: String(payload.title || 'Custom Passage'),
        theme: String(payload.theme || 'Custom'),
        level: String(payload.level || 'B2'),
        content: text,
        created_at: new Date().toISOString()
      }
      state.stories.unshift(item)
      persist()
      return item
    },

    deleteUserStory: async (id: number) => {
      state.stories = state.stories.filter((s) => s.id !== id)
      persist()
      return true
    },

    getSpeedMatchCards: async (count = 6, level?: string, chapter?: string) => mobileApi.getTodayWords(count, level, chapter),
    saveSpeedMatchScore: async (score: number, pairs_matched: number, time_seconds: number) => {
      const { accountId, language } = getScope(state)
      const item = { id: allocId(), account_id: accountId, language, score, pairs_matched, time_seconds, created_at: new Date().toISOString() }
      state.speedScores.push(item)
      persist()
      return item
    },
    getTopSpeedMatchScores: async (limit = 5) =>
      state.speedScores
        .filter((s) => s.account_id === getScope(state).accountId)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit),

    getStats: async (): Promise<StatsOverview> => {
      const words = scopedWords(state)
      const today = todayStr()
      const { accountId, language } = getScope(state)
      const dStats = state.dailyStats.filter((d) => d.account_id === accountId && d.language === language)
      const todayRow = dStats.find((d) => d.date === today)
      const totalReviews = dStats.reduce((s, d) => s + (d.reviews || 0), 0)
      const totalCorrect = dStats.reduce((s, d) => s + (d.correct || 0), 0)
      const mastered = words.filter((w) => w.status === 'mastered').length
      const learned = words.filter((w) => (w.repetitions || 0) > 0).length
      const xp = learned * 15 + totalReviews * 5 + mastered * 30
      const level = Math.max(1, Math.floor(xp / 250) + 1)
      return {
        totalWords: words.length,
        wordsLearned: learned,
        wordsMastered: mastered,
        wordsDueToday: words.filter((w) => !w.due_date || w.due_date <= today).length,
        wordsLearnedToday: todayRow?.new_words || 0,
        streakDays: dStats.filter((d) => d.reviews > 0 || d.new_words > 0).length,
        overallAccuracy: totalReviews > 0 ? Math.round((totalCorrect / totalReviews) * 100) : 100,
        totalReviews,
        xp,
        level,
        levelTitle: level >= 10 ? 'Lexicon Master' : level >= 5 ? 'Wordsmith' : 'Apprentice',
        levelProgress: Math.round(((xp % 250) / 250) * 100),
        favoritesCount: words.filter((w) => w.is_favorite).length
      }
    },

    getStreak: async () => (await mobileApi.getStats()).streakDays,
    getDailyActivity: async (days = 14) => {
      const { accountId, language } = getScope(state)
      return state.dailyStats
        .filter((d) => d.account_id === accountId && d.language === language)
        .slice(-days)
    },
    getStatusDistribution: async () => {
      const words = scopedWords(state)
      const counts: Record<string, number> = { new: 0, learning: 0, review: 0, mastered: 0 }
      for (const w of words) counts[w.status || 'new'] = (counts[w.status || 'new'] || 0) + 1
      return Object.entries(counts).map(([status, count]) => ({ status, count }))
    },
    logStudyMinutes: async (minutes: number) => {
      recordDaily('minutes', minutes)
      persist()
      return true
    },
    getReviewForecast: async (): Promise<ReviewForecastData> => {
      const words = scopedWords(state)
      const days = Array.from({ length: 7 }, (_, i) => {
        const date = todayStr(i)
        return { date, count: words.filter((w) => w.due_date === date).length }
      })
      return { days, dueNow: words.filter((w) => !w.due_date || w.due_date <= todayStr()).length, totalScheduled: words.length }
    },
    getModeStats: async (): Promise<ModeStat[]> => {
      const { accountId, language } = getScope(state)
      const map = new Map<string, { total: number; passed: number }>()
      for (const r of state.reviews) {
        if ((r.account_id || 1) !== accountId || (r.language || 'en') !== language) continue
        const mode = r.mode || 'flashcard'
        const cur = map.get(mode) || { total: 0, passed: 0 }
        cur.total++
        if ((r.quality || 0) >= 3) cur.passed++
        map.set(mode, cur)
      }
      return Array.from(map.entries()).map(([mode, v]) => ({
        mode,
        total: v.total,
        passed: v.passed,
        accuracyPercent: v.total > 0 ? Math.round((v.passed / v.total) * 100) : 0
      }))
    },
    getDimensionStats: async (): Promise<DimensionStatsBreakdown> => {
      const words = scopedWords(state)
      const { accountId, language } = getScope(state)
      const wordRevMap = new Map<number, { total: number; passed: number }>()
      for (const r of state.reviews) {
        if ((r.account_id || 1) !== accountId || (r.language || 'en') !== language) continue
        const cur = wordRevMap.get(r.word_id) || { total: 0, passed: 0 }
        cur.total++
        if ((r.quality || 0) >= 3) cur.passed++
        wordRevMap.set(r.word_id, cur)
      }

      const buildGroup = (getKey: (w: Word) => string) => {
        const m = new Map<string, { total: number; learned: number; mastered: number; revTotal: number; revPassed: number }>()
        for (const w of words) {
          const key = getKey(w)
          if (!key) continue
          const cur = m.get(key) || { total: 0, learned: 0, mastered: 0, revTotal: 0, revPassed: 0 }
          cur.total++
          if (w.status && w.status !== 'new') cur.learned++
          if (w.status === 'mastered') cur.mastered++
          const wr = wordRevMap.get(w.id)
          if (wr) {
            cur.revTotal += wr.total
            cur.revPassed += wr.passed
          }
          m.set(key, cur)
        }
        return Array.from(m.entries()).map(([key, v]) => ({
          key,
          total: v.total,
          learned: v.learned,
          mastered: v.mastered,
          accuracyPercent: v.revTotal > 0 ? Math.round((v.revPassed / v.revTotal) * 100) : 0
        }))
      }

      return {
        byLevel: buildGroup((w) => w.level || 'B1'),
        byChapter: buildGroup((w) => (w.chapter || '').trim()),
        byPack: buildGroup((w) => w.pack || 'General')
      }
    },
    getAchievements: async (): Promise<Achievement[]> => {
      const s = await mobileApi.getStats()
      return buildAchievementsFromOverview(s)
    },

    getPacksSummary: async (): Promise<PackSummary[]> => {
      const words = scopedWords(state)
      const map = new Map<string, PackSummary>()
      for (const w of words) {
        const pack = w.pack || 'General'
        const cur = map.get(pack) || { pack, totalWords: 0, learnedWords: 0, masteredWords: 0 }
        cur.totalWords++
        if ((w.repetitions || 0) > 0) cur.learnedWords++
        if (w.status === 'mastered') cur.masteredWords++
        map.set(pack, cur)
      }
      return Array.from(map.values())
    },

    getWordsByPack: async (pack: string) => scopedWords(state).filter((w) => (w.pack || 'General') === pack),

    generateLiveTopicPack: async (opts: { topic: string; packName?: string; level?: string; chapter?: string; count?: number }) => {
      const res = await fetch(`https://api.datamuse.com/words?ml=${encodeURIComponent(opts.topic)}&max=${opts.count || 10}`).catch(() => null)
      const rows = res && res.ok ? await res.json() : []
      const addedWords: Word[] = []
      for (const r of rows.slice(0, opts.count || 8)) {
        const info = await mobileApi.lookupWord(r.word)
        if (info) {
          const added = await mobileApi.addWord({
            ...info,
            pack: opts.packName || opts.topic,
            chapter: opts.chapter || '',
            level: opts.level || 'B2'
          })
          addedWords.push(added)
        }
      }
      return { pack: opts.packName || opts.topic, topic: opts.topic, language: getScope(state).language, addedWords, skippedCount: 0 }
    },

    getFolders: async (): Promise<CustomFolder[]> => {
      const { accountId, language } = getScope(state)
      return state.folders
        .filter((f) => f.account_id === accountId && f.language === language)
        .map((f) => ({
          id: f.id,
          name: f.name,
          description: f.description,
          wordCount: state.folderLinks.filter((l) => l.folderId === f.id).length
        }))
    },
    createFolder: async (name: string, description = '') => {
      const { accountId, language } = getScope(state)
      const f = { id: allocId(), account_id: accountId, language, name, description }
      state.folders.push(f)
      persist()
      return f
    },
    renameFolder: async (id: number, name: string, description = '') => {
      const f = state.folders.find((x) => x.id === id)
      if (!f) return false
      f.name = name
      f.description = description
      persist()
      return true
    },
    deleteFolder: async (id: number) => {
      state.folders = state.folders.filter((x) => x.id !== id)
      state.folderLinks = state.folderLinks.filter((l) => l.folderId !== id)
      persist()
      return true
    },
    addWordToFolder: async (folderId: number, wordId: number) => {
      if (!state.folderLinks.some((l) => l.folderId === folderId && l.wordId === wordId)) {
        state.folderLinks.push({ folderId, wordId })
        persist()
      }
      return true
    },
    removeWordFromFolder: async (folderId: number, wordId: number) => {
      state.folderLinks = state.folderLinks.filter((l) => !(l.folderId === folderId && l.wordId === wordId))
      persist()
      return true
    },
    getFolderWords: async (folderId: number) => {
      const ids = new Set(state.folderLinks.filter((l) => l.folderId === folderId).map((l) => l.wordId))
      return scopedWords(state).filter((w) => ids.has(w.id))
    },
    getWordFolders: async (wordId: number) => state.folderLinks.filter((l) => l.wordId === wordId).map((l) => l.folderId),

    getChapters: async (): Promise<ChapterSummary[]> => {
      const { accountId, language } = getScope(state)
      const words = scopedWords(state)
      const map = new Map<string, ChapterSummary>()
      for (const c of state.chapters.filter((x) => x.account_id === accountId && x.language === language)) {
        map.set(c.name, { id: c.id, name: c.name, subtitle: c.subtitle, book_name: c.book_name, totalWords: 0, learnedWords: 0, masteredWords: 0 })
      }
      for (const w of words) {
        const ch = (w.chapter || '').trim()
        if (!ch) continue
        const cur = map.get(ch) || { id: allocId(), name: ch, subtitle: '', book_name: '', totalWords: 0, learnedWords: 0, masteredWords: 0 }
        cur.totalWords++
        if ((w.repetitions || 0) > 0) cur.learnedWords++
        if (w.status === 'mastered') cur.masteredWords++
        map.set(ch, cur)
      }
      return Array.from(map.values())
    },

    createChapter: async (name: string, subtitle = '', book_name = '') => {
      const { accountId, language } = getScope(state)
      const ch = { id: allocId(), account_id: accountId, language, name: name.trim(), subtitle, book_name }
      state.chapters.push(ch)
      persist()
      return ch
    },
    updateChapter: async (id: number, name: string, subtitle = '', book_name = '') => {
      const ch = state.chapters.find((c) => c.id === id)
      if (!ch) return false
      const oldName = ch.name
      ch.name = name.trim()
      ch.subtitle = subtitle
      ch.book_name = book_name
      for (const w of state.words) {
        if (w.chapter === oldName) w.chapter = ch.name
      }
      persist()
      return true
    },
    deleteChapter: async (id: number) => {
      const ch = state.chapters.find((c) => c.id === id)
      state.chapters = state.chapters.filter((c) => c.id !== id)
      if (ch) {
        for (const w of state.words) {
          if (w.chapter === ch.name) w.chapter = ''
        }
      }
      persist()
      return true
    },
    getWordsByChapter: async (chapterName: string) =>
      scopedWords(state).filter((w) => (w.chapter || '').trim() === chapterName.trim()),

    bulkAddWordsToChapter: async (chapterName: string, rawText: string, options?: { defaultLevel?: string; defaultPos?: string }) => {
      const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
      let added = 0
      for (const line of lines) {
        const parts = line.split(/[|\t]/).map((p) => p.trim())
        const word = parts[0]
        if (!word) continue
        await mobileApi.addWord({
          word,
          roots: parts[1] || '',
          meaning: parts[2] || `Term: ${word}`,
          example: parts[3] || '',
          level: parts[5] || options?.defaultLevel || 'B2',
          part_of_speech: parts[6] || options?.defaultPos || 'noun',
          chapter: chapterName
        })
        added++
      }
      return { added, updated: 0 }
    },

    getEtymologyRoots: async (chapterFilter?: string): Promise<RootEntry[]> => {
      const { accountId, language } = getScope(state)
      let words = scopedWords(state).filter((w) => w.roots && w.roots.trim())
      if (chapterFilter && chapterFilter !== 'ALL') {
        words = words.filter((w) => (w.chapter || '').trim() === chapterFilter.trim())
      }
      const map = new Map<string, RootEntry>()
      for (const w of words) {
        for (const tok of parseRootTokens(w.roots || '')) {
          if (!tok.bare || /^[:=\d\W]+$/.test(tok.bare)) continue
          const cur = map.get(tok.bare) || { root: tok.bare, meaning: tok.meaning, words: [] }
          if (!cur.meaning && tok.meaning) cur.meaning = tok.meaning
          cur.words.push(w)
          map.set(tok.bare, cur)
        }
      }
      try {
        const standalone = JSON.parse(localStorage.getItem('lexilearn_standalone_roots_v1') || '[]') as Array<{
          accountId: number
          language: string
          rootName: string
          rootMeaning: string
          chapter: string
        }>
        for (const sr of standalone) {
          if (sr.accountId !== accountId || sr.language !== language) continue
          if (chapterFilter && chapterFilter !== 'ALL' && (sr.chapter || '').trim() !== chapterFilter.trim()) continue
          const key = sr.rootName.trim().toLowerCase()
          if (!key) continue
          if (!map.has(key)) {
            map.set(key, { root: sr.rootName.trim(), meaning: (sr.rootMeaning || '').trim(), words: [] })
          }
        }
      } catch {
        // Ignore
      }
      return Array.from(map.values())
    },

    addRootToChapter: async (input: { chapterName: string; rootName: string; rootMeaning: string; words?: string[] }) => {
      const { accountId, language } = getScope(state)
      const cleanRoot = input.rootName.trim()
      const cleanMeaning = input.rootMeaning.trim()
      const cleanCh = (input.chapterName || '').trim() || 'Vocabulary Roots'
      try {
        const key = 'lexilearn_standalone_roots_v1'
        const all = JSON.parse(localStorage.getItem(key) || '[]') as any[]
        const idx = all.findIndex(
          (r) => r.accountId === accountId && r.language === language && r.rootName.toLowerCase() === cleanRoot.toLowerCase() && r.chapter === cleanCh
        )
        const rec = { accountId, language, rootName: cleanRoot, rootMeaning: cleanMeaning, chapter: cleanCh }
        if (idx >= 0) all[idx] = rec
        else all.push(rec)
        localStorage.setItem(key, JSON.stringify(all))
      } catch {
        // Ignore
      }
      const token = `${cleanRoot}${cleanMeaning ? ` (${cleanMeaning})` : ''}`
      let added = 0
      let updated = 0
      for (const wStr of input.words || []) {
        const clean = wStr.trim()
        if (!clean) continue
        const existing = scopedWords(state).find((w) => w.word.toLowerCase() === clean.toLowerCase())
        if (existing) {
          if (!(existing.roots || '').toLowerCase().includes(input.rootName.trim().toLowerCase())) {
            existing.roots = existing.roots ? `${existing.roots}; ${token}` : token
          }
          if (!existing.chapter && input.chapterName) existing.chapter = input.chapterName
          updated++
        } else {
          await mobileApi.addWord({
            word: clean,
            meaning: `Word derived from root ${input.rootName}${input.rootMeaning ? ` (${input.rootMeaning})` : ''}`,
            chapter: input.chapterName,
            roots: token,
            pack: 'Roots',
            level: 'B2'
          })
          added++
        }
      }
      persist()
      return { added, updated }
    },

    autoDetectRoots: async () => ({ scanned: 0, enriched: 0, detectedRoots: [] }),
    decomposeWordRoots: async (word: string) => ({ rootsString: '', components: dissectLocal(word).map((s) => ({ root: s.text, meaning: s.meaning })) }),

    deleteRoot: async (rootName: string, mode: 'unlink' | 'delete_words' = 'unlink', chapterFilter?: string) => {
      const { accountId, language } = getScope(state)
      const targetBare = rootName.replace(/\([^)]*\)/g, '').trim().toLowerCase()
      try {
        const key = 'lexilearn_standalone_roots_v1'
        const all = JSON.parse(localStorage.getItem(key) || '[]') as any[]
        const next = all.filter((r) => {
          if (r.accountId !== accountId || r.language !== language) return true
          if (r.rootName.trim().toLowerCase() !== targetBare) return true
          if (chapterFilter && chapterFilter !== 'ALL' && (r.chapter || '').trim() !== chapterFilter.trim()) return true
          return false
        })
        localStorage.setItem(key, JSON.stringify(next))
      } catch {
        // Ignore
      }
      let affectedWords = 0
      let deletedWords = 0
      const matching = scopedWords(state).filter((w) => {
        if (chapterFilter && chapterFilter !== 'ALL' && (w.chapter || '').trim() !== chapterFilter.trim()) return false
        return parseRootTokens(w.roots || '').some((t) => t.bare === targetBare)
      })
      if (mode === 'delete_words') {
        const delIds = new Set(matching.map((m) => m.id))
        state.words = state.words.filter((w) => !delIds.has(w.id))
        deletedWords = delIds.size
        affectedWords = deletedWords
      } else {
        for (const w of matching) {
          w.roots = parseRootTokens(w.roots || '').filter((t) => t.bare !== targetBare).map((t) => t.full).join('; ')
          affectedWords++
        }
      }
      persist()
      return { affectedWords, deletedWords }
    },

    unlinkWordFromRoot: async (wordId: number, rootName: string) => {
      const targetBare = rootName.replace(/\([^)]*\)/g, '').trim().toLowerCase()
      const w = state.words.find((x) => x.id === wordId)
      if (!w) return false
      w.roots = parseRootTokens(w.roots || '').filter((t) => t.bare !== targetBare).map((t) => t.full).join('; ')
      persist()
      return true
    },

    getSetting: async (k: string) =>
      k === 'onboardingCompleted' ? state.onboardingCompleted : (getScope(state).settings as any)[k],
    getAllSettings: async () => ({
      ...getScope(state).settings,
      onboardingCompleted: state.onboardingCompleted
    }),
    setSetting: async (k: string, v: string) => {
      const { accountId } = getScope(state)
      const cur = state.settingsByAccount[accountId] || { ...DEFAULT_SETTINGS }
      ;(cur as any)[k] = v === 'true' ? true : v === 'false' ? false : /^\d+$/.test(v) ? Number(v) : v
      state.settingsByAccount[accountId] = cur
      persist()
      return true
    },
    testConnectivity: async () => [
      { service: 'Free Dictionary API', ok: navigator.onLine, latencyMs: 120, detail: navigator.onLine ? 'Online' : 'Offline' }
    ],

    listAccounts: async () => state.accounts,
    getActiveAccount: async () => getScope(state).acc,
    createAccount: async (input: any) => {
      const canReuseDefault =
        Boolean(input?.reuseDefaultIfFresh) &&
        state.accounts.length === 1 &&
        state.words.length === 0

      if (canReuseDefault) {
        const acc = state.accounts[0]
        acc.username = input.username || acc.username || 'learner'
        acc.displayName = input.displayName || 'Learner'
        acc.avatarColor = input.avatarColor || acc.avatarColor || '#18181b'
        acc.nativeLanguage = input.nativeLanguage || 'English'
        acc.targetLanguage = input.targetLanguage || 'en'
        state.settingsByAccount[acc.id] = {
          ...(state.settingsByAccount[acc.id] || DEFAULT_SETTINGS),
          nativeLanguage: acc.nativeLanguage,
          targetLanguage: acc.targetLanguage,
          dailyNewWordsGoal: input.dailyNewWordsGoal || 10,
          selectedLevel: input.selectedLevel || 'ALL',
          onboardingCompleted: true
        }
        state.activeAccountId = acc.id
        state.onboardingCompleted = true
        persist()
        return acc
      }

      const id = allocId()
      const acc: AccountProfile = {
        id,
        username: input.username || `user_${id}`,
        displayName: input.displayName || 'Learner',
        avatarColor: input.avatarColor || '#18181b',
        nativeLanguage: input.nativeLanguage || 'English',
        targetLanguage: input.targetLanguage || 'en',
        createdAt: new Date().toISOString()
      }
      state.accounts.push(acc)
      state.settingsByAccount[id] = {
        ...DEFAULT_SETTINGS,
        nativeLanguage: acc.nativeLanguage,
        targetLanguage: acc.targetLanguage,
        dailyNewWordsGoal: input.dailyNewWordsGoal || 10,
        selectedLevel: input.selectedLevel || 'ALL',
        onboardingCompleted: true
      }
      state.activeAccountId = id
      state.onboardingCompleted = true
      persist()
      return acc
    },
    updateAccount: async (accountId: number, patch: any) => {
      const acc = state.accounts.find((a) => a.id === accountId)
      if (!acc) return null
      Object.assign(acc, patch)
      persist()
      return acc
    },
    switchAccount: async (accountId: number) => {
      state.activeAccountId = accountId
      persist()
      return getScope(state).acc
    },
    deleteAccount: async (accountId: number) => {
      if (state.accounts.length <= 1) return false
      state.accounts = state.accounts.filter((a) => a.id !== accountId)
      if (state.activeAccountId === accountId) state.activeAccountId = state.accounts[0].id
      persist()
      return true
    },
    completeOnboarding: async () => {
      state.onboardingCompleted = true
      const { accountId } = getScope(state)
      if (state.settingsByAccount[accountId]) {
        state.settingsByAccount[accountId].onboardingCompleted = true
      }
      persist()
      return true
    },
    switchTargetLanguage: async (lang: string) => {
      const { accountId, acc } = getScope(state)
      const code = resolveLanguageOption(lang).code
      if (acc) acc.targetLanguage = code
      state.settingsByAccount[accountId] = { ...(state.settingsByAccount[accountId] || DEFAULT_SETTINGS), targetLanguage: code }
      persist()
      return true
    },
    getLanguageTracks: async () => {
      const words = state.words.filter((w) => (w.account_id || 1) === getScope(state).accountId)
      const counts = new Map<string, number>()
      for (const w of words) counts.set(w.language || 'en', (counts.get(w.language || 'en') || 0) + 1)
      return Array.from(counts.entries()).map(([language, wordCount]) => ({ language, wordCount }))
    },

    exportData: async () => JSON.stringify({ version: 2, exportedAt: new Date().toISOString(), words: scopedWords(state) }, null, 2),
    importData: async (jsonStr: string) => {
      const parsed = JSON.parse(jsonStr)
      const list = Array.isArray(parsed?.words) ? parsed.words : []
      for (const w of list) await mobileApi.addWord(w)
      return { success: true, message: `Imported ${list.length} words.`, wordsCount: list.length }
    },
    importCsv: async (csvStr: string) => {
      const lines = csvStr.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
      let count = 0
      for (let i = 0; i < lines.length; i++) {
        const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim())
        if (i === 0 && /^(word|term)$/i.test(cols[0])) continue
        if (!cols[0] || !cols[1]) continue
        await mobileApi.addWord({ word: cols[0], meaning: cols[1], example: cols[2] || '', level: cols[3] || 'B1', translation: cols[4] || '' })
        count++
      }
      return { success: true, message: `Imported ${count} CSV words.`, wordsCount: count }
    },
    importTsv: async (tsvStr: string, options?: any) => {
      const lines = tsvStr.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
      let count = 0
      for (let i = 0; i < lines.length; i++) {
        const cols = lines[i].split('\t').map((c) => stripHtml(c).trim())
        if (i === 0 && /^(word|front|term)$/i.test(cols[0])) continue
        if (!cols[0] || !cols[1]) continue
        await mobileApi.addWord({
          word: cols[0],
          meaning: cols[1],
          example: cols[2] || '',
          level: cols[3] || options?.defaultLevel || 'B1',
          translation: cols[4] || '',
          chapter: options?.chapter || '',
          pack: options?.pack || 'General'
        })
        count++
      }
      return { success: true, message: `Imported ${count} flashcards.`, count }
    },
    clearAllData: async () => {
      state.words = []
      state.chapters = []
      state.folders = []
      state.folderLinks = []
      state.dailyStats = []
      state.reviewLogs = []
      state.speedScores = []
      state.stories = []
      state.rssFeeds = []
      state.studyPlans = []
      state.milestones = []
      state.tutorSessions = []
      persist()
      return { success: true, message: 'All mobile data cleared cleanly.' }
    },
    uninstallAppCompletely: async () => {
      localStorage.removeItem(STORAGE_KEY)
      return { success: true, devMode: false }
    },

    // Local Wi-Fi / Offline Sync (No Cloud)
    startLocalSyncServer: async () => ({ running: false, port: 47890, pin: '', urls: [] }),
    stopLocalSyncServer: async () => ({ running: false, port: 47890, pin: '', urls: [] }),
    getLocalSyncServerStatus: async () => ({ running: false, port: 47890, pin: '', urls: [] }),
    exportSyncSnapshot: async (): Promise<SyncSnapshot> => {
      const { accountId, language } = getScope(state)
      return {
        version: 1,
        deviceName: 'Android Mobile',
        exportedAt: new Date().toISOString(),
        language,
        words: scopedWords(state),
        chapters: state.chapters
          .filter((c) => c.account_id === accountId && c.language === language)
          .map((c) => ({ name: c.name, subtitle: c.subtitle, book_name: c.book_name })),
        dailyStats: state.dailyStats
          .filter((d) => d.account_id === accountId && d.language === language)
          .map((d) => ({ date: d.date, new_words: d.new_words, reviews: d.reviews, correct: d.correct, minutes: d.minutes })),
        stories: state.stories
          .filter((s) => s.account_id === accountId && s.language === language)
          .map((s) => ({ title: s.title, theme: s.theme, level: s.level, content: s.content, created_at: s.created_at })),
        studyPlans: state.studyPlans
          .filter((p) => p.account_id === accountId && p.language === language)
          .map((p) => ({ title: p.title, target_date: p.target_date, target_words: p.target_words, book_name: p.book_name })),
        milestones: state.milestones
          .filter((m) => m.account_id === accountId && m.language === language)
          .map((m) => ({ title: m.title, metric_type: m.metric_type, target_value: m.target_value }))
      }
    },
    mergeSyncSnapshot: async (incoming: SyncSnapshot): Promise<SyncMergeResult> => {
      const { accountId, language } = getScope(state)
      const targetLang = (incoming.language || language).toLowerCase()
      let addedWords = 0
      let updatedWords = 0
      let mergedChapters = 0
      let mergedStories = 0

      for (const ch of incoming.chapters || []) {
        if (!ch?.name?.trim()) continue
        const exists = state.chapters.some((c) => c.account_id === accountId && c.language === targetLang && c.name === ch.name.trim())
        if (!exists) {
          state.chapters.push({ id: allocId(), account_id: accountId, language: targetLang, name: ch.name.trim(), subtitle: ch.subtitle || '', book_name: ch.book_name || '' })
          mergedChapters++
        }
      }

      for (const w of incoming.words || []) {
        const cleanWord = (w?.word || '').trim()
        if (!cleanWord) continue
        const existing = state.words.find(
          (x) => (x.account_id || 1) === accountId && (x.language || 'en') === targetLang && x.word.toLowerCase() === cleanWord.toLowerCase()
        )
        if (!existing) {
          state.words.unshift({
            ...w,
            id: allocId(),
            account_id: accountId,
            language: targetLang,
            word: targetLang === 'en' ? cleanWord.toLowerCase() : cleanWord
          })
          addedWords++
        } else {
          const pick = (a?: string, b?: string) => (a && a.trim() ? a : b || '')
          existing.phonetic = pick(existing.phonetic, w.phonetic)
          existing.part_of_speech = pick(existing.part_of_speech, w.part_of_speech)
          existing.meaning = pick(existing.meaning, w.meaning)
          existing.translation = pick(existing.translation, w.translation)
          existing.example = pick(existing.example, w.example)
          existing.chapter = pick(existing.chapter, w.chapter)
          existing.roots = pick(existing.roots, w.roots)
          existing.mnemonic = pick(existing.mnemonic, w.mnemonic)
          existing.notes = pick(existing.notes, w.notes)
          existing.is_favorite = existing.is_favorite || w.is_favorite ? 1 : 0

          const incTime = w.last_reviewed ? Date.parse(w.last_reviewed) : 0
          const curTime = existing.last_reviewed ? Date.parse(existing.last_reviewed) : 0
          if (incTime > curTime || (incTime === curTime && (w.repetitions || 0) > (existing.repetitions || 0))) {
            existing.status = w.status || existing.status
            existing.repetitions = w.repetitions ?? existing.repetitions
            existing.ease_factor = w.ease_factor ?? existing.ease_factor
            existing.interval_days = w.interval_days ?? existing.interval_days
            existing.due_date = w.due_date ?? existing.due_date
            existing.lapses = w.lapses ?? existing.lapses
            existing.last_reviewed = w.last_reviewed ?? existing.last_reviewed
          }
          updatedWords++
        }
      }

      for (const d of incoming.dailyStats || []) {
        if (!d?.date) continue
        const cur = state.dailyStats.find((x) => x.account_id === accountId && x.language === targetLang && x.date === d.date)
        if (!cur) {
          state.dailyStats.push({ account_id: accountId, language: targetLang, ...d })
        } else {
          cur.new_words = Math.max(cur.new_words || 0, d.new_words || 0)
          cur.reviews = Math.max(cur.reviews || 0, d.reviews || 0)
          cur.correct = Math.max(cur.correct || 0, d.correct || 0)
          cur.minutes = Math.max(cur.minutes || 0, d.minutes || 0)
        }
      }

      for (const s of incoming.stories || []) {
        if (!s?.title || !s?.content) continue
        if (!state.stories.some((x) => x.account_id === accountId && x.language === targetLang && x.title === s.title)) {
          state.stories.push({ id: allocId(), account_id: accountId, language: targetLang, title: s.title, theme: s.theme || 'Synced', level: s.level || 'B2', content: s.content, created_at: s.created_at || new Date().toISOString() })
          mergedStories++
        }
      }

      persist()
      return { addedWords, updatedWords, mergedChapters, mergedStories, syncedAt: new Date().toISOString() }
    },
    syncWithDesktopLan: async (desktopUrl: string, pin: string): Promise<SyncMergeResult> => {
      const cleanUrl = desktopUrl.trim().replace(/\/+$/, '')
      const fullUrl = cleanUrl.startsWith('http') ? cleanUrl : `http://${cleanUrl}`
      const localSnapshot = await mobileApi.exportSyncSnapshot()
      const res = await fetch(`${fullUrl}/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-sync-pin': pin.trim() },
        body: JSON.stringify(localSnapshot)
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err?.error || `Sync failed (HTTP ${res.status})`)
      }
      const data = await res.json()
      return await mobileApi.mergeSyncSnapshot(data.snapshot)
    },
    sendTestNotification: async () => true,

    // Desktop Window Controls (safe no-ops on Android)
    minimizeWindow: async () => {},
    maximizeWindow: async () => {},
    closeWindow: async () => {},
    isMaximized: async () => false,
    toggleFloatingWidget: async () => ({ isOpen: false }),
    closeFloatingWidget: async () => {},
    openQuickCapture: async () => {},
    closeQuickCapture: async () => {},
    getCaptureCandidate: async () => '',
    onCaptureWordEvent: () => () => {},
    saveQuickCaptureWord: async (data: Partial<Word>) => mobileApi.addWord(data),

    getStudyPlans: async () => {
      const { accountId, language, settings } = getScope(state)
      const dailyGoal = Math.max(1, settings.dailyNewWordsGoal || 10)
      const todayDate = new Date(`${todayStr()}T00:00:00`)
      const words = scopedWords(state)
      const learnedWords = words.filter((w) => (w.repetitions || 0) > 0 || (w.status && w.status !== 'new'))

      return state.studyPlans
        .filter((p) => p.account_id === accountId && (!p.language || p.language === language))
        .map((row) => {
          const targetDt = new Date(`${row.target_date}T00:00:00`)
          const diffMs = targetDt.getTime() - todayDate.getTime()
          const daysRemaining = Number.isNaN(diffMs) ? 1 : Math.max(0, Math.ceil(diffMs / 86400000))

          const scope = (row.book_name || '').trim().toLowerCase()
          const completedWords = scope
            ? learnedWords.filter(
                (w) =>
                  (w.chapter || '').trim().toLowerCase() === scope ||
                  (w.pack || '').trim().toLowerCase() === scope
              ).length
            : learnedWords.length

          const remainingWords = Math.max(0, (row.target_words || 100) - completedWords)
          const effectiveDays = Math.max(1, daysRemaining)
          const requiredPerDay = remainingWords === 0 ? 0 : Math.ceil(remainingWords / effectiveDays)

          let paceStatus: 'ahead' | 'on-track' | 'behind' | 'completed' = 'on-track'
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
    },
    createStudyPlan: async (title: string, targetDate: string, targetWords: number, bookName = '') => {
      const { accountId, language } = getScope(state)
      const plan = { id: allocId(), account_id: accountId, language, title, target_date: targetDate, target_words: targetWords, book_name: bookName, created_at: new Date().toISOString() }
      state.studyPlans.push(plan)
      persist()
      const all = await mobileApi.getStudyPlans()
      return all.find((p) => p.id === plan.id) || plan
    },
    deleteStudyPlan: async (id: number) => {
      state.studyPlans = state.studyPlans.filter((p) => p.id !== id)
      persist()
      return true
    },
    getCustomMilestones: async () => {
      const { accountId, language } = getScope(state)
      const overview = await mobileApi.getStats()
      const totalMinutes = state.dailyStats
        .filter((d) => d.account_id === accountId && d.language === language)
        .reduce((acc, d) => acc + (d.minutes || 0), 0)
      return state.milestones
        .filter((m) => m.account_id === accountId && m.language === language)
        .map((m) => {
          const { currentValue, unlocked } = computeCustomMilestoneProgress(
            m.metric_type,
            m.target_value,
            overview,
            totalMinutes
          )
          return { ...m, currentValue, unlocked }
        })
    },
    createCustomMilestone: async (title: string, metricType: MilestoneMetricType, targetValue: number) => {
      const { accountId, language } = getScope(state)
      const cleanTarget = Math.max(1, Math.round(targetValue))
      const overview = await mobileApi.getStats()
      const totalMinutes = state.dailyStats
        .filter((d) => d.account_id === accountId && d.language === language)
        .reduce((acc, d) => acc + (d.minutes || 0), 0)
      const { currentValue, unlocked } = computeCustomMilestoneProgress(
        metricType,
        cleanTarget,
        overview,
        totalMinutes
      )
      const m = {
        id: allocId(),
        account_id: accountId,
        language,
        title: title.trim(),
        metric_type: metricType,
        target_value: cleanTarget,
        created_at: new Date().toISOString(),
        currentValue,
        unlocked
      }
      state.milestones.push(m)
      persist()
      return m
    },
    deleteCustomMilestone: async (id: number) => {
      state.milestones = state.milestones.filter((m) => m.id !== id)
      persist()
      return true
    },

    mineCollocations: async (word: string) => {
      const clean = word.trim().toLowerCase()
      const [adjRes, nounRes, dictRes] = await Promise.all([
        fetch(`https://api.datamuse.com/words?rel_jjb=${encodeURIComponent(clean)}&max=6`).catch(() => null),
        fetch(`https://api.datamuse.com/words?rel_jja=${encodeURIComponent(clean)}&max=6`).catch(() => null),
        fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`).catch(() => null)
      ])
      const adjRows = adjRes && adjRes.ok ? await adjRes.json() : []
      const nounRows = nounRes && nounRes.ok ? await nounRes.json() : []
      const dictData = dictRes && dictRes.ok ? await dictRes.json() : []

      const collocations = [
        ...adjRows.map((r: any) => ({ phrase: `${r.word} ${clean}`, pattern: 'Adj + Noun', score: r.score || 1 })),
        ...nounRows.map((r: any) => ({ phrase: `${clean} ${r.word}`, pattern: 'Noun + Partner', score: r.score || 1 }))
      ]
      const examples: Array<{ sentence: string; source: string }> = []
      if (Array.isArray(dictData)) {
        for (const m of dictData[0]?.meanings || []) {
          for (const d of m?.definitions || []) {
            if (d?.example) examples.push({ sentence: stripHtml(d.example), source: 'Dictionary' })
          }
        }
      }
      return { word: clean, collocations, examples }
    },
    scanBookText: async (text: string, title = 'Excerpt') => {
      const tokens = Array.from(new Set(text.toLowerCase().match(/[a-z]{5,}/g) || [])).slice(0, 30)
      return { title, totalWordsScanned: tokens.length, candidates: tokens.map((w) => ({ word: w, frequency: 1, sampleSentence: text.slice(0, 140) })) }
    },
    scanPdfBase64: async () => ({ title: 'PDF', totalWordsScanned: 0, candidates: [] }),
    pickAndScanBookFile: async () => null,
    analyzeWordGrammar: async (word: string, options?: { language?: string }) => {
      const clean = word.trim().toLowerCase()
      const langMeta = resolveLanguageOption(options?.language || getScope(state).language)
      const [info, secJson] = await Promise.all([
        mobileApi.lookupWord(clean, langMeta.code).catch(() => null),
        fetch(
          `https://en.wiktionary.org/w/api.php?action=parse&page=${encodeURIComponent(clean)}&prop=sections&format=json&origin=*`
        )
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      ])

      const principalParts: Array<{ label: string; value: string }> = []
      let headwordSummary = ''
      const sections: Array<{ level: string; line: string; index: string }> = secJson?.parse?.sections || []
      const langSec = sections.find(
        (s) => s.level === '2' && s.line.replace(/<[^>]+>/g, '').trim().toLowerCase() === langMeta.name.toLowerCase()
      )
      if (langSec) {
        try {
          const htmlRes = await fetch(
            `https://en.wiktionary.org/w/api.php?action=parse&page=${encodeURIComponent(clean)}&prop=text&section=${encodeURIComponent(langSec.index)}&format=json&origin=*`
          )
          if (htmlRes.ok) {
            const htmlJson = await htmlRes.json()
            const rawHtml = String(htmlJson?.parse?.text?.['*'] || '')
            const headMatch =
              /<span[^>]*class="[^"]*headword-line[^"]*"[^>]*>([\s\S]*?)<\/span>\s*<\/p>/i.exec(rawHtml) ||
              /<p[^>]*>((?:(?!<\/p>)[\s\S])*?<strong[^>]*headword(?:(?!<\/p>)[\s\S])*?)<\/p>/i.exec(rawHtml)
            headwordSummary = headMatch ? stripHtml(headMatch[1]).replace(/\[edit\]/gi, '').trim().slice(0, 260) : ''
            const parenMatch = /\(([^()]{4,600})\)/.exec(headwordSummary)
            if (parenMatch) {
              const prefixes = ['plural', 'comparative', 'superlative', 'present participle', 'past participle', 'past tense']
              for (const seg of parenMatch[1].split(',').map((s) => s.trim())) {
                const lower = seg.toLowerCase()
                const p = prefixes.find((x) => lower.startsWith(`${x} `))
                if (p) principalParts.push({ label: p.replace(/\b\w/g, (c) => c.toUpperCase()), value: seg.slice(p.length).trim() })
              }
            }
          }
        } catch {
          // Ignore
        }
      }

      const pos = info?.part_of_speech || (principalParts.some((p) => p.label === 'Plural') ? 'noun' : 'word')
      const rows: Array<Array<{ text: string; isHeader?: boolean }>> = [
        [{ text: 'Grammatical Form', isHeader: true }, { text: 'Inflection', isHeader: true }]
      ]
      const pluralVal = principalParts.find((p) => p.label === 'Plural')?.value || (clean.endsWith('s') ? `${clean}es` : `${clean}s`)
      if (pos.includes('noun') || principalParts.some((p) => p.label === 'Plural')) {
        rows.push([{ text: 'Singular', isHeader: true }, { text: clean }])
        rows.push([{ text: 'Plural', isHeader: true }, { text: pluralVal }])
        rows.push([{ text: 'Possessive Singular', isHeader: true }, { text: `${clean}'s` }])
        rows.push([{ text: 'Possessive Plural', isHeader: true }, { text: pluralVal.endsWith('s') ? `${pluralVal}'` : `${pluralVal}'s` }])
      } else if (principalParts.length > 0) {
        rows.push([{ text: 'Base Form', isHeader: true }, { text: clean }])
        for (const p of principalParts) rows.push([{ text: p.label, isHeader: true }, { text: p.value }])
      }
      const tables = rows.length > 1 ? [{ title: `${pos.charAt(0).toUpperCase() + pos.slice(1)} Inflection Forms`, rows }] : []

      const drills: Array<{ id: string; prompt: string; correctAnswer: string; options: string[]; explanation: string }> = []
      if (principalParts.length > 0) {
        const p = principalParts[0]
        const opts = Array.from(new Set([p.value, clean, `${clean}es`, `${clean}'s`])).slice(0, 4).sort(() => Math.random() - 0.5)
        drills.push({
          id: `drill_${clean}_0`,
          prompt: `Identify the ${p.label} form for "${clean}"`,
          correctAnswer: p.value,
          options: opts,
          explanation: `${p.label}: ${p.value}`
        })
      }

      return {
        word: clean,
        language: langMeta.code,
        languageName: langMeta.name,
        partOfSpeech: pos,
        headwordSummary,
        meaning: info?.meaning || `Word: ${clean}`,
        translation: info?.translation,
        tables,
        principalParts,
        drills
      }
    },

    generateTopicPractice: async (options: { topic: string; mode: 'write' | 'cloze'; language?: string }) => {
      const topic = (options.topic || '').trim() || 'Subject and Object Pronouns'
      const mode: 'write' | 'cloze' = options.mode === 'cloze' ? 'cloze' : 'write'
      const { language, settings } = getScope(state)
      const langMeta = resolveLanguageOption(options.language || language)

      const sys = `You are an expert ${langMeta.name} grammar tutor. Respond strictly with valid JSON.`
      const userPrompt =
        mode === 'write'
          ? `Create a "${topic}" writing practice exercise in ${langMeta.name}. Return ONLY JSON: {"quickTip":"...","writePrompt":"...","writeExample":"..."}`
          : `Create 4 fill-in-the-blank (cloze) questions for "${topic}" in ${langMeta.name}. Each sentence must contain "____" and 4 options. Return ONLY JSON: {"quickTip":"...","clozeItems":[{"sentence":"...","answer":"...","options":["..."],"hint":"...","explanation":"..."}]}`

      const aiRaw = await callMobileAi(settings, sys, userPrompt)
      if (aiRaw) {
        try {
          const cleaned = aiRaw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
          const parsed = JSON.parse(cleaned)
          if (mode === 'write' && parsed.writePrompt) {
            return {
              topic,
              mode,
              quickTip: parsed.quickTip || `Practice applying ${topic} naturally.`,
              writePrompt: parsed.writePrompt,
              writeExample: parsed.writeExample || '',
              aiGenerated: true
            }
          }
          if (mode === 'cloze' && Array.isArray(parsed.clozeItems) && parsed.clozeItems.length > 0) {
            return {
              topic,
              mode,
              quickTip: parsed.quickTip || `Choose the option that best fits ${topic}.`,
              clozeItems: parsed.clozeItems.slice(0, 5),
              aiGenerated: true
            }
          }
        } catch {
          // Fallback below
        }
      }

      const t = topic.toLowerCase()
      if (/pronoun|subject|object/.test(t)) {
        return {
          topic,
          mode,
          quickTip:
            'Use subject pronouns (I, he, she, we, they) for the doer of the action, and object pronouns (me, him, her, us, them) after verbs or prepositions.',
          writePrompt:
            'Write a sentence that includes at least one subject pronoun and one object pronoun.',
          writeExample: 'She invited us to the gallery, and we thanked her warmly.',
          clozeItems: [
            {
              sentence: '____ handed the notebook to him after class.',
              answer: 'She',
              options: ['She', 'Her', 'Hers', 'Herself'],
              hint: 'Subject position before the verb "handed".',
              explanation: '"She" is a subject pronoun because it performs the action.'
            },
            {
              sentence: 'The coach praised ____ for their teamwork.',
              answer: 'them',
              options: ['they', 'them', 'their', 'theirs'],
              hint: 'Object position receiving the verb "praised".',
              explanation: '"Them" is the object pronoun receiving the action.'
            },
            {
              sentence: 'Between you and ____, this design looks much cleaner.',
              answer: 'me',
              options: ['I', 'me', 'my', 'mine'],
              hint: 'Prepositions like "between" take object pronouns.',
              explanation: 'After a preposition ("between"), use the object pronoun "me".'
            },
            {
              sentence: '____ decided to meet us near the library.',
              answer: 'They',
              options: ['They', 'Them', 'Their', 'Themselves'],
              hint: 'Subject performing the action "decided".',
              explanation: '"They" is the subject pronoun doing the action.'
            }
          ],
          aiGenerated: false
        }
      }

      return {
        topic,
        mode,
        quickTip: `Focus on clear sentence structure, accurate word order, and natural usage of "${topic}" in ${langMeta.name}.`,
        writePrompt: `Write an original ${langMeta.name} sentence that clearly demonstrates "${topic}".`,
        writeExample: `Practice using "${topic}" in a natural, complete sentence.`,
        clozeItems: [
          {
            sentence: 'Although she was tired, she ____ her presentation carefully.',
            answer: 'reviewed',
            options: ['review', 'reviewed', 'reviewing', 'reviews'],
            hint: 'Matches the past tense "was".',
            explanation: 'Past tense "reviewed" keeps verb tense consistent.'
          },
          {
            sentence: 'Neither the manager nor the assistants ____ available right now.',
            answer: 'are',
            options: ['is', 'are', 'was', 'be'],
            hint: 'Agrees with the closer plural noun "assistants".',
            explanation: 'With "neither...nor", the verb agrees with the closer subject.'
          },
          {
            sentence: 'He spoke ____ so everyone in the back row could hear.',
            answer: 'clearly',
            options: ['clear', 'clearly', 'clearness', 'clearing'],
            hint: 'Modifies the verb "spoke".',
            explanation: 'An adverb ("clearly") modifies the verb.'
          },
          {
            sentence: 'The book ____ you lent me yesterday was fascinating.',
            answer: 'that',
            options: ['who', 'that', 'whom', 'where'],
            hint: 'Relative pronoun for a thing ("book").',
            explanation: '"That" introduces a relative clause for things.'
          }
        ],
        aiGenerated: false
      }
    },

    checkTopicSentence: async (options: {
      topic: string
      prompt?: string
      userSentence: string
      language?: string
    }) => {
      const topic = (options.topic || '').trim() || 'Grammar'
      const raw = (options.userSentence || '').trim()
      if (!raw) {
        return {
          isCorrect: false,
          score: 0,
          feedback: 'Please write a sentence before submitting.',
          correctedSentence: '',
          topicNotes: `Enter a sentence practicing "${topic}".`,
          aiGenerated: false
        }
      }

      const { language, settings } = getScope(state)
      const langMeta = resolveLanguageOption(options.language || language)
      const sys = `You are an encouraging ${langMeta.name} grammar coach. Respond strictly with valid JSON.`
      const userPrompt = `Evaluate this sentence for "${topic}": "${raw}". Return ONLY JSON: {"isCorrect":boolean,"score":0-100,"feedback":"...","correctedSentence":"...","topicNotes":"..."}`

      const aiRaw = await callMobileAi(settings, sys, userPrompt)
      if (aiRaw) {
        try {
          const cleaned = aiRaw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
          const parsed = JSON.parse(cleaned)
          if (typeof parsed.feedback === 'string') {
            return {
              isCorrect: Boolean(parsed.isCorrect),
              score: typeof parsed.score === 'number' ? Math.max(0, Math.min(100, Math.round(parsed.score))) : 80,
              feedback: parsed.feedback,
              correctedSentence: parsed.correctedSentence || raw,
              topicNotes: parsed.topicNotes || `Topic: ${topic}`,
              aiGenerated: true
            }
          }
        } catch {
          // Fallback below
        }
      }

      const issues: string[] = []
      let fixed = raw
      if (/^[a-z]/.test(fixed)) {
        issues.push('Start with a capital letter.')
        fixed = fixed.charAt(0).toUpperCase() + fixed.slice(1)
      }
      if (!/[.!?]$/.test(fixed)) {
        issues.push('End with punctuation (., !, or ?).')
        fixed = `${fixed}.`
      }
      if (/pronoun|subject|object/i.test(topic)) {
        if (/\bbetween you and i\b/i.test(raw)) {
          issues.push('Use "between you and me" after a preposition.')
          fixed = fixed.replace(/\bbetween you and i\b/gi, 'between you and me')
        }
        if (!/\b(i|you|he|she|it|we|they|me|him|her|us|them)\b/i.test(raw)) {
          issues.push(`Include a subject or object pronoun for "${topic}".`)
        }
      }
      if (raw.split(/\s+/).filter(Boolean).length < 3) {
        issues.push('Write at least 3-4 words to practice the grammar pattern.')
      }

      const score = Math.max(35, 100 - issues.length * 18)
      return {
        isCorrect: issues.length === 0,
        score,
        feedback:
          issues.length === 0
            ? 'Great job! Your sentence is grammatically sound and demonstrates the topic clearly.'
            : issues.join(' '),
        correctedSentence: fixed,
        topicNotes: `Topic: ${topic}`,
        aiGenerated: false
      }
    },

    listTutorSessions: async () => state.tutorSessions,
    createTutorSession: async (input: { title?: string; scenario: string; level?: string; useDeckWords?: boolean }) => {
      const { accountId, language } = getScope(state)
      const session: TutorSession = {
        id: allocId(),
        accountId,
        language,
        title: input.title || input.scenario,
        scenario: input.scenario,
        level: input.level || 'B1',
        useDeckWords: input.useDeckWords ?? true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        messageCount: 1,
        messages: [
          {
            id: allocId(),
            sessionId: 0,
            role: 'assistant',
            content: `Welcome to "${input.scenario}". Write a sentence to begin practicing!`,
            createdAt: new Date().toISOString()
          }
        ]
      }
      state.tutorSessions.unshift(session)
      persist()
      return session
    },
    getTutorSession: async (id: number) => state.tutorSessions.find((s) => s.id === id) || null,
    deleteTutorSession: async (id: number) => {
      state.tutorSessions = state.tutorSessions.filter((s) => s.id !== id)
      persist()
      return true
    },
    sendTutorMessage: async (sessionId: number, text: string) => {
      const s = state.tutorSessions.find((x) => x.id === sessionId)
      const { language, settings } = getScope(state)
      const nativeCode = resolveLanguageOption(settings.nativeLanguage || 'Telugu').code
      const userMsg: TutorMessage = { id: allocId(), sessionId, role: 'user', content: text, createdAt: new Date().toISOString() }

      let reply = ''
      let nativeTranslation = ''
      let grammarFeedback = ''

      const aiReply = await callMobileAi(
        settings,
        `You are a helpful ${language} language tutor for scenario: ${s?.scenario || 'General'}. Reply concisely and naturally.`,
        text
      )
      if (aiReply) {
        reply = aiReply
      }

      if (!reply) {
        const [trTarget, trNative] = await Promise.all([
          nativeCode !== language ? translateLive(text, nativeCode, language) : Promise.resolve(''),
          language !== nativeCode ? translateLive(text, language, nativeCode) : Promise.resolve('')
        ])
        reply = trTarget || `Great practice: "${text}"`
        nativeTranslation = trNative ? `${settings.nativeLanguage}: ${trNative}` : ''
        grammarFeedback = 'Live Translation Coach active. Add an AI Key in Settings for full multi-turn AI roleplay.'
      }

      const assistantMsg: TutorMessage = {
        id: allocId(),
        sessionId,
        role: 'assistant',
        content: reply,
        nativeTranslation: nativeTranslation || undefined,
        grammarFeedback: grammarFeedback || undefined,
        createdAt: new Date().toISOString()
      }
      if (s) {
        s.messages = [...(s.messages || []), userMsg, assistantMsg]
        s.messageCount = s.messages.length
        persist()
      }
      return { userMessage: userMsg, assistantMessage: assistantMsg }
    },

    dissectMorphemes: async (word: string, roots?: string, meaning?: string) => dissectLocal(word, roots, meaning),
    generateMnemonic: async (word: string, meaning: string, roots?: string) => {
      const { settings } = getScope(state)
      const aiMnemonic = await callMobileAi(
        settings,
        'Create a vivid 1-sentence memory mnemonic for a vocabulary word.',
        `Word: "${word}", Meaning: "${meaning}"${roots ? `, Roots: "${roots}"` : ''}`
      )
      if (aiMnemonic) return aiMnemonic
      const segs = dissectLocal(word, roots, meaning)
      const parts = segs.map((s) => `${s.text} (${s.meaning})`).join(' + ')
      return `Memory Peg: ${parts || word} → "${meaning}"`
    },
    getRootFamilyTree: async (rootName: string, rootMeaning: string, words: Word[]): Promise<RootFamilyTreeData> => {
      const cx = 420
      const cy = 280
      const rootId = `root_${rootName}`
      const nodes: any[] = [{ id: rootId, label: rootName, subLabel: rootMeaning, type: 'root', meaning: rootMeaning, x: cx, y: cy }]
      const edges: any[] = []
      const r = words.length <= 4 ? 190 : 240
      words.forEach((w, idx) => {
        const ang = (idx / Math.max(1, words.length)) * 2 * Math.PI - Math.PI / 2
        const nid = `w_${w.id}`
        nodes.push({ id: nid, label: w.word, type: 'word', meaning: w.meaning, phonetic: w.phonetic, wordId: w.id, x: cx + r * Math.cos(ang), y: cy + r * Math.sin(ang) })
        edges.push({ id: `e_${idx}`, from: rootId, to: nid })
      })
      return { root: rootName, meaning: rootMeaning, nodes, edges }
    },
    getMorphemePuzzles: async (count = 6, chapterFilter?: string): Promise<MorphemePuzzle[]> => {
      const words = (await mobileApi.searchWords('', 'ALL', 'ALL', 'ALL', chapterFilter)).slice(0, count)
      const puzzles: MorphemePuzzle[] = []
      for (const w of words) {
        const segs = dissectLocal(w.word, w.roots, w.meaning)
        if (segs.length >= 2) {
          puzzles.push({
            id: `mp_${w.id}`,
            targetWord: w.word,
            meaning: w.meaning,
            phonetic: w.phonetic,
            clue: `Assemble morphemes for: "${w.meaning}"`,
            correctSegments: segs,
            distractorSegments: [
              { type: 'prefix', text: 'anti', meaning: 'against', origin: 'Greek' },
              { type: 'suffix', text: '-ous', meaning: 'full of', origin: 'Latin' }
            ]
          })
        }
      }
      return puzzles
    },
    exportAnkiDeck: async (options?: { chapter?: string; pack?: string }): Promise<AnkiExportResult> => {
      const words = await mobileApi.searchWords('', 'ALL', 'ALL', options?.pack, options?.chapter)
      const lines = ['#separator:tab', '#html:true', ...words.map((w) => `${w.word}\t${w.meaning}\t${w.example || ''}`)]
      return { tsvContent: lines.join('\n'), filename: 'LexiLearn_Mobile_Anki.tsv', wordCount: words.length }
    },

    getSemanticOrbit: async (word: string, meaning?: string, pos?: string): Promise<SemanticOrbitData> => {
      const clean = word.trim().toLowerCase()
      const [synRes, antRes] = await Promise.all([
        fetch(`https://api.datamuse.com/words?rel_syn=${encodeURIComponent(clean)}&md=d&max=8`).catch(() => null),
        fetch(`https://api.datamuse.com/words?rel_ant=${encodeURIComponent(clean)}&md=d&max=6`).catch(() => null)
      ])
      const synRows = synRes && synRes.ok ? await synRes.json() : []
      const antRows = antRes && antRes.ok ? await antRes.json() : []
      return {
        centerWord: clean,
        partOfSpeech: pos || 'noun',
        meaning: meaning || clean,
        connotation: 'neutral',
        intensity: 3,
        intensityLadder: [{ word: clean, intensity: 3, label: 'Moderate', explanation: meaning }],
        synonyms: synRows.map((s: any) => ({
          word: s.word,
          relation: 'synonym',
          connotation: 'neutral',
          intensity: 3,
          meaning: s.defs?.[0]?.replace(/^[a-z]+\t/, '') || `Synonym of ${clean}`
        })),
        antonyms: antRows.map((a: any) => ({
          word: a.word,
          relation: 'antonym',
          connotation: 'neutral',
          intensity: 3,
          meaning: a.defs?.[0]?.replace(/^[a-z]+\t/, '') || `Antonym of ${clean}`
        }))
      }
    },

    evaluateContextSentence: async (targetWord: string, userSentence: string, targetPos = 'noun', targetMeaning = ''): Promise<ContextEvaluationResult> => {
      const hasWord = userSentence.toLowerCase().includes(targetWord.trim().toLowerCase())
      return {
        targetWord,
        userSentence,
        score: hasWord ? 85 : 20,
        rating: hasWord ? 'Strong' : 'Needs Revision',
        isGrammaticallyCorrect: hasWord && userSentence.trim().length > 10,
        isPosAppropriate: hasWord,
        posFeedback: hasWord ? `Used "${targetWord}" as ${targetPos}.` : `Include "${targetWord}" in your sentence.`,
        thematicMatch: hasWord,
        thematicFeedback: targetMeaning ? `Context aligned with: ${targetMeaning}` : 'Good context.',
        complexityScore: userSentence.split(/\s+/).length >= 10 ? 8 : 5,
        improvements: hasWord ? [] : [`Include "${targetWord}" in a complete sentence.`],
        collegiateAlternative: `Collegiate Exemplar: "The study highlighted how ${targetWord} reflects ${targetMeaning || 'the central concept'}."`
      }
    },

    analyzeReadingPassage: (text: string, userWords: any[] = []): ReaderAnalysisResult => {
      const raw = text.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter(Boolean)
      const userMap = new Map(userWords.map((u) => [String(u.word).toLowerCase(), u]))
      const freq = new Map<string, number>()
      let known = 0
      for (const w of raw) {
        freq.set(w, (freq.get(w) || 0) + 1)
        if (userMap.has(w)) known++
      }
      const extractedWords = Array.from(freq.entries())
        .filter(([w]) => w.length >= 6)
        .slice(0, 25)
        .map(([word, frequency]) => {
          const u = userMap.get(word)
          return { word, frequency, inLibrary: Boolean(u), status: u?.status, meaning: u?.meaning, level: u?.level || 'B2' }
        })
      return {
        totalWords: raw.length,
        uniqueWords: freq.size,
        readingTimeMinutes: Math.max(1, Math.ceil(raw.length / 200)),
        cefrLevel: 'B2',
        fleschScore: 55,
        coveragePercent: raw.length ? Math.round((known / raw.length) * 100) : 0,
        extractedWords
      }
    },

    checkForUpdates: async () => ({ status: 'not-available' as const }),
    getUpdateStatus: async () => ({ status: 'idle' as const }),
    quitAndInstall: async () => {},
    onUpdaterStatus: () => () => {},
    openExternal: (url: string) => window.open(url, '_blank'),

    generateVisualImage: async (payload: { prompt: string; style?: string }) => {
      const prompt = (payload.prompt || '').trim() || 'Quiet atmospheric landscape'
      const style = payload.style || 'cinematic'
      const seed = Math.floor(Math.random() * 1_000_000)
      const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(`${prompt}, ${style}`)}?width=960&height=540&nologo=true&seed=${seed}`
      return {
        id: `ai-${seed}`,
        url,
        title: prompt,
        sourceType: 'ai' as const,
        attribution: `AI Generated (${style})`,
        prompt,
        style
      }
    },
    searchWebImages: async (query: string) => {
      const q = (query || '').trim() || 'architecture light shadow'
      try {
        const res = await fetch(
          `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(q)}&gsrlimit=8&prop=imageinfo&iiprop=url|mime&iiurlwidth=960&format=json&origin=*`
        )
        const json = await res.json()
        const pages = Object.values(json?.query?.pages || {}) as any[]
        return pages
          .filter((p) => p.imageinfo?.[0]?.thumburl || p.imageinfo?.[0]?.url)
          .map((p) => ({
            id: `wiki-${p.pageid}`,
            url: p.imageinfo[0].thumburl || p.imageinfo[0].url,
            thumbnailUrl: p.imageinfo[0].thumburl || p.imageinfo[0].url,
            title: String(p.title || q).replace(/^File:/i, '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
            sourceType: 'web' as const,
            attribution: 'Wikimedia Commons',
            prompt: q
          }))
      } catch {
        return []
      }
    },
    analyzeVisualThoughts: async (payload: { imageTitle: string; thoughts: string; targetWords?: string[] }) => {
      const words = (payload.thoughts || '').trim().split(/\s+/).filter(Boolean)
      const used = (payload.targetWords || []).filter((w) =>
        new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(payload.thoughts || '')
      ).length
      const score = Math.min(96, Math.max(50, Math.round(48 + Math.min(28, words.length * 0.5) + used * 6)))
      return {
        score,
        cefrEstimate: score >= 85 ? 'C1' : score >= 72 ? 'B2' : 'B1',
        strengths: [`Captured ${words.length} words of visual reflection.`, used > 0 ? `Used ${used} deck word(s).` : 'Clear descriptive focus.'],
        suggestions: words.length < 35 ? ['Add sensory details about light, mood, or motion.'] : ['Experiment with a metaphor to deepen imagery.'],
        upgradedVocabulary: [],
        aiGenerated: false
      }
    },
    listVisualEntries: async () => {
      const { accountId, language } = getScope(state)
      try {
        const all = JSON.parse(localStorage.getItem('lexilearn_visual_thoughts_v1') || '[]') as any[]
        return all.filter((e) => e.accountId === accountId && e.language === language)
      } catch {
        return []
      }
    },
    saveVisualEntry: async (payload: any) => {
      const { accountId, language } = getScope(state)
      const all = JSON.parse(localStorage.getItem('lexilearn_visual_thoughts_v1') || '[]') as any[]
      const wordCount = (payload.thoughts || '').trim().split(/\s+/).filter(Boolean).length
      const now = new Date().toISOString()
      if (payload.id) {
        const idx = all.findIndex((e) => e.id === payload.id)
        if (idx >= 0) {
          all[idx] = { ...all[idx], ...payload, wordCount, updatedAt: now }
          localStorage.setItem('lexilearn_visual_thoughts_v1', JSON.stringify(all))
          return all[idx]
        }
      }
      const created = {
        id: Date.now(),
        accountId,
        language,
        title: payload.title || 'Visual Reflection',
        prompt: payload.prompt || '',
        sourceType: payload.sourceType || 'ai',
        imageUrl: payload.imageUrl,
        imageStyle: payload.imageStyle || 'cinematic',
        thoughts: payload.thoughts || '',
        usedWords: payload.usedWords || [],
        aiFeedback: payload.aiFeedback || null,
        wordCount,
        createdAt: now,
        updatedAt: now
      }
      all.unshift(created)
      localStorage.setItem('lexilearn_visual_thoughts_v1', JSON.stringify(all.slice(0, 60)))
      return created
    },
    deleteVisualEntry: async (id: number) => {
      try {
        const all = JSON.parse(localStorage.getItem('lexilearn_visual_thoughts_v1') || '[]') as any[]
        localStorage.setItem('lexilearn_visual_thoughts_v1', JSON.stringify(all.filter((e) => e.id !== id)))
        return true
      } catch {
        return false
      }
    },

    generatePodcastEpisode: async (payload: { topic?: string; level?: string }) => {
      const { accountId, language } = getScope(state)
      const topic = (payload?.topic || '').trim() || 'Modern Culture & Ideas'
      const level = payload?.level || 'B2'
      const deckWords = scopedWords(state).slice(0, 4)
      const w0 = deckWords[0] || { word: 'perspective', meaning: 'a particular attitude toward something' }
      const w1 = deckWords[1] || { word: 'nuance', meaning: 'a subtle difference in meaning' }
      const episode = {
        id: Date.now(),
        accountId,
        language,
        title: `${topic}: Dialogue & Vocab`,
        topic,
        level,
        durationLabel: '~1 min',
        targetWords: deckWords.map((w) => w.word),
        lines: [
          { speaker: 'Maya', voiceRole: 'host', text: `Welcome to Folio Micro-Cast! Today we're discussing "${topic}".`, targetWordsUsed: [] },
          { speaker: 'Liam', voiceRole: 'guest', text: `What stands out about ${topic} is how a single ${w0.word} can reshape our view.`, targetWordsUsed: [w0.word] },
          { speaker: 'Maya', voiceRole: 'host', text: `Exactly — "${w0.word}" means ${w0.meaning}. Notice that subtle ${w1.word} too!`, targetWordsUsed: [w0.word, w1.word] }
        ],
        questions: [
          {
            question: `What does "${w0.word}" refer to in this episode?`,
            options: [w0.meaning, 'A musical instrument', 'A grammar rule', 'A landmark'],
            correctIndex: 0,
            explanation: `Maya explains that "${w0.word}" means "${w0.meaning}".`
          }
        ],
        aiGenerated: false,
        createdAt: new Date().toISOString()
      }
      const key = 'lexilearn_podcast_episodes_v1'
      const prev = JSON.parse(localStorage.getItem(key) || '[]') as any[]
      localStorage.setItem(key, JSON.stringify([episode, ...prev].slice(0, 30)))
      return episode
    },
    listPodcastEpisodes: async () => {
      const { accountId, language } = getScope(state)
      try {
        const all = JSON.parse(localStorage.getItem('lexilearn_podcast_episodes_v1') || '[]') as any[]
        return all.filter((e) => e.accountId === accountId && e.language === language)
      } catch {
        return []
      }
    },
    deletePodcastEpisode: async (id: number) => {
      try {
        const all = JSON.parse(localStorage.getItem('lexilearn_podcast_episodes_v1') || '[]') as any[]
        localStorage.setItem('lexilearn_podcast_episodes_v1', JSON.stringify(all.filter((e) => e.id !== id)))
        return true
      } catch {
        return false
      }
    }
  }

  ;(window as any).api = mobileApi
  ;(window as any).electronAPI = {
    checkForUpdates: mobileApi.checkForUpdates,
    getUpdateStatus: mobileApi.getUpdateStatus,
    quitAndInstall: mobileApi.quitAndInstall,
    openExternal: mobileApi.openExternal,
    on: () => () => {}
  }
}
