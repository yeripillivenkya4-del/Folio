import React, { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  X,
  Search,
  Flame,
  ChevronDown,
  UserPlus,
  Check,
  MessageSquare,
  TableProperties,
  BookOpen,
  BookOpenText,
  BookMarked,
  FolderKanban,
  Library,
  BarChart3,
  Trophy,
  Settings,
  Repeat,
  ImagePlus,
  Headphones
} from 'lucide-react'
import { useWordStore } from '../../store/useWordStore'
import { useStatsStore } from '../../store/useStatsStore'
import { useSettingsStore } from '../../store/useSettingsStore'
import { CEFR_LEVELS } from '../../../../shared/constants'
import { resolveLanguageOption } from '../../../../shared/languages'
import { triggerHaptic } from '../../mobile/haptics'

interface MobileMoreSheetProps {
  isOpen: boolean
  onClose: () => void
}

export const MobileMoreSheet: React.FC<MobileMoreSheetProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate()
  const location = useLocation()
  const [accountsExpanded, setAccountsExpanded] = useState(false)
  const [hubQuery, setHubQuery] = useState('')
  const [dragOffsetY, setDragOffsetY] = useState(0)
  const touchStartYRef = useRef<number | null>(null)

  const { dueReviews } = useWordStore()
  const { overview } = useStatsStore()
  const {
    settings,
    updateSetting,
    accounts,
    activeAccount,
    switchAccount,
    openNewAccountModal
  } = useSettingsStore()

  useEffect(() => {
    if (!isOpen) {
      setAccountsExpanded(false)
      setHubQuery('')
      setDragOffsetY(0)
      touchStartYRef.current = null
    }
  }, [isOpen])

  if (!isOpen) return null

  const activeTargetMeta = resolveLanguageOption(activeAccount?.targetLanguage || 'en')
  const goal = Number(settings.dailyNewWordsGoal) || 10
  const learnedToday = overview?.wordsLearnedToday ?? 0
  const quotaPct = Math.min(100, Math.round((learnedToday / Math.max(1, goal)) * 100))
  const streak = overview?.streakDays ?? 0

  const handleNavigate = (to: string) => {
    triggerHaptic('light')
    onClose()
    navigate(to)
  }

  const labTiles = [
    { to: '/tutor', label: 'AI Tutor', icon: MessageSquare, subtitle: 'Chat & coach' },
    { to: '/grammar', label: 'Grammar', icon: TableProperties, subtitle: 'Rules & drills' },
    { to: '/reader', label: 'Reading', icon: BookOpen, subtitle: 'Articles' },
    { to: '/visual-studio', label: 'Visual Studio', icon: ImagePlus, subtitle: 'AI & Web images' },
    { to: '/podcast', label: 'Podcast Lab', icon: Headphones, subtitle: 'Audio dialogues' },
    { to: '/stories', label: 'Stories', icon: BookOpenText, subtitle: 'In context' },
    { to: '/chapters', label: 'Chapters', icon: BookMarked, subtitle: 'Book study' },
    { to: '/packs', label: 'Packs', icon: FolderKanban, subtitle: 'Word sets' }
  ]

  const systemTiles = [
    {
      to: '/review',
      label: 'Spaced Review',
      icon: Repeat,
      badge: dueReviews.length > 0 ? `${dueReviews.length} due` : undefined
    },
    { to: '/library', label: 'Word Library', icon: Library },
    { to: '/stats', label: 'Analytics', icon: BarChart3 },
    { to: '/achievements', label: 'Achievements', icon: Trophy },
    { to: '/settings', label: 'Settings', icon: Settings }
  ]

  const filteredLabs = hubQuery.trim()
    ? labTiles.filter(
        (t) =>
          t.label.toLowerCase().includes(hubQuery.trim().toLowerCase()) ||
          t.subtitle.toLowerCase().includes(hubQuery.trim().toLowerCase())
      )
    : labTiles

  const filteredSystem = hubQuery.trim()
    ? systemTiles.filter((t) => t.label.toLowerCase().includes(hubQuery.trim().toLowerCase()))
    : systemTiles

  return createPortal(
    <div
      className="md:hidden fixed inset-0 z-50 flex flex-col justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="More destinations"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/65 backdrop-blur-xs animate-in fade-in duration-150"
        style={{ opacity: Math.max(0.2, 1 - dragOffsetY / 320) }}
        onClick={onClose}
      />

      {/* Native Android Bottom Sheet with Swipe-to-Dismiss */}
      <div
        style={{
          transform: dragOffsetY > 0 ? `translateY(${dragOffsetY}px)` : undefined,
          transition: touchStartYRef.current !== null ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className="relative z-10 w-full max-h-[88dvh] rounded-t-3xl bg-bg-alt border-t border-line shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-200"
      >
        {/* Drag Handle + Header (Swipe Down to Close) */}
        <div
          onTouchStart={(e) => {
            touchStartYRef.current = e.touches[0].clientY
          }}
          onTouchMove={(e) => {
            if (touchStartYRef.current === null) return
            const dy = e.touches[0].clientY - touchStartYRef.current
            if (dy > 0) setDragOffsetY(dy)
          }}
          onTouchEnd={() => {
            if (dragOffsetY > 95) {
              triggerHaptic('medium')
              onClose()
            } else {
              setDragOffsetY(0)
            }
            touchStartYRef.current = null
          }}
          className="pt-2.5 pb-2.5 px-4 border-b border-line/70 flex-shrink-0 touch-none"
        >
          <div className="w-10 h-1 rounded-full bg-ink/25 mx-auto mb-2.5" />
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-ink tracking-tight">Folio Hub</h2>
              <p className="text-[11px] text-ink-muted">Swipe down to close · Labs &amp; tools</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-surface border border-line flex items-center justify-center text-ink-muted hover:text-ink active:scale-95 transition-all"
              aria-label="Close menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="relative mt-2.5">
            <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={hubQuery}
              onChange={(e) => setHubQuery(e.target.value)}
              placeholder="Jump to lab, podcast, visual studio, settings..."
              className="w-full h-9 pl-8 pr-3 rounded-xl bg-surface border border-line text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent"
            />
          </div>
        </div>

        {/* Scrollable Sheet Content */}
        <div className="flex-1 overflow-y-auto overscroll-y-contain px-4 pt-3.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4">
          {/* Learner Profile & Daily Quota Card */}
          <div className="rounded-2xl bg-surface border border-line p-3.5 space-y-3">
            <button
              type="button"
              onClick={() => setAccountsExpanded((v) => !v)}
              className="w-full flex items-center justify-between gap-2 text-left"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-mono font-bold text-white border border-line flex-shrink-0"
                  style={{ backgroundColor: activeAccount?.avatarColor || '#18181b' }}
                >
                  {(activeAccount?.displayName || 'L').slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink truncate leading-tight">
                    {activeAccount?.displayName || 'Learner'}
                  </p>
                  <p className="text-[11px] font-mono text-ink-muted truncate mt-0.5">
                    {activeTargetMeta.badge} · {overview?.totalWords ?? 0} words
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-bg-alt border border-line text-[11px] font-mono font-semibold text-ink">
                  <Flame className="w-3 h-3 text-ink-2" />
                  {streak}d
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-ink-muted transition-transform duration-150 ${
                    accountsExpanded ? 'rotate-180' : ''
                  }`}
                />
              </div>
            </button>

            {/* Inline Account Switcher */}
            {accountsExpanded && (
              <div className="pt-2.5 border-t border-line space-y-1.5">
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {accounts.map((acc) => {
                    const isCurrent = acc.id === activeAccount?.id
                    const langMeta = resolveLanguageOption(acc.targetLanguage)
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={async () => {
                          await switchAccount(acc.id)
                          setAccountsExpanded(false)
                        }}
                        className={`w-full px-2.5 py-2 rounded-xl text-left flex items-center justify-between gap-2 border transition-colors ${
                          isCurrent
                            ? 'bg-bg-alt border-ink/40 text-ink'
                            : 'bg-transparent border-transparent hover:bg-bg-alt text-ink-2'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-[11px] font-mono font-bold text-white border border-line flex-shrink-0"
                            style={{ backgroundColor: acc.avatarColor || '#18181b' }}
                          >
                            {acc.displayName.slice(0, 1).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-ink truncate">
                              {acc.displayName}
                            </p>
                            <p className="text-[10px] font-mono text-ink-muted truncate">
                              {langMeta.name} ({langMeta.badge}) · {acc.wordCount || 0}w
                            </p>
                          </div>
                        </div>
                        {isCurrent && (
                          <span className="w-5 h-5 rounded-full bg-accent text-accent-contrast flex items-center justify-center flex-shrink-0">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    openNewAccountModal()
                  }}
                  className="w-full h-9 rounded-xl bg-accent text-accent-contrast text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform shadow-sm"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Add Learner Profile</span>
                </button>
              </div>
            )}

            {/* Today's Quota + CEFR Filter */}
            <div className="pt-2 border-t border-line/70 space-y-2">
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
              <div className="grid grid-cols-7 gap-1 bg-bg border border-line rounded-xl p-1">
                {CEFR_LEVELS.map((lvl) => {
                  const active = settings.selectedLevel === lvl
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => updateSetting('selectedLevel', lvl)}
                      className={`h-7 rounded-lg text-[10px] font-mono font-medium flex items-center justify-center transition-colors ${
                        active
                          ? 'bg-accent text-accent-contrast font-semibold'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {lvl}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Learning Labs 3-Column App Grid */}
          <div className="space-y-2">
            <p className="px-1 text-[10px] font-mono uppercase tracking-widest text-ink-muted">
              Learning Labs
            </p>
            <div className="grid grid-cols-3 gap-2.5">
              {filteredLabs.map((item) => {
                const Icon = item.icon
                const active = location.pathname === item.to
                return (
                  <button
                    key={item.to}
                    type="button"
                    onClick={() => handleNavigate(item.to)}
                    className={`rounded-2xl border p-3 flex flex-col items-center justify-center gap-1.5 text-center active:scale-95 transition-all ${
                      active
                        ? 'bg-accent text-accent-contrast border-accent shadow-sm'
                        : 'bg-surface border-line text-ink hover:border-accent/40'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                        active ? 'bg-accent-contrast/15' : 'bg-bg-alt border border-line'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-semibold leading-tight">{item.label}</span>
                    <span
                      className={`text-[10px] leading-tight ${
                        active ? 'text-accent-contrast/75' : 'text-ink-muted'
                      }`}
                    >
                      {item.subtitle}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Progress & System */}
          <div className="space-y-2">
            <p className="px-1 text-[10px] font-mono uppercase tracking-widest text-ink-muted">
              Progress &amp; System
            </p>
            <div className="grid grid-cols-2 gap-2">
              {filteredSystem.map((item) => {
                const Icon = item.icon
                const active = location.pathname === item.to
                return (
                  <button
                    key={item.to}
                    type="button"
                    onClick={() => handleNavigate(item.to)}
                    className={`rounded-2xl border px-3 py-2.5 flex items-center gap-2.5 text-left active:scale-[0.98] transition-all ${
                      active
                        ? 'bg-accent text-accent-contrast border-accent'
                        : 'bg-surface border-line text-ink hover:border-accent/40'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${
                        active ? 'bg-accent-contrast/15' : 'bg-bg-alt border border-line'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold truncate">{item.label}</p>
                      {item.badge && (
                        <p
                          className={`text-[10px] font-mono truncate ${
                            active ? 'text-accent-contrast/80' : 'text-ink-muted'
                          }`}
                        >
                          {item.badge}
                        </p>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
