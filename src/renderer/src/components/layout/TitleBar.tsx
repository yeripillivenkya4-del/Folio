import React, { useState, useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Minus,
  Square,
  Copy,
  X,
  Search,
  Sun,
  Moon,
  Plus,
  ChevronRight,
  Repeat,
  Timer,
  Play,
  Pause,
  RotateCcw,
  PictureInPicture2,
  ClipboardPlus,
  Globe,
  ChevronDown,
  Check,
  Menu,
  ArrowLeft
} from 'lucide-react'
import { resolveLanguageOption, SUPPORTED_LANGUAGES } from '../../../../shared/languages'
import { useSettingsStore } from '../../store/useSettingsStore'
import { useWordStore } from '../../store/useWordStore'
import { useTimerStore } from '../../store/useTimerStore'
import { isDesktopElectron } from '../../mobile/platform'
import { triggerHaptic } from '../../mobile/haptics'
import { BrandLogo } from './BrandLogo'

interface TitleBarProps {
  onOpenCommandPalette?: () => void
  onToggleMobileNav?: () => void
}

const ROUTE_META: Record<string, { group: string; title: string }> = {
  '/': { group: 'Workspace', title: 'Overview' },
  '/daily': { group: 'Learn', title: 'Daily Words' },
  '/review': { group: 'Learn', title: 'Spaced Review' },
  '/quiz': { group: 'Practice', title: 'Quiz Arena' },
  '/tutor': { group: 'Practice', title: 'AI Conversation Tutor' },
  '/grammar': { group: 'Learn', title: 'Grammar & Inflections' },
  '/reader': { group: 'Learn', title: 'Reading Lab' },
  '/visual-studio': { group: 'Practice', title: 'Visual Thought Studio' },
  '/podcast': { group: 'Practice', title: 'AI Micro-Podcast Lab' },
  '/stories': { group: 'Learn', title: 'Context Stories' },
  '/chapters': { group: 'Learn', title: 'Book Chapters & Roots' },
  '/packs': { group: 'Lexicon', title: 'Word Packs & Folders' },
  '/library': { group: 'Lexicon', title: 'Word Library' },
  '/stats': { group: 'System', title: 'Analytics' },
  '/achievements': { group: 'System', title: 'Achievements' },
  '/settings': { group: 'System', title: 'Settings' }
}

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export const TitleBar: React.FC<TitleBarProps> = ({ onOpenCommandPalette, onToggleMobileNav }) => {
  const isElectron = isDesktopElectron()
  const [isMax, setIsMax] = useState(false)
  const [timerOpen, setTimerOpen] = useState(false)
  const [langOpen, setLangOpen] = useState(false)
  const [langQuery, setLangQuery] = useState('')
  const [widgetOpen, setWidgetOpen] = useState(false)
  const timerMenuRef = useRef<HTMLDivElement>(null)
  const langMenuRef = useRef<HTMLDivElement>(null)

  const location = useLocation()
  const navigate = useNavigate()
  const { settings, updateSetting, languageTracks, switchTargetLanguage, switching } = useSettingsStore()
  const { dueReviews } = useWordStore()
  const {
    mode,
    durationMinutes,
    secondsLeft,
    status,
    wordsStudiedInSprint,
    completedSprints,
    setPreset,
    syncWithSettings,
    start,
    pause,
    reset
  } = useTimerStore()

  const [customMins, setCustomMins] = useState(String(settings.focusMinutes || 25))

  useEffect(() => {
    syncWithSettings(settings.focusMinutes || 25, settings.breakMinutes || 5)
    setCustomMins(String(mode === 'focus' ? settings.focusMinutes || 25 : settings.breakMinutes || 5))
  }, [settings.focusMinutes, settings.breakMinutes, mode])

  useEffect(() => {
    if (window.api) {
      window.api.isMaximized().then(setIsMax).catch(() => {})
    }
  }, [])

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (timerMenuRef.current && !timerMenuRef.current.contains(e.target as Node)) {
        setTimerOpen(false)
      }
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangOpen(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTimerOpen(false)
        setLangOpen(false)
      }
    }
    if (timerOpen || langOpen) {
      window.addEventListener('mousedown', handleOutside)
      window.addEventListener('keydown', handleEsc)
    }
    return () => {
      window.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleEsc)
    }
  }, [timerOpen, langOpen])

  const activeLangMeta = resolveLanguageOption(settings.targetLanguage)
  const filteredLangs = SUPPORTED_LANGUAGES.filter((l) => {
    const q = langQuery.trim().toLowerCase()
    if (!q) return true
    return (
      l.name.toLowerCase().includes(q) ||
      l.nativeName.toLowerCase().includes(q) ||
      l.code.toLowerCase().includes(q) ||
      l.aliases?.some((a) => a.includes(q))
    )
  })

  const handleMinimize = () => window.api?.minimizeWindow()
  const handleMaximize = async () => {
    if (window.api) {
      const state = await window.api.maximizeWindow()
      setIsMax(state)
    }
  }
  const handleClose = () => window.api?.closeWindow()

  const handleToggleWidget = async () => {
    if (window.api?.toggleFloatingWidget) {
      const res = await window.api.toggleFloatingWidget()
      setWidgetOpen(res.isOpen)
    }
  }

  const meta = ROUTE_META[location.pathname] || { group: 'Workspace', title: 'LexiLearn' }
  const isDark =
    settings.theme === 'dark' ||
    (settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)

  const toggleTheme = () => {
    updateSetting('theme', isDark ? 'light' : 'dark')
  }

  return (
    <header className="h-14 md:h-12 w-full min-w-0 overflow-hidden bg-bg/90 backdrop-blur-xl border-b border-line flex items-center justify-between gap-2 pl-3.5 sm:pl-5 pr-0 select-none drag-region z-40 flex-shrink-0">
      {/* Left: Mobile Native Back / App Mark + Contextual Breadcrumb */}
      <div className="flex items-center gap-2.5 md:gap-2 text-sm md:text-xs min-w-0 flex-1 overflow-hidden">
        {location.pathname !== '/' ? (
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light')
              if (window.history.length > 1) navigate(-1)
              else navigate('/')
            }}
            className="md:hidden w-8 h-8 -ml-1 rounded-full flex items-center justify-center text-ink hover:bg-bg-alt active:scale-90 transition-all flex-shrink-0"
            aria-label="Go back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        ) : (
          <BrandLogo size="sm" className="md:hidden flex-shrink-0" />
        )}
        <span className="text-ink-muted font-medium whitespace-nowrap flex-shrink-0 hidden lg:inline">
          {meta.group}
        </span>
        <ChevronRight className="w-3.5 h-3.5 text-ink-muted/50 flex-shrink-0 hidden lg:block" />
        <span className="text-ink font-semibold truncate text-[15px] md:text-xs">{meta.title}</span>
      </div>

      {/* Right: Language Switcher + Spotlight Search + Sprint Timer + Actions + Native Window Controls */}
      <div className="flex items-center h-full no-drag flex-shrink-0">
        <div className="flex items-center gap-2 pr-3 flex-shrink-0">
          {/* Active Learning Language Switcher */}
          <div className="relative flex-shrink-0" ref={langMenuRef}>
            <button
              type="button"
              onClick={() => {
                setLangOpen((o) => !o)
                setLangQuery('')
              }}
              disabled={switching}
              className={`h-8 md:h-7 px-2.5 rounded-full md:rounded-md border text-xs font-medium text-ink inline-flex items-center gap-1.5 whitespace-nowrap flex-shrink-0 leading-none transition-colors active:scale-95 ${
                langOpen
                  ? 'bg-surface border-ink'
                  : 'bg-bg-alt border-line hover:border-ink-muted'
              }`}
              title={`Learning ${activeLangMeta.name} (${activeLangMeta.badge}) → ${settings.nativeLanguage}. Click to switch language track.`}
            >
              <Globe className="w-3.5 h-3.5 text-ink-muted flex-shrink-0" />
              <span className="font-mono text-[10px] font-bold px-1 py-0.5 rounded bg-surface border border-line text-ink">
                {activeLangMeta.badge}
              </span>
              <span className="hidden xl:inline text-xs font-semibold truncate max-w-[82px]">
                {activeLangMeta.name}
              </span>
              <ChevronDown className="w-3 h-3 text-ink-muted flex-shrink-0" />
            </button>

            {langOpen && (
              <div className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+3.75rem)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-9 sm:w-72 rounded-2xl sm:rounded-xl bg-surface border border-line p-3 shadow-deep z-[90] space-y-2.5 animate-in fade-in duration-100">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[10px] font-mono uppercase tracking-widest text-ink-muted">
                    Learning Language Track
                  </span>
                  <span className="text-[10px] font-mono text-ink-muted">
                    → {settings.nativeLanguage}
                  </span>
                </div>

                <input
                  type="text"
                  value={langQuery}
                  onChange={(e) => setLangQuery(e.target.value)}
                  placeholder="Search (e.g. German, Spanish, French)..."
                  autoFocus
                  className="w-full bg-bg-alt border border-line rounded-lg px-2.5 py-1.5 text-xs text-ink focus:outline-none focus:border-ink/40"
                />

                {languageTracks.length > 0 && !langQuery.trim() && (
                  <div className="space-y-1">
                    <p className="px-1 text-[10px] font-mono uppercase tracking-wider text-ink-muted">
                      Your Tracks
                    </p>
                    <div className="space-y-1 max-h-28 overflow-y-auto">
                      {languageTracks.map((tr) => (
                        <button
                          key={tr.language}
                          type="button"
                          onClick={async () => {
                            await switchTargetLanguage(tr.language)
                            setLangOpen(false)
                          }}
                          className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center justify-between border transition-colors ${
                            tr.isActive
                              ? 'bg-bg-alt border-line text-ink font-semibold'
                              : 'bg-transparent border-transparent hover:bg-bg-alt text-ink-2 hover:text-ink'
                          }`}
                        >
                          <span className="flex items-center gap-2 truncate">
                            <span className="font-mono text-[10px] uppercase text-ink-muted">{tr.language}</span>
                            <span className="truncate">{tr.languageName}</span>
                          </span>
                          <span className="flex items-center gap-1.5 flex-shrink-0">
                            <span className="text-[10px] font-mono text-ink-muted">{tr.totalWords}w</span>
                            {tr.isActive && (
                              <span className="w-4 h-4 rounded-full bg-accent text-accent-contrast flex items-center justify-center">
                                <Check className="w-2.5 h-2.5" />
                              </span>
                            )}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <p className="px-1 text-[10px] font-mono uppercase tracking-wider text-ink-muted">
                    All Languages
                  </p>
                  <div className="grid grid-cols-2 gap-1 max-h-44 overflow-y-auto pr-0.5">
                    {filteredLangs.map((lang) => {
                      const active = activeLangMeta.code === lang.code
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={async () => {
                            await switchTargetLanguage(lang.code)
                            setLangOpen(false)
                          }}
                          className={`px-2 py-1.5 rounded-lg text-left text-xs flex items-center justify-between gap-1 border transition-colors ${
                            active
                              ? 'bg-accent text-accent-contrast border-ink font-semibold'
                              : 'bg-bg-alt border-line text-ink hover:border-ink/40'
                          }`}
                        >
                          <span className="truncate">{lang.name}</span>
                          {active ? (
                            <Check className="w-3 h-3 flex-shrink-0" />
                          ) : (
                            <span className="text-[10px] font-mono text-ink-muted flex-shrink-0">{lang.badge}</span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {langQuery.trim() && (
                  <button
                    type="button"
                    onClick={async () => {
                      await switchTargetLanguage(langQuery.trim())
                      setLangOpen(false)
                    }}
                    className="w-full py-1.5 rounded-lg bg-surface border border-line hover:border-ink/40 text-xs font-medium text-ink transition-colors"
                  >
                    Switch to &ldquo;{langQuery.trim()}&rdquo;
                  </button>
                )}
              </div>
            )}
          </div>

          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              className="flex items-center justify-center xl:justify-between gap-2 xl:gap-3 h-8 w-8 md:h-7 md:w-7 xl:w-44 2xl:w-56 px-0 xl:px-2.5 rounded-full md:rounded-md bg-bg-alt border border-line hover:border-ink/30 text-xs text-ink-muted hover:text-ink transition-colors active:scale-95 flex-shrink-0 whitespace-nowrap"
              title="Search words (Ctrl+K)"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="hidden xl:inline truncate">Search words...</span>
              </span>
              <kbd className="hidden xl:inline-block kbd-cap px-1.5 py-0.5 rounded text-[10px] text-ink-muted flex-shrink-0 whitespace-nowrap leading-none">
                Ctrl K
              </kbd>
            </button>
          )}

          {/* Focus Sprint Timer Pill & Popover */}
          <div className="relative flex-shrink-0" ref={timerMenuRef}>
            <button
              type="button"
              onClick={() => setTimerOpen((o) => !o)}
              className={`h-8 md:h-7 px-2.5 rounded-full md:rounded-md border text-[11px] font-mono font-semibold inline-flex items-center gap-1.5 whitespace-nowrap flex-shrink-0 leading-none transition-colors active:scale-95 ${
                status === 'running'
                  ? 'bg-accent text-accent-contrast border-accent'
                  : 'bg-bg-alt border-line text-ink-2 hover:text-ink hover:border-accent/40'
              }`}
              title="Focus Sprint Timer"
            >
              {status === 'running' ? (
                <span className="w-1.5 h-1.5 rounded-full bg-accent-contrast animate-pulse flex-shrink-0" />
              ) : (
                <Timer className="w-3.5 h-3.5 flex-shrink-0" />
              )}
              <span className="tabular-nums">{formatClock(secondsLeft)}</span>
              {wordsStudiedInSprint > 0 && (
                <span className="opacity-75 text-[10px]">· {wordsStudiedInSprint}w</span>
              )}
            </button>

            {timerOpen && (
              <div className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+3.75rem)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-9 sm:w-64 bento-card rounded-2xl sm:rounded-xl p-3.5 shadow-deep z-50 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase tracking-widest text-ink-muted">
                    {mode === 'focus' ? 'Focus Sprint' : 'Short Break'}
                  </span>
                  <span className="text-[10px] font-mono text-ink-muted">
                    {completedSprints} completed
                  </span>
                </div>

                <div className="flex items-baseline justify-between">
                  <span className="font-mono text-3xl font-bold text-ink tabular-nums">
                    {formatClock(secondsLeft)}
                  </span>
                  <span className="text-[11px] text-ink-muted">
                    {wordsStudiedInSprint} words this sprint
                  </span>
                </div>

                {/* Preset durations */}
                <div className="grid grid-cols-4 gap-1">
                  {[
                    { m: 'focus' as const, mins: 15, label: '15m' },
                    { m: 'focus' as const, mins: 25, label: '25m' },
                    { m: 'focus' as const, mins: 45, label: '45m' },
                    { m: 'break' as const, mins: 5, label: '5m Brk' }
                  ].map((p) => {
                    const active = mode === p.m && durationMinutes === p.mins
                    return (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => setPreset(p.m, p.mins)}
                        className={`py-1 rounded text-[10px] font-mono font-medium border transition-colors ${
                          active
                            ? 'bg-accent text-accent-contrast border-ink'
                            : 'bg-bg-alt border-line text-ink-muted hover:text-ink'
                        }`}
                      >
                        {p.label}
                      </button>
                    )
                  })}
                </div>

                {/* Custom user-defined minutes input */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    const parsed = parseInt(customMins, 10)
                    if (!isNaN(parsed) && parsed >= 1 && parsed <= 120) {
                      setPreset(mode, parsed)
                    }
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={customMins}
                    onChange={(e) => setCustomMins(e.target.value)}
                    className="flex-1 bg-bg-alt border border-line rounded px-2 py-1 text-xs font-mono text-ink focus:outline-none focus:border-ink/40"
                    placeholder="Custom mins"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1 rounded bg-bg-alt border border-line hover:border-ink/40 text-[11px] font-medium text-ink transition-colors"
                  >
                    Set min
                  </button>
                </form>

                {/* Timer Controls */}
                <div className="flex items-center gap-1.5 pt-1">
                  {status === 'running' ? (
                    <button
                      type="button"
                      onClick={pause}
                      className="flex-1 py-1.5 rounded-md bg-accent text-accent-contrast text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-85 transition-opacity"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={start}
                      className="flex-1 py-1.5 rounded-md bg-accent text-accent-contrast text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-85 transition-opacity"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{status === 'paused' ? 'Resume' : 'Start Sprint'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={reset}
                    className="px-2.5 py-1.5 rounded-md bg-bg-alt border border-line text-ink-muted hover:text-ink transition-colors"
                    title="Reset timer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {dueReviews.length > 0 && (
            <button
              type="button"
              onClick={() => navigate('/review')}
              className="hidden xl:inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md bg-surface border border-line hover:border-ink/35 text-[11px] font-mono font-semibold text-ink whitespace-nowrap flex-shrink-0 leading-none transition-colors"
              title="Start due spaced reviews"
            >
              <Repeat className="w-3 h-3 text-ink-muted flex-shrink-0" />
              <span>{dueReviews.length} due</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => navigate('/library')}
            className="hidden sm:inline-flex items-center gap-1.5 h-7 px-2.5 2xl:px-3 rounded-md bg-accent text-accent-contrast hover:opacity-90 text-xs font-semibold whitespace-nowrap flex-shrink-0 leading-none transition-opacity shadow-sm"
            title="Add new vocabulary word"
          >
            <Plus className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="hidden 2xl:inline">New Word</span>
          </button>

          {isElectron && (
            <>
              {/* Global Quick Capture Trigger */}
              <button
                type="button"
                onClick={() => window.api?.openQuickCapture?.()}
                className="hidden lg:flex w-7 h-7 rounded-md bg-bg-alt border border-line hover:border-ink/30 text-ink-muted hover:text-ink transition-colors items-center justify-center flex-shrink-0"
                title={`Quick Capture from Clipboard (${settings.quickCaptureShortcut || 'Ctrl+Shift+L'})`}
              >
                <ClipboardPlus className="w-3.5 h-3.5" />
              </button>

              {/* Mini Floating Word Widget Button */}
              <button
                type="button"
                onClick={handleToggleWidget}
                className={`hidden lg:flex w-7 h-7 rounded-md border transition-colors items-center justify-center flex-shrink-0 ${
                  widgetOpen
                    ? 'bg-accent text-accent-contrast border-ink'
                    : 'bg-bg-alt border-line hover:border-ink/30 text-ink-muted hover:text-ink'
                }`}
                title="Toggle Mini Floating Word Widget (Always on Top)"
              >
                <PictureInPicture2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            className="w-7 h-7 rounded-md bg-bg-alt border border-line hover:border-ink/30 text-ink-muted hover:text-ink transition-colors flex items-center justify-center flex-shrink-0"
            title={isDark ? 'Switch to Studio White (Light)' : 'Switch to Obsidian (Dark)'}
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Flush Window Controls (Desktop Electron only) */}
        {isElectron && (
          <div className="flex items-center h-full border-l border-line flex-shrink-0">
            <button
              onClick={handleMinimize}
              className="h-full w-11 hover:bg-bg-alt text-ink-muted hover:text-ink transition-colors flex items-center justify-center"
              title="Minimize"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleMaximize}
              className="h-full w-11 hover:bg-bg-alt text-ink-muted hover:text-ink transition-colors flex items-center justify-center"
              title={isMax ? 'Restore' : 'Maximize'}
            >
              {isMax ? <Copy className="w-3 h-3 rotate-180" /> : <Square className="w-3 h-3" />}
            </button>
            <button
              onClick={handleClose}
              className="h-full w-11 hover:bg-again/20 hover:text-again text-ink-muted transition-colors flex items-center justify-center"
              title="Close"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
