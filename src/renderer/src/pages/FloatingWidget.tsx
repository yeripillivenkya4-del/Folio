import React, { useState, useEffect } from 'react'
import {
  Volume2,
  Snail,
  Star,
  ChevronLeft,
  ChevronRight,
  X,
  RotateCcw
} from 'lucide-react'
import { Word } from '../../../shared/types'
import { useTheme } from '../hooks/useTheme'
import { useSpeech } from '../hooks/useSpeech'
import { useSettingsStore } from '../store/useSettingsStore'

export const FloatingWidget: React.FC = () => {
  useTheme()
  const { loadSettings } = useSettingsStore()
  const { speak, speakSlow, isSpeaking } = useSpeech()

  const [source, setSource] = useState<'auto' | 'due' | 'today' | 'starred'>('auto')
  const [cards, setCards] = useState<Word[]>([])
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)

  const loadCards = async (chosenSource = source) => {
    if (!window.api) return
    await loadSettings()
    const currentSettings = useSettingsStore.getState().settings
    const goal = currentSettings.dailyNewWordsGoal || 10
    const level = currentSettings.selectedLevel || 'ALL'

    if (chosenSource === 'starred') {
      const starred = await window.api.searchWords('', level, 'starred')
      setCards(starred)
      setIndex(0)
      setRevealed(false)
      return
    }

    if (chosenSource === 'due' || chosenSource === 'auto') {
      const due = await window.api.getDueReviews()
      if (due && due.length > 0) {
        setCards(due)
        setIndex(0)
        setRevealed(false)
        return
      }
      if (chosenSource === 'due') {
        setCards([])
        setIndex(0)
        setRevealed(false)
        return
      }
    }

    if (chosenSource === 'today' || chosenSource === 'auto') {
      const today = await window.api.getTodayWords(goal, level)
      if (today && today.length > 0) {
        setCards(today)
        setIndex(0)
        setRevealed(false)
        return
      }
    }

    const all = await window.api.searchWords('', level, 'ALL')
    setCards(all.slice(0, goal))
    setIndex(0)
    setRevealed(false)
  }

  useEffect(() => {
    loadCards(source)
  }, [source])

  const current = cards[index]

  const handleRate = async (quality: number) => {
    if (!current || !window.api) return
    await window.api.submitReview(current.id, quality, 'flashcard')
    setRevealed(false)
    if (index + 1 < cards.length) {
      setIndex((i) => i + 1)
    } else {
      loadCards()
    }
  }

  const handleToggleFav = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!current || !window.api) return
    const nextFav = await window.api.toggleFavorite(current.id)
    setCards((prev) =>
      prev.map((w) => (w.id === current.id ? { ...w, is_favorite: nextFav ? 1 : 0 } : w))
    )
  }

  const handleClose = () => {
    window.api?.closeFloatingWidget()
  }

  const handlePrev = () => {
    setRevealed(false)
    setIndex((i) => (i > 0 ? i - 1 : Math.max(0, cards.length - 1)))
  }

  const handleNext = () => {
    setRevealed(false)
    setIndex((i) => (i + 1 < cards.length ? i + 1 : 0))
  }

  return (
    <div className="h-screen w-screen bg-bg text-ink flex flex-col border border-line overflow-hidden select-none">
      {/* Compact Drag Header */}
      <div className="h-8 px-3 border-b border-line bg-bg-alt flex items-center justify-between drag-region flex-shrink-0">
        <div className="flex items-center gap-2">
          <span className="w-4 h-4 rounded bg-accent text-accent-contrast flex items-center justify-center font-display text-[10px] font-bold">
            L
          </span>
          <span className="text-[11px] font-semibold text-ink tracking-tight">Mini Card</span>
          {cards.length > 0 && (
            <span className="text-[10px] font-mono text-ink-muted">
              {index + 1}/{cards.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 no-drag">
          <select
            value={source}
            onChange={(e) => setSource(e.target.value as any)}
            className="h-6 bg-surface border border-line rounded px-1.5 text-[10px] font-mono text-ink-2 focus:outline-none mr-1"
            title="Card deck source"
          >
            <option value="auto">Auto</option>
            <option value="due">Due</option>
            <option value="today">Today</option>
            <option value="starred">Starred</option>
          </select>
          <button
            type="button"
            onClick={handlePrev}
            className="w-6 h-6 rounded hover:bg-surface text-ink-muted hover:text-ink flex items-center justify-center transition-colors"
            title="Previous word"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            className="w-6 h-6 rounded hover:bg-surface text-ink-muted hover:text-ink flex items-center justify-center transition-colors"
            title="Next word"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="w-6 h-6 rounded hover:bg-again/20 text-ink-muted hover:text-again flex items-center justify-center transition-colors"
            title="Close widget"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Card Surface */}
      {current ? (
        <div
          onClick={() => setRevealed((r) => !r)}
          className="flex-1 p-4 bg-dot-grid flex flex-col justify-between cursor-pointer overflow-y-auto"
        >
          {/* Meta row */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-surface border border-line text-ink-2">
                {current.level || 'A1'}
              </span>
              <span className="text-[10px] font-mono uppercase text-ink-muted">
                {current.part_of_speech || 'noun'}
              </span>
            </div>

            <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={handleToggleFav}
                className={`p-1 rounded transition-colors ${
                  current.is_favorite ? 'text-ink' : 'text-ink-muted hover:text-ink'
                }`}
                title="Favorite"
              >
                <Star className={`w-3.5 h-3.5 ${current.is_favorite ? 'fill-ink' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => speak(current.word)}
                className={`p-1 rounded transition-colors ${
                  isSpeaking ? 'text-ink' : 'text-ink-muted hover:text-ink'
                }`}
                title="Pronounce"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => speakSlow(current.word)}
                className="p-1 rounded text-ink-muted hover:text-ink transition-colors"
                title="Slow pronunciation"
              >
                <Snail className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Word & Optional Meaning */}
          <div className="my-auto py-2 text-center space-y-1.5">
            <h2 className="font-display text-3xl font-bold text-ink capitalize tracking-tight">
              {current.word}
            </h2>
            {current.phonetic && (
              <p className="font-mono text-xs text-ink-muted">{current.phonetic}</p>
            )}

            {revealed ? (
              <div className="pt-2 space-y-1 text-left bg-surface/90 border border-line rounded-lg p-2.5">
                <p className="text-xs text-ink font-medium leading-snug">{current.meaning}</p>
                {current.translation && (
                  <p className="text-[11px] font-semibold text-ink-2">{current.translation}</p>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-ink-muted pt-2 flex items-center justify-center gap-1">
                <RotateCcw className="w-3 h-3" />
                <span>Click to reveal meaning</span>
              </p>
            )}
          </div>

          {/* Rating Strip when revealed */}
          {revealed && (
            <div className="grid grid-cols-4 gap-1.5 pt-2" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => handleRate(1)}
                className="py-1.5 rounded bg-surface border border-line hover:border-again text-again text-[11px] font-semibold transition-colors"
              >
                Again
              </button>
              <button
                type="button"
                onClick={() => handleRate(3)}
                className="py-1.5 rounded bg-surface border border-line hover:border-ink/40 text-ink-2 text-[11px] font-semibold transition-colors"
              >
                Hard
              </button>
              <button
                type="button"
                onClick={() => handleRate(4)}
                className="py-1.5 rounded bg-surface border border-line hover:border-ink/40 text-ink text-[11px] font-semibold transition-colors"
              >
                Good
              </button>
              <button
                type="button"
                onClick={() => handleRate(5)}
                className="py-1.5 rounded bg-accent text-accent-contrast text-[11px] font-semibold hover:opacity-85 transition-opacity"
              >
                Easy
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center text-xs text-ink-muted">
          No words available
        </div>
      )}
    </div>
  )
}
