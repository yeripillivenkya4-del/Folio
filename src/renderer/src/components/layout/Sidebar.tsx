import React, { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Sparkles,
  Repeat,
  BrainCircuit,
  Library,
  BarChart3,
  Settings,
  Trophy,
  Flame,
  PanelLeftClose,
  PanelLeftOpen,
  BookOpenText,
  FolderKanban,
  BookOpen,
  ChevronsUpDown,
  UserPlus,
  Check,
  MessageSquare,
  TableProperties,
  BookMarked,
  ImagePlus,
  Headphones
} from 'lucide-react'
import { useWordStore } from '../../store/useWordStore'
import { useStatsStore } from '../../store/useStatsStore'
import { useSettingsStore } from '../../store/useSettingsStore'
import { CEFR_LEVELS } from '../../../../shared/constants'
import { resolveLanguageOption } from '../../../../shared/languages'
import { BrandLogo } from './BrandLogo'

interface SidebarProps {
  mobileOpen?: boolean
  onCloseMobile?: () => void
}

export const Sidebar: React.FC<SidebarProps> = () => {
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1120 : false
  )
  const manualCollapseRef = useRef<boolean | null>(null)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)

  useEffect(() => {
    const onResize = () => {
      if (manualCollapseRef.current !== null) return
      setCollapsed(window.innerWidth < 1120)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number; width: number }>({
    top: 112,
    left: 10,
    width: 220
  })
  const accountMenuRef = useRef<HTMLDivElement>(null)
  const accountPopoverRef = useRef<HTMLDivElement>(null)
  const dueReviewsCount = useWordStore((s) => s.dueReviews.length)
  const overview = useStatsStore((s) => s.overview)
  const settings = useSettingsStore((s) => s.settings)
  const updateSetting = useSettingsStore((s) => s.updateSetting)
  const accounts = useSettingsStore((s) => s.accounts)
  const activeAccount = useSettingsStore((s) => s.activeAccount)
  const switchAccount = useSettingsStore((s) => s.switchAccount)
  const openNewAccountModal = useSettingsStore((s) => s.openNewAccountModal)

  useEffect(() => {
    if (!accountMenuOpen) return
    const updatePosition = () => {
      const el = accountMenuRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      if (collapsed) {
        setPopoverPos({
          top: rect.top,
          left: rect.right + 10,
          width: 248
        })
      } else {
        setPopoverPos({
          top: rect.bottom + 6,
          left: rect.left,
          width: Math.max(rect.width, 220)
        })
      }
    }
    updatePosition()

    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node
      const insideTrigger = accountMenuRef.current?.contains(target)
      const insidePopover = accountPopoverRef.current?.contains(target)
      if (!insideTrigger && !insidePopover) {
        setAccountMenuOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false)
    }

    window.addEventListener('mousedown', onOutside)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', updatePosition)
    return () => {
      window.removeEventListener('mousedown', onOutside)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', updatePosition)
    }
  }, [accountMenuOpen, collapsed])

  const activeTargetMeta = resolveLanguageOption(settings.targetLanguage)

  const groups = [
    {
      title: 'Learn',
      items: [
        { to: '/', label: 'Overview', icon: LayoutDashboard },
        { to: '/daily', label: 'Daily Words', icon: Sparkles },
        {
          to: '/review',
          label: 'Spaced Review',
          icon: Repeat,
          badge: dueReviewsCount > 0 ? dueReviewsCount : null
        },
        { to: '/quiz', label: 'Quiz Arena', icon: BrainCircuit },
        { to: '/tutor', label: 'AI Tutor', icon: MessageSquare },
        { to: '/grammar', label: 'Grammar Lab', icon: TableProperties },
        { to: '/reader', label: 'Reading Lab', icon: BookMarked },
        { to: '/visual-studio', label: 'Visual Studio', icon: ImagePlus },
        { to: '/podcast', label: 'Podcast Lab', icon: Headphones },
        { to: '/stories', label: 'Context Stories', icon: BookOpenText },
        { to: '/chapters', label: 'Book Chapters', icon: BookOpen },
        { to: '/packs', label: 'Packs & Folders', icon: FolderKanban },
        { to: '/library', label: 'Word Library', icon: Library }
      ]
    },
    {
      title: 'System',
      items: [
        { to: '/stats', label: 'Analytics', icon: BarChart3 },
        { to: '/achievements', label: 'Achievements', icon: Trophy },
        { to: '/settings', label: 'Settings', icon: Settings }
      ]
    }
  ]

  const masteryPct = overview?.totalWords
    ? Math.min(100, Math.round(((overview.wordsMastered || 0) / overview.totalWords) * 100))
    : 0

  const levelPct = overview?.levelProgress ?? 0
  const ringR = 12
  const ringCirc = 2 * Math.PI * ringR
  const ringOffset = ringCirc - (levelPct / 100) * ringCirc

  const goal = settings.dailyNewWordsGoal || 10
  const learnedToday = overview?.wordsLearnedToday || 0
  const quotaPct = Math.min(100, Math.round((learnedToday / goal) * 100))

  return (
    <aside
      className={`hidden md:flex md:relative h-screen bg-bg-alt border-r border-line flex-col justify-between select-none flex-shrink-0 transition-all duration-200 ${
        collapsed ? 'w-[64px]' : 'w-60'
      }`}
    >
      {/* Top Brand Header (Full-Height Chrome) */}
      <div className="h-12 border-b border-line px-3 flex items-center justify-between drag-region flex-shrink-0">
        {!collapsed && (
          <div
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 no-drag cursor-pointer pl-0.5 group"
          >
            <BrandLogo size="sm" className="group-hover:opacity-90 transition-opacity" />
            <span className="font-display text-[15px] font-bold text-ink tracking-tight">
              Folio
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={() =>
            setCollapsed((c) => {
              const next = !c
              manualCollapseRef.current = next
              return next
            })
          }
          className={`no-drag w-7 h-7 rounded-md flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface transition-colors ${
            collapsed ? 'mx-auto' : ''
          }`}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      {/* Scrollable Middle Area */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {/* Account Switcher Strip */}
        <div className="relative" ref={accountMenuRef}>
          <button
            type="button"
            onClick={() => setAccountMenuOpen((o) => !o)}
            className={`w-full rounded-lg border transition-all flex items-center ${
              collapsed ? 'justify-center p-1.5 w-9 h-9 mx-auto' : 'justify-between px-2.5 py-1.5 gap-2'
            } ${
              accountMenuOpen
                ? 'bg-surface border-ink shadow-sm'
                : 'bg-surface border-line hover:border-ink-muted'
            }`}
            title={
              activeAccount
                ? `${activeAccount.displayName} (@${activeAccount.username}) · ${activeTargetMeta.name}`
                : 'Switch or create account'
            }
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-6 h-6 rounded-md flex items-center justify-center text-[11px] font-mono font-bold text-white border border-line flex-shrink-0"
                style={{ backgroundColor: activeAccount?.avatarColor || '#18181b' }}
              >
                {(activeAccount?.displayName || 'L').slice(0, 1).toUpperCase()}
              </span>
              {!collapsed && (
                <div className="min-w-0 text-left">
                  <p className="text-xs font-semibold text-ink truncate leading-tight">
                    {activeAccount?.displayName || 'Learner'}
                  </p>
                  <p className="text-[10px] font-mono text-ink-muted truncate">
                    {activeTargetMeta.badge} · {overview?.totalWords ?? 0} words
                  </p>
                </div>
              )}
            </div>
            {!collapsed && <ChevronsUpDown className="w-3.5 h-3.5 text-ink-muted flex-shrink-0" />}
          </button>

          {accountMenuOpen &&
            createPortal(
              <div
                ref={accountPopoverRef}
                style={{
                  position: 'fixed',
                  top: `${popoverPos.top}px`,
                  left: `${popoverPos.left}px`,
                  width: `${popoverPos.width}px`
                }}
                className="z-[90] rounded-xl bg-surface border border-line shadow-deep p-2 space-y-2 animate-in fade-in duration-100"
              >
                <div className="flex items-center justify-between px-1.5 pt-0.5">
                  <span className="text-[10px] font-mono uppercase tracking-widest text-ink-muted">
                    Accounts ({accounts.length})
                  </span>
                  <span className="text-[10px] font-mono text-ink-muted">
                    {activeTargetMeta.badge}
                  </span>
                </div>

                <div className="space-y-1 max-h-48 overflow-y-auto">
                  {accounts.map((acc) => {
                    const isCurrent = acc.id === activeAccount?.id
                    const langMeta = resolveLanguageOption(acc.targetLanguage)
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={async () => {
                          await switchAccount(acc.id)
                          setAccountMenuOpen(false)
                        }}
                        className={`w-full px-2 py-2 rounded-lg text-left flex items-center justify-between gap-2 border transition-colors ${
                          isCurrent
                            ? 'bg-bg-alt border-line text-ink'
                            : 'bg-transparent border-transparent hover:bg-bg-alt text-ink-2 hover:text-ink'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-6 h-6 rounded-md flex items-center justify-center text-[10px] font-mono font-bold text-white border border-line flex-shrink-0"
                            style={{ backgroundColor: acc.avatarColor || '#18181b' }}
                          >
                            {acc.displayName.slice(0, 1).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-ink truncate leading-tight">
                              {acc.displayName}
                            </p>
                            <p className="text-[10px] font-mono text-ink-muted truncate mt-0.5">
                              {langMeta.name} ({langMeta.badge}) · {acc.wordCount || 0}w
                            </p>
                          </div>
                        </div>
                        {isCurrent && (
                          <span className="w-4 h-4 rounded-full bg-accent text-accent-contrast flex items-center justify-center flex-shrink-0">
                            <Check className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>

                <div className="pt-1.5 border-t border-line flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false)
                      openNewAccountModal()
                    }}
                    className="flex-1 h-8 px-2.5 rounded-lg bg-accent text-accent-contrast text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity whitespace-nowrap"
                  >
                    <UserPlus className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>New Account</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false)
                      navigate('/settings')
                    }}
                    className="h-8 px-2.5 rounded-lg bg-bg-alt border border-line hover:border-ink-muted text-xs font-medium text-ink-2 hover:text-ink transition-colors whitespace-nowrap"
                  >
                    Manage
                  </button>
                </div>
              </div>,
              document.body
            )}
        </div>

        {/* Compact Daily Progress & Single-Row CEFR Filter (Expanded only) */}
        {!collapsed && (
          <div className="rounded-lg bg-surface border border-line p-2.5 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                Today&apos;s Quota
              </span>
              <span className="font-mono font-semibold text-ink tabular-nums">
                {learnedToday}/{goal}
              </span>
            </div>
            <div className="w-full h-1.5 bg-bg rounded-full overflow-hidden">
              <div
                className="h-full bg-accent rounded-full transition-all duration-500"
                style={{ width: `${quotaPct}%` }}
              />
            </div>
            <div className="grid grid-cols-7 gap-0.5 bg-bg border border-line rounded-md p-0.5">
              {CEFR_LEVELS.map((lvl) => {
                const active = settings.selectedLevel === lvl
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => updateSetting('selectedLevel', lvl)}
                    className={`h-5 rounded text-[9.5px] font-mono font-medium flex items-center justify-center transition-colors ${
                      active
                        ? 'bg-accent text-accent-contrast font-semibold shadow-sm'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                    title={lvl === 'ALL' ? 'All Levels' : `Level ${lvl}`}
                  >
                    {lvl}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Navigation Groups */}
        {groups.map((group) => (
          <div key={group.title} className="space-y-0.5">
            {!collapsed && (
              <p className="px-2 pb-1 text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted">
                {group.title}
              </p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  title={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    `relative flex items-center rounded-md text-[13px] font-medium transition-all ${
                      collapsed ? 'justify-center h-9 w-9 mx-auto' : 'justify-between px-2.5 py-1.5'
                    } ${
                      isActive
                        ? 'bg-surface text-ink border border-line shadow-sm font-semibold'
                        : 'text-ink-2 hover:bg-surface/60 hover:text-ink border border-transparent'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <div className="flex items-center gap-2.5">
                        <Icon
                          className={`w-[15px] h-[15px] flex-shrink-0 ${
                            isActive ? 'text-accent' : 'text-ink-muted'
                          }`}
                        />
                        {!collapsed && <span>{item.label}</span>}
                      </div>

                      {!collapsed && item.badge != null && (
                        <span
                          className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded ${
                            isActive
                              ? 'bg-accent text-accent-contrast'
                              : 'bg-surface text-ink-2 border border-line'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}

                      {collapsed && item.badge != null && (
                        <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-ink" />
                      )}
                    </>
                  )}
                </NavLink>
              )
            })}
          </div>
        ))}
      </div>

      {/* Bottom Clean Telemetry Strip */}
      <div className="border-t border-line p-3 flex-shrink-0">
        {collapsed ? (
          <button
            type="button"
            onClick={() => navigate('/achievements')}
            className="w-9 h-9 mx-auto flex items-center justify-center rounded-md hover:bg-surface transition-colors"
            title={`Level ${overview?.level ?? 1} · ${overview?.xp ?? 0} XP`}
          >
            <div className="relative w-8 h-8 flex items-center justify-center">
              <svg viewBox="0 0 32 32" className="w-8 h-8 -rotate-90">
                <circle cx="16" cy="16" r={ringR} fill="none" stroke="var(--border)" strokeWidth="2.2" />
                <circle
                  cx="16"
                  cy="16"
                  r={ringR}
                  fill="none"
                  stroke="var(--text)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <span className="absolute text-[10px] font-mono font-bold text-ink">
                {overview?.level ?? 1}
              </span>
            </div>
          </button>
        ) : (
          <div
            onClick={() => navigate('/achievements')}
            className="flex items-center justify-between gap-2 px-1 py-0.5 rounded-md hover:bg-surface/60 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative w-8 h-8 flex items-center justify-center flex-shrink-0">
                <svg viewBox="0 0 32 32" className="w-8 h-8 -rotate-90">
                  <circle cx="16" cy="16" r={ringR} fill="none" stroke="var(--border)" strokeWidth="2.2" />
                  <circle
                    cx="16"
                    cy="16"
                    r={ringR}
                    fill="none"
                    stroke="var(--text)"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                  />
                </svg>
                <span className="absolute text-[10px] font-mono font-bold text-ink">
                  {overview?.level ?? 1}
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink truncate">
                  {overview?.levelTitle || 'Novice'}
                </p>
                <p className="text-[11px] font-mono text-ink-muted">
                  {overview?.xp ?? 0} XP · {masteryPct}%
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-surface border border-line text-[11px] font-mono font-semibold text-ink flex-shrink-0">
              <Flame className="w-3 h-3 text-ink" />
              <span>{overview?.streakDays ?? 0}d</span>
            </div>
          </div>
        )}
      </div>
    </aside>
  )
}
