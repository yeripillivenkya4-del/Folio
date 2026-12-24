import React, { useState, useEffect, useMemo } from 'react'
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts'
import { TrendingUp, CheckCircle, Flame, Award, CalendarClock, Activity, Layers, Download } from 'lucide-react'
import { useStatsStore } from '../store/useStatsStore'
import { useSettingsStore } from '../store/useSettingsStore'
import { DailyStat, ModeStat, DimensionStatsBreakdown } from '../../../shared/types'
import { simulateForgettingCurve } from '../../../shared/fsrs'

const STATUS_COLORS: Record<string, string> = {
  new: 'var(--border)',
  learning: 'var(--text-muted)',
  review: 'var(--text-2)',
  mastered: 'var(--text)'
}

export const Stats: React.FC = () => {
  const { overview, dailyActivity, statusDistribution, reviewForecast, loadStats } = useStatsStore()
  const workspaceVersion = useSettingsStore((s) => s.workspaceVersion)
  const [rangeDays, setRangeDays] = useState<number>(14)
  const [rangeActivity, setRangeActivity] = useState<DailyStat[]>([])
  const [modeStats, setModeStats] = useState<ModeStat[]>([])
  const [dimensions, setDimensions] = useState<DimensionStatsBreakdown | null>(null)
  const [simStability, setSimStability] = useState<number>(7)
  const [simEase, setSimEase] = useState<number>(2.5)

  useEffect(() => {
    const refreshAnalytics = () => {
      loadStats()
      if (window.api?.getModeStats) {
        window.api.getModeStats().then(setModeStats).catch(() => {})
      }
      if (window.api?.getDimensionStats) {
        window.api.getDimensionStats().then(setDimensions).catch(() => {})
      }
      if (window.api?.getDailyActivity) {
        window.api.getDailyActivity(rangeDays).then(setRangeActivity).catch(() => {})
      }
    }
    refreshAnalytics()
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshAnalytics()
    }
    window.addEventListener('focus', refreshAnalytics)
    document.addEventListener('visibilitychange', onVisible)
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refreshAnalytics()
    }, 15000)
    return () => {
      window.removeEventListener('focus', refreshAnalytics)
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(timer)
    }
  }, [rangeDays, workspaceVersion])

  const handleExportReport = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      rangeDays,
      overview,
      dailyActivity: activeWindowData,
      modeStats,
      dimensions,
      reviewForecast
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `lexilearn_analytics_${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleExportCsv = () => {
    const header = 'date,new_words,reviews,correct,accuracy_pct,minutes'
    const rows = activeWindowData.slice(-rangeDays).map((d) => {
      const acc = d.reviews > 0 ? Math.round(((d.correct || 0) / d.reviews) * 100) : 100
      return `${d.date},${d.new_words || 0},${d.reviews || 0},${d.correct || 0},${acc},${d.minutes || 0}`
    })
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `lexilearn_activity_${rangeDays}d_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  useEffect(() => {
    if (window.api?.getDailyActivity) {
      window.api.getDailyActivity(rangeDays).then(setRangeActivity).catch(() => {})
    }
  }, [rangeDays])

  const activeWindowData = rangeActivity.length > 0 ? rangeActivity : dailyActivity

  const forgettingCurveData = useMemo(
    () => simulateForgettingCurve(simStability, simEase, 30),
    [simStability, simEase]
  )

  const chartData = useMemo(() => {
    return activeWindowData.slice(-rangeDays).map((d) => ({
      date: d.date.slice(5),
      Reviews: d.reviews,
      'New Words': d.new_words,
      Minutes: d.minutes || 0,
      Accuracy: d.reviews > 0 ? Math.round(((d.correct || 0) / d.reviews) * 100) : 100
    }))
  }, [activeWindowData, rangeDays])

  const velocityAnalytics = useMemo(() => {
    const windowSlice = activeWindowData.slice(-rangeDays)
    const len = Math.max(1, windowSlice.length)
    const totalRevs = windowSlice.reduce((s, d) => s + (d.reviews || 0), 0)
    const totalNew = windowSlice.reduce((s, d) => s + (d.new_words || 0), 0)
    const totalMinutes = windowSlice.reduce((s, d) => s + (d.minutes || 0), 0)

    const last7 = dailyActivity.slice(-7).reduce((s, d) => s + (d.reviews || 0) + (d.new_words || 0), 0)
    const prev7 = dailyActivity.slice(-14, -7).reduce((s, d) => s + (d.reviews || 0) + (d.new_words || 0), 0)
    const deltaPct = prev7 > 0 ? Math.round(((last7 - prev7) / prev7) * 100) : last7 > 0 ? 100 : 0

    const unseenWords = statusDistribution.find((s) => s.status === 'new')?.count || 0
    const avgNew = totalNew / len
    const etaDays = unseenWords === 0 ? 0 : avgNew > 0.05 ? Math.ceil(unseenWords / avgNew) : null

    return {
      avgReviews: (totalRevs / len).toFixed(1),
      avgNew: avgNew.toFixed(1),
      totalMinutes,
      last7,
      deltaPct,
      unseenWords,
      etaDays
    }
  }, [activeWindowData, rangeDays, dailyActivity, statusDistribution])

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

  const pieData = statusDistribution.map((s) => ({
    name: s.status.charAt(0).toUpperCase() + s.status.slice(1),
    value: s.count,
    color: STATUS_COLORS[s.status] || 'var(--text-muted)'
  }))

  // Generate micro sparkline path for KPIs
  const sparkPath = useMemo(() => {
    const slice = dailyActivity.slice(-10)
    if (slice.length === 0) return 'M 0 18 L 60 18'
    const totals = slice.map((d) => (d.reviews || 0) + (d.new_words || 0))
    const maxV = Math.max(2, ...totals)
    return totals
      .map((v, i) => {
        const x = (i / Math.max(1, totals.length - 1)) * 60
        const y = 20 - (v / maxV) * 16
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`
      })
      .join(' ')
  }, [dailyActivity])

  const kpis = [
    { label: 'Active Streak', value: `${overview?.streakDays || 0}d`, sub: 'consecutive days', icon: Flame },
    { label: 'Words Mastered', value: overview?.wordsMastered || 0, sub: '21d+ interval', icon: CheckCircle },
    { label: 'Recall Accuracy', value: `${overview?.overallAccuracy || 100}%`, sub: 'all-time rate', icon: TrendingUp },
    { label: 'Total Reviews', value: overview?.totalReviews || 0, sub: `${overview?.xp || 0} XP earned`, icon: Award }
  ]

  const getHeatClass = (count: number) => {
    if (count <= 0) return 'heat-0'
    if (count <= 3) return 'heat-1'
    if (count <= 9) return 'heat-2'
    return 'heat-3'
  }

  return (
    <div className="p-3.5 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-4 sm:space-y-6 animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 pb-2.5 md:pb-4 md:border-b border-line">
        <div className="hidden md:block">
          <h1 className="font-display text-3xl font-bold text-ink tracking-tight">Progress &amp; Analytics</h1>
          <p className="text-xs text-ink-muted mt-1 font-mono uppercase tracking-wider">
            Vocabulary retention · Study velocity · Mastery distribution
          </p>
        </div>
        <div className="w-full sm:w-auto grid grid-cols-4 sm:flex items-center gap-1.5 bg-bg-alt border border-line p-1 rounded-xl sm:rounded-lg">
          {[7, 14, 30, 90].map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setRangeDays(days)}
              className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors ${
                rangeDays === days
                  ? 'bg-accent text-accent-contrast font-semibold'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {days}d
            </button>
          ))}
          <div className="flex items-center gap-1 pl-1 border-l border-line">
            <input
              type="number"
              min={1}
              max={365}
              value={rangeDays}
              onChange={(e) => {
                const n = parseInt(e.target.value, 10)
                if (!isNaN(n)) setRangeDays(Math.max(1, Math.min(365, n)))
              }}
              className="w-12 bg-surface border border-line rounded px-1.5 py-0.5 text-xs font-mono text-center text-ink focus:outline-none"
              title="Custom days window (1-365)"
            />
            <span className="text-[10px] font-mono text-ink-muted pr-1">d</span>
          </div>
          <button
            type="button"
            onClick={handleExportReport}
            className="ml-1 px-2.5 py-1 rounded-md border border-line bg-surface hover:border-ink/40 text-xs font-medium text-ink flex items-center gap-1 transition-colors"
            title="Download live analytics report (JSON)"
          >
            <Download className="w-3 h-3" />
            <span>JSON</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-2.5 py-1 rounded-md border border-line bg-surface hover:border-ink/40 text-xs font-medium text-ink flex items-center gap-1 transition-colors"
            title="Download daily activity log (CSV)"
          >
            <Download className="w-3 h-3" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Bento KPI Row with micro sparklines */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {kpis.map((kpi, idx) => {
          const Icon = kpi.icon
          return (
            <div key={idx} className="bento-card rounded-2xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-mono font-semibold text-ink-muted uppercase tracking-widest">
                  {kpi.label}
                </p>
                <Icon className="w-4 h-4 text-ink-muted" />
              </div>
              <div className="flex items-end justify-between gap-2">
                <div>
                  <p className="text-3xl font-bold text-ink font-mono tabular-nums">{kpi.value}</p>
                  <p className="text-[11px] text-ink-muted mt-0.5">{kpi.sub}</p>
                </div>
                <svg viewBox="0 0 60 22" className="w-16 h-6 overflow-visible flex-shrink-0 opacity-75">
                  <path
                    d={sparkPath}
                    fill="none"
                    stroke="var(--text)"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>
          )
        })}
      </div>

      {/* Main Analytics Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* 14-Day Velocity Area Chart (8 cols) */}
        <div className="lg:col-span-8 bento-card rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-[10px] font-mono font-semibold text-ink-muted uppercase tracking-widest">
                Daily Activity · Last {rangeDays} Days
              </h3>
              <p className="font-display text-lg font-bold text-ink mt-0.5">
                Study Velocity
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-ink-muted font-medium">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-ink inline-block" />
                Reviews
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-ink-muted inline-block" />
                New Words
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="reviewsFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--text)" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="var(--text)" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="newFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--text-muted)" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="var(--text-muted)" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} opacity={0.6} />
                <XAxis
                  dataKey="date"
                  stroke="transparent"
                  tick={{ fill: 'var(--text-muted)', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="transparent"
                  tick={{ fill: 'var(--text-muted)', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: 'var(--text)',
                    boxShadow: 'var(--shadow-md)'
                  }}
                  itemStyle={{ color: 'var(--text)' }}
                />
                <Area
                  type="monotone"
                  dataKey="Reviews"
                  stroke="var(--text)"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#reviewsFill)"
                />
                <Area
                  type="monotone"
                  dataKey="New Words"
                  stroke="var(--text-muted)"
                  strokeWidth={2}
                  strokeDasharray="4 3"
                  fillOpacity={1}
                  fill="url(#newFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Mastery Donut Breakdown (4 cols) */}
        <div className="lg:col-span-4 bento-card rounded-2xl p-6 space-y-4 flex flex-col justify-between">
          <div>
            <h3 className="text-[10px] font-mono font-semibold text-ink-muted uppercase tracking-widest">
              Lexicon Breakdown
            </h3>
            <p className="font-display text-lg font-bold text-ink mt-0.5">
              Mastery Ratio
            </p>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="45%"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={3}
                  dataKey="value"
                  stroke="none"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: 'var(--text)',
                    boxShadow: 'var(--shadow-md)'
                  }}
                  itemStyle={{ color: 'var(--text)' }}
                />
                <Legend
                  verticalAlign="bottom"
                  height={28}
                  iconSize={7}
                  iconType="circle"
                  formatter={(value) => (
                    <span style={{ color: 'var(--text-2)', fontSize: '11px', fontWeight: 500 }}>{value}</span>
                  )}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 28-Day Heatmap Matrix (12 cols) */}
        <div className="lg:col-span-12 bento-card rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-[10px] font-mono font-semibold text-ink-muted uppercase tracking-widest">
                28-Day Habit Matrix
              </h3>
              <p className="text-xs text-ink-muted mt-0.5">
                Daily combined new word introductions and spaced reviews
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-ink-muted">
              <span>0</span>
              <span className="w-3 h-3 rounded bg-bg-alt border border-line/70" />
              <span className="w-3 h-3 rounded bg-ink/25" />
              <span className="w-3 h-3 rounded bg-ink/60" />
              <span className="w-3 h-3 rounded bg-ink" />
              <span>10+</span>
            </div>
          </div>

          <div className="grid grid-cols-14 sm:grid-cols-14 gap-2" style={{ gridTemplateColumns: 'repeat(14, minmax(0, 1fr))' }}>
            {heatmapDays.map((day, idx) => {
              const total = (day.reviews || 0) + (day.new_words || 0)
              return (
                <div
                  key={day.date + idx}
                  title={day.date.startsWith('empty') ? '' : `${day.date}: ${total} total (${day.new_words} new, ${day.reviews} reviews)`}
                  className={`h-8 rounded-md border flex items-center justify-center text-[10px] font-mono transition-colors ${getHeatClass(total)} ${
                    total >= 10 ? 'text-accent-contrast font-bold' : 'text-ink-muted'
                  }`}
                >
                  {total > 0 ? total : ''}
                </div>
              )
            })}
          </div>
        </div>

        {/* 7-Day Review Forecast (5 cols) */}
        <div className="lg:col-span-5 bento-card rounded-2xl p-6 space-y-5 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-[10px] font-mono font-semibold text-ink-muted uppercase tracking-widest flex items-center gap-1.5">
                <CalendarClock className="w-3.5 h-3.5" />
                <span>7-Day Review Forecast</span>
              </h3>
              <p className="font-display text-lg font-bold text-ink mt-0.5">
                Upcoming Review Load
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-ink px-2.5 py-1 rounded-md bg-bg-alt border border-line">
              {(reviewForecast?.forecast || []).reduce((acc, f) => acc + f.dueCount, 0)} due
            </span>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={reviewForecast?.forecast || []} margin={{ top: 8, right: 6, left: -26, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} opacity={0.5} />
                <XAxis
                  dataKey="label"
                  stroke="transparent"
                  tick={{ fill: 'var(--text-muted)', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  stroke="transparent"
                  tick={{ fill: 'var(--text-muted)', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: 'var(--text)',
                    boxShadow: 'var(--shadow-md)'
                  }}
                  itemStyle={{ color: 'var(--text)' }}
                  cursor={{ fill: 'var(--border)', opacity: 0.35 }}
                />
                <Bar
                  name="Cards Due"
                  dataKey="dueCount"
                  fill="var(--text)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Retention Curve & Ease Health (7 cols) */}
        <div className="lg:col-span-7 bento-card rounded-2xl p-6 space-y-5 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <h3 className="text-[10px] font-mono font-semibold text-ink-muted uppercase tracking-widest flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5" />
                <span>Real Recall Performance</span>
              </h3>
              <p className="font-display text-lg font-bold text-ink mt-0.5">
                Observed Accuracy by Interval Maturity
              </p>
            </div>

            <div className="flex items-center gap-2 text-[11px] font-mono">
              <span className="px-2 py-1 rounded bg-bg-alt border border-line text-ink">
                Ease: {reviewForecast?.retentionHealth.avgEaseFactor ?? '2.50'}
              </span>
              <span className="px-2 py-1 rounded bg-bg-alt border border-line text-ink-2">
                Avg Int: {reviewForecast?.retentionHealth.avgIntervalDays ?? 0}d
              </span>
              <span className="px-2 py-1 rounded bg-bg-alt border border-line text-ink-muted">
                Weak: {reviewForecast?.retentionHealth.atRiskCount ?? 0}
              </span>
            </div>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={reviewForecast?.retentionHealth.retentionCurve || []} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="spacedCurveFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--text)" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="var(--text)" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="decayCurveFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--text-muted)" stopOpacity={0.14} />
                    <stop offset="95%" stopColor="var(--text-muted)" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} opacity={0.5} />
                <XAxis
                  dataKey="dayLabel"
                  stroke="transparent"
                  tick={{ fill: 'var(--text-muted)', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  stroke="transparent"
                  tick={{ fill: 'var(--text-muted)', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                  tickLine={false}
                  axisLine={false}
                  unit="%"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: 'var(--text)',
                    boxShadow: 'var(--shadow-md)'
                  }}
                  itemStyle={{ color: 'var(--text)' }}
                />
                <Area
                  name="Observed Recall Accuracy (%)"
                  type="monotone"
                  dataKey="spacedRetention"
                  stroke="var(--text)"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#spacedCurveFill)"
                />
                <Area
                  name="Active Words in Interval"
                  type="monotone"
                  dataKey="unreviewedDecay"
                  stroke="var(--text-muted)"
                  strokeWidth={1.75}
                  strokeDasharray="4 4"
                  fillOpacity={1}
                  fill="url(#decayCurveFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Live Practice Mode Breakdown (12 cols) */}
        <div className="lg:col-span-12 bento-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-[10px] font-mono font-semibold text-ink-muted uppercase tracking-widest flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                <span>Practice Mode Breakdown</span>
              </h3>
              <p className="font-display text-lg font-bold text-ink mt-0.5">
                Volume &amp; Accuracy Across Study Modes
              </p>
            </div>
            <span className="text-xs font-mono text-ink-muted">
              {modeStats.reduce((s, m) => s + m.total, 0)} logged attempts
            </span>
          </div>

          {modeStats.length === 0 ? (
            <p className="text-xs text-ink-muted">
              Complete flashcards, quizzes, stories, or leech drills to see per-mode accuracy metrics here.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {modeStats.map((m) => (
                <div key={m.mode} className="p-4 rounded-xl bg-bg-alt border border-line space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold uppercase text-ink">{m.mode}</span>
                    <span className="text-xs font-mono font-semibold text-ink-2">{m.accuracyPercent}%</span>
                  </div>
                  <div className="w-full bg-surface h-1.5 rounded-full overflow-hidden border border-line/60">
                    <div className="h-full bg-ink rounded-full" style={{ width: `${m.accuracyPercent}%` }} />
                  </div>
                  <p className="text-[11px] font-mono text-ink-muted">
                    {m.passed} / {m.total} recalled
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Live Velocity & Mastery Projections (12 cols) */}
        <div className="lg:col-span-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bento-card rounded-2xl p-5 space-y-1.5">
            <span className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted">
              7-Day Momentum
            </span>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold text-ink">{velocityAnalytics.last7}</span>
              <span
                className={`text-xs font-mono font-semibold ${
                  velocityAnalytics.deltaPct >= 0 ? 'text-good' : 'text-again'
                }`}
              >
                {velocityAnalytics.deltaPct >= 0 ? `+${velocityAnalytics.deltaPct}%` : `${velocityAnalytics.deltaPct}%`} vs prior 7d
              </span>
            </div>
            <p className="text-[11px] text-ink-muted">Combined reviews &amp; new words</p>
          </div>

          <div className="bento-card rounded-2xl p-5 space-y-1.5">
            <span className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted">
              Daily Pace ({rangeDays}d avg)
            </span>
            <div className="font-mono text-2xl font-bold text-ink">
              {velocityAnalytics.avgReviews} <span className="text-xs font-normal text-ink-muted">rev/d</span>
            </div>
            <p className="text-[11px] text-ink-muted">+{velocityAnalytics.avgNew} new words/day</p>
          </div>

          <div className="bento-card rounded-2xl p-5 space-y-1.5">
            <span className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted">
              Focus Time ({rangeDays}d)
            </span>
            <div className="font-mono text-2xl font-bold text-ink">
              {velocityAnalytics.totalMinutes >= 60
                ? `${Math.floor(velocityAnalytics.totalMinutes / 60)}h ${velocityAnalytics.totalMinutes % 60}m`
                : `${velocityAnalytics.totalMinutes}m`}
            </div>
            <p className="text-[11px] text-ink-muted">Logged active study sessions</p>
          </div>

          <div className="bento-card rounded-2xl p-5 space-y-1.5">
            <span className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted">
              Backlog Forecast
            </span>
            <div className="font-mono text-2xl font-bold text-ink">
              {velocityAnalytics.unseenWords === 0
                ? 'Clear'
                : velocityAnalytics.etaDays !== null
                  ? `~${velocityAnalytics.etaDays}d`
                  : '—'}
            </div>
            <p className="text-[11px] text-ink-muted">
              {velocityAnalytics.unseenWords === 0
                ? 'All deck words introduced'
                : `${velocityAnalytics.unseenWords} unseen words at current pace`}
            </p>
          </div>
        </div>

        {/* Focus Time & Daily Accuracy Trend (12 cols) */}
        <div className="lg:col-span-12 bento-card rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[10px] font-mono font-semibold text-ink-muted uppercase tracking-widest">
                Session Depth &amp; Recall Quality
              </h3>
              <p className="font-display text-lg font-bold text-ink mt-0.5">
                Daily Focus Minutes &amp; Recall Accuracy (%)
              </p>
            </div>
            <span className="text-xs font-mono text-ink-muted">Last {rangeDays} days</span>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: 'var(--text)'
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area type="monotone" dataKey="Accuracy" stroke="var(--accent)" fill="var(--accent)" fillOpacity={0.18} strokeWidth={2} />
                <Area type="monotone" dataKey="Minutes" stroke="var(--info)" fill="var(--info)" fillOpacity={0.15} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* FSRS-5 Personal Forgetting Curve Simulator (12 cols) */}
        <div className="lg:col-span-12 bento-card rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-[10px] font-mono font-semibold text-ink-muted uppercase tracking-widest">
                FSRS-5 Memory Engine
              </h3>
              <p className="font-display text-lg font-bold text-ink mt-0.5">
                Personal Forgetting Curve Simulator
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs font-mono">
              <label className="flex items-center gap-2 text-ink-2">
                <span>Stability: {simStability}d</span>
                <input
                  type="range"
                  min={1}
                  max={30}
                  value={simStability}
                  onChange={(e) => setSimStability(Number(e.target.value))}
                  className="w-24 accent-current cursor-pointer"
                />
              </label>
              <label className="flex items-center gap-2 text-ink-2">
                <span>Ease: {simEase.toFixed(1)}x</span>
                <input
                  type="range"
                  min={1.3}
                  max={3.0}
                  step={0.1}
                  value={simEase}
                  onChange={(e) => setSimEase(Number(e.target.value))}
                  className="w-24 accent-current cursor-pointer"
                />
              </label>
            </div>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={forgettingCurveData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} axisLine={false} tickLine={false} interval={4} />
                <YAxis domain={[0, 100]} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: 'var(--text)'
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area type="monotone" dataKey="withReview" name="With Optimal Review (%)" stroke="var(--accent)" fill="var(--accent)" fillOpacity={0.22} strokeWidth={2} />
                <Area type="monotone" dataKey="retrievability" name="Without Review (%)" stroke="var(--again)" fill="var(--again)" fillOpacity={0.12} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Live CEFR Level & Pack Mastery Breakdown (12 cols) */}
        {dimensions && (
          <div className="lg:col-span-12 grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bento-card rounded-2xl p-6 space-y-4">
              <div>
                <h3 className="text-[10px] font-mono font-semibold text-ink-muted uppercase tracking-widest">
                  Proficiency Bands
                </h3>
                <p className="font-display text-lg font-bold text-ink mt-0.5">
                  CEFR Level Coverage &amp; Accuracy
                </p>
              </div>
              <div className="space-y-3">
                {dimensions.byLevel.map((lvl) => {
                  const studiedPct = lvl.total ? Math.round((lvl.learned / lvl.total) * 100) : 0
                  return (
                    <div key={lvl.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="font-bold text-ink">{lvl.key}</span>
                        <span className="text-ink-muted">
                          {lvl.learned}/{lvl.total} studied · {lvl.mastered} mastered
                          {lvl.accuracyPercent > 0 ? ` · ${lvl.accuracyPercent}% acc` : ''}
                        </span>
                      </div>
                      <div className="w-full bg-bg-alt h-2 rounded-full overflow-hidden border border-line/60">
                        <div className="h-full bg-ink rounded-full" style={{ width: `${studiedPct}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="bento-card rounded-2xl p-6 space-y-4">
              <div>
                <h3 className="text-[10px] font-mono font-semibold text-ink-muted uppercase tracking-widest">
                  Grammar &amp; Pack Composition
                </h3>
                <p className="font-display text-lg font-bold text-ink mt-0.5">
                  Library Breakdown by Pack
                </p>
              </div>
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {dimensions.byPack.map((pk) => {
                  const pct = pk.total ? Math.round((pk.learned / pk.total) * 100) : 0
                  return (
                    <div key={pk.key} className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-bg-alt border border-line text-xs">
                      <span className="font-medium text-ink capitalize truncate">
                        {pk.key.replace(/-/g, ' ')}
                      </span>
                      <div className="flex items-center gap-2 font-mono text-ink-muted flex-shrink-0">
                        <span>{pk.learned}/{pk.total}</span>
                        <span className="text-ink font-semibold w-9 text-right">{pct}%</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
