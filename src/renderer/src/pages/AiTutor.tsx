import React, { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  MessageSquare,
  Plus,
  Send,
  Volume2,
  Trash2,
  Sparkles,
  Languages,
  Loader2,
  BookOpen,
  Settings,
  Check,
  X
} from 'lucide-react'
import { TutorSession, TutorMessage } from '../../../shared/types'
import { CEFR_LEVELS } from '../../../shared/constants'
import { resolveLanguageOption } from '../../../shared/languages'
import { useSettingsStore } from '../store/useSettingsStore'
import { useWordStore } from '../store/useWordStore'
import { useSpeech } from '../hooks/useSpeech'

interface WordInspectorState {
  word: string
  loading: boolean
  meaning?: string
  translation?: string
  partOfSpeech?: string
  saved?: boolean
}

export const AiTutor: React.FC = () => {
  const navigate = useNavigate()
  const { settings, workspaceVersion } = useSettingsStore()
  const { addWord } = useWordStore()
  const { speak } = useSpeech()

  const activeLang = resolveLanguageOption(settings.targetLanguage)
  const hasAiConfigured = Boolean(settings.aiApiKey?.trim() || settings.aiBaseUrl?.trim())

  const [sessions, setSessions] = useState<TutorSession[]>([])
  const [activeSession, setActiveSession] = useState<TutorSession | null>(null)
  const [newScenarioOpen, setNewScenarioOpen] = useState(false)
  const [scenarioInput, setScenarioInput] = useState('')
  const [sessionLevel, setSessionLevel] = useState<string>(
    settings.selectedLevel && settings.selectedLevel !== 'ALL' ? settings.selectedLevel : 'B1'
  )
  const [useDeckWords, setUseDeckWords] = useState(true)
  const [creating, setCreating] = useState(false)

  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showTranslations, setShowTranslations] = useState(true)
  const [inspector, setInspector] = useState<WordInspectorState | null>(null)
  const [savedVocabWords, setSavedVocabWords] = useState<Set<string>>(new Set())

  const chatEndRef = useRef<HTMLDivElement>(null)

  const loadSessions = async (selectId?: number) => {
    if (!window.api?.listTutorSessions) return
    const list = await window.api.listTutorSessions()
    setSessions(list)
    const targetId = selectId ?? list[0]?.id
    if (targetId && window.api?.getTutorSession) {
      const full = await window.api.getTutorSession(targetId)
      setActiveSession(full)
    } else {
      setActiveSession(null)
    }
  }

  useEffect(() => {
    setInspector(null)
    setError(null)
    setNewScenarioOpen(false)
    loadSessions()
  }, [workspaceVersion])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [activeSession?.messages?.length])

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!window.api?.createTutorSession || creating) return
    const cleanScenario = scenarioInput.trim() || `Everyday ${activeLang.name} Conversation`
    setCreating(true)
    setError(null)
    try {
      const created = await window.api.createTutorSession({
        scenario: cleanScenario,
        level: sessionLevel,
        useDeckWords
      })
      setScenarioInput('')
      setNewScenarioOpen(false)
      await loadSessions(created.id)
    } catch (err: any) {
      setError(err?.message || 'Failed to create tutor session.')
    } finally {
      setCreating(false)
    }
  }

  const handleSend = async (textOverride?: string) => {
    const content = (textOverride ?? draft).trim()
    if (!content || sending || !window.api?.sendTutorMessage) return

    setError(null)
    setSending(true)
    if (!textOverride) setDraft('')

    try {
      let targetSessionId = activeSession?.id
      if (!targetSessionId) {
        const created = await window.api.createTutorSession({
          scenario: `Free ${activeLang.name} Practice`,
          level: sessionLevel,
          useDeckWords
        })
        targetSessionId = created.id
      }
      const res = await window.api.sendTutorMessage(targetSessionId, content)
      setActiveSession(res.session)
      await loadSessions(res.session.id)
    } catch (err: any) {
      setError(err?.message || 'Could not send message.')
    } finally {
      setSending(false)
    }
  }

  const handleInspectWord = async (rawToken: string) => {
    const clean = rawToken.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '').trim()
    if (clean.length < 2 || !window.api?.lookupWord) return
    setInspector({ word: clean, loading: true })
    try {
      const res = await window.api.lookupWord(clean, activeLang.code)
      setInspector({
        word: res?.word || clean,
        loading: false,
        meaning: res?.meaning || 'No dictionary definition found.',
        translation: res?.translation,
        partOfSpeech: res?.part_of_speech
      })
    } catch {
      setInspector({
        word: clean,
        loading: false,
        meaning: 'Could not look up word right now.'
      })
    }
  }

  const handleSaveInspected = async (wordStr: string, meaningStr: string, posStr?: string, transStr?: string) => {
    await addWord({
      word: wordStr,
      part_of_speech: posStr || 'word',
      meaning: meaningStr,
      translation: transStr || '',
      level: sessionLevel
    })
    setSavedVocabWords((prev) => new Set(prev).add(wordStr.toLowerCase()))
    if (inspector && inspector.word.toLowerCase() === wordStr.toLowerCase()) {
      setInspector((prev) => (prev ? { ...prev, saved: true } : prev))
    }
  }

  const renderClickableText = (content: string) => {
    const tokens = content.split(/(\s+)/)
    return tokens.map((tok, i) => {
      if (!tok.trim() || !/\p{L}/u.test(tok)) {
        return <React.Fragment key={i}>{tok}</React.Fragment>
      }
      return (
        <button
          key={i}
          type="button"
          onClick={() => handleInspectWord(tok)}
          className="hover:underline decoration-ink-muted underline-offset-4 cursor-pointer text-left"
          title={`Click to look up "${tok.replace(/[^\p{L}]/gu, '')}"`}
        >
          {tok}
        </button>
      )
    })
  }

  return (
    <div className="p-4 sm:p-6 lg:p-7 max-w-7xl mx-auto min-h-[calc(100dvh-3.5rem)] lg:h-[calc(100dvh-3rem)] flex flex-col gap-4 sm:gap-5 animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-line flex-shrink-0">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-mono font-semibold uppercase tracking-widest px-2 py-0.5 rounded bg-bg-alt border border-line text-ink-2">
              {activeLang.badge} · {activeLang.name}
            </span>
            <span className="text-[11px] font-mono text-ink-muted">
              {hasAiConfigured ? 'AI Roleplay Provider Active' : 'Live Translation & Wiktionary Coach'}
            </span>
          </div>
          <h1 className="font-display text-2xl font-bold text-ink tracking-tight">
            Conversation &amp; Roleplay Tutor
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTranslations((v) => !v)}
            className={`h-8 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors ${
              showTranslations
                ? 'bg-accent text-accent-contrast border-ink'
                : 'bg-surface border-line text-ink-2 hover:text-ink'
            }`}
          >
            <Languages className="w-3.5 h-3.5" />
            <span>Translations</span>
          </button>
          {!hasAiConfigured && (
            <button
              type="button"
              onClick={() => navigate('/settings')}
              className="h-8 px-3 rounded-lg bg-surface border border-line hover:border-ink-muted text-xs font-medium text-ink flex items-center gap-1.5"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Connect AI Key</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setNewScenarioOpen((v) => !v)}
            className="h-8 px-3.5 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Scenario</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Sessions Rail */}
        <div className="lg:col-span-4 flex flex-col gap-3 min-h-0">
          {newScenarioOpen && (
            <form onSubmit={handleCreateSession} className="bento-card rounded-2xl p-4 space-y-3 flex-shrink-0">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-ink">Start {activeLang.name} Scenario</p>
                <button
                  type="button"
                  onClick={() => setNewScenarioOpen(false)}
                  className="text-ink-muted hover:text-ink"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                type="text"
                required
                autoFocus
                value={scenarioInput}
                onChange={(e) => setScenarioInput(e.target.value)}
                placeholder={`Type any roleplay (e.g. Ordering at a café, Doctor visit, Debate)...`}
                className="w-full bg-bg-alt border border-line rounded-lg px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink-muted"
              />
              <div className="flex items-center justify-between gap-2">
                <select
                  value={sessionLevel}
                  onChange={(e) => setSessionLevel(e.target.value)}
                  className="bg-bg-alt border border-line rounded-lg px-2.5 py-1.5 text-xs text-ink"
                >
                  {CEFR_LEVELS.filter((l) => l !== 'ALL').map((l) => (
                    <option key={l} value={l}>
                      Level {l}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-1.5 text-[11px] text-ink-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useDeckWords}
                    onChange={(e) => setUseDeckWords(e.target.checked)}
                    className="accent-ink"
                  />
                  <span>Weave my deck words</span>
                </label>
              </div>
              <button
                type="submit"
                disabled={creating}
                className="w-full py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 disabled:opacity-50"
              >
                {creating ? 'Starting...' : 'Create Session'}
              </button>
            </form>
          )}

          <div className="bento-card rounded-2xl p-3 flex-1 overflow-y-auto space-y-1.5">
            <p className="px-2 py-1 text-[10px] font-mono uppercase tracking-widest text-ink-muted">
              {activeLang.name} Sessions ({sessions.length})
            </p>
            {sessions.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <MessageSquare className="w-6 h-6 text-ink-muted mx-auto" />
                <p className="text-xs text-ink-muted leading-relaxed">
                  No conversations yet for {activeLang.name}. Start a scenario or type below to practice.
                </p>
              </div>
            ) : (
              sessions.map((s) => {
                const isCurrent = s.id === activeSession?.id
                return (
                  <div
                    key={s.id}
                    onClick={() => window.api?.getTutorSession?.(s.id).then(setActiveSession)}
                    className={`p-3 rounded-xl border cursor-pointer flex items-center justify-between gap-2 transition-colors ${
                      isCurrent
                        ? 'bg-bg-alt border-line text-ink'
                        : 'bg-transparent border-transparent hover:bg-bg-alt text-ink-2'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink truncate">{s.title}</p>
                      <p className="text-[10px] font-mono text-ink-muted mt-0.5 truncate">
                        {s.level} · {s.messageCount || 0} msgs
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async (e) => {
                        e.stopPropagation()
                        await window.api?.deleteTutorSession?.(s.id)
                        await loadSessions(isCurrent ? undefined : activeSession?.id)
                      }}
                      className="p-1.5 rounded-md text-ink-muted hover:text-again transition-colors flex-shrink-0"
                      title="Delete session"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )
              })
            )}
          </div>
        </div>

        {/* Right: Chat Canvas & Word Inspector */}
        <div className="lg:col-span-8 flex flex-col gap-3 min-h-0">
          {/* Inline Click-to-Inspect Word Bar */}
          {inspector && (
            <div className="bento-card rounded-xl px-4 py-3 flex items-center justify-between gap-3 flex-shrink-0">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-display text-sm font-bold text-ink">{inspector.word}</span>
                  {inspector.partOfSpeech && (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-bg-alt border border-line text-ink-muted">
                      {inspector.partOfSpeech}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => speak(inspector.word)}
                    className="p-1 rounded text-ink-muted hover:text-ink"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                {inspector.loading ? (
                  <p className="text-xs text-ink-muted mt-0.5">Looking up live definition...</p>
                ) : (
                  <p className="text-xs text-ink-2 truncate mt-0.5">
                    {inspector.meaning}
                    {inspector.translation ? ` · ${settings.nativeLanguage}: ${inspector.translation}` : ''}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                {!inspector.loading && inspector.meaning && (
                  <button
                    type="button"
                    disabled={inspector.saved}
                    onClick={() =>
                      handleSaveInspected(
                        inspector.word,
                        inspector.meaning!,
                        inspector.partOfSpeech,
                        inspector.translation
                      )
                    }
                    className="px-2.5 py-1 rounded-md bg-accent text-accent-contrast text-[11px] font-semibold flex items-center gap-1 disabled:opacity-60"
                  >
                    {inspector.saved ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                    <span>{inspector.saved ? 'Saved' : 'Save'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigate(`/grammar?word=${encodeURIComponent(inspector.word)}`)}
                  className="px-2.5 py-1 rounded-md bg-bg-alt border border-line hover:border-ink-muted text-[11px] font-medium text-ink flex items-center gap-1"
                >
                  <BookOpen className="w-3 h-3" />
                  <span>Grammar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspector(null)}
                  className="p-1 text-ink-muted hover:text-ink"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Message Feed */}
          <div className="bento-card rounded-2xl p-5 flex-1 overflow-y-auto space-y-4">
            {!activeSession || (activeSession.messages?.length || 0) === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-3 py-10">
                <Sparkles className="w-8 h-8 text-ink-muted" />
                <h2 className="font-display text-lg font-bold text-ink">
                  {activeSession
                    ? `${activeSession.title}`
                    : `Practice real ${activeLang.name} conversation`}
                </h2>
                <p className="text-xs text-ink-muted max-w-md leading-relaxed">
                  {hasAiConfigured
                    ? `Write anything in ${activeLang.name} (or your native language). Your tutor responds in character, checks grammar, and weaves in words from your deck.`
                    : `Send any phrase below for live ${settings.nativeLanguage} ⇄ ${activeLang.name} translation, Wiktionary lookup, and TTS pronunciation — or connect OpenAI, Gemini, or local Ollama in Settings for full AI roleplay.`}
                </p>
              </div>
            ) : (
              activeSession.messages?.map((msg: TutorMessage) => {
                const isUser = msg.role === 'user'
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} space-y-1.5`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-2 ${
                        isUser
                          ? 'bg-accent text-accent-contrast'
                          : 'bg-bg-alt border border-line text-ink'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1">
                          {isUser ? msg.content : renderClickableText(msg.content)}
                        </div>
                        {!isUser && (
                          <button
                            type="button"
                            onClick={() => speak(msg.content)}
                            className="p-1 rounded text-ink-muted hover:text-ink flex-shrink-0"
                            title="Listen"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {!isUser && showTranslations && msg.nativeTranslation && (
                        <p className="text-xs text-ink-muted pt-1.5 border-t border-line">
                          {msg.nativeTranslation}
                        </p>
                      )}
                    </div>

                    {!isUser && msg.grammarFeedback && (
                      <div className="max-w-[85%] rounded-xl px-3.5 py-2 bg-surface border border-line text-xs text-ink-2">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted mr-1.5">
                          Coach:
                        </span>
                        {msg.grammarFeedback}
                      </div>
                    )}

                    {!isUser && msg.vocabularyUsed && msg.vocabularyUsed.length > 0 && (
                      <div className="max-w-[85%] flex flex-wrap gap-1.5">
                        {msg.vocabularyUsed.map((v, idx) => {
                          const isSaved = savedVocabWords.has(v.word.toLowerCase())
                          return (
                            <button
                              key={`${v.word}_${idx}`}
                              type="button"
                              onClick={() =>
                                handleSaveInspected(v.word, v.meaning, v.partOfSpeech)
                              }
                              className="px-2.5 py-1 rounded-lg bg-bg-alt border border-line hover:border-ink-muted text-[11px] text-ink flex items-center gap-1.5 transition-colors"
                              title={v.meaning}
                            >
                              <span className="font-semibold">{v.word}</span>
                              <span className="text-ink-muted truncate max-w-[140px]">— {v.meaning}</span>
                              {isSaved ? (
                                <Check className="w-3 h-3 text-ink" />
                              ) : (
                                <Plus className="w-3 h-3 text-ink-muted" />
                              )}
                            </button>
                          )
                        })}
                      </div>
                    )}

                    {!isUser && msg.suggestedReplies && msg.suggestedReplies.length > 0 && (
                      <div className="max-w-[85%] flex flex-wrap gap-1.5">
                        {msg.suggestedReplies.map((sr, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => handleSend(sr)}
                            className="px-2.5 py-1 rounded-full bg-surface border border-line hover:border-ink-muted text-[11px] text-ink-2 hover:text-ink transition-colors"
                          >
                            {sr}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })
            )}
            <div ref={chatEndRef} />
          </div>

          {error && (
            <div className="px-4 py-2.5 rounded-xl bg-again/10 border border-again text-again text-xs flex-shrink-0">
              {error}
            </div>
          )}

          {/* Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              handleSend()
            }}
            className="flex items-center gap-2 flex-shrink-0"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              disabled={sending}
              placeholder={`Write a message in ${activeLang.name} or ${settings.nativeLanguage}...`}
              className="flex-1 h-11 px-4 rounded-xl bg-surface border border-line text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink-muted"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="h-11 px-5 rounded-xl bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 disabled:opacity-40 flex items-center gap-2 transition-opacity"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{sending ? 'Sending...' : 'Send'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
