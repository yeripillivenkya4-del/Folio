import React, { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Search,
  LayoutDashboard,
  Sparkles,
  Repeat,
  BrainCircuit,
  Library,
  BarChart3,
  Trophy,
  Settings,
  Volume2,
  ArrowRight,
  Command,
  BookOpenText,
  FolderKanban,
  BookOpen,
  ImagePlus,
  Headphones
} from 'lucide-react'
import { Word } from '../../../shared/types'
import { useSpeech } from '../hooks/useSpeech'

interface CommandPaletteProps {
  isOpen: boolean
  onClose: () => void
}

const ROUTES = [
  { to: '/', label: 'Dashboard', section: 'Navigation', icon: LayoutDashboard, shortcut: 'G D' },
  { to: '/daily', label: 'Daily Words', section: 'Navigation', icon: Sparkles, shortcut: 'G W' },
  { to: '/review', label: 'Spaced Review', section: 'Navigation', icon: Repeat, shortcut: 'G R' },
  { to: '/quiz', label: 'Quiz Arena & Speed Match', section: 'Navigation', icon: BrainCircuit, shortcut: 'G Q' },
  { to: '/stories', label: 'Context Stories', section: 'Navigation', icon: BookOpenText, shortcut: 'G C' },
  { to: '/visual-studio', label: 'Visual Thought Studio', section: 'Navigation', icon: ImagePlus, shortcut: 'G V' },
  { to: '/podcast', label: 'AI Micro-Podcast Lab', section: 'Navigation', icon: Headphones, shortcut: 'G M' },
  { to: '/chapters', label: 'Book Chapters & Roots', section: 'Navigation', icon: BookOpen, shortcut: 'G B' },
  { to: '/packs', label: 'Word Packs & Folders', section: 'Navigation', icon: FolderKanban, shortcut: 'G P' },
  { to: '/library', label: 'Word Library', section: 'Navigation', icon: Library, shortcut: 'G L' },
  { to: '/stats', label: 'Progress & Analytics', section: 'Navigation', icon: BarChart3, shortcut: 'G S' },
  { to: '/achievements', label: 'Achievements & XP', section: 'Navigation', icon: Trophy, shortcut: 'G A' },
  { to: '/settings', label: 'Settings', section: 'Navigation', icon: Settings, shortcut: 'G ,' }
]

export const CommandPalette: React.FC<CommandPaletteProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate()
  const { speak } = useSpeech()
  const [query, setQuery] = useState('')
  const [matchedWords, setMatchedWords] = useState<Word[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isOpen) {
      setQuery('')
      setMatchedWords([])
      setTimeout(() => inputRef.current?.focus(), 20)
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [isOpen, onClose])

  useEffect(() => {
    if (!query.trim()) {
      setMatchedWords([])
      return
    }
    const timer = setTimeout(async () => {
      if (window.api) {
        try {
          const results = await window.api.searchWords(query.trim(), 'ALL', 'ALL')
          setMatchedWords(results.slice(0, 12))
        } catch {
          setMatchedWords([])
        }
      }
    }, 100)
    return () => clearTimeout(timer)
  }, [query])

  if (!isOpen) return null

  const filteredRoutes = ROUTES.filter(
    (r) => !query.trim() || r.label.toLowerCase().includes(query.trim().toLowerCase())
  )

  const handleGo = (to: string) => {
    navigate(to)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] px-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-100"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bento-card rounded-2xl overflow-hidden shadow-deep"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-line">
          <Search className="w-4 h-4 text-ink-muted flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search vocabulary words or jump to any module..."
            className="flex-1 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
          />
          <kbd className="kbd-cap px-2 py-0.5 rounded text-[10px] text-ink-muted">ESC</kbd>
        </div>

        {/* Results */}
        <div className="max-h-[380px] overflow-y-auto p-2 space-y-3">
          {/* Matched SQLite Words */}
          {matchedWords.length > 0 && (
            <div className="space-y-1">
              <p className="px-3 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                Vocabulary Matches
              </p>
              {matchedWords.map((w) => (
                <div
                  key={w.id}
                  onClick={() => handleGo('/library')}
                  className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-bg-alt cursor-pointer transition-colors group"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-ink capitalize">{w.word}</span>
                      {w.phonetic && (
                        <span className="text-[11px] font-mono text-ink-muted">{w.phonetic}</span>
                      )}
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-bg-alt border border-line text-ink-2">
                        {w.level || 'A1'}
                      </span>
                    </div>
                    <p className="text-xs text-ink-muted truncate mt-0.5">{w.meaning}</p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      speak(w.word)
                    }}
                    className="p-1.5 rounded-lg bg-bg-alt border border-line text-ink-muted hover:text-ink transition-colors"
                    title="Pronounce"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Navigation Commands */}
          {filteredRoutes.length > 0 && (
            <div className="space-y-0.5">
              <p className="px-3 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                Quick Jump
              </p>
              {filteredRoutes.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.to}
                    type="button"
                    onClick={() => handleGo(item.to)}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left hover:bg-bg-alt transition-colors group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded-lg bg-bg-alt border border-line flex items-center justify-center text-ink-muted group-hover:text-ink group-hover:border-ink/30 transition-colors">
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-medium text-ink-2 group-hover:text-ink">
                        {item.label}
                      </span>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-ink-muted opacity-0 group-hover:opacity-100 transition-opacity" />
                  </button>
                )
              })}
            </div>
          )}

          {query.trim() && matchedWords.length === 0 && filteredRoutes.length === 0 && (
            <div className="py-10 text-center text-xs text-ink-muted">
              No matching vocabulary or commands for &ldquo;{query}&rdquo;
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t border-line bg-bg-alt/60 flex items-center justify-between text-[11px] text-ink-muted">
          <span className="flex items-center gap-1.5">
            <Command className="w-3 h-3" />
            <span>Instant Dictionary &amp; Navigation</span>
          </span>
          <span className="font-mono">Offline Ready</span>
        </div>
      </div>
    </div>
  )
}
