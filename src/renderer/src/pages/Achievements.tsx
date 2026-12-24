import React, { useState, useEffect } from 'react'
import {
  Trophy,
  Sparkles,
  Flame,
  Zap,
  BookOpen,
  Award,
  ShieldCheck,
  RotateCcw,
  Star,
  CheckCircle2,
  Lock,
  Calendar,
  Plus,
  Trash2,
  Target,
  X
} from 'lucide-react'
import { useStatsStore } from '../store/useStatsStore'
import { StudyPlan, CustomMilestone, MilestoneMetricType, ChapterSummary } from '../../../shared/types'

const ICON_MAP: Record<string, any> = {
  Target: Target,
  Sparkles: Sparkles,
  Trophy: Trophy,
  Flame: Flame,
  Zap: Zap,
  BookOpen: BookOpen,
  Award: Award,
  ShieldCheck: ShieldCheck,
  RotateCcw: RotateCcw,
  Star: Star
}

const METRIC_LABELS: Record<MilestoneMetricType, string> = {
  words_learned: 'Words Learned',
  words_mastered: 'Words Mastered',
  total_reviews: 'Total Reviews',
  streak_days: 'Day Streak',
  study_minutes: 'Focus Minutes',
  xp: 'Total XP',
  favorites_count: 'Starred Favorites',
  accuracy_rate: 'Accuracy (%)'
}

const MILESTONE_PRESETS: Array<{ title: string; metric: MilestoneMetricType; target: number }> = [
  { title: 'Learn 50 Words', metric: 'words_learned', target: 50 },
  { title: '7-Day Streak', metric: 'streak_days', target: 7 },
  { title: 'Master 25 Words', metric: 'words_mastered', target: 25 },
  { title: '200 Reviews', metric: 'total_reviews', target: 200 },
  { title: '60 Focus Minutes', metric: 'study_minutes', target: 60 },
  { title: 'Reach 1,000 XP', metric: 'xp', target: 1000 },
  { title: 'Star 15 Favorites', metric: 'favorites_count', target: 15 },
  { title: '90% Accuracy', metric: 'accuracy_rate', target: 90 }
]

