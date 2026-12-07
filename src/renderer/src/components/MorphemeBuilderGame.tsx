import React, { useState, useEffect } from 'react'
import {
  Sparkles,
  Volume2,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Trophy,
  ArrowRight,
  Flame,
  HelpCircle,
  Loader2
} from 'lucide-react'
import { MorphemePuzzle, MorphemeSegment } from '../../../shared/types'
import { useSpeech } from '../hooks/useSpeech'

interface MorphemeBuilderGameProps {
  chapterFilter?: string
  onClose?: () => void
}

export const MorphemeBuilderGame: React.FC<MorphemeBuilderGameProps> = ({
  chapterFilter,
  onClose
}) => {
  const { speak } = useSpeech()
  const [puzzles, setPuzzles] = useState<MorphemePuzzle[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [loading, setLoading] = useState(true)
  const [selectedSlots, setSelectedSlots] = useState<Array<MorphemeSegment | null>>([])
  const [availableTiles, setAvailableTiles] = useState<MorphemeSegment[]>([])
  const [status, setStatus] = useState<'playing' | 'correct' | 'wrong' | 'finished'>('playing')
  const [score, setScore] = useState(0)
  const [combo, setCombo] = useState(0)
  const [bestCombo, setBestCombo] = useState(0)
  const [hintUsed, setHintUsed] = useState(false)

  const loadPuzzles = async () => {
    setLoading(true)
    setStatus('playing')
    setCurrentIndex(0)
    setScore(0)
    setCombo(0)
    setBestCombo(0)
    try {
      if (window.api?.getMorphemePuzzles) {
        const data = await window.api.getMorphemePuzzles(8, chapterFilter)
        setPuzzles(data)
        if (data.length > 0) {
          initPuzzle(data[0])
        }
      }
    } catch {
      setPuzzles([])
    } finally {
      setLoading(false)
    }
  }

  const initPuzzle = (puzzle: MorphemePuzzle) => {
    // Number of slots equals count of correct segments
    setSelectedSlots(new Array(puzzle.correctSegments.length).fill(null))
    // Combine correct and distractor tiles and shuffle
    const combined = [...puzzle.correctSegments, ...puzzle.distractorSegments].sort(
      () => Math.random() - 0.5
    )
    setAvailableTiles(combined)
    setStatus('playing')
    setHintUsed(false)
  }

  useEffect(() => {
    loadPuzzles()
  }, [chapterFilter])

  const currentPuzzle = puzzles[currentIndex]

  const handleTileClick = (tile: MorphemeSegment, tileIndex: number) => {
    if (status !== 'playing') return
    // Find first empty slot
    const emptyIndex = selectedSlots.findIndex((s) => s === null)
    if (emptyIndex === -1) return

    const newSlots = [...selectedSlots]
    newSlots[emptyIndex] = tile
    setSelectedSlots(newSlots)

    // Remove from available tiles
    const newTiles = availableTiles.filter((_, idx) => idx !== tileIndex)
    setAvailableTiles(newTiles)

    // If all slots are now filled, verify immediately
    if (newSlots.every((s) => s !== null)) {
      verifyAnswer(newSlots as MorphemeSegment[])
    }
  }

  const handleSlotClick = (slotIndex: number) => {
    if (status !== 'playing') return
    const tile = selectedSlots[slotIndex]
    if (!tile) return

    // Return tile back to available tiles
    setAvailableTiles((prev) => [...prev, tile])
    const newSlots = [...selectedSlots]
    newSlots[slotIndex] = null
    setSelectedSlots(newSlots)
  }

  const verifyAnswer = (assembled: MorphemeSegment[]) => {
    if (!currentPuzzle) return
    const correct = currentPuzzle.correctSegments
    const isMatch =
      assembled.length === correct.length &&
      assembled.every((seg, i) => seg.text.toLowerCase() === correct[i].text.toLowerCase())

    if (isMatch) {
      setStatus('correct')
      const newCombo = combo + 1
      setCombo(newCombo)
      if (newCombo > bestCombo) setBestCombo(newCombo)
      setScore((prev) => prev + 100 + newCombo * 20)
      speak(currentPuzzle.targetWord)
    } else {
      setStatus('wrong')
      setCombo(0)
    }
  }

  const handleNextPuzzle = () => {
    if (currentIndex + 1 < puzzles.length) {
      const nextIdx = currentIndex + 1
      setCurrentIndex(nextIdx)
      initPuzzle(puzzles[nextIdx])
    } else {
      setStatus('finished')
    }
  }

  const handleClearSlots = () => {
    if (status !== 'playing' || !currentPuzzle) return
    initPuzzle(currentPuzzle)
  }

  const handleUseHint = () => {
    if (!currentPuzzle || status !== 'playing' || hintUsed) return
    setHintUsed(true)
    // Auto-fill the first correct slot
    const firstCorrect = currentPuzzle.correctSegments[0]
    if (firstCorrect) {
      const tileIdx = availableTiles.findIndex(
        (t) => t.text.toLowerCase() === firstCorrect.text.toLowerCase()
      )
      if (tileIdx !== -1) {
        handleTileClick(availableTiles[tileIdx], tileIdx)
      }
    }
  }

  if (loading) {
    return (
      <div className="bento-card rounded-2xl p-12 text-center flex flex-col items-center justify-center space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-ink-muted" />
        <p className="text-sm text-ink-muted font-mono">Assembling morpheme puzzle deck...</p>
      </div>
    )
  }

  if (puzzles.length === 0) {
    return (
      <div className="bento-card rounded-2xl p-12 text-center space-y-4">
        <Sparkles className="w-8 h-8 text-ink-muted mx-auto" />
        <h3 className="font-display text-lg font-bold text-ink">Need More Root Vocabulary</h3>
        <p className="text-xs text-ink-muted max-w-sm mx-auto">
          Add at least 2 words with Greek or Latin roots in your chapters to generate Morpheme Builder puzzles.
        </p>
      </div>
    )
  }

  if (status === 'finished') {
    return (
      <div className="bento-card rounded-2xl p-10 text-center space-y-5 animate-in fade-in">
        <div className="w-16 h-16 rounded-2xl bg-accent text-accent-contrast flex items-center justify-center mx-auto shadow-md">
          <Trophy className="w-8 h-8" />
        </div>
        <div>
          <h2 className="font-display text-2xl font-bold text-ink">Morpheme Arena Completed!</h2>
          <p className="text-xs text-ink-muted mt-1">
            You successfully assembled etymological root families.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4 max-w-xs mx-auto">
          <div className="p-3 rounded-xl bg-bg-alt border border-line">
            <span className="text-[10px] font-mono uppercase text-ink-muted">Total Score</span>
            <p className="text-xl font-bold text-ink font-mono">{score} pts</p>
          </div>
          <div className="p-3 rounded-xl bg-bg-alt border border-line">
            <span className="text-[10px] font-mono uppercase text-ink-muted">Best Streak</span>
            <p className="text-xl font-bold text-ink font-mono">{bestCombo}x</p>
          </div>
        </div>
        <div className="flex justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={loadPuzzles}
            className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 transition-opacity flex items-center gap-2"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Play Again</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-surface border border-line text-xs font-medium text-ink hover:border-ink/40"
            >
              Back to Arena
            </button>
          )}
        </div>
      </div>
    )
  }

  const assembledWordStr = selectedSlots
    .filter((s): s is MorphemeSegment => s !== null)
    .map((s) => s.text.replace(/^-/, ''))
    .join('')

  return (
    <div className="bento-card rounded-2xl p-6 sm:p-8 space-y-6 animate-in fade-in">
      {/* Top Header & Scoreboard */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded bg-accent text-accent-contrast text-[10px] font-mono font-bold">
            Puzzle {currentIndex + 1} / {puzzles.length}
          </span>
          <span className="text-xs text-ink-muted font-mono">Morpheme Builder</span>
        </div>

        <div className="flex items-center gap-3">
          {combo > 1 && (
            <div className="flex items-center gap-1 text-xs font-mono font-bold text-amber-400">
              <Flame className="w-3.5 h-3.5 fill-amber-400" />
              <span>{combo}x Streak</span>
            </div>
          )}
          <div className="text-xs font-mono font-semibold text-ink px-2.5 py-1 rounded bg-bg-alt border border-line">
            {score} pts
          </div>
        </div>
      </div>

      {/* Target Clue & Definition */}
      <div className="text-center space-y-2 py-2">
        <span className="text-[10px] font-mono uppercase tracking-widest text-ink-muted font-semibold">
          Assemble the Morphemes for this Definition:
        </span>
        <h2 className="font-display text-xl sm:text-2xl font-bold text-ink max-w-xl mx-auto leading-relaxed">
          &ldquo;{currentPuzzle.meaning}&rdquo;
        </h2>
        {currentPuzzle.translation && (
          <p className="text-sm font-medium text-ink-2 font-mono">
            Translation: {currentPuzzle.translation}
          </p>
        )}
      </div>

      {/* Assembled Slots Row */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 py-4 min-h-[72px] bg-bg-alt/40 border border-line rounded-xl px-4">
          {selectedSlots.map((slot, idx) => (
            <div
              key={idx}
              onClick={() => handleSlotClick(idx)}
              className={`h-12 min-w-[110px] sm:min-w-[130px] rounded-xl border flex flex-col items-center justify-center px-3 cursor-pointer transition-all ${
                slot
                  ? 'bg-surface border-ink text-ink shadow-xs hover:border-again/50'
                  : 'bg-bg/50 border-dashed border-line text-ink-muted hover:border-ink/30'
              }`}
            >
              {slot ? (
                <>
                  <span className="font-mono text-sm font-bold">{slot.text}</span>
                  <span className="text-[9px] text-ink-muted font-sans truncate max-w-[100px]">
                    {slot.meaning}
                  </span>
                </>
              ) : (
                <span className="text-[10px] font-mono text-ink-muted">Slot {idx + 1}</span>
              )}
            </div>
          ))}
        </div>

        {/* Live Assembled Word Preview */}
        {assembledWordStr && (
          <p className="text-center font-display text-lg font-bold text-ink tracking-wide capitalize">
            Assembling: <span className="font-mono text-ink underline decoration-line">{assembledWordStr}</span>
          </p>
        )}
      </div>

      {/* Feedback Alert on Correct or Wrong */}
      {status === 'correct' && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row items-center justify-between gap-3 animate-in zoom-in-95">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <div className="text-left">
              <p className="text-sm font-bold text-emerald-300 font-display capitalize">
                Correct! {currentPuzzle.targetWord}
              </p>
              <p className="text-xs text-emerald-200/80 font-mono mt-0.5">
                {currentPuzzle.correctSegments.map((s) => `${s.text} (${s.meaning})`).join(' + ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleNextPuzzle}
            className="px-4 py-2 rounded-lg bg-emerald-500 text-black text-xs font-bold hover:bg-emerald-400 transition-colors flex items-center gap-1.5 shrink-0"
          >
            <span>Next Puzzle</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {status === 'wrong' && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 flex flex-col sm:flex-row items-center justify-between gap-3 animate-in shake">
          <div className="flex items-center gap-3">
            <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
            <div className="text-left">
              <p className="text-sm font-bold text-rose-300">Not quite matching.</p>
              <p className="text-xs text-rose-200/80">Click slots to remove tiles or reset and try another combination.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClearSlots}
            className="px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/40 text-xs font-semibold hover:bg-rose-500/30 transition-colors"
          >
            Reset Slots
          </button>
        </div>
      )}

      {/* Available Morpheme Tiles to Select */}
      {status === 'playing' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-widest text-ink-muted">
              Select Morpheme Tiles:
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleUseHint}
                disabled={hintUsed}
                className="text-[10px] font-mono text-ink-muted hover:text-ink flex items-center gap-1 disabled:opacity-40 transition-colors"
              >
                <HelpCircle className="w-3 h-3" />
                <span>Hint (First Tile)</span>
              </button>
              <button
                type="button"
                onClick={handleClearSlots}
                className="text-[10px] font-mono text-ink-muted hover:text-ink flex items-center gap-1 transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Clear</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {availableTiles.map((tile, idx) => (
              <button
                key={`${tile.text}_${idx}`}
                type="button"
                onClick={() => handleTileClick(tile, idx)}
                className={`px-3.5 py-2.5 rounded-xl border text-left flex flex-col items-center justify-center min-w-[100px] transition-all hover:scale-105 active:scale-95 ${
                  tile.type === 'prefix'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-200 hover:border-amber-400'
                    : tile.type === 'suffix'
                    ? 'bg-sky-500/10 border-sky-500/30 text-sky-200 hover:border-sky-400'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200 hover:border-emerald-400'
                }`}
              >
                <span className="font-mono text-sm font-bold">{tile.text}</span>
                <span className="text-[10px] opacity-80 font-sans mt-0.5">{tile.meaning}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
