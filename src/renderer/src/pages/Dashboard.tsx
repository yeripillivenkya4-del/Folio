import React, { useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Sparkles,
  Repeat,
  BrainCircuit,
  Library,
  ArrowRight,
  ArrowUpRight,
  Trophy,
  Flame,
  Activity,
  Layers,
  BookOpenText,
  BookOpen,
  Search,
  Volume2,
  BookPlus,
  MessageSquare,
  TableProperties,
  ImagePlus,
  Headphones,
  BookMarked
} from 'lucide-react'
import { useWordStore } from '../store/useWordStore'
import { useStatsStore } from '../store/useStatsStore'
import { useSettingsStore } from '../store/useSettingsStore'
import { StudyPlan, PackSummary } from '../../../shared/types'
import { useSpeech } from '../hooks/useSpeech'
import { triggerHaptic } from '../mobile/haptics'

export const Dashboard: React.FC = () => {
  const navigate = useNavigate()
  const { dueReviews, loadTodayWords, loadDueReviews, addWord } = useWordStore()
  const { overview, dailyActivity, statusDistribution, loadStats } = useStatsStore()
  const { settings, loadSettings, workspaceVersion } = useSettingsStore()
  const { speak } = useSpeech()
  const [activePlans, setActivePlans] = React.useState<StudyPlan[]>([])
  const [planIndex, setPlanIndex] = React.useState(0)
  const [leechCount, setLeechCount] = React.useState(0)
  const [nextPack, setNextPack] = React.useState<PackSummary | null>(null)
  const [quickQuery, setQuickQuery] = React.useState('')
  const [quickResult, setQuickResult] = React.useState<{
    word: string
    phonetic: string
    part_of_speech: string
    meaning: string
    example: string
    translation?: string
    synonyms?: string
    level?: string
    roots?: string
  } | null>(null)
  const [quickSearching, setQuickSearching] = React.useState(false)
  const [quickSaved, setQuickSaved] = React.useState(false)
  const [quickError, setQuickError] = React.useState<string | null>(null)

  useEffect(() => {
    let lastRun = 0
    const refreshLive = async () => {
      const now = Date.now()
      if (now - lastRun < 4000) return
      lastRun = now
      await loadSettings()
      await loadStats()
      await loadDueReviews()
      if (window.api?.getStudyPlans) {
        window.api.getStudyPlans().then(setActivePlans).catch(() => {})
      }
      if (window.api?.getLeechWords) {
        window.api.getLeechWords(2, 2.1).then((l) => setLeechCount(l.length)).catch(() => {})
      }
      if (window.api?.getPacksSummary) {
        window.api
          .getPacksSummary()
          .then((packs) => {
            const candidate = packs.find((p) => p.learnedWords < p.totalWords) || packs[0] || null
            setNextPack(candidate)
          })
          .catch(() => {})
      }
      const current = useSettingsStore.getState().settings
      loadTodayWords(current.dailyNewWordsGoal, current.selectedLevel)
    }
    refreshLive()

    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshLive()
    }
    window.addEventListener('focus', refreshLive)
    document.addEventListener('visibilitychange', onVisible)
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refreshLive()
    }, 15000)
    return () => {
      window.removeEventListener('focus', refreshLive)
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(timer)
    }
  }, [workspaceVersion])

  const handleQuickLookup = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = quickQuery.trim()
    if (!clean || !window.api?.lookupWord) return
    setQuickSearching(true)
    setQuickError(null)
    setQuickSaved(false)
    try {
      const res = await window.api.lookupWord(clean)
      if (res) {
        setQuickResult(res)
      } else {
        setQuickResult(null)
        setQuickError(`No dictionary entry found for "${clean}".`)
      }
    } catch {
      setQuickError('Could not reach live dictionary service.')
    } finally {
      setQuickSearching(false)
    }
  }

  const handleQuickSave = async () => {
    if (!quickResult) return
    await addWord({
      word: quickResult.word,
      phonetic: quickResult.phonetic,
      part_of_speech: quickResult.part_of_speech,
      meaning: quickResult.meaning,
      example: quickResult.example,
      translation: quickResult.translation,
      related_words: quickResult.synonyms || '',
      roots: quickResult.roots || '',
      level: quickResult.level || (settings.selectedLevel && settings.selectedLevel !== 'ALL' ? settings.selectedLevel : '')
    })
    setQuickSaved(true)
    loadStats()
  }

  const todayFocusMins = dailyActivity[dailyActivity.length - 1]?.minutes || 0
  const currentPlan = activePlans[planIndex % Math.max(1, activePlans.length)]

  const goal = settings.dailyNewWordsGoal || 10
  const completedToday = overview?.wordsLearnedToday || 0
  const progressPercent = Math.min(100, Math.round((completedToday / goal) * 100))

  // Segmented quota blocks (cap visual blocks at 20 for clean layout)
  const totalSegments = Math.min(20, Math.max(5, goal))
  const filledSegments = Math.round((progressPercent / 100) * totalSegments)

  // Last 14 days for velocity sparkline
  const last14 = useMemo(() => {
    const slice = dailyActivity.slice(-14)
    if (slice.length === 0) return Array.from({ length: 14 }, (_, i) => ({ date: `${i}`, total: 0 }))
    return slice.map((d) => ({
      date: d.date,
      total: (d.reviews || 0) + (d.new_words || 0)
    }))
  }, [dailyActivity])

  const velocity14Total = last14.reduce((acc, d) => acc + d.total, 0)

  // Compute SVG polyline & area coordinates safely
  const sparkSvg = useMemo(() => {
    const w = 280
    const h = 84
    const padX = 6
    const padY = 10
    const maxVal = Math.max(4, ...last14.map((d) => d.total))
    const stepX = (w - padX * 2) / Math.max(1, last14.length - 1)

    const points = last14.map((d, i) => {
      const x = padX + i * stepX
      const y = h - padY - (d.total / maxVal) * (h - padY * 2)
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), total: d.total, date: d.date }
    })

    const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
    const areaPath = `${linePath} L ${points[points.length - 1].x} ${h} L ${points[0].x} ${h} Z`
    const lastPoint = points[points.length - 1]
    return { w, h, points, linePath, areaPath, lastPoint }
  }, [last14])

  // Semi-circle accuracy gauge
  const accuracy = overview?.overallAccuracy ?? 100
  const gaugeRadius = 46
  const gaugeCircumference = Math.PI * gaugeRadius
  const gaugeOffset = gaugeCircumference - (accuracy / 100) * gaugeCircumference

  // 28-day consistency heatmap cells
  const heatmapDays = useMemo(() => {
    if (dailyActivity.length >= 28) return dailyActivity.slice(-28)
    const pad = Array.from({ length: Math.max(0, 28 - dailyActivity.length) }, (_, idx) => ({
      date: `empty-${idx}`,
      new_words: 0,
      reviews: 0,
      correct: 0,
      minutes: 0
    }))
    return [...pad, ...dailyActivity]
  }, [dailyActivity])

  const getHeatClass = (count: number) => {
    if (count <= 0) return 'heat-0'
    if (count <= 3) return 'heat-1'
    if (count <= 9) return 'heat-2'
    return 'heat-3'
  }

  // Lexicon status pipeline
  const totalDeckWords = Math.max(1, overview?.totalWords || 0)
  const getCount = (st: string) => statusDistribution.find((s) => s.status === st)?.count || 0
  const masteredCount = getCount('mastered')
  const reviewCount = getCount('review')
  const learningCount = getCount('learning')
  const newCount = getCount('new')

  // Live Memory Health & Recommended Next Action
  const memoryHealthScore = useMemo(() => {
    const acc = overview?.overallAccuracy ?? 100
    const duePenalty = Math.min(25, dueReviews.length * 1.5)
    const leechPenalty = Math.min(20, leechCount * 3)
    const streakBonus = Math.min(10, (overview?.streakDays ?? 0) * 1.5)
    return Math.max(10, Math.min(100, Math.round(acc * 0.85 + streakBonus - duePenalty * 0.4 - leechPenalty * 0.5 + 10)))
  }, [overview?.overallAccuracy, overview?.streakDays, dueReviews.length, leechCount])

  const smartAction = useMemo(() => {
    if (dueReviews.length > 0) {
      return {
        label: `Review ${dueReviews.length} Due Card${dueReviews.length === 1 ? '' : 's'}`,
        sub: 'Clear spaced-repetition intervals before recall decays',
        to: '/review'
      }
    }
    if (leechCount > 0) {
      return {
        label: `Rescue ${leechCount} Struggling Word${leechCount === 1 ? '' : 's'}`,
        sub: 'Target high-lapse words with recovery drills',
        to: '/review'
      }
    }
    if (completedToday < goal) {
      const rem = goal - completedToday
      return {
        label: `Learn ${rem} New Word${rem === 1 ? '' : 's'} Today`,
        sub: 'Stay on track for your daily vocabulary quota',
        to: '/daily'
      }
    }
    return {
      label: 'Practice in Quiz Arena or AI Tutor',
      sub: 'Daily quota & review queue are clear — reinforce active usage',
      to: '/quiz'
    }
  }, [dueReviews.length, leechCount, completedToday, goal])

  const modules = [
    { to: '/daily', label: 'Daily Words', icon: Sparkles, desc: 'Today’s active batch' },
    { to: '/review', label: 'Spaced Review', icon: Repeat, desc: 'Memory interval queue', badge: dueReviews.length || null },
    { to: '/quiz', label: 'Quiz Arena', icon: BrainCircuit, desc: 'Recall & Speed Match' },
    { to: '/stories', label: 'Context Stories', icon: BookOpenText, desc: 'Read words in passage' },
    { to: '/chapters', label: 'Book Chapters', icon: BookOpen, desc: 'Sessions & word roots' },
    { to: '/library', label: 'Word Library', icon: Library, desc: 'Lexicon & dictionary' }
  ]

  // Mobile Hero Circular Progress Ring
  const mobileRingRadius = 28
  const mobileRingCirc = 2 * Math.PI * mobileRingRadius
  const mobileRingOffset = mobileRingCirc - (progressPercent / 100) * mobileRingCirc

  const quickChips = [
    { to: '/visual-studio', label: 'Visual Studio', sub: 'AI & Web images', icon: ImagePlus },
    { to: '/podcast', label: 'Podcast Lab', sub: 'Audio dialogues', icon: Headphones },
    { to: '/tutor', label: 'AI Tutor', sub: 'Live conversation', icon: MessageSquare },
    { to: '/reader', label: 'Reading Lab', sub: 'Subtitles & mining', icon: BookMarked },
    { to: '/grammar', label: 'Grammar', sub: 'Rules & drills', icon: TableProperties },
    { to: '/stories', label: 'Stories', sub: 'In context', icon: BookOpenText },
    { to: '/chapters', label: 'Chapters', sub: 'Roots & books', icon: BookOpen },
    { to: '/library', label: 'Library', sub: 'Full lexicon', icon: Library }
  ]

  return (
    <div className="px-3.5 pt-3.5 pb-6 sm:px-6 sm:pt-5 sm:pb-7 lg:px-8 lg:pt-5 lg:pb-8 max-w-7xl mx-auto space-y-4 sm:space-y-5 animate-in fade-in duration-150">
      {/* Mobile Native Hero Card (< md) */}
      <div className="md:hidden space-y-3.5">
        <div className="rounded-3xl bg-surface border border-line p-4 shadow-[0_10px_28px_rgba(0,0,0,0.08),inset_0_1px_0_var(--rim-highlight)] space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-bg-alt border border-line text-[10px] font-mono font-semibold text-ink">
                  <Flame className="w-3 h-3 text-amber-500" />
                  {overview?.streakDays ?? 0}d streak
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-bg-alt border border-line text-[10px] font-mono text-ink-2">
                  LVL {overview?.level ?? 1} · {overview?.xp ?? 0} XP
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent/12 border border-accent/25 text-[10px] font-mono font-semibold text-accent">
                  {memoryHealthScore}% health
                </span>
              </div>
              <h1 className="font-display text-2xl font-bold text-ink tracking-tight leading-tight">
                {dueReviews.length > 0 ? `${dueReviews.length} Due for Review` : 'Ready to Learn'}
              </h1>
              <p className="text-xs text-ink-muted">
                Level {settings.selectedLevel} · {completedToday}/{goal} daily words
              </p>
            </div>

            {/* Circular Quota Ring */}
            <div className="relative w-16 h-16 flex-shrink-0 flex items-center justify-center">
              <svg className="w-16 h-16 -rotate-90" viewBox="0 0 68 68">
                <circle
                  cx="34"
                  cy="34"
                  r={mobileRingRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="5"
                  className="text-bg-alt"
                />
                <circle
                  cx="34"
                  cy="34"
                  r={mobileRingRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={mobileRingCirc}
                  strokeDashoffset={mobileRingOffset}
                  className="text-accent transition-all duration-500"
                />
              </svg>
              <span className="absolute text-xs font-mono font-bold text-ink tabular-nums">
                {progressPercent}%
              </span>
            </div>
          </div>

          {/* Thumb-Friendly Primary CTAs */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light')
                navigate(dueReviews.length > 0 ? '/review' : '/daily')
              }}
              className="h-11 px-4 rounded-2xl bg-accent text-accent-contrast text-xs font-semibold flex items-center justify-center gap-2 active:scale-[0.96] transition-transform shadow-sm"
            >
              {dueReviews.length > 0 ? (
                <>
                  <Repeat className="w-4 h-4" />
                  <span>Review Now</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Daily Words</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light')
                navigate(dueReviews.length > 0 ? '/daily' : '/quiz')
              }}
              className="h-11 px-4 rounded-2xl bg-bg-alt border border-line text-ink text-xs font-semibold flex items-center justify-center gap-2 active:scale-[0.96] transition-transform"
            >
              {dueReviews.length > 0 ? (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Daily Words</span>
                </>
              ) : (
                <>
                  <BrainCircuit className="w-4 h-4" />
                  <span>Quick Quiz</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Horizontal Snap-Scrolling Studios & Labs Carousel */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[10px] font-mono uppercase tracking-widest text-ink-muted">
              Studios &amp; Labs
            </span>
            <span className="text-[10px] font-mono text-ink-muted">Swipe →</span>
          </div>
          <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
            {quickChips.map((chip) => {
              const Icon = chip.icon
              return (
                <button
                  key={chip.to}
                  type="button"
                  onClick={() => {
                    triggerHaptic('light')
                    navigate(chip.to)
                  }}
                  className="snap-start flex items-center gap-2.5 px-3 py-2.5 rounded-2xl bg-surface border border-line text-left whitespace-nowrap flex-shrink-0 active:scale-95 transition-transform shadow-sm min-w-[148px]"
                >
                  <div className="w-8 h-8 rounded-xl bg-bg-alt border border-line flex items-center justify-center text-accent flex-shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-ink leading-tight">{chip.label}</div>
                    <div className="text-[10px] text-ink-muted leading-tight mt-0.5">{chip.sub}</div>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Desktop Top Bar (>= md) */}
      <div className="!mt-0 hidden md:flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-line">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink tracking-tight">Overview</h1>
          <p className="text-xs text-ink-muted mt-1">
            Level Focus: {settings.selectedLevel} · Daily Target: {goal} words
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
          {todayFocusMins > 0 && (
            <div className="px-3 py-1.5 rounded-lg bento-card text-xs font-mono text-ink-2">
              {todayFocusMins}m focus today
            </div>
          )}
          {leechCount > 0 && (
            <button
              type="button"
              onClick={() => navigate('/review')}
              className="px-3 py-1.5 rounded-lg bento-card text-xs font-mono text-again hover:border-again/40 transition-colors"
              title="Open Leech Rescue Deck"
            >
              {leechCount} struggling
            </button>
          )}
          <div className="px-3 py-1.5 rounded-lg bento-card flex items-center gap-2 text-xs font-mono">
            <span className="w-1.5 h-1.5 rounded-full bg-ink inline-block" />
            <span className="text-ink font-semibold">LVL {overview?.level ?? 1}</span>
            <span className="text-ink-muted">·</span>
            <span className="text-ink-2">{overview?.levelTitle || 'Novice'}</span>
          </div>
          <div className="px-3 py-1.5 rounded-lg bento-card text-xs font-mono font-semibold text-ink">
            {overview?.xp ?? 0} XP
          </div>
        </div>
      </div>

      {/* BENTO ROW 1 */}
      <div className="grid grid-cols-12 gap-3 sm:gap-4">
        {/* Tile A: Daily Quota Instrument (Desktop only — Mobile uses Hero Card above) */}
        <div className="hidden md:flex col-span-12 lg:col-span-5 bento-card bg-dot-grid rounded-2xl p-6 flex-col justify-between gap-6">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted">
              Daily Quota
            </span>
            <span className="px-2 py-0.5 rounded-md bg-accent text-accent-contrast text-[10px] font-mono font-bold">
              {progressPercent}%
            </span>
          </div>

          <div className="space-y-4">
            <div className="flex items-baseline gap-2.5">
              <span className="font-display text-5xl font-bold text-ink tracking-tight tabular-nums">
                {completedToday}
              </span>
              <span className="font-mono text-lg text-ink-muted">/ {goal} words</span>
            </div>

            {/* Segmented Hardware Progress Blocks */}
            <div className="flex items-center gap-1" aria-label="Daily progress segments">
              {Array.from({ length: totalSegments }).map((_, idx) => (
                <div
                  key={idx}
                  className={`h-2.5 flex-1 rounded-sm border transition-all duration-300 ${
                    idx < filledSegments
                      ? 'bg-accent border-accent'
                      : 'bg-bg-alt border-line'
                  }`}
                />
              ))}
            </div>

            <p className="text-xs text-ink-2 leading-relaxed">
              {completedToday >= goal
                ? 'Today’s quota is complete. Reinforce recall in Spaced Review or Quiz Arena.'
                : `${goal - completedToday} words remaining in today’s spaced repetition batch.`}
            </p>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              onClick={() => navigate('/daily')}
              className="px-4 py-2.5 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-90 transition-opacity flex items-center gap-1.5 shadow-sm"
            >
              <span>{completedToday >= goal ? 'Review Batch' : "Start Today's Words"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            {dueReviews.length > 0 && (
              <button
                onClick={() => navigate('/review')}
                className="px-3.5 py-2.5 rounded-lg bg-bg-alt border border-line text-ink hover:border-ink/40 text-xs font-medium transition-colors flex items-center gap-1.5"
              >
                <Repeat className="w-3.5 h-3.5 text-ink-muted" />
                <span>{dueReviews.length} Due</span>
              </button>
            )}
          </div>
        </div>

        {/* Tile B: 14-Day Velocity Sparkline */}
        <div className="col-span-6 lg:col-span-4 bento-card rounded-2xl p-4 sm:p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted flex items-center gap-1.5">
                <Activity className="w-3 h-3" />
                14-Day Velocity
              </span>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="font-mono text-3xl font-bold text-ink tabular-nums">
                  {velocity14Total}
                </span>
                <span className="text-xs text-ink-muted">actions</span>
              </div>
            </div>
            <button
              onClick={() => navigate('/stats')}
              className="p-1.5 rounded-lg bg-bg-alt border border-line text-ink-muted hover:text-ink hover:border-ink/30 transition-colors"
              title="Open Analytics"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Smooth Monochrome Sparkline SVG */}
          <div className="pt-3">
            <svg viewBox={`0 0 ${sparkSvg.w} ${sparkSvg.h}`} className="w-full h-24 overflow-visible">
              <defs>
                <linearGradient id="dashSparkGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.26" />
                  <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              {/* Baseline dashed grid */}
              <line
                x1="0"
                y1={sparkSvg.h - 10}
                x2={sparkSvg.w}
                y2={sparkSvg.h - 10}
                stroke="var(--border)"
                strokeDasharray="3 3"
              />
              <line
                x1="0"
                y1={sparkSvg.h / 2}
                x2={sparkSvg.w}
                y2={sparkSvg.h / 2}
                stroke="var(--border)"
                strokeDasharray="3 3"
                opacity="0.5"
              />
              <path d={sparkSvg.areaPath} fill="url(#dashSparkGrad)" />
              <path
                d={sparkSvg.linePath}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {sparkSvg.lastPoint && (
                <circle
                  cx={sparkSvg.lastPoint.x}
                  cy={sparkSvg.lastPoint.y}
                  r="3.5"
                  fill="var(--accent)"
                  stroke="var(--surface)"
                  strokeWidth="2"
                />
              )}
            </svg>
            <div className="flex justify-between text-[10px] font-mono text-ink-muted mt-1">
              <span>{last14[0]?.date.slice(5) || ''}</span>
              <span>Today: {sparkSvg.lastPoint?.total ?? 0}</span>
            </div>
          </div>
        </div>

        {/* Tile C: Accuracy Arc Gauge & Due Queue */}
        <div className="col-span-6 lg:col-span-3 bento-card rounded-2xl p-4 sm:p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted">
              Recall Accuracy
            </span>
            <span className="text-[10px] font-mono text-ink-muted">ALL-TIME</span>
          </div>

          {/* Semi-circle SVG Gauge */}
          <div className="flex flex-col items-center justify-center py-2">
            <div className="relative w-32 h-16 flex items-end justify-center overflow-hidden">
              <svg viewBox="0 0 112 60" className="w-32 h-16">
                <path
                  d="M 10 54 A 46 46 0 0 1 102 54"
                  fill="none"
                  stroke="var(--border)"
                  strokeWidth="7"
                  strokeLinecap="round"
                />
                <path
                  d="M 10 54 A 46 46 0 0 1 102 54"
                  fill="none"
                  stroke="var(--text)"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={gaugeCircumference}
                  strokeDashoffset={gaugeOffset}
                  style={{ transition: 'stroke-dashoffset 0.5s ease' }}
                />
              </svg>
              <span className="absolute bottom-0 font-mono text-2xl font-bold text-ink tabular-nums">
                {accuracy}%
              </span>
            </div>
            <span className="text-[11px] text-ink-muted mt-1.5 font-mono">
              {overview?.totalReviews ?? 0} total reviews
            </span>
          </div>

          <button
            onClick={() => navigate('/review')}
            disabled={dueReviews.length === 0}
            className="w-full py-2 rounded-lg bg-bg-alt border border-line hover:border-ink/40 disabled:opacity-35 disabled:cursor-not-allowed text-xs font-medium text-ink transition-colors flex items-center justify-between px-3"
          >
            <span>{dueReviews.length > 0 ? `${dueReviews.length} Cards Due` : 'Queue Clear'}</span>
            <ArrowRight className="w-3.5 h-3.5 text-ink-muted" />
          </button>
        </div>
      </div>

      {/* BENTO ROW 2 */}
      <div className="grid grid-cols-12 gap-4">
        {/* Tile D: 28-Day Consistency Heatmap (5 cols) */}
        <div className="col-span-12 lg:col-span-5 min-w-0 bento-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted">
                28-Day Consistency
              </span>
              <div className="flex items-center gap-2 mt-1">
                <Flame className="w-4 h-4 text-ink" />
                <span className="font-display text-lg font-bold text-ink">
                  {overview?.streakDays ?? 0} Day Streak
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 text-[10px] font-mono text-ink-muted">
              <span>Less</span>
              <span className="w-2.5 h-2.5 rounded-sm border heat-0" />
              <span className="w-2.5 h-2.5 rounded-sm border heat-1" />
              <span className="w-2.5 h-2.5 rounded-sm border heat-2" />
              <span className="w-2.5 h-2.5 rounded-sm border heat-3" />
              <span>More</span>
            </div>
          </div>

          {/* 7x4 Heatmap Grid */}
          <div className="grid grid-cols-7 gap-2 pt-1">
            {heatmapDays.map((day, idx) => {
              const total = (day.reviews || 0) + (day.new_words || 0)
              return (
                <div
                  key={day.date + idx}
                  title={day.date.startsWith('empty') ? '' : `${day.date}: ${total} actions (${day.new_words} new, ${day.reviews} reviews)`}
                  className={`h-7 rounded-md border transition-colors ${getHeatClass(total)}`}
                />
              )
            })}
          </div>
        </div>

        {/* Tile E: Lexicon Mastery Pipeline (7 cols) */}
        <div className="col-span-12 lg:col-span-7 min-w-0 bento-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted flex items-center gap-1.5">
                <Layers className="w-3 h-3" />
                Lexicon Mastery Pipeline
              </span>
              <h3 className="font-display text-lg font-bold text-ink mt-1">
                {overview?.totalWords ?? 0} Active Deck Words
              </h3>
            </div>
            <button
              onClick={() => navigate('/library')}
              className="text-xs font-medium text-ink-muted hover:text-ink flex items-center gap-1 transition-colors"
            >
              <span>Inspect Library</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Multi-segment Horizontal Bar */}
          <div className="w-full h-3 rounded-full bg-bg-alt border border-line overflow-hidden flex">
            <div
              className="pipe-mastered h-full transition-all duration-500"
              style={{ width: `${(masteredCount / totalDeckWords) * 100}%` }}
              title={`Mastered: ${masteredCount}`}
            />
            <div
              className="pipe-review h-full transition-all duration-500"
              style={{ width: `${(reviewCount / totalDeckWords) * 100}%` }}
              title={`Review: ${reviewCount}`}
            />
            <div
              className="pipe-learning h-full transition-all duration-500"
              style={{ width: `${(learningCount / totalDeckWords) * 100}%` }}
              title={`Learning: ${learningCount}`}
            />
          </div>

          {/* 4 Pipeline Breakdown Mini-Cells */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Mastered', count: masteredCount, dot: 'pipe-mastered' },
              { label: 'In Review', count: reviewCount, dot: 'pipe-review' },
              { label: 'Learning', count: learningCount, dot: 'pipe-learning' },
              { label: 'Unseen', count: newCount, dot: 'bg-bg-alt border border-line' }
            ].map((item) => (
              <div key={item.label} className="p-3 rounded-xl bg-bg-alt/60 border border-line">
                <div className="flex items-center gap-1.5 text-[11px] text-ink-muted font-medium">
                  <span className={`w-2 h-2 rounded-full ${item.dot}`} />
                  <span>{item.label}</span>
                </div>
                <div className="flex items-baseline justify-between mt-1.5">
                  <span className="font-mono text-lg font-bold text-ink tabular-nums">{item.count}</span>
                  <span className="font-mono text-[10px] text-ink-muted">
                    {Math.round((item.count / totalDeckWords) * 100)}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {currentPlan && (
        <div className="bento-card rounded-2xl px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            onClick={() => navigate('/achievements')}
            className="flex items-center gap-3 cursor-pointer flex-1"
          >
            <Trophy className="w-4 h-4 text-ink flex-shrink-0" />
            <div>
              <p className="text-xs font-semibold text-ink">
                Roadmap: {currentPlan.title}
              </p>
              <p className="text-[11px] font-mono text-ink-muted">
                {currentPlan.completedWords}/{currentPlan.target_words} words · {currentPlan.daysRemaining}d remaining · {currentPlan.requiredPerDay} words/day pace
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            {activePlans.length > 1 && (
              <button
                type="button"
                onClick={() => setPlanIndex((i) => (i + 1) % activePlans.length)}
                className="text-[10px] font-mono px-2 py-1 rounded bg-surface border border-line text-ink-muted hover:text-ink"
              >
                Plan {(planIndex % activePlans.length) + 1}/{activePlans.length}
              </button>
            )}
            <span className="text-[11px] font-mono font-semibold uppercase px-2.5 py-1 rounded bg-bg-alt border border-line text-ink">
              {currentPlan.paceStatus.replace('-', ' ')}
            </span>
          </div>
        </div>
      )}

      {/* Live Quick Lookup & Smart Focus Suggestion */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bento-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono font-semibold text-ink-muted uppercase tracking-widest">
              Instant Live Dictionary &amp; Capture
            </span>
            {settings.nativeLanguage && (
              <span className="text-[10px] font-mono text-ink-muted">
                Translating to {settings.nativeLanguage}
              </span>
            )}
          </div>
          <form onSubmit={handleQuickLookup} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Type any unfamiliar English word to look up & save immediately..."
                className="w-full h-9 pl-8 pr-3 bg-bg-alt border border-line rounded-lg text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
              />
            </div>
            <button
              type="submit"
              disabled={quickSearching || !quickQuery.trim()}
              className="h-9 px-4 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-90 disabled:opacity-40 shadow-sm"
            >
              {quickSearching ? 'Looking up...' : 'Look Up'}
            </button>
          </form>
          {quickError && <p className="text-xs text-again">{quickError}</p>}
          {quickResult && (
            <div className="p-3.5 rounded-xl bg-bg-alt border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-display text-base font-bold text-ink capitalize">
                    {quickResult.word}
                  </span>
                  {quickResult.phonetic && (
                    <span className="text-xs font-mono text-ink-muted">{quickResult.phonetic}</span>
                  )}
                  <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-surface border border-line text-ink-2">
                    {quickResult.part_of_speech}
                  </span>
                  {quickResult.translation && (
                    <span className="text-xs font-semibold text-ink">· {quickResult.translation}</span>
                  )}
                </div>
                <p className="text-xs text-ink-2 line-clamp-2">{quickResult.meaning}</p>
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => speak(quickResult.word)}
                  className="h-8 px-2.5 rounded-lg bg-surface border border-line text-ink-muted hover:text-ink"
                  title="Pronounce"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={quickSaved}
                  onClick={handleQuickSave}
                  className="h-8 px-3 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 disabled:opacity-60 flex items-center gap-1.5"
                >
                  <BookPlus className="w-3.5 h-3.5" />
                  <span>{quickSaved ? 'Saved' : 'Save Word'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bento-card rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div>
            <span className="text-[10px] font-mono font-semibold text-ink-muted uppercase tracking-widest">
              Recommended Focus Pack
            </span>
            {nextPack ? (
              <div className="mt-2 space-y-1">
                <h3 className="font-display text-lg font-bold text-ink">{nextPack.label}</h3>
                <p className="text-xs text-ink-muted font-mono">
                  {nextPack.learnedWords} / {nextPack.totalWords} studied · {nextPack.masteredWords} mastered
                </p>
              </div>
            ) : (
              <p className="text-xs text-ink-muted mt-2">
                Generate a live topic pack or explore curated decks.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => navigate('/packs')}
            className="w-full h-9 rounded-lg bg-bg-alt border border-line hover:border-ink/40 text-xs font-semibold text-ink flex items-center justify-center gap-1.5 transition-colors"
          >
            <span>Open Packs &amp; Topic Builder</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* BENTO ROW 2.6: Live Memory Readiness & Due Queue Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bento-card rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted flex items-center gap-1.5">
                <Activity className="w-3 h-3" />
                Memory Readiness
              </span>
              <h3 className="font-display text-lg font-bold text-ink mt-1">{smartAction.label}</h3>
              <p className="text-xs text-ink-muted mt-0.5">{smartAction.sub}</p>
            </div>
            <div className="px-2.5 py-1.5 rounded-xl bg-bg-alt border border-line text-center flex-shrink-0">
              <div className="font-mono text-lg font-bold text-ink leading-none">{memoryHealthScore}%</div>
              <div className="text-[9px] font-mono uppercase text-ink-muted mt-1">Health</div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="w-full h-2 rounded-full bg-bg-alt border border-line overflow-hidden">
              <div
                className="h-full bg-accent rounded-full transition-all duration-500"
                style={{ width: `${memoryHealthScore}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-ink-muted">
              <span>{todayFocusMins}m focus today</span>
              <span>{leechCount} struggling · {dueReviews.length} due</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate(smartAction.to)}
            className="w-full h-9 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-90 flex items-center justify-center gap-1.5 transition-opacity"
          >
            <span>Launch Recommended Session</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="lg:col-span-7 bento-card rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted">
                Priority Recall Queue
              </span>
              <h3 className="font-display text-lg font-bold text-ink mt-0.5">
                {dueReviews.length > 0 ? `Next Up (${dueReviews.length} Due)` : 'All Reviews Caught Up'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => navigate('/review')}
              className="text-xs font-medium text-ink-muted hover:text-ink flex items-center gap-1 transition-colors"
            >
              <span>Open Queue</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {dueReviews.length === 0 ? (
            <div className="p-4 rounded-xl bg-bg-alt/60 border border-line text-xs text-ink-muted flex items-center justify-between gap-3">
              <span>No overdue cards right now. Add new words or test yourself in Quiz Arena.</span>
              <button
                type="button"
                onClick={() => navigate('/daily')}
                className="px-3 py-1.5 rounded-lg bg-surface border border-line hover:border-ink/40 text-ink font-medium flex-shrink-0"
              >
                Daily Batch
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {dueReviews.slice(0, 4).map((w) => (
                <div
                  key={w.id}
                  className="p-3 rounded-xl bg-bg-alt/70 border border-line flex items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-display font-bold text-sm text-ink capitalize truncate">{w.word}</span>
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-surface border border-line text-ink-muted">
                        {w.level}
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-muted truncate mt-0.5">{w.meaning}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => speak(w.word)}
                    className="p-1.5 rounded-lg bg-surface border border-line hover:border-ink/40 text-ink-muted hover:text-ink flex-shrink-0 transition-colors"
                    title={`Pronounce ${w.word}`}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* BENTO ROW 3: Module Launch Dock (Desktop only — Mobile uses Bottom Dock & Hub) */}
      <div className="hidden md:block">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-[10px] font-mono font-semibold text-ink-muted uppercase tracking-widest">
            Workspaces
          </h2>
          <span className="text-[11px] text-ink-muted font-mono">
            {overview?.favoritesCount ?? 0} Starred Favorites
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {modules.map((m) => {
            const Icon = m.icon
            return (
              <button
                key={m.to}
                onClick={() => navigate(m.to)}
                className="bento-card bento-card-interactive rounded-xl p-4 text-left group relative"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="w-8 h-8 rounded-lg bg-bg-alt border border-line flex items-center justify-center text-ink-muted group-hover:text-ink group-hover:border-ink/30 transition-colors">
                    <Icon className="w-4 h-4" />
                  </div>
                  {m.badge ? (
                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-accent text-accent-contrast">
                      {m.badge}
                    </span>
                  ) : (
                    <ArrowUpRight className="w-3.5 h-3.5 text-ink-muted opacity-0 group-hover:opacity-100 transition-opacity" />
                  )}
                </div>
                <p className="text-sm font-semibold text-ink">{m.label}</p>
                <p className="text-[11px] text-ink-muted mt-0.5">{m.desc}</p>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