export const Achievements: React.FC = () => {
  const { overview, achievements, dailyActivity, loadStats } = useStatsStore()

  const [achFilter, setAchFilter] = useState<'all' | 'unlocked' | 'locked'>('all')
  const [plans, setPlans] = useState<StudyPlan[]>([])
  const [milestones, setMilestones] = useState<CustomMilestone[]>([])
  const [chaptersList, setChaptersList] = useState<ChapterSummary[]>([])

  const [showPlanForm, setShowPlanForm] = useState(false)
  const [planTitle, setPlanTitle] = useState('')
  const [planDate, setPlanDate] = useState('')
  const [planTargetWords, setPlanTargetWords] = useState('150')
  const [planBook, setPlanBook] = useState('')

  const [showMilestoneForm, setShowMilestoneForm] = useState(false)
  const [mTitle, setMTitle] = useState('')
  const [mMetric, setMMetric] = useState<MilestoneMetricType>('words_learned')
  const [mTarget, setMTarget] = useState('250')

  const loadRoadmap = async () => {
    if (window.api?.getStudyPlans && window.api?.getCustomMilestones) {
      const [pList, mList] = await Promise.all([
        window.api.getStudyPlans(),
        window.api.getCustomMilestones()
      ])
      setPlans(pList)
      setMilestones(mList)
    }
  }

  useEffect(() => {
    const refreshAll = () => {
      loadStats()
      loadRoadmap()
    }
    refreshAll()
    if (window.api?.getChapters) {
      window.api.getChapters().then(setChaptersList).catch(() => {})
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshAll()
    }
    window.addEventListener('focus', refreshAll)
    document.addEventListener('visibilitychange', handleVisibility)
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refreshAll()
    }, 15000)
    return () => {
      window.removeEventListener('focus', refreshAll)
      document.removeEventListener('visibilitychange', handleVisibility)
      window.clearInterval(timer)
    }
  }, [])

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!planTitle.trim() || !planDate || !window.api?.createStudyPlan) return
    const targetNum = Math.max(1, parseInt(planTargetWords, 10) || 100)
    await window.api.createStudyPlan(planTitle.trim(), planDate, targetNum, planBook.trim())
    setPlanTitle('')
    setPlanDate('')
    setPlanTargetWords('150')
    setPlanBook('')
    setShowPlanForm(false)
    await loadRoadmap()
  }

  const handleDeletePlan = async (id: number) => {
    if (!window.api?.deleteStudyPlan) return
    await window.api.deleteStudyPlan(id)
    await loadRoadmap()
  }

  const handleCreateMilestone = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!mTitle.trim() || !window.api?.createCustomMilestone) return
    const targetNum = Math.max(1, parseInt(mTarget, 10) || 100)
    await window.api.createCustomMilestone(mTitle.trim(), mMetric, targetNum)
    setMTitle('')
    setMTarget('250')
    setShowMilestoneForm(false)
    await loadRoadmap()
  }

  const handleDeleteMilestone = async (id: number) => {
    if (!window.api?.deleteCustomMilestone) return
    await window.api.deleteCustomMilestone(id)
    await loadRoadmap()
  }

  const handleQuickAddPreset = async (preset: { title: string; metric: MilestoneMetricType; target: number }) => {
    if (!window.api?.createCustomMilestone) return
    await window.api.createCustomMilestone(preset.title, preset.metric, preset.target)
    await loadRoadmap()
  }

  const unlockedCount = achievements.filter((a) => a.unlocked).length

  const paceBadgeStyle = (status: StudyPlan['paceStatus']) => {
    switch (status) {
      case 'completed':
        return 'bg-accent text-accent-contrast border-ink'
      case 'ahead':
        return 'bg-bg-alt text-good border-good/40'
      case 'behind':
        return 'bg-bg-alt text-again border-again/40'
      default:
        return 'bg-bg-alt text-ink border-line'
    }
  }

  return (
    <div className="p-3.5 sm:p-8 max-w-5xl mx-auto space-y-4 sm:space-y-8 animate-in fade-in duration-150">
      {/* Header */}
      <div className="pb-3 md:pb-5 md:border-b border-line flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="hidden md:block">
          <h1 className="font-display text-3xl font-bold text-ink tracking-tight">
            Achievements &amp; Roadmap
          </h1>
          <p className="text-sm text-ink-muted mt-1">
            Plan your exam or book finish dates, track live daily pacing, and create personal milestones
          </p>
        </div>

        <div className="flex items-center gap-2 bg-surface border border-line px-3.5 py-1.5 rounded-lg text-xs font-mono font-semibold text-ink self-start sm:self-auto">
          <Trophy className="w-3.5 h-3.5 text-ink-muted" />
          <span>{unlockedCount} / {achievements.length} UNLOCKED</span>
        </div>
      </div>

      {/* Level & XP Hero Banner */}
      <div className="rounded-2xl bento-card bg-dot-grid p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div className="w-16 h-16 rounded-xl bg-accent text-accent-contrast flex flex-col items-center justify-center flex-shrink-0">
            <span className="text-[9px] uppercase font-bold tracking-widest opacity-60">Level</span>
            <span className="font-display text-2xl font-bold">{overview?.level || 1}</span>
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <h2 className="font-display text-2xl font-bold text-ink">
                {overview?.levelTitle || 'Novice'}
              </h2>
              <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-md bg-bg-alt border border-line text-ink">
                {overview?.xp || 0} XP
              </span>
            </div>
            <p className="text-xs text-ink-muted leading-relaxed">
              Consistent study and spaced repetition advance your lexicographical standing.
            </p>
            {overview && (
              <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] font-mono text-ink-muted">
                <span className="px-2 py-0.5 rounded bg-bg-alt border border-line">
                  Reviews: +{overview.totalReviews * 10} XP
                </span>
                <span className="px-2 py-0.5 rounded bg-bg-alt border border-line">
                  Mastered: +{overview.wordsMastered * 50} XP
                </span>
                <span className="px-2 py-0.5 rounded bg-bg-alt border border-line">
                  Streak: +{overview.streakDays * 25} XP
                </span>
                <span className="px-2 py-0.5 rounded bg-bg-alt border border-line">
                  Starred: +{overview.favoritesCount * 5} XP
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="w-full md:w-64 space-y-2">
          <div className="flex justify-between text-xs font-medium">
            <span className="text-ink-muted">Next Level</span>
            <span className="text-ink font-mono font-semibold">{overview?.levelProgress || 0}%</span>
          </div>
          <div className="w-full bg-bg-alt border border-line h-2 rounded-full overflow-hidden">
            <div
              className="bg-ink h-full rounded-full transition-all duration-500"
              style={{ width: `${overview?.levelProgress || 0}%` }}
            />
          </div>
        </div>
      </div>

      {/* Custom Exam / Book Pacing Roadmap */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xs font-mono font-semibold uppercase tracking-widest text-ink-muted flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              <span>Exam &amp; Book Pacing Roadmap</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowPlanForm((v) => !v)}
            className="px-3.5 py-1.5 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Study Plan</span>
          </button>
        </div>

        {showPlanForm && (
          <form onSubmit={handleCreatePlan} className="bento-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-ink">Create Target Pacing Plan</h3>
              <button type="button" onClick={() => setShowPlanForm(false)} className="text-ink-muted hover:text-ink">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                required
                value={planTitle}
                onChange={(e) => setPlanTitle(e.target.value)}
                placeholder="Goal title (e.g. GRE Exam)"
                className="bg-bg-alt border border-line rounded-lg px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
              />
              <input
                type="date"
                required
                value={planDate}
                onChange={(e) => setPlanDate(e.target.value)}
                className="bg-bg-alt border border-line rounded-lg px-3 py-2 text-xs font-mono text-ink focus:outline-none focus:border-ink/40"
                title="Target completion date"
              />
              <input
                type="number"
                required
                min={1}
                max={10000}
                value={planTargetWords}
                onChange={(e) => setPlanTargetWords(e.target.value)}
                placeholder="Target words (e.g. 150)"
                className="bg-bg-alt border border-line rounded-lg px-3 py-2 text-xs font-mono text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
              />
              <input
                type="text"
                value={planBook}
                onChange={(e) => setPlanBook(e.target.value)}
                list="roadmap-book-chapters"
                placeholder="Book/Chapter filter (optional)"
                className="bg-bg-alt border border-line rounded-lg px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
              />
              <datalist id="roadmap-book-chapters">
                {Array.from(
                  new Set([
                    ...chaptersList.map((c) => c.book_name).filter(Boolean),
                    ...chaptersList.map((c) => c.name).filter(Boolean)
                  ])
                ).map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </div>
            <div className="flex justify-end">
              <button type="submit" className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold">
                Save Pacing Plan
              </button>
            </div>
          </form>
        )}

        {plans.length === 0 ? (
          <div className="bento-card rounded-2xl p-6 text-xs text-ink-muted flex items-center justify-between gap-4">
            <span>
              Set a target finish date for your book or exam to automatically calculate daily required word pace.
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {plans.map((p) => {
              const pct = Math.min(100, Math.round((p.completedWords / Math.max(1, p.target_words)) * 100))
              const recent14New = dailyActivity.slice(-14).reduce((s, d) => s + (d.new_words || 0), 0)
              const avgPerDay = recent14New / Math.max(1, Math.min(14, dailyActivity.length || 14))
              const projectedDays = avgPerDay > 0 && p.remainingWords > 0 ? Math.ceil(p.remainingWords / avgPerDay) : null
              let projectedDateLabel = ''
              if (projectedDays !== null) {
                const eta = new Date()
                eta.setDate(eta.getDate() + projectedDays)
                projectedDateLabel = `Projected finish: ${eta.toISOString().slice(0, 10)} (${avgPerDay.toFixed(1)}/d recent pace)`
              }
              return (
                <div key={p.id} className="bento-card rounded-xl p-5 space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-display text-base font-bold text-ink">{p.title}</h3>
                        <span
                          className={`text-[10px] font-mono font-semibold uppercase px-2 py-0.5 rounded border ${paceBadgeStyle(
                            p.paceStatus
                          )}`}
                        >
                          {p.paceStatus.replace('-', ' ')}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-ink-muted mt-0.5">
                        Target: {p.target_date} · {p.daysRemaining}d left
                        {p.book_name ? ` · Scope: ${p.book_name}` : ''}
                      </p>
                      {projectedDateLabel && (
                        <p className="text-[10px] font-mono text-ink-2 mt-0.5">{projectedDateLabel}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeletePlan(p.id)}
                      className="p-1 text-ink-muted hover:text-again"
                      title="Delete plan"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-baseline justify-between text-xs">
                    <span className="font-mono text-ink font-semibold">
                      {p.completedWords} / {p.target_words} words ({pct}%)
                    </span>
                    <span className="font-mono text-ink-2">
                      {p.requiredPerDay === 0 ? 'Goal reached' : `${p.requiredPerDay} words / day needed`}
                    </span>
                  </div>

                  <div className="w-full bg-bg-alt h-2 rounded-full overflow-hidden border border-line/60">
                    <div className="h-full bg-ink rounded-full transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Custom User Milestones */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-mono font-semibold uppercase tracking-widest text-ink-muted flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5" />
            <span>Your Custom Milestones</span>
          </h2>
          <button
            type="button"
            onClick={() => setShowMilestoneForm((v) => !v)}
            className="px-3 py-1.5 rounded-lg border border-line bg-surface text-xs font-medium text-ink hover:border-ink/40 flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Milestone</span>
          </button>
        </div>

        {showMilestoneForm && (
          <form onSubmit={handleCreateMilestone} className="bento-card rounded-2xl p-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <input
              type="text"
              required
              value={mTitle}
              onChange={(e) => setMTitle(e.target.value)}
              placeholder="Milestone title (e.g. Learn 250 Words)"
              className="flex-1 bg-bg-alt border border-line rounded-lg px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:outline-none"
            />
            <select
              value={mMetric}
              onChange={(e) => setMMetric(e.target.value as MilestoneMetricType)}
              className="bg-bg-alt border border-line rounded-lg px-3 py-2 text-xs text-ink focus:outline-none"
            >
              {(Object.keys(METRIC_LABELS) as MilestoneMetricType[]).map((k) => (
                <option key={k} value={k}>{METRIC_LABELS[k]}</option>
              ))}
            </select>
            <input
              type="number"
              required
              min={1}
              value={mTarget}
              onChange={(e) => setMTarget(e.target.value)}
              placeholder="Target"
              className="w-24 bg-bg-alt border border-line rounded-lg px-3 py-2 text-xs font-mono text-ink focus:outline-none"
            />
            <button type="submit" className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold">
              Create
            </button>
          </form>
        )}

        {/* Quick-Add Milestone Presets */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-mono uppercase tracking-widest text-ink-muted">Quick Add:</span>
          {MILESTONE_PRESETS.filter(
            (p) => !milestones.some((m) => m.metric_type === p.metric && m.target_value === p.target)
          ).map((preset) => (
            <button
              key={`${preset.metric}-${preset.target}`}
              type="button"
              onClick={() => handleQuickAddPreset(preset)}
              className="px-2.5 py-1 rounded-lg border border-line bg-bg-alt hover:border-ink/40 text-[11px] font-medium text-ink transition-colors flex items-center gap-1"
            >
              <Plus className="w-3 h-3 text-ink-muted" />
              <span>{preset.title}</span>
            </button>
          ))}
        </div>

        {milestones.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {milestones.map((m) => {
              const pct = Math.min(100, Math.round((m.currentValue / Math.max(1, m.target_value)) * 100))
              return (
                <div key={m.id} className="bento-card rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-ink">{m.title}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-bg-alt border border-line text-ink-muted">
                        {METRIC_LABELS[m.metric_type]}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteMilestone(m.id)}
                      className="p-1 text-ink-muted hover:text-again"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex justify-between text-[11px] font-mono text-ink-muted">
                    <span>{m.currentValue} / {m.target_value}</span>
                    <span className={m.unlocked ? 'text-ink font-semibold' : ''}>
                      {m.unlocked ? 'Unlocked' : `${pct}%`}
                    </span>
                  </div>
                  <div className="w-full bg-bg-alt h-1.5 rounded-full overflow-hidden border border-line/50">
                    <div className="h-full bg-ink rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Built-in Achievements Grid */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-mono font-semibold uppercase tracking-widest text-ink-muted">
            Core Milestones ({unlockedCount} / {achievements.length})
          </h2>
          <div className="flex items-center gap-1 bg-bg-alt border border-line p-1 rounded-lg">
            {(['all', 'unlocked', 'locked'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setAchFilter(f)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium capitalize transition-colors ${
                  achFilter === f
                    ? 'bg-accent text-accent-contrast font-semibold'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {achievements
            .filter((a) => (achFilter === 'unlocked' ? a.unlocked : achFilter === 'locked' ? !a.unlocked : true))
            .map((ach) => {
            const Icon = ICON_MAP[ach.icon] || Award
            const progressPercent = Math.min(100, Math.round((ach.progress / ach.maxProgress) * 100))

            return (
              <div
                key={ach.id}
                className={`rounded-xl bento-card p-5 flex items-start gap-4 transition-all ${
                  ach.unlocked ? 'border-ink/40' : 'opacity-65'
                }`}
              >
                <div
                  className={`w-11 h-11 rounded-lg flex items-center justify-center flex-shrink-0 border ${
                    ach.unlocked
                      ? 'bg-accent border-accent text-accent-contrast'
                      : 'bg-bg-alt border-line text-ink-muted'
                  }`}
                >
                  {ach.unlocked ? <Icon className="w-5 h-5" /> : <Lock className="w-4 h-4 opacity-70" />}
                </div>

                <div className="flex-1 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold text-ink">{ach.title}</h3>
                    <span
                      className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md ${
                        ach.unlocked
                          ? 'bg-accent text-accent-contrast'
                          : 'bg-bg-alt text-ink-muted border border-line'
                      }`}
                    >
                      +{ach.xpReward} XP
                    </span>
                  </div>

                  <p className="text-xs text-ink-muted leading-relaxed">{ach.description}</p>

                  <div className="pt-1 space-y-1.5">
                    <div className="flex justify-between text-[11px] text-ink-muted font-mono">
                      <span>{ach.progress} / {ach.maxProgress}</span>
                      {ach.unlocked ? (
                        <span className="text-ink font-semibold flex items-center gap-1 font-sans">
                          <CheckCircle2 className="w-3 h-3" />
                          Unlocked
                        </span>
                      ) : (
                        <span>{progressPercent}%</span>
                      )}
                    </div>
                    <div className="w-full bg-bg-alt h-1.5 rounded-full overflow-hidden border border-line/50">
                      <div
                        className="h-full bg-ink rounded-full transition-all duration-300"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
