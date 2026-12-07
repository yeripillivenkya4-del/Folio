import { getDb } from '../database/connection'
import { getActiveScope } from '../database/repositories/accountRepo'
import { getAllSettings } from '../database/repositories/settingsRepo'
import { resolveAiProviderConfig } from '../../shared/aiProvider'
import { resolveLanguageOption } from '../../shared/languages'
import { lookupWord, resolveLanguageCode, translateTextPair } from './dictionaryService'
import { TutorMessage, TutorSession, TutorVocabularyNote } from '../../shared/types'

interface RawSessionRow {
  id: number
  account_id: number
  language: string
  title: string
  scenario: string
  level: string
  use_deck_words: number
  created_at: string
  updated_at: string
  message_count?: number
}

interface RawMessageRow {
  id: number
  session_id: number
  role: 'user' | 'assistant'
  content: string
  native_translation: string
  grammar_feedback: string
  vocabulary_json: string
  suggestions_json: string
  created_at: string
}

function safeJsonArray<T>(raw: string): T[] {
  try {
    const parsed = JSON.parse(raw || '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function mapMessage(row: RawMessageRow): TutorMessage {
  return {
    id: row.id,
    sessionId: row.session_id,
    role: row.role,
    content: row.content,
    nativeTranslation: row.native_translation || undefined,
    grammarFeedback: row.grammar_feedback || undefined,
    vocabularyUsed: safeJsonArray<TutorVocabularyNote>(row.vocabulary_json),
    suggestedReplies: safeJsonArray<string>(row.suggestions_json),
    createdAt: row.created_at
  }
}

function mapSession(row: RawSessionRow, messages?: TutorMessage[]): TutorSession {
  return {
    id: row.id,
    accountId: row.account_id,
    language: row.language,
    title: row.title,
    scenario: row.scenario,
    level: row.level,
    useDeckWords: row.use_deck_words === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    messageCount: row.message_count ?? messages?.length ?? 0,
    messages
  }
}

function getScopedDeckPracticeWords(accountId: number, language: string, limit = 6): Array<{ word: string; meaning: string }> {
  const db = getDb()
  return db
    .prepare(`
      SELECT w.word, w.meaning
      FROM words w
      LEFT JOIN progress p ON p.word_id = w.id
      WHERE w.account_id = ? AND w.language = ?
      ORDER BY
        CASE COALESCE(p.status, 'new')
          WHEN 'learning' THEN 0
          WHEN 'review' THEN 1
          WHEN 'new' THEN 2
          ELSE 3
        END,
        RANDOM()
      LIMIT ?
    `)
    .all(accountId, language, limit) as Array<{ word: string; meaning: string }>
}

interface TutorAiPayload {
  reply: string
  nativeTranslation: string
  grammarFeedback: string
  vocabularyUsed: TutorVocabularyNote[]
  suggestedReplies: string[]
}

function parseTutorAiJson(rawText: string): TutorAiPayload {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()

  try {
    const parsed = JSON.parse(cleaned)
    return {
      reply: String(parsed?.reply || cleaned).trim(),
      nativeTranslation: String(parsed?.nativeTranslation || '').trim(),
      grammarFeedback: String(parsed?.grammarFeedback || '').trim(),
      vocabularyUsed: Array.isArray(parsed?.vocabularyUsed)
        ? parsed.vocabularyUsed
            .filter((v: any) => v && v.word)
            .slice(0, 8)
            .map((v: any) => ({
              word: String(v.word).trim(),
              meaning: String(v.meaning || '').trim(),
              partOfSpeech: v.partOfSpeech ? String(v.partOfSpeech).trim() : undefined
            }))
        : [],
      suggestedReplies: Array.isArray(parsed?.suggestedReplies)
        ? parsed.suggestedReplies.map((s: any) => String(s).trim()).filter(Boolean).slice(0, 3)
        : []
    }
  } catch {
    return {
      reply: cleaned || 'Could not parse response.',
      nativeTranslation: '',
      grammarFeedback: '',
      vocabularyUsed: [],
      suggestedReplies: []
    }
  }
}

async function callTutorAiProvider(options: {
  langName: string
  nativeLanguage: string
  scenario: string
  level: string
  deckWords: Array<{ word: string; meaning: string }>
  history: Array<{ role: 'user' | 'assistant'; content: string }>
  isOpening?: boolean
}): Promise<TutorAiPayload | null> {
  const settings = getAllSettings()
  const cfg = resolveAiProviderConfig(settings.aiApiKey, settings.aiBaseUrl, settings.aiModel)
  const apiKey = cfg.apiKey
  const rawBase = cfg.baseUrl
  const model = cfg.model

  if (!apiKey && !(settings.aiBaseUrl || '').trim()) {
    return null
  }

  const deckHint =
    options.deckWords.length > 0
      ? `When natural, try weaving in 1–2 of the learner's active vocabulary words: ${options.deckWords
          .map((d) => `"${d.word}" (${d.meaning})`)
          .join(', ')}.`
      : ''

  const systemPrompt = [
    `You are a native ${options.langName} conversation & roleplay tutor.`,
    `Scenario: "${options.scenario}". Target learner CEFR level: ${options.level || 'B1'}.`,
    `Learner native language for explanations & translations: ${options.nativeLanguage || 'English'}.`,
    deckHint,
    `Always respond strictly as a JSON object with these keys:`,
    `"reply": natural ${options.langName} conversational response (2–4 concise sentences),`,
    `"nativeTranslation": accurate translation of your reply in ${options.nativeLanguage || 'English'},`,
    `"grammarFeedback": constructive feedback in ${options.nativeLanguage || 'English'} correcting any grammar/case/tense mistake in the learner's last message (or praising/giving a quick natural idiom tip if starting or error-free),`,
    `"vocabularyUsed": array of 2-4 key { "word", "meaning", "partOfSpeech" } items used in your reply,`,
    `"suggestedReplies": array of 2 short natural reply ideas the learner could say next in ${options.langName}.`,
    `Do not wrap JSON in markdown fences.`
  ]
    .filter(Boolean)
    .join('\n')

  const apiMessages: Array<{ role: 'user' | 'assistant'; content: string }> = options.isOpening
    ? [{ role: 'user', content: `Start the roleplay conversation naturally in ${options.langName} for scenario: "${options.scenario}".` }]
    : options.history.slice(-12)

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 25000)

  try {
    const isGemini = (!rawBase && model.toLowerCase().startsWith('gemini')) || rawBase.includes('generativelanguage.googleapis.com')
    let rawOutput = ''

    if (cfg.isGeminiNative) {
      const apiBase = rawBase
      const endpoint = `${apiBase}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
      const contents = apiMessages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }))

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: {
            temperature: 0.7,
            responseMimeType: 'application/json'
          }
        })
      })
      if (!res.ok) {
        const body = await res.text().catch(() => '')
        throw new Error(`AI provider ${res.status}${body ? `: ${body.slice(0, 120)}` : ''}`)
      }
      const data = (await res.json()) as any
      rawOutput = String(data?.candidates?.[0]?.content?.parts?.[0]?.text || '')
    } else {
      const apiBase = rawBase || 'https://api.openai.com/v1'
      const endpoint = apiBase.endsWith('/chat/completions') ? apiBase : `${apiBase}/chat/completions`
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`

      const postChat = (targetModel: string) => {
        const isGemma = targetModel.toLowerCase().includes('gemma')
        const chatMessages = isGemma
          ? apiMessages.map((m, idx) =>
              idx === 0 && m.role === 'user'
                ? { role: 'user', content: `${systemPrompt}\n\nLearner message: ${m.content}` }
                : m
            )
          : [{ role: 'system', content: systemPrompt }, ...apiMessages]

        return fetch(endpoint, {
          method: 'POST',
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            model: targetModel,
            temperature: 0.7,
            messages: chatMessages
          })
        })
      }

      let res = await postChat(model)
      if (!res.ok && cfg.isNvidia && (res.status === 410 || res.status === 404)) {
        const nvidiaFallbacks = [
          'nvidia/nemotron-3.5-bolt-e4b',
          'nvidia/nemotron-3.5-lightning-30b-a3b',
          'google/gemma-3-4b-it',
          'z-ai/glm-5.3-flash',
          'minimaxai/minimax-m3.1-flash',
          'mistralai/mistral-large-4-1t-a52b',
          'google/gemma-3-12b-it'
        ].filter((m) => m !== model)

        for (const candidate of nvidiaFallbacks) {
          const attempt = await postChat(candidate)
          if (attempt.ok) {
            res = attempt
            break
          }
          if (attempt.status !== 404 && attempt.status !== 410) {
            res = attempt
            break
          }
        }

        // Last resort: query /models with the user's key to find any hosted chat model
        if (!res.ok && (res.status === 404 || res.status === 410)) {
          try {
            const modelsRes = await fetch(`${rawBase}/models`, { headers, signal: controller.signal })
            if (modelsRes.ok) {
              const modelsJson = (await modelsRes.json()) as { data?: Array<{ id: string }> }
              const dynamicCandidates = (modelsJson.data || [])
                .map((m) => m.id)
                .filter(
                  (id) =>
                    id &&
                    !nvidiaFallbacks.includes(id) &&
                    id !== model &&
                    !/embed|rerank|guard|shield|retriever|ocr|parse|audio|asr|tts|safety|cosmos|vila|neva|paligemma|clip/i.test(
                      id
                    )
                )
                .slice(0, 6)
              for (const candidate of dynamicCandidates) {
                const attempt = await postChat(candidate)
                if (attempt.ok) {
                  res = attempt
                  break
                }
              }
            }
          } catch {
            // Ignore discovery errors
          }
        }
      }
      if (!res.ok) {
        const body = await res.text().catch(() => '')
        throw new Error(`AI provider ${res.status}${body ? `: ${body.slice(0, 120)}` : ''}`)
      }
      const data = (await res.json()) as any
      rawOutput = String(data?.choices?.[0]?.message?.content || '')
    }

    if (!rawOutput.trim()) {
      throw new Error('AI provider returned an empty response.')
    }
    return parseTutorAiJson(rawOutput)
  } finally {
    clearTimeout(timer)
  }
}

