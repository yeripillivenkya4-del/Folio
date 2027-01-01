import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Sparkles,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  Volume2,
  List,
  CreditCard,
  Shuffle,
  Loader2,
  Search,
  SlidersHorizontal
} from 'lucide-react'
import { ChapterSummary, PackSummary, Word } from '../../../shared/types'
import { CEFR_LEVELS } from '../../../shared/constants'
import { resolveLanguageOption } from '../../../shared/languages'
import { useWordStore } from '../store/useWordStore'
import { useSettingsStore } from '../store/useSettingsStore'
import { useStatsStore } from '../store/useStatsStore'
import { Flashcard } from '../components/Flashcard'
import { useSpeech } from '../hooks/useSpeech'
import { celebrateCompletion } from '../utils/celebrate'

export const DailyWords: React.FC = () => {
  const navigate = useNavigate()
  const { todayWords, loadTodayWords, submitReview } = useWordStore()
  const { settings, loadSettings, updateSetting, workspaceVersion } = useSettingsStore()
  const { loadStats } = useStatsStore()
  const { speak } = useSpeech()
  const activeTargetMeta = resolveLanguageOption(settings.targetLanguage)

  const [chaptersList, setChaptersList] = useState<ChapterSummary[]>([])
  const [packsList, setPacksList] = useState<PackSummary[]>([])
  const [chapterFilter, setChapterFilter] = useState<string>('ALL')
  const [packFilter, setPackFilter] = useState<string>('ALL')
  const [levelOverride, setLevelOverride] = useState<string>(settings.selectedLevel || 'ALL')
  const [batchLimit, setBatchLimit] = useState<number>(settings.dailyNewWordsGoal || 10)
  const [autoPlayOverride, setAutoPlayOverride] = useState<boolean>(settings.enableAudioAutoplay)
  const [displayWords, setDisplayWords] = useState<Word[]>([])
  const [matchingTotalCount, setMatchingTotalCount] = useState<number>(0)
  const [liveTopic, setLiveTopic] = useState('')
  const [fetchingLive, setFetchingLive] = useState(false)
  const [liveFetchError, setLiveFetchError] = useState<string | null>(null)

  const [currentIndex, setCurrentIndex] = useState(0)
  const [viewMode, setViewMode] = useState<'card' | 'list'>('card')
  const [isCompleted, setIsCompleted] = useState(false)
  const [showMobileFilters, setShowMobileFilters] = useState(false)
  const [initialized, setInitialized] = useState(false)

  useEffect(() => {
    let active = true
    const init = async () => {
      await loadSettings()
      if (!active) return
      if (window.api?.getChapters) {
        window.api.getChapters().then(setChaptersList).catch(() => {})
      }
      if (window.api?.getPacksSummary) {
        window.api.getPacksSummary().then(setPacksList).catch(() => {})
      }
      const current = useSettingsStore.getState().settings
      const initLevel = current.selectedLevel || 'ALL'
      const initGoal = current.dailyNewWordsGoal || 10
      setChapterFilter('ALL')
      setPackFilter('ALL')
      setLevelOverride(initLevel)
      setBatchLimit(initGoal)
      setAutoPlayOverride(current.enableAudioAutoplay)
      setInitialized(true)
    }
    init()
    return () => {
      active = false
    }
  }, [workspaceVersion])

  useEffect(() => {
    if (settings.selectedLevel && settings.selectedLevel !== levelOverride) {
      setLevelOverride(settings.selectedLevel)
    }
  }, [settings.selectedLevel])

  useEffect(() => {
    if (!initialized) return
    loadTodayWords(batchLimit, levelOverride, chapterFilter, packFilter)
    if (window.api?.searchWords) {
      window.api
        .searchWords('', levelOverride, 'ALL', packFilter, chapterFilter)
        .then((rows) => setMatchingTotalCount(rows.length))
        .catch(() => setMatchingTotalCount(0))
    }
    setCurrentIndex(0)
    setIsCompleted(false)
    setLiveFetchError(null)
  }, [initialized, batchLimit, levelOverride, chapterFilter, packFilter, workspaceVersion])

  useEffect(() => {
    setDisplayWords((prev) => {
      if (prev.length === todayWords.length && prev.length > 0) {
        const byId = new Map(todayWords.map((w) => [w.id, w]))
        if (prev.every((w) => byId.has(w.id))) {
          return prev.map((w) => byId.get(w.id)!)
        }
      }
      return todayWords
    })
  }, [todayWords])

  const handleShuffle = () => {
    setDisplayWords((prev) => [...prev].sort(() => Math.random() - 0.5))
    setCurrentIndex(0)
    setIsCompleted(false)
  }

  const handleRate = async (quality: number) => {
    const currentWord = displayWords[currentIndex]
    if (currentWord) {
      await submitReview(currentWord.id, quality, 'flashcard')
    }

    if (currentIndex + 1 < displayWords.length) {
      setCurrentIndex((prev) => prev + 1)
    } else {
      setIsCompleted(true)
      celebrateCompletion()
      loadStats()
    }
  }

  const handleNextWord = () => {
    if (currentIndex + 1 < displayWords.length) {
      setCurrentIndex((prev) => prev + 1)
    } else {
      setIsCompleted(true)
      celebrateCompletion()
      loadStats()
    }
  }

  const currentWord = displayWords[currentIndex]

  return (
    <div className="px-4 py-3.5 sm:px-6 sm:py-4 max-w-5xl mx-auto space-y-3 animate-in fade-in duration-150">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 pb-2.5 md:pb-3 md:border-b border-line">
        <div className="hidden md:block">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink tracking-tight">
            Daily Words
          </h1>
          <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
            {displayWords.length} vocabulary words loaded for this study batch
          </p>
        </div>

        {/* View mode toggle + Mobile quick filter trigger */}
        <div className="flex items-center justify-between gap-2 w-full md:w-auto">
          <div className="flex items-center gap-1 bg-bg-alt border border-line p-1 rounded-xl md:rounded-lg">
          <button
            onClick={() => setViewMode('card')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors ${
              viewMode === 'card'
                ? 'bg-accent text-accent-contrast font-semibold'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Card</span>
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors ${
              viewMode === 'list'
                ? 'bg-accent text-accent-contrast font-semibold'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>List</span>
          </button>
          </div>
          <button
            type="button"
            onClick={() => setShowMobileFilters((v) => !v)}
            className={`md:hidden h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              showMobileFilters
                ? 'bg-accent text-accent-contrast border-accent'
                : 'bg-surface border-line text-ink'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Batch ({displayWords.length})</span>
          </button>
        </div>
      </div>

      {/* User-Defined Batch Controls */}
      <div className={`${showMobileFilters ? 'flex' : 'hidden md:flex'} bento-card rounded-2xl md:rounded-xl px-3 py-2.5 md:py-2 flex-wrap items-center justify-between gap-2`}>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={levelOverride}
            onChange={(e) => setLevelOverride(e.target.value)}
            className="h-8 bg-bg-alt border border-line text-ink text-xs font-medium rounded-lg px-2.5 focus:outline-none cursor-pointer"
          >
            {CEFR_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl === 'ALL' ? 'All Levels' : `Level ${lvl}`}
              </option>
            ))}
          </select>

          {packsList.length > 0 && (
            <select
              value={packFilter}
              onChange={(e) => setPackFilter(e.target.value)}
              className="h-8 bg-bg-alt border border-line text-ink text-xs font-medium rounded-lg px-2.5 focus:outline-none cursor-pointer max-w-[180px]"
            >
              <option value="ALL">All Packs</option>
              {packsList.map((p) => (
                <option key={p.pack} value={p.pack}>{p.label}</option>
              ))}
            </select>
          )}

          {chaptersList.length > 0 && (
            <select
              value={chapterFilter}
              onChange={(e) => setChapterFilter(e.target.value)}
              className="h-8 bg-bg-alt border border-line text-ink text-xs font-medium rounded-lg px-2.5 focus:outline-none cursor-pointer max-w-[180px]"
            >
              <option value="ALL">All Chapters</option>
              {chaptersList.map((ch) => (
                <option key={ch.id} value={ch.name}>{ch.name}</option>
              ))}
            </select>
          )}

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-[10px] font-mono uppercase text-ink-muted">Batch:</span>
            <input
              type="number"
              min={1}
              max={200}
              value={batchLimit}
              onChange={(e) => {
                const n = parseInt(e.target.value, 10)
                if (!isNaN(n)) setBatchLimit(Math.max(1, Math.min(200, n)))
              }}
              className="w-16 h-8 bg-bg-alt border border-line rounded-lg text-center font-mono text-xs text-ink focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoPlayOverride((v) => !v)}
            className={`h-8 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors ${
              autoPlayOverride
                ? 'bg-accent text-accent-contrast border-ink'
                : 'bg-surface border-line text-ink-2 hover:text-ink'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Autoplay</span>
          </button>

          <button
            type="button"
            onClick={handleShuffle}
            disabled={displayWords.length < 2}
            className="h-8 px-3 rounded-lg bg-surface border border-line text-xs font-medium text-ink-2 hover:text-ink disabled:opacity-40 flex items-center gap-1.5"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Shuffle</span>
          </button>
        </div>
      </div>

      {/* Empty State */}
      {displayWords.length === 0 ? (
        <div className="p-10 sm:p-14 text-center rounded-2xl bg-surface border border-line space-y-5">
          <Sparkles className="w-8 h-8 text-ink-muted mx-auto" />
          <div className="space-y-1.5">
            <h2 className="font-display text-xl font-bold text-ink">
              {matchingTotalCount === 0
                ? `No words match this filter${levelOverride !== 'ALL' ? ` (${levelOverride})` : ''}`
                : 'All matching words already started'}
            </h2>
            <p className="text-sm text-ink-muted max-w-md mx-auto leading-relaxed">
              {matchingTotalCount === 0
                ? 'Your library currently has 0 words under this Level / Pack / Chapter filter. Reset filters or fetch live vocabulary below.'
                : `All ${matchingTotalCount} matching word${matchingTotalCount === 1 ? '' : 's'} have already been introduced. Switch filters, review due cards in Spaced Review, or fetch new words below.`}
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-2.5">
            {(levelOverride !== 'ALL' || packFilter !== 'ALL' || chapterFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setLevelOverride('ALL')
                  setPackFilter('ALL')
                  setChapterFilter('ALL')
                  updateSetting('selectedLevel', 'ALL')
                }}
                className="px-4 py-2 bg-bg-alt border border-line hover:border-ink/40 text-ink font-semibold rounded-lg text-xs transition-colors"
              >
                Show All Levels
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/review')}
              className="px-4 py-2 bg-bg-alt border border-line hover:border-ink/40 text-ink font-semibold rounded-lg text-xs transition-colors"
            >
              Go to Spaced Review
            </button>
            <button
              type="button"
              onClick={() => navigate('/library')}
              className="px-4 py-2 bg-bg-alt border border-line hover:border-ink/40 text-ink font-semibold rounded-lg text-xs transition-colors"
            >
              Open Library
            </button>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (!window.api?.generateLiveTopicPack || fetchingLive) return
              const chosenTopic = liveTopic.trim() || (chapterFilter !== 'ALL' ? chapterFilter : 'vocabulary')
              setFetchingLive(true)
              setLiveFetchError(null)
              try {
                const res = await window.api.generateLiveTopicPack({
                  topic: chosenTopic,
                  packName: packFilter !== 'ALL' ? packFilter : chosenTopic,
                  level: levelOverride !== 'ALL' ? levelOverride : 'B2',
                  chapter: chapterFilter !== 'ALL' ? chapterFilter : undefined,
                  count: Math.min(15, Math.max(3, batchLimit))
                })
                if (res.addedWords.length === 0) {
                  setLiveFetchError(`No new online words found for "${chosenTopic}". Try another topic word like science, rhetoric, or philosophy.`)
                  return
                }
                setLiveTopic('')
                await loadTodayWords(batchLimit, levelOverride, chapterFilter, packFilter)
                window.api.getPacksSummary?.().then(setPacksList).catch(() => {})
                loadStats()
              } catch (err: any) {
                setLiveFetchError(String(err?.message || 'Could not reach live vocabulary lookup.'))
              } finally {
                setFetchingLive(false)
              }
            }}
            className="max-w-md mx-auto pt-4 border-t border-line space-y-2"
          >
            <p className="text-[11px] font-mono uppercase tracking-wider text-ink-muted">
              Or fetch live {activeTargetMeta.name} {levelOverride !== 'ALL' ? `${levelOverride} ` : ''}words right now
            </p>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={liveTopic}
                  onChange={(e) => setLiveTopic(e.target.value)}
                  placeholder={`Enter any topic for ${activeTargetMeta.name} words (e.g. Travel, Daily Life, Science)`}
                  className="w-full h-9 pl-8 pr-3 bg-bg-alt border border-line rounded-lg text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
                />
              </div>
              <button
                type="submit"
                disabled={fetchingLive}
                className="h-9 px-4 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
              >
                {fetchingLive ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>{fetchingLive ? 'Fetching...' : `Fetch ${activeTargetMeta.name} Words`}</span>
              </button>
            </div>
            {liveFetchError && <p className="text-xs text-again">{liveFetchError}</p>}
          </form>
        </div>
      ) : isCompleted ? (
        <div className="p-16 text-center rounded-2xl bg-surface border border-line space-y-5">
          <div className="w-12 h-12 bg-accent text-accent-contrast rounded-xl flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-2xl font-bold text-ink">Batch Complete</h2>
            <p className="text-sm text-ink-2 max-w-sm mx-auto leading-relaxed">
              You reviewed all {displayWords.length} words in this session. Your progress and schedule have been saved.
            </p>
          </div>
          <div className="flex justify-center gap-3 pt-2">
            <button
              onClick={() => {
                setIsCompleted(false)
                setCurrentIndex(0)
              }}
              className="px-4 py-2 bg-bg-alt hover:bg-raised text-ink text-sm font-medium rounded-lg border border-line flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Review Again</span>
            </button>
            <button
              onClick={() => navigate('/quiz')}
              className="px-5 py-2 bg-accent text-accent-contrast font-semibold rounded-lg text-sm hover:opacity-85 flex items-center gap-1.5 transition-opacity"
            >
              <span>Take Quiz</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : viewMode === 'card' && currentWord ? (
        <div className="space-y-3">
          <div className="max-w-xl mx-auto space-y-1.5">
            <div className="flex items-center justify-between text-xs text-ink-muted font-mono">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                  disabled={currentIndex === 0}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface border border-line hover:bg-bg-alt hover:text-ink disabled:opacity-35 transition-colors font-sans text-[11px] font-medium"
                >
                  <ArrowLeft className="w-3 h-3" />
                  <span>Prev</span>
                </button>
                <span>CARD {currentIndex + 1} OF {displayWords.length}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-ink font-semibold">{Math.round(((currentIndex + 1) / displayWords.length) * 100)}%</span>
                <button
                  type="button"
                  onClick={handleNextWord}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface border border-line hover:bg-bg-alt hover:text-ink transition-colors font-sans text-[11px] font-medium"
                >
                  <span>Next</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
            <div className="w-full bg-bg-alt border border-line h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-accent h-full rounded-full transition-all duration-300"
                style={{ width: `${((currentIndex + 1) / displayWords.length) * 100}%` }}
              />
            </div>
          </div>

          <Flashcard
            word={currentWord}
            onRate={handleRate}
            onNext={handleNextWord}
            showRatingButtons={true}
            autoPlayAudio={autoPlayOverride}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {displayWords.map((w, idx) => (
            <div
              key={w.id}
              className="p-5 rounded-xl bg-surface border border-line space-y-2.5 hover:border-ink/30 transition-colors"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-baseline gap-2.5">
                  <span className="text-xs font-mono text-ink-muted">#{idx + 1}</span>
                  <h3 className="font-display text-lg font-bold text-ink capitalize">{w.word}</h3>
                  {w.phonetic && <span className="text-xs font-mono text-ink-muted">{w.phonetic}</span>}
                </div>
                <button
                  onClick={() => speak(w.word)}
                  className="p-1.5 rounded-md text-ink-muted hover:text-ink hover:bg-bg-alt transition-colors"
                  title="Pronounce"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-ink-2 leading-relaxed">{w.meaning}</p>
              {w.translation && (
                <p className="text-xs font-semibold text-ink">{w.translation}</p>
              )}
              {w.example && (
                <p className="text-xs italic text-ink-muted bg-bg-alt p-2.5 rounded-lg border border-line">
                  “{w.example}”
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
