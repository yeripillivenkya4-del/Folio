import React, { useEffect, useRef, useState } from 'react'
import {
  Headphones,
  Play,
  Pause,
  Square,
  Sparkles,
  Volume2,
  Languages,
  CheckCircle2,
  XCircle,
  Trash2,
  Clock,
  SkipForward
} from 'lucide-react'
import { PodcastEpisode } from '../../../shared/types'
import { useSettingsStore } from '../store/useSettingsStore'

const TOPIC_CHIPS = [
  'Deep Focus & Creativity',
  'Modern Architecture & Cities',
  'Science & Cosmic Curiosity',
  'Philosophy & Stoic Habits',
  'Travel & Cultural Nuance'
]

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5]

export const PodcastLab: React.FC = () => {
  const { settings } = useSettingsStore()
  const [topic, setTopic] = useState(TOPIC_CHIPS[0])
  const [level, setLevel] = useState('B2')
  const [isGenerating, setIsGenerating] = useState(false)

  const [episodes, setEpisodes] = useState<PodcastEpisode[]>([])
  const [activeEpisode, setActiveEpisode] = useState<PodcastEpisode | null>(null)

  const [isPlaying, setIsPlaying] = useState(false)
  const [activeLineIdx, setActiveLineIdx] = useState<number>(-1)
  const [playbackSpeed, setPlaybackSpeed] = useState(1)
  const [showTranslations, setShowTranslations] = useState(true)
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({})

  const playbackSessionRef = useRef(0)
  const playbackTimerRef = useRef<number | null>(null)

  const clearPlaybackTimer = () => {
    if (playbackTimerRef.current !== null) {
      window.clearTimeout(playbackTimerRef.current)
      playbackTimerRef.current = null
    }
  }

  useEffect(() => {
    let mounted = true
    window.api?.listPodcastEpisodes?.().then((list) => {
      if (!mounted) return
      setEpisodes(list || [])
      if (list?.length) setActiveEpisode(list[0])
    }).catch(() => {})

    return () => {
      mounted = false
      playbackSessionRef.current += 1
      clearPlaybackTimer()
      window.AndroidTTS?.stop?.()
      window.speechSynthesis?.cancel()
    }
  }, [])

  const stopPlayback = () => {
    playbackSessionRef.current += 1
    clearPlaybackTimer()
    window.AndroidTTS?.stop?.()
    window.speechSynthesis?.cancel()
    setIsPlaying(false)
    setActiveLineIdx(-1)
  }

  const speakLineAt = (episode: PodcastEpisode, idx: number, sessionId: number, speed: number) => {
    if (playbackSessionRef.current !== sessionId) return
    if (idx >= episode.lines.length) {
      setIsPlaying(false)
      setActiveLineIdx(-1)
      return
    }

    const line = episode.lines[idx]
    setActiveLineIdx(idx)

    if (window.AndroidTTS?.isAvailable?.()) {
      window.AndroidTTS.speak(line.text, settings.speechLang || 'en-US', speed)
      const estMs = Math.max(1500, Math.round((line.text.length * 68) / Math.max(0.5, speed)))
      clearPlaybackTimer()
      playbackTimerRef.current = window.setTimeout(() => speakLineAt(episode, idx + 1, sessionId, speed), estMs)
      return
    }

    if (!window.speechSynthesis) {
      clearPlaybackTimer()
      playbackTimerRef.current = window.setTimeout(() => speakLineAt(episode, idx + 1, sessionId, speed), 2400)
      return
    }

    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(line.text)
    utter.lang = settings.speechLang || 'en-US'
    utter.rate = speed
    utter.pitch = line.voiceRole === 'host' ? 1.08 : 0.92

    utter.onend = () => {
      if (playbackSessionRef.current !== sessionId) return
      speakLineAt(episode, idx + 1, sessionId, speed)
    }
    utter.onerror = () => {
      if (playbackSessionRef.current !== sessionId) return
      setIsPlaying(false)
    }

    window.speechSynthesis.speak(utter)
  }

  const handlePlayFrom = (idx = 0) => {
    if (!activeEpisode || activeEpisode.lines.length === 0) return
    const sessionId = playbackSessionRef.current + 1
    playbackSessionRef.current = sessionId
    setIsPlaying(true)
    speakLineAt(activeEpisode, idx, sessionId, playbackSpeed)
  }

  const handleTogglePlay = () => {
    if (isPlaying) {
      stopPlayback()
    } else {
      handlePlayFrom(activeLineIdx >= 0 ? activeLineIdx : 0)
    }
  }

  const handleGenerate = async () => {
    if (!window.api?.generatePodcastEpisode) return
    stopPlayback()
    setIsGenerating(true)
    try {
      const created = await window.api.generatePodcastEpisode({ topic, level, useDueWords: true })
      setEpisodes((prev) => [created, ...prev])
      setActiveEpisode(created)
      setSelectedAnswers({})
    } finally {
      setIsGenerating(false)
    }
  }

  const handleDelete = async (id: number) => {
    if (!window.api?.deletePodcastEpisode) return
    if (activeEpisode?.id === id) stopPlayback()
    await window.api.deletePodcastEpisode(id)
    setEpisodes((prev) => {
      const next = prev.filter((e) => e.id !== id)
      if (activeEpisode?.id === id) setActiveEpisode(next[0] || null)
      return next
    })
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-6 pb-24 md:pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight">
              AI Micro-Podcast Lab
            </h1>
            <span className="px-2 py-0.5 rounded-full bg-accent/15 text-accent text-[11px] font-semibold">
              Listening &amp; Transcripts
            </span>
          </div>
          <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
            Generate 2-minute two-host audio dialogues woven with your deck vocabulary and synced transcripts.
          </p>
        </div>
      </div>

      {/* Generator Bar */}
      <div className="bg-surface border border-line rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleGenerate()}
            placeholder="Enter any podcast topic..."
            className="flex-1 bg-bg-alt border border-line rounded-lg px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
          />
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className="bg-bg-alt border border-line rounded-lg px-3 py-2 text-xs font-mono text-ink focus:outline-none"
          >
            {['A2', 'B1', 'B2', 'C1', 'C2'].map((lvl) => (
              <option key={lvl} value={lvl}>CEFR {lvl}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={isGenerating}
            className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-1.5 shrink-0"
          >
            <Sparkles className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
            {isGenerating ? 'Producing...' : 'Generate Episode'}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {TOPIC_CHIPS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTopic(t)}
              className={`px-2.5 py-1 rounded-full text-[11px] border transition-colors ${
                topic === t
                  ? 'bg-ink text-bg border-ink'
                  : 'bg-bg-alt border-line text-ink-muted hover:text-ink'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Player + Transcript vs Episodes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-4">
          {activeEpisode ? (
            <>
              {/* Player Card */}
              <div className="bg-surface border border-line rounded-xl p-4 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-[11px] font-mono text-ink-muted">
                      <span className="px-2 py-0.5 rounded bg-bg-alt border border-line">{activeEpisode.level}</span>
                      <span>{activeEpisode.durationLabel}</span>
                      <span>•</span>
                      <span>{activeEpisode.aiGenerated ? 'AI Dialogue' : 'Offline Dialogue'}</span>
                    </div>
                    <h2 className="font-display text-lg font-bold text-ink mt-1">{activeEpisode.title}</h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowTranslations((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                      showTranslations ? 'bg-bg-alt border-ink/30 text-ink' : 'border-line text-ink-muted'
                    }`}
                  >
                    <Languages className="w-3.5 h-3.5" />
                    Translations
                  </button>
                </div>

                {/* Target Words */}
                {activeEpisode.targetWords.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-ink-muted mr-1">Featured words:</span>
                    {activeEpisode.targetWords.map((w) => (
                      <span
                        key={w}
                        className="px-2 py-0.5 rounded-md bg-accent/10 text-accent text-[11px] font-medium"
                      >
                        {w}
                      </span>
                    ))}
                  </div>
                )}

                {/* Audio Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-bg-alt border border-line rounded-xl p-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleTogglePlay}
                      className="w-9 h-9 rounded-full bg-accent text-accent-contrast flex items-center justify-center hover:opacity-90"
                      title={isPlaying ? 'Pause' : 'Play episode'}
                    >
                      {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={stopPlayback}
                      className="p-2 rounded-lg border border-line text-ink-muted hover:text-ink"
                      title="Stop"
                    >
                      <Square className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handlePlayFrom(
                          activeLineIdx >= 0 && activeLineIdx + 1 < activeEpisode.lines.length
                            ? activeLineIdx + 1
                            : 0
                        )
                      }
                      className="p-2 rounded-lg border border-line text-ink-muted hover:text-ink"
                      title="Next line"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-xs font-mono text-ink-muted ml-1">
                      {activeLineIdx >= 0 ? `Line ${activeLineIdx + 1}/${activeEpisode.lines.length}` : 'Ready'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    {SPEED_OPTIONS.map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => setPlaybackSpeed(spd)}
                        className={`px-2 py-1 rounded text-[11px] font-mono ${
                          playbackSpeed === spd ? 'bg-ink text-bg font-semibold' : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>

                {/* Synced Clickable Transcript */}
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {activeEpisode.lines.map((line, idx) => {
                    const isCurrent = idx === activeLineIdx
                    return (
                      <div
                        key={idx}
                        onClick={() => handlePlayFrom(idx)}
                        className={`p-3 rounded-xl border cursor-pointer transition-all ${
                          isCurrent
                            ? 'bg-accent/10 border-accent shadow-sm'
                            : 'bg-bg-alt/60 border-line hover:border-ink/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span
                            className={`text-[11px] font-semibold uppercase tracking-wider ${
                              line.voiceRole === 'host' ? 'text-accent' : 'text-amber-500'
                            }`}
                          >
                            {line.speaker}
                          </span>
                          <Volume2 className={`w-3.5 h-3.5 ${isCurrent ? 'text-accent animate-pulse' : 'text-ink-muted'}`} />
                        </div>
                        <p className="text-sm text-ink leading-relaxed">{line.text}</p>
                        {showTranslations && line.translation && (
                          <p className="text-xs text-ink-muted mt-1 italic">{line.translation}</p>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Comprehension Check */}
              {activeEpisode.questions.length > 0 && (
                <div className="bg-surface border border-line rounded-xl p-4 space-y-4">
                  <h3 className="font-display text-sm font-semibold text-ink">Listening Comprehension</h3>
                  {activeEpisode.questions.map((q, qIdx) => {
                    const picked = selectedAnswers[qIdx]
                    return (
                      <div key={qIdx} className="space-y-2 border-t border-line/60 pt-3 first:border-t-0 first:pt-0">
                        <p className="text-xs font-medium text-ink">{qIdx + 1}. {q.question}</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((opt, oIdx) => {
                            const isPicked = picked === oIdx
                            const isRight = q.correctIndex === oIdx
                            let cls = 'bg-bg-alt border-line text-ink hover:border-ink/40'
                            if (picked !== undefined) {
                              if (isRight) cls = 'bg-emerald-500/15 border-emerald-500/50 text-emerald-500'
                              else if (isPicked) cls = 'bg-red-500/15 border-red-500/50 text-red-500'
                            }
                            return (
                              <button
                                key={oIdx}
                                type="button"
                                onClick={() => setSelectedAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                                className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors flex items-center justify-between gap-2 ${cls}`}
                              >
                                <span>{opt}</span>
                                {picked !== undefined && isRight && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                                {picked !== undefined && isPicked && !isRight && <XCircle className="w-3.5 h-3.5 shrink-0" />}
                              </button>
                            )
                          })}
                        </div>
                        {picked !== undefined && q.explanation && (
                          <p className="text-[11px] text-ink-muted italic">{q.explanation}</p>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="bg-surface border border-line rounded-xl p-10 text-center space-y-2">
              <Headphones className="w-8 h-8 text-ink-muted/60 mx-auto" />
              <p className="text-sm font-medium text-ink">No episode loaded yet</p>
              <p className="text-xs text-ink-muted">
                Pick a topic above and click <strong>Generate Episode</strong> to create a custom dialogue using your deck words.
              </p>
            </div>
          )}
        </div>

        {/* Saved Episodes Sidebar */}
        <div className="lg:col-span-4 bg-surface border border-line rounded-xl p-4 space-y-3">
          <h3 className="font-display text-sm font-semibold text-ink flex items-center gap-2">
            <Clock className="w-4 h-4 text-ink-muted" />
            Saved Episodes ({episodes.length})
          </h3>
          {episodes.length === 0 ? (
            <p className="text-xs text-ink-muted">Generated episodes are saved here for offline replay.</p>
          ) : (
            <div className="space-y-2 max-h-[520px] overflow-y-auto">
              {episodes.map((ep) => (
                <div
                  key={ep.id}
                  onClick={() => {
                    stopPlayback()
                    setActiveEpisode(ep)
                    setSelectedAnswers({})
                  }}
                  className={`p-3 rounded-xl border cursor-pointer transition-colors flex items-start justify-between gap-2 ${
                    activeEpisode?.id === ep.id
                      ? 'bg-bg-alt border-accent'
                      : 'border-line hover:border-ink/30'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-ink truncate">{ep.title}</div>
                    <div className="text-[11px] text-ink-muted font-mono mt-0.5">
                      {ep.level} · {ep.durationLabel} · {ep.lines.length} lines
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleDelete(ep.id)
                    }}
                    className="p-1 text-ink-muted hover:text-red-500 shrink-0"
                    title="Delete episode"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