async function buildLiveTranslationCoachTurn(
  userText: string,
  targetLangCode: string,
  targetLangName: string,
  nativeLanguage: string,
  aiError?: string
): Promise<TutorAiPayload> {
  const nativeCode = resolveLanguageCode(nativeLanguage, true) || 'en'
  const clean = userText.trim()

  const [intoTarget, intoNative] = await Promise.all([
    nativeCode !== targetLangCode ? translateTextPair(clean, nativeCode, targetLangCode).catch(() => '') : Promise.resolve(''),
    targetLangCode !== nativeCode ? translateTextPair(clean, targetLangCode, nativeCode).catch(() => '') : Promise.resolve('')
  ])

  const reply = intoTarget && intoTarget.toLowerCase() !== clean.toLowerCase() ? intoTarget : clean
  const nativeTranslation = intoNative && intoNative.toLowerCase() !== reply.toLowerCase() ? intoNative : clean

  // Extract live dictionary breakdowns for up to 3 content tokens in the target phrase
  const tokens = Array.from(new Set(reply.match(/\p{L}{3,}/gu) || [])).slice(0, 3)
  const looked = await Promise.all(tokens.map((t) => lookupWord(t, targetLangCode).catch(() => null)))
  const vocabularyUsed: TutorVocabularyNote[] = looked
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry && entry.meaning))
    .map((entry) => ({
      word: entry.word,
      meaning: entry.meaning,
      partOfSpeech: entry.part_of_speech
    }))

  const feedbackPrefix = aiError
    ? `AI tutor unavailable (${aiError}). Showing Live Translation & Vocabulary Coach instead: `
    : `Live Translation Coach (no AI API key configured — add OpenAI, Gemini, or local Ollama in Settings for multi-turn AI roleplay): `

  return {
    reply,
    nativeTranslation: `${nativeLanguage}: ${nativeTranslation}`,
    grammarFeedback: `${feedbackPrefix}Click any word in the bubble above to inspect Wiktionary grammar or save it to your ${targetLangName} library.`,
    vocabularyUsed,
    suggestedReplies: []
  }
}

