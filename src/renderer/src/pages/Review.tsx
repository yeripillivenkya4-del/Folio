import React, { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CheckCircle2,
  ArrowRight,
  LifeBuoy,
  Repeat,
  Volume2,
  GitFork,
  ShieldCheck,
  Sparkles,
  RotateCcw,
  SlidersHorizontal
} from 'lucide-react'
import { Word, ChapterSummary, PackSummary } from '../../../shared/types'
import { CEFR_LEVELS } from '../../../shared/constants'
import { useWordStore } from '../store/useWordStore'
import { useStatsStore } from '../store/useStatsStore'
import { useSpeech } from '../hooks/useSpeech'
import { Flashcard } from '../components/Flashcard'
import { WordConstellationModal } from '../components/WordConstellationModal'
import { celebrateCompletion } from '../utils/celebrate'

export const Review: React.FC = () => {
  const navigate = useNavigate()
  const { dueReviews, loadDueReviews, submitReview } = useWordStore()
  const { loadStats } = useStatsStore()
  const { speak } = useSpeech()

  const [tab, setTab] = useState<'due' | 'leeches' | 'custom'>('due')

  // Due Queue controls & session stats
  const [chaptersList, setChaptersList] = useState<ChapterSummary[]>([])
  const [packsList, setPacksList] = useState<PackSummary[]>([])
  const [dueChapter, setDueChapter] = useState<string>('ALL')
  const [dueLevel, setDueLevel] = useState<string>('ALL')
  const [dueSort, setDueSort] = useState<'overdue' | 'hardest' | 'random'>('overdue')
  const [dueCap, setDueCap] = useState<number>(0) // 0 = all
  const [sessionReviewed, setSessionReviewed] = useState(0)
  const [sessionPassed, setSessionPassed] = useState(0)

  // Custom Cram Deck state
  const [cramLevel, setCramLevel] = useState('ALL')
  const [cramChapter, setCramChapter] = useState('ALL')
  const [cramPack, setCramPack] = useState('ALL')
  const [cramStatus, setCramStatus] = useState('ALL')
  const [cramLimit, setCramLimit] = useState(20)
  const [cramRecordSrs, setCramRecordSrs] = useState(false)
  const [cramWords, setCramWords] = useState<Word[]>([])
  const [cramIdx, setCramIdx] = useState(0)
  const [cramDone, setCramDone] = useState(false)

  // Due Queue state
  const [index, setIndex] = useState(0)
  const [completed, setCompleted] = useState(false)

  // Leech Rescue state (user-defined thresholds)
  const [minLapses, setMinLapses] = useState<number>(2)
  const [maxEase, setMaxEase] = useState<number>(2.1)
  const [leeches, setLeeches] = useState<Word[]>([])
  const [graphWord, setGraphWord] = useState<string | null>(null)

  // Leech Recovery Drill state
  const [drillActive, setDrillActive] = useState(false)
  const [drillIdx, setDrillIdx] = useState(0)
  const [drillInput, setDrillInput] = useState('')
  const [drillChecked, setDrillChecked] = useState(false)
  const [drillCorrect, setDrillCorrect] = useState(false)
  const [drillHintShown, setDrillHintShown] = useState(false)
  const [drillScore, setDrillScore] = useState(0)
  const [drillFinished, setDrillFinished] = useState(false)

  const loadLeeches = async (l = minLapses, e = maxEase) => {
    if (window.api?.getLeechWords) {
      const list = await window.api.getLeechWords(l, e)
      setLeeches(list)
    }
  }

  const updateMinLapses = (val: number) => {
    const clamped = Math.max(1, Math.min(50, Math.round(val)))
    setMinLapses(clamped)
    if (window.api?.setSetting) {
      window.api.setSetting('leechMinLapses', String(clamped))
    }
  }

  const updateMaxEase = (val: number) => {
    const clamped = Math.max(1.3, Math.min(2.5, Number(val.toFixed(1))))
    setMaxEase(clamped)
    if (window.api?.setSetting) {
      window.api.setSetting('leechMaxEase', String(clamped))
    }
  }

  useEffect(() => {
    loadDueReviews()
    if (window.api?.getChapters) {
      window.api.getChapters().then(setChaptersList).catch(() => {})
    }
    if (window.api?.getPacksSummary) {
      window.api.getPacksSummary().then(setPacksList).catch(() => {})
    }
    if (window.api?.getSetting) {
      Promise.all([
        window.api.getSetting('leechMinLapses'),
        window.api.getSetting('leechMaxEase')
      ])
        .then(([savedLapses, savedEase]) => {
          const l = savedLapses ? parseInt(savedLapses, 10) : NaN
          const e = savedEase ? parseFloat(savedEase) : NaN
          if (!isNaN(l) && l >= 1) setMinLapses(l)
          if (!isNaN(e) && e >= 1.3 && e <= 2.5) setMaxEase(e)
        })
        .catch(() => {})
    }
  }, [])

  useEffect(() => {
    loadLeeches(minLapses, maxEase)
  }, [minLapses, maxEase])

  const [randomSeed] = useState(() => Math.random())

  const queue = useMemo(() => {
    let list = [...dueReviews]
    if (dueLevel !== 'ALL') {
      list = list.filter((w) => w.level === dueLevel)
    }
    if (dueChapter !== 'ALL') {
      list = list.filter((w) => (w.chapter || '').trim() === dueChapter)
    }
    if (dueSort === 'hardest') {
      list.sort((a, b) => (a.ease_factor ?? 2.5) - (b.ease_factor ?? 2.5))
    } else if (dueSort === 'random') {
      // Deterministic per-session order so removing a reviewed card doesn't reshuffle remaining cards
      list.sort((a, b) => {
        const ha = Math.sin(a.id * 12.9898 + randomSeed * 78.233) * 43758.5453
        const hb = Math.sin(b.id * 12.9898 + randomSeed * 78.233) * 43758.5453
        return (ha - Math.floor(ha)) - (hb - Math.floor(hb))
      })
    }
    return dueCap > 0 ? list.slice(0, dueCap) : list
  }, [dueReviews, dueLevel, dueChapter, dueSort, dueCap, randomSeed])

  useEffect(() => {
    setIndex(0)
    setCompleted(false)
  }, [dueLevel, dueChapter, dueSort, dueCap])

  const handleRate = async (quality: number) => {
    if (!queue[index]) return
    const wasLastCard = queue.length <= 1

    setSessionReviewed((r) => r + 1)
    if (quality >= 3) setSessionPassed((p) => p + 1)

    await submitReview(queue[index].id, quality, 'flashcard')
    await loadLeeches(minLapses, maxEase)

    if (wasLastCard) {
      setCompleted(true)
      celebrateCompletion()
      loadStats()
    } else {
      setIndex((prev) => Math.min(prev, queue.length - 2))
    }
  }

  const handleRescueSingle = async (wordId: number) => {
    if (!window.api?.rescueWord) return
    await window.api.rescueWord(wordId)
    await loadLeeches(minLapses, maxEase)
    await loadDueReviews()
    loadStats()
  }

  const startRecoveryDrill = () => {
    if (leeches.length === 0) return
    setDrillActive(true)
    setDrillIdx(0)
    setDrillInput('')
    setDrillChecked(false)
    setDrillCorrect(false)
    setDrillHintShown(false)
    setDrillScore(0)
    setDrillFinished(false)
  }

  const currentDrillWord = leeches[drillIdx]

  const handleCheckDrill = (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentDrillWord || drillChecked || !drillInput.trim()) return

    const ok = drillInput.trim().toLowerCase() === currentDrillWord.word.trim().toLowerCase()
    setDrillCorrect(ok)
    setDrillChecked(true)
    if (ok) {
      setDrillScore((s) => s + 1)
      submitReview(currentDrillWord.id, 4, 'leech-drill')
      if (window.api?.rescueWord) {
        window.api.rescueWord(currentDrillWord.id)
      }
    } else {
      submitReview(currentDrillWord.id, 1, 'leech-drill')
    }
  }

  const handleNextDrill = async () => {
    if (drillIdx + 1 < leeches.length) {
      setDrillIdx((i) => i + 1)
      setDrillInput('')
      setDrillChecked(false)
      setDrillCorrect(false)
      setDrillHintShown(false)
    } else {
      setDrillFinished(true)
      celebrateCompletion()
      await loadLeeches(minLapses, maxEase)
      await loadDueReviews()
      loadStats()
    }
  }

  const maskExampleSentence = (w: Word): string | null => {
    if (!w.example) return null
    const escaped = w.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return w.example.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), '________')
  }

  const currentWord = queue[index]

  return (
    <div className="px-4 py-3.5 sm:px-6 sm:py-4 max-w-6xl mx-auto space-y-3.5 sm:space-y-4 animate-in fade-in duration-150">
      {/* Header + Segmented Mode Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 pb-2.5 md:pb-3 md:border-b border-line">
        <div className="hidden md:block">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink tracking-tight">
            Spaced Review
          </h1>
          <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
            {tab === 'due'
              ? 'Adaptive spaced repetition queue'
              : 'Targeted recovery for words you repeatedly miss'}
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="w-full sm:w-auto grid grid-cols-3 sm:flex items-center gap-1 bg-bg-alt border border-line p-1 rounded-xl sm:rounded-lg">
            <button
              type="button"
              onClick={() => {
                setTab('due')
                setDrillActive(false)
              }}
              className={`px-2 sm:px-3 py-2 sm:py-1.5 rounded-lg sm:rounded-md text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === 'due'
                  ? 'bg-accent text-accent-contrast font-semibold'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Repeat className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="truncate">Due ({queue.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('leeches')
                loadLeeches(minLapses, maxEase)
              }}
              className={`px-2 sm:px-3 py-2 sm:py-1.5 rounded-lg sm:rounded-md text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === 'leeches'
                  ? 'bg-accent text-accent-contrast font-semibold'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <LifeBuoy className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="truncate">Leeches ({leeches.length})</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                setTab('custom')
                setDrillActive(false)
                if (window.api?.getCustomDrillWords) {
                  const rows = await window.api.getCustomDrillWords({
                    level: cramLevel,
                    chapter: cramChapter,
                    pack: cramPack,
                    status: cramStatus,
                    limit: cramLimit
                  })
                  setCramWords(rows)
                  setCramIdx(0)
                  setCramDone(false)
                }
              }}
              className={`px-2 sm:px-3 py-2 sm:py-1.5 rounded-lg sm:rounded-md text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === 'custom'
                  ? 'bg-accent text-accent-contrast font-semibold'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="truncate">Cram</span>
            </button>
          </div>
        </div>
      </div>

      {tab === 'due' ? (
        /* STANDARD DUE QUEUE */
        <div className="space-y-3">
          {dueReviews.length > 0 && (
            <div className="bento-card rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={dueLevel}
                  onChange={(e) => setDueLevel(e.target.value)}
                  className="h-8 bg-bg-alt border border-line text-ink text-xs font-medium rounded-lg px-2.5 focus:outline-none cursor-pointer"
                >
                  {CEFR_LEVELS.map((l) => (
                    <option key={l} value={l}>{l === 'ALL' ? 'All Levels' : `Level ${l}`}</option>
                  ))}
                </select>

                {chaptersList.length > 0 && (
                  <select
                    value={dueChapter}
                    onChange={(e) => setDueChapter(e.target.value)}
                    className="h-8 bg-bg-alt border border-line text-ink text-xs font-medium rounded-lg px-2.5 focus:outline-none cursor-pointer max-w-[170px]"
                  >
                    <option value="ALL">All Chapters</option>
                    {chaptersList.map((ch) => (
                      <option key={ch.id} value={ch.name}>{ch.name}</option>
                    ))}
                  </select>
                )}

                <select
                  value={dueSort}
                  onChange={(e) => setDueSort(e.target.value as any)}
                  className="h-8 bg-bg-alt border border-line text-ink text-xs font-medium rounded-lg px-2.5 focus:outline-none cursor-pointer"
                >
                  <option value="overdue">Order: Most Overdue</option>
                  <option value="hardest">Order: Hardest Ease</option>
                  <option value="random">Order: Shuffled</option>
                </select>

                <div className="flex items-center gap-1.5 h-8 bg-bg-alt border border-line rounded-lg px-2 text-xs font-mono">
                  <span className="text-[10px] uppercase text-ink-muted">Cap:</span>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={dueCap}
                    onChange={(e) => {
                      const n = parseInt(e.target.value, 10)
                      if (!isNaN(n)) setDueCap(Math.max(0, Math.min(500, n)))
                    }}
                    className="w-12 bg-surface border border-line rounded px-1 py-0.5 text-center text-xs text-ink focus:outline-none"
                    title="Session card limit (0 = All due)"
                  />
                  <button
                    type="button"
                    onClick={() => setDueCap(0)}
                    className={`px-1.5 py-0.5 rounded text-[10px] transition-colors ${
                      dueCap === 0 ? 'bg-accent text-accent-contrast font-semibold' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    All ({dueReviews.length})
                  </button>
                </div>
              </div>

              {sessionReviewed > 0 && (
                <span className="text-[11px] font-mono text-ink-muted px-2">
                  Session: {sessionReviewed} reviewed · {Math.round((sessionPassed / sessionReviewed) * 100)}% recall
                </span>
              )}
            </div>
          )}

          {queue.length === 0 ? (
          <div className="p-16 text-center rounded-2xl bg-surface border border-line space-y-4">
            <div className="w-12 h-12 rounded-xl bg-bg-alt border border-line text-ink flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-xl font-bold text-ink">
                {dueReviews.length > 0 ? 'No due cards match this filter' : 'All caught up'}
              </h2>
              <p className="text-sm text-ink-muted max-w-sm mx-auto leading-relaxed">
                {dueReviews.length > 0
                  ? 'Clear or adjust the Level / Chapter filter above to resume your due queue.'
                  : 'No cards are due for review right now. Spaced intervals are on schedule.'}
              </p>
            </div>
            <div className="flex justify-center gap-3 pt-2 flex-wrap">
              <button
                onClick={() => navigate('/daily')}
                className="px-5 py-2.5 bg-accent text-accent-contrast font-semibold rounded-lg text-sm hover:opacity-85 transition-opacity flex items-center gap-1.5"
              >
                <span>Learn Daily Words</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              {leeches.length > 0 && (
                <button
                  onClick={() => setTab('leeches')}
                  className="px-4 py-2.5 bg-bg-alt hover:bg-raised text-ink rounded-lg text-sm font-medium border border-line transition-colors flex items-center gap-1.5"
                >
                  <LifeBuoy className="w-4 h-4" />
                  <span>Rescue {leeches.length} Hard Words</span>
                </button>
              )}
              <button
                onClick={() => navigate('/quiz')}
                className="px-4 py-2.5 bg-bg-alt hover:bg-raised text-ink rounded-lg text-sm font-medium border border-line transition-colors"
              >
                Practice Quiz
              </button>
            </div>
          </div>
        ) : completed ? (
          <div className="p-16 text-center rounded-2xl bg-surface border border-line space-y-5">
            <div className="w-12 h-12 bg-accent text-accent-contrast rounded-xl flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h2 className="font-display text-2xl font-bold text-ink">Review Session Complete</h2>
              <p className="text-sm text-ink-2 max-w-sm mx-auto leading-relaxed">
                Successfully reviewed {queue.length} cards. Next review dates have been saved.
              </p>
            </div>
            <div className="flex justify-center gap-3 pt-2">
              <button
                onClick={() => navigate('/')}
                className="px-4 py-2.5 rounded-lg bg-bg-alt hover:bg-raised text-ink text-sm font-medium border border-line transition-colors"
              >
                Dashboard
              </button>
              <button
                onClick={() => navigate('/quiz')}
                className="px-5 py-2.5 bg-accent text-accent-contrast font-semibold rounded-lg text-sm hover:opacity-85 flex items-center gap-1.5 transition-opacity"
              >
                <span>Take Quiz</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : currentWord ? (
          <div className="space-y-3.5">
            <div className="max-w-xl mx-auto space-y-1.5">
              <div className="flex justify-between text-xs text-ink-muted font-mono">
                <span>CARD {index + 1} OF {queue.length}</span>
                <span className="text-ink font-semibold">{Math.round(((index + 1) / queue.length) * 100)}%</span>
              </div>
              <div className="w-full bg-bg-alt border border-line h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-accent h-full rounded-full transition-all duration-300"
                  style={{ width: `${((index + 1) / queue.length) * 100}%` }}
                />
              </div>
            </div>

            <Flashcard word={currentWord} onRate={handleRate} showRatingButtons={true} />
          </div>
        ) : null}
        </div>
      ) : (
        /* LEECH RESCUE DECK */
        <div className="space-y-6">
          {/* User-defined Sensitivity Bar */}
          <div className="bento-card rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-widest text-ink-muted mb-1">
                  Min Missed Lapses
                </label>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => updateMinLapses(n)}
                      className={`px-2.5 py-1 rounded text-xs font-mono border transition-colors ${
                        minLapses === n
                          ? 'bg-accent text-accent-contrast border-ink font-semibold'
                          : 'bg-bg-alt border-line text-ink-muted hover:text-ink'
                      }`}
                    >
                      {n}+
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={minLapses}
                    onChange={(e) => {
                      const n = parseInt(e.target.value, 10)
                      if (!isNaN(n)) updateMinLapses(n)
                    }}
                    className="w-12 bg-bg-alt border border-line rounded py-1 text-xs font-mono text-center text-ink focus:outline-none focus:border-ink/40"
                    title="Custom minimum lapses threshold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase tracking-widest text-ink-muted mb-1">
                  Low Ease Threshold
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min="1.4"
                    max="2.4"
                    step="0.1"
                    value={maxEase}
                    onChange={(e) => updateMaxEase(parseFloat(e.target.value))}
                    className="w-28 accent-current cursor-pointer"
                  />
                  <span className="text-xs font-mono font-semibold text-ink w-10">
                    &le; {maxEase.toFixed(1)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {drillActive ? (
                <button
                  type="button"
                  onClick={() => setDrillActive(false)}
                  className="px-4 py-2 rounded-lg bg-surface border border-line text-xs font-medium text-ink hover:bg-bg-alt"
                >
                  Exit Drill
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startRecoveryDrill}
                  disabled={leeches.length === 0}
                  className="px-5 py-2.5 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 disabled:opacity-40 transition-opacity flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Start Recovery Drill ({leeches.length})</span>
                </button>
              )}
            </div>
          </div>

          {leeches.length === 0 ? (
            <div className="bento-card rounded-2xl p-14 text-center space-y-3">
              <ShieldCheck className="w-9 h-9 text-ink mx-auto" />
              <h2 className="font-display text-xl font-bold text-ink">No struggling leech words</h2>
              <p className="text-sm text-ink-muted max-w-md mx-auto leading-relaxed">
                None of your active words currently meet your lapse (&ge; {minLapses}) or low ease (&le; {maxEase.toFixed(1)}) criteria.
              </p>
            </div>
          ) : drillActive ? (
            /* Targeted Sentence Cloze & Root Recovery Drill */
            drillFinished ? (
              <div className="bento-card rounded-2xl p-12 text-center space-y-4">
                <CheckCircle2 className="w-10 h-10 text-ink mx-auto" />
                <h2 className="font-display text-2xl font-bold text-ink">Recovery Drill Complete</h2>
                <p className="text-sm text-ink-2">
                  Cleared <strong className="font-mono text-ink">{drillScore}</strong> / {leeches.length} hard words. Correctly recalled words had their lapse penalty reset.
                </p>
                <div className="flex justify-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDrillActive(false)}
                    className="px-4 py-2 rounded-lg border border-line bg-bg-alt text-xs font-medium text-ink"
                  >
                    Back to List
                  </button>
                  {leeches.length > 0 && (
                    <button
                      type="button"
                      onClick={startRecoveryDrill}
                      className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Drill Remaining</span>
                    </button>
                  )}
                </div>
              </div>
            ) : currentDrillWord ? (
              <div className="bento-card bg-dot-grid rounded-2xl p-8 max-w-2xl mx-auto space-y-6">
                <div className="flex items-center justify-between text-xs font-mono text-ink-muted">
                  <span>RECOVERY DRILL · {drillIdx + 1} / {leeches.length}</span>
                  <span>
                    Lapses: {currentDrillWord.lapses || 0} · Ease {(currentDrillWord.ease_factor || 2.5).toFixed(2)}
                  </span>
                </div>

                <div className="space-y-4">
                  <div>
                    <p className="text-[10px] font-mono uppercase tracking-widest text-ink-muted mb-1">
                      Recall the English word
                    </p>
                    <h3 className="font-display text-xl font-bold text-ink leading-snug">
                      {currentDrillWord.meaning}
                    </h3>
                  </div>

                  {maskExampleSentence(currentDrillWord) && (
                    <p className="text-xs italic text-ink-2 bg-bg-alt p-3.5 rounded-lg border border-line leading-relaxed">
                      &ldquo;{maskExampleSentence(currentDrillWord)}&rdquo;
                    </p>
                  )}

                  {(currentDrillWord.roots || currentDrillWord.translation) && (
                    <div className="flex flex-wrap gap-2 text-xs">
                      {currentDrillWord.roots && (
                        <span className="px-2.5 py-1 rounded bg-bg-alt border border-line font-mono text-ink-2">
                          Root cue: {currentDrillWord.roots}
                        </span>
                      )}
                      {currentDrillWord.translation && (
                        <span className="px-2.5 py-1 rounded bg-bg-alt border border-line font-semibold text-ink">
                          {currentDrillWord.translation}
                        </span>
                      )}
                    </div>
                  )}

                  {drillHintShown && !drillChecked && (
                    <p className="text-xs font-mono text-ink">
                      Hint: starts with <strong className="uppercase">{currentDrillWord.word.slice(0, 2)}</strong> ({currentDrillWord.word.length} letters)
                    </p>
                  )}
                </div>

                <form onSubmit={handleCheckDrill} className="space-y-3">
                  <input
                    type="text"
                    autoFocus
                    disabled={drillChecked}
                    value={drillInput}
                    onChange={(e) => setDrillInput(e.target.value)}
                    placeholder="Type the exact word..."
                    className="w-full bg-bg-alt border border-line rounded-xl px-4 py-3 text-base font-mono text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/50"
                  />

                  {!drillChecked ? (
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setDrillHintShown(true)}
                          className="px-3 py-2 rounded-lg border border-line bg-surface text-xs text-ink-muted hover:text-ink"
                        >
                          Show Hint
                        </button>
                        <button
                          type="button"
                          onClick={() => setGraphWord(currentDrillWord.word)}
                          className="px-3 py-2 rounded-lg border border-line bg-surface text-xs text-ink-muted hover:text-ink flex items-center gap-1"
                        >
                          <GitFork className="w-3.5 h-3.5" />
                          <span>Constellation</span>
                        </button>
                      </div>
                      <button
                        type="submit"
                        disabled={!drillInput.trim()}
                        className="px-5 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 disabled:opacity-40"
                      >
                        Check Answer
                      </button>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-bg-alt border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className={`text-xs font-bold uppercase font-mono ${drillCorrect ? 'text-good' : 'text-again'}`}>
                          {drillCorrect ? 'Rescued — Lapse Penalty Cleared' : `Correct Word: ${currentDrillWord.word}`}
                        </p>
                        {currentDrillWord.notes && (
                          <p className="text-xs text-ink-muted mt-1">Mnemonic: {currentDrillWord.notes}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={handleNextDrill}
                        className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold flex items-center gap-1.5 self-start sm:self-auto"
                      >
                        <span>{drillIdx + 1 < leeches.length ? 'Next Word' : 'Finish Drill'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </form>
              </div>
            ) : null
          ) : (
            /* Struggling Words Overview Grid */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {leeches.map((w) => (
                <div key={w.id} className="bento-card rounded-xl p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-baseline gap-2">
                        <h3 className="font-display text-xl font-bold text-ink capitalize">{w.word}</h3>
                        {w.phonetic && (
                          <span className="text-xs font-mono text-ink-muted">{w.phonetic}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] font-mono">
                        <span className="px-2 py-0.5 rounded bg-again/15 text-again font-semibold">
                          {w.lapses || 0} lapses
                        </span>
                        <span className="px-2 py-0.5 rounded bg-bg-alt border border-line text-ink-muted">
                          ease {(w.ease_factor || 2.5).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <p className="text-sm text-ink-2 leading-relaxed">{w.meaning}</p>

                    {w.notes && (
                      <p className="text-xs text-ink-muted bg-bg-alt px-2.5 py-1.5 rounded border border-line">
                        Hook: {w.notes}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-line flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => speak(w.word)}
                        className="p-1.5 rounded-md bg-bg-alt border border-line text-ink-muted hover:text-ink"
                        title="Pronounce"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setGraphWord(w.word)}
                        className="px-2.5 py-1 rounded-md bg-bg-alt border border-line text-[11px] font-medium text-ink-2 hover:text-ink flex items-center gap-1"
                        title="Explore Synonyms & Roots Constellation"
                      >
                        <GitFork className="w-3 h-3" />
                        <span>Constellation</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRescueSingle(w.id)}
                      className="px-3 py-1.5 rounded-md bg-accent text-accent-contrast text-[11px] font-semibold hover:opacity-85 flex items-center gap-1"
                    >
                      <ShieldCheck className="w-3 h-3" />
                      <span>Reset Penalty</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'custom' && (
        /* CUSTOM CRAM DRILL */
        <div className="space-y-6">
          <div className="bento-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={cramLevel}
                onChange={(e) => setCramLevel(e.target.value)}
                className="h-8 bg-bg-alt border border-line text-ink text-xs rounded-lg px-2.5 cursor-pointer"
              >
                {CEFR_LEVELS.map((l) => (
                  <option key={l} value={l}>{l === 'ALL' ? 'All Levels' : `Level ${l}`}</option>
                ))}
              </select>

              <select
                value={cramStatus}
                onChange={(e) => setCramStatus(e.target.value)}
                className="h-8 bg-bg-alt border border-line text-ink text-xs rounded-lg px-2.5 cursor-pointer"
              >
                <option value="ALL">All Statuses</option>
                <option value="starred">Starred Favorites</option>
                <option value="new">New Words</option>
                <option value="learning">Learning</option>
                <option value="review">Review</option>
                <option value="mastered">Mastered</option>
              </select>

              {packsList.length > 0 && (
                <select
                  value={cramPack}
                  onChange={(e) => setCramPack(e.target.value)}
                  className="h-8 bg-bg-alt border border-line text-ink text-xs rounded-lg px-2.5 cursor-pointer max-w-[160px]"
                >
                  <option value="ALL">All Packs</option>
                  {packsList.map((p) => (
                    <option key={p.pack} value={p.pack}>{p.label}</option>
                  ))}
                </select>
              )}

              {chaptersList.length > 0 && (
                <select
                  value={cramChapter}
                  onChange={(e) => setCramChapter(e.target.value)}
                  className="h-8 bg-bg-alt border border-line text-ink text-xs rounded-lg px-2.5 cursor-pointer max-w-[160px]"
                >
                  <option value="ALL">All Chapters</option>
                  {chaptersList.map((c) => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                </select>
              )}

              <input
                type="number"
                min={1}
                max={200}
                value={cramLimit}
                onChange={(e) => {
                  const n = parseInt(e.target.value, 10)
                  if (!isNaN(n)) setCramLimit(Math.max(1, Math.min(200, n)))
                }}
                className="w-16 h-8 bg-bg-alt border border-line rounded-lg text-center font-mono text-xs text-ink"
                title="Number of cards in custom drill"
              />
            </div>

            <div className="flex items-center gap-2.5">
              <label className="flex items-center gap-1.5 text-xs text-ink-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cramRecordSrs}
                  onChange={(e) => setCramRecordSrs(e.target.checked)}
                />
                <span>Update review intervals</span>
              </label>

              <button
                type="button"
                onClick={async () => {
                  if (!window.api?.getCustomDrillWords) return
                  const rows = await window.api.getCustomDrillWords({
                    level: cramLevel,
                    chapter: cramChapter,
                    pack: cramPack,
                    status: cramStatus,
                    limit: cramLimit
                  })
                  setCramWords(rows)
                  setCramIdx(0)
                  setCramDone(false)
                }}
                className="h-8 px-3.5 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85"
              >
                Load Deck
              </button>
            </div>
          </div>

          {cramWords.length === 0 ? (
            <div className="bento-card rounded-2xl p-12 text-center space-y-2">
              <p className="text-sm font-semibold text-ink">No words match this custom drill filter</p>
              <p className="text-xs text-ink-muted">Adjust your filters above and click Load Deck.</p>
            </div>
          ) : cramDone ? (
            <div className="bento-card rounded-2xl p-12 text-center space-y-4">
              <CheckCircle2 className="w-9 h-9 text-ink mx-auto" />
              <h2 className="font-display text-xl font-bold text-ink">Custom Drill Complete</h2>
              <p className="text-sm text-ink-2">
                Practiced {cramWords.length} card{cramWords.length === 1 ? '' : 's'} ({cramRecordSrs ? 'intervals updated' : 'schedule unchanged'}).
              </p>
              <button
                type="button"
                onClick={() => {
                  setCramIdx(0)
                  setCramDone(false)
                }}
                className="px-5 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85"
              >
                Drill Again
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex justify-between items-center text-xs font-mono text-ink-muted">
                <span>CUSTOM CRAM · {cramIdx + 1} / {cramWords.length}</span>
                <span>{cramRecordSrs ? 'Updating Schedule' : 'Practice Only'}</span>
              </div>
              <Flashcard
                word={cramWords[cramIdx]}
                onRate={async (q) => {
                  if (cramRecordSrs) {
                    await submitReview(cramWords[cramIdx].id, q, 'cram')
                    loadStats()
                  }
                  if (cramIdx + 1 < cramWords.length) {
                    setCramIdx((i) => i + 1)
                  } else {
                    setCramDone(true)
                  }
                }}
                showRatingButtons={true}
              />
            </div>
          )}
        </div>
      )}

      {graphWord && (
        <WordConstellationModal
          initialWord={graphWord}
          onClose={() => setGraphWord(null)}
        />
      )}
    </div>
  )
}