export function listTutorSessions(): TutorSession[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const rows = db
    .prepare(`
      SELECT s.*, (SELECT COUNT(*) FROM tutor_messages m WHERE m.session_id = s.id) as message_count
      FROM tutor_sessions s
      WHERE s.account_id = ? AND s.language = ?
      ORDER BY s.updated_at DESC, s.id DESC
    `)
    .all(accountId, language) as RawSessionRow[]

  return rows.map((r) => mapSession(r))
}

export function getTutorSession(sessionId: number): TutorSession | null {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const row = db
    .prepare('SELECT * FROM tutor_sessions WHERE id = ? AND account_id = ? AND language = ?')
    .get(sessionId, accountId, language) as RawSessionRow | undefined
  if (!row) return null

  const msgRows = db
    .prepare('SELECT * FROM tutor_messages WHERE session_id = ? ORDER BY id ASC')
    .all(sessionId) as RawMessageRow[]

  return mapSession(row, msgRows.map(mapMessage))
}

export async function createTutorSession(input: {
  title?: string
  scenario: string
  level?: string
  useDeckWords?: boolean
}): Promise<TutorSession> {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const langMeta = resolveLanguageOption(language)
  const settings = getAllSettings()

  const cleanScenario = (input.scenario || '').trim() || `Free ${langMeta.name} conversation`
  const cleanTitle = (input.title || '').trim() || cleanScenario.slice(0, 48)
  const level = (input.level || settings.selectedLevel || 'B1').trim()
  const effectiveLevel = level === 'ALL' ? 'B1' : level
  const useDeckWords = input.useDeckWords !== false

  const res = db
    .prepare(`
      INSERT INTO tutor_sessions (account_id, language, title, scenario, level, use_deck_words)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(accountId, language, cleanTitle, cleanScenario, effectiveLevel, useDeckWords ? 1 : 0)

  const sessionId = Number(res.lastInsertRowid)
  const deckWords = useDeckWords ? getScopedDeckPracticeWords(accountId, language, 6) : []

  // Generate real opening turn if AI provider is configured
  const hasAi = Boolean(settings.aiApiKey?.trim() || settings.aiBaseUrl?.trim())
  if (hasAi) {
    try {
      const opening = await callTutorAiProvider({
        langName: langMeta.name,
        nativeLanguage: settings.nativeLanguage || 'English',
        scenario: cleanScenario,
        level: effectiveLevel,
        deckWords,
        history: [],
        isOpening: true
      })
      if (opening) {
        db.prepare(`
          INSERT INTO tutor_messages (session_id, role, content, native_translation, grammar_feedback, vocabulary_json, suggestions_json)
          VALUES (?, 'assistant', ?, ?, ?, ?, ?)
        `).run(
          sessionId,
          opening.reply,
          opening.nativeTranslation,
          opening.grammarFeedback,
          JSON.stringify(opening.vocabularyUsed),
          JSON.stringify(opening.suggestedReplies)
        )
      }
    } catch {
      // Session still opens cleanly if AI call fails
    }
  }

  return getTutorSession(sessionId)!
}

export function deleteTutorSession(sessionId: number): boolean {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const res = db
    .prepare('DELETE FROM tutor_sessions WHERE id = ? AND account_id = ? AND language = ?')
    .run(sessionId, accountId, language)
  return res.changes > 0
}

export async function sendTutorMessage(
  sessionId: number,
  rawText: string
): Promise<{ userMessage: TutorMessage; assistantMessage: TutorMessage; session: TutorSession }> {
  const text = (rawText || '').trim()
  if (!text) {
    throw new Error('Please enter a message before sending.')
  }

  const db = getDb()
  const existing = getTutorSession(sessionId)
  if (!existing) {
    throw new Error('Tutor session not found for current account/language.')
  }

  const userRes = db
    .prepare(`INSERT INTO tutor_messages (session_id, role, content) VALUES (?, 'user', ?)`)
    .run(sessionId, text)
  const userMessageRow = db
    .prepare('SELECT * FROM tutor_messages WHERE id = ?')
    .get(Number(userRes.lastInsertRowid)) as RawMessageRow

  const langMeta = resolveLanguageOption(existing.language)
  const settings = getAllSettings()
  const deckWords = existing.useDeckWords
    ? getScopedDeckPracticeWords(existing.accountId, existing.language, 6)
    : []

  const history = [
    ...(existing.messages || []).map((m) => ({ role: m.role, content: m.content })),
    { role: 'user' as const, content: text }
  ]

  let assistantPayload: TutorAiPayload | null = null
  let aiError: string | undefined

  try {
    assistantPayload = await callTutorAiProvider({
      langName: langMeta.name,
      nativeLanguage: settings.nativeLanguage || 'English',
      scenario: existing.scenario,
      level: existing.level,
      deckWords,
      history
    })
  } catch (err: any) {
    aiError = err?.message ? String(err.message) : 'Request failed'
  }

  if (!assistantPayload) {
    assistantPayload = await buildLiveTranslationCoachTurn(
      text,
      langMeta.code,
      langMeta.name,
      settings.nativeLanguage || 'English',
      aiError
    )
  }

  const asstRes = db
    .prepare(`
      INSERT INTO tutor_messages (session_id, role, content, native_translation, grammar_feedback, vocabulary_json, suggestions_json)
      VALUES (?, 'assistant', ?, ?, ?, ?, ?)
    `)
    .run(
      sessionId,
      assistantPayload.reply,
      assistantPayload.nativeTranslation,
      assistantPayload.grammarFeedback,
      JSON.stringify(assistantPayload.vocabularyUsed),
      JSON.stringify(assistantPayload.suggestedReplies)
    )

  db.prepare('UPDATE tutor_sessions SET updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(sessionId)

  const assistantMessageRow = db
    .prepare('SELECT * FROM tutor_messages WHERE id = ?')
    .get(Number(asstRes.lastInsertRowid)) as RawMessageRow

  return {
    userMessage: mapMessage(userMessageRow),
    assistantMessage: mapMessage(assistantMessageRow),
    session: getTutorSession(sessionId)!
  }
}
