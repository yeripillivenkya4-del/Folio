import React, { useState, useEffect } from 'react'
import { Zap, Timer, RotateCcw, Trophy, CheckCircle2, Sparkles } from 'lucide-react'
import { useSpeech } from '../hooks/useSpeech'
import { useStatsStore } from '../store/useStatsStore'
import { useSettingsStore } from '../store/useSettingsStore'
import { ChapterSummary } from '../../../shared/types'
import { CEFR_LEVELS } from '../../../shared/constants'

interface MatchCard {
  id: string
  wordId: number
  text: string
  type: 'word' | 'meaning'
  originalWord: string
}

export const SpeedMatchGame: React.FC<{ onBack?: () => void }> = ({ onBack }) => {
  const { speak } = useSpeech()
  const { loadStats } = useStatsStore()
  const { settings } = useSettingsStore()

  const [pairCount, setPairCount] = useState<number>(6)
  const [durationSeconds, setDurationSeconds] = useState<number>(45)
  const [levelFilter, setLevelFilter] = useState<string>(settings.selectedLevel || 'ALL')
  const [chapterFilter, setChapterFilter] = useState<string>('ALL')
  const [chaptersList, setChaptersList] = useState<ChapterSummary[]>([])

  const [cards, setCards] = useState<MatchCard[]>([])
  const [selectedCard, setSelectedCard] = useState<MatchCard | null>(null)
  const [matchedIds, setMatchedIds] = useState<Set<string>>(new Set())
  const [wrongIds, setWrongIds] = useState<string[]>([])
  const [score, setScore] = useState(0)
  const [combo, setCombo] = useState(0)
  const [timeLeft, setTimeLeft] = useState(45)
  const [gameState, setGameState] = useState<'idle' | 'playing' | 'finished'>('idle')
  const [highScores, setHighScores] = useState<any[]>([])
  const [emptyNotice, setEmptyNotice] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  // Load high scores
  const loadHighScores = async () => {
    if (window.api) {
      const top = await window.api.getTopSpeedMatchScores(5)
      setHighScores(top)
    }
  }

  useEffect(() => {
    loadHighScores()
    if (window.api?.getChapters) {
      window.api.getChapters().then(setChaptersList).catch(() => {})
    }
  }, [])

  // Start new game
  const startGame = async () => {
    try {
      setLoading(true)
      setEmptyNotice(null)
      setSelectedCard(null)
      setMatchedIds(new Set())
      setWrongIds([])
      setScore(0)
      setCombo(0)
      setTimeLeft(durationSeconds)

      if (window.api) {
        const words = await window.api.getSpeedMatchCards(
          pairCount,
          levelFilter !== 'ALL' ? levelFilter : undefined,
          chapterFilter !== 'ALL' ? chapterFilter : undefined
        )
        if (words && words.length >= 2) {
          const cardDeck: MatchCard[] = []
          for (const w of words) {
            cardDeck.push({
              id: `word_${w.id}`,
              wordId: w.id,
              text: w.word,
              type: 'word',
              originalWord: w.word
            })
            cardDeck.push({
              id: `meaning_${w.id}`,
              wordId: w.id,
              text: w.meaning,
              type: 'meaning',
              originalWord: w.word
            })
          }

          // Shuffle
          cardDeck.sort(() => Math.random() - 0.5)
          setCards(cardDeck)
          setGameState('playing')
        } else {
          setEmptyNotice('Need at least 2 matching words in your library for Speed Match. Add words or broaden your filters.')
        }
      }
    } catch (err) {
      console.error('Failed to start speed match:', err)
    } finally {
      setLoading(false)
    }
  }

  // Timer countdown
  useEffect(() => {
    if (gameState !== 'playing') return
    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval)
          finishGame()
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => clearInterval(interval)
  }, [gameState, cards, matchedIds])

  const finishGame = async () => {
    setGameState('finished')
    const pairsCount = Math.floor(matchedIds.size / 2)
    const timeUsed = Math.max(1, durationSeconds - timeLeft)

    if (window.api && score > 0) {
      await window.api.saveSpeedMatchScore(score, pairsCount, timeUsed)
      await loadHighScores()
      loadStats()
    }
  }

  const handleCardClick = (card: MatchCard) => {
    if (gameState !== 'playing') return
    if (matchedIds.has(card.id)) return
    if (wrongIds.length > 0) return // locked briefly during wrong shake
    if (selectedCard?.id === card.id) {
      setSelectedCard(null)
      return
    }

    if (!selectedCard) {
      setSelectedCard(card)
      if (card.type === 'word') {
        speak(card.originalWord)
      }
      return
    }

    // Second card chosen: check match
    if (selectedCard.wordId === card.wordId && selectedCard.type !== card.type) {
      // MATCH!
      const newMatched = new Set(matchedIds)
      newMatched.add(selectedCard.id)
      newMatched.add(card.id)
      setMatchedIds(newMatched)

      speak(card.originalWord)

      const pts = 100 + combo * 25
      setScore((prev) => prev + pts)
      setCombo((prev) => prev + 1)
      setSelectedCard(null)

      // Check if all pairs matched
      if (newMatched.size === cards.length && cards.length > 0) {
        setTimeout(() => {
          finishGame()
        }, 500)
      }
    } else {
      // WRONG PAIR
      setWrongIds([selectedCard.id, card.id])
      setCombo(0)
      setScore((prev) => Math.max(0, prev - 20))

      setTimeout(() => {
        setWrongIds([])
        setSelectedCard(null)
      }, 700)
    }
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Top Bar with Score & Timer */}
      <div className="flex items-center justify-between pb-3 border-b border-line">
        <div className="flex items-center gap-2">
          <Zap className="w-4 h-4 text-ink" />
          <h2 className="font-display text-xl font-bold text-ink">Speed Match</h2>
        </div>

        {gameState === 'playing' && (
          <div className="flex items-center gap-6 font-mono">
            <div className="flex items-center gap-1.5 text-xs text-ink-muted">
              <Timer className="w-4 h-4 text-ink-muted" />
              <span className={`text-base font-bold ${timeLeft <= 10 ? 'text-again animate-pulse' : 'text-ink'}`}>
                {timeLeft}s
              </span>
            </div>

            <div className="text-right">
              <span className="text-[10px] text-ink-muted uppercase block">Score</span>
              <span className="text-base font-bold text-ink">{score}</span>
            </div>

            {combo > 1 && (
              <span className="text-xs font-bold text-accent-contrast bg-accent px-2.5 py-0.5 rounded-md">
                {combo}x Combo
              </span>
            )}
          </div>
        )}
      </div>

      {gameState === 'idle' ? (
        /* Intro Card */
        <div className="rounded-2xl bg-surface border border-line p-10 text-center space-y-6">
          <div className="w-14 h-14 rounded-2xl bg-accent text-accent-contrast flex items-center justify-center mx-auto">
            <Zap className="w-7 h-7" />
          </div>

          <div className="space-y-2 max-w-md mx-auto">
            <h3 className="font-display text-2xl font-bold text-ink tracking-tight">
              Rapid Vocabulary Match
            </h3>
            <p className="text-sm text-ink-muted leading-relaxed">
              Match {pairCount} English words with their definitions before the {durationSeconds}-second clock runs out. Build consecutive match combos for score bonuses.
            </p>
          </div>

          {/* User-defined Game Configuration */}
          <div className="max-w-xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-left pt-1">
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-ink-muted mb-1">
                Pairs (2–12)
              </label>
              <div className="flex items-center gap-1">
                {[4, 6, 8].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPairCount(n)}
                    className={`flex-1 py-1.5 rounded text-xs font-mono border transition-colors ${
                      pairCount === n
                        ? 'bg-accent text-accent-contrast border-ink font-semibold'
                        : 'bg-bg-alt border-line text-ink-muted hover:text-ink'
                    }`}
                  >
                    {n}
                  </button>
                ))}
                <input
                  type="number"
                  min={2}
                  max={12}
                  value={pairCount}
                  onChange={(e) => {
                    const n = parseInt(e.target.value, 10)
                    if (!isNaN(n)) setPairCount(Math.max(2, Math.min(12, n)))
                  }}
                  className="w-12 bg-bg-alt border border-line rounded py-1.5 text-xs font-mono text-center text-ink focus:outline-none focus:border-ink/40"
                  title="Custom pairs"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-ink-muted mb-1">
                Time (sec)
              </label>
              <div className="flex items-center gap-1">
                {[30, 45, 60].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setDurationSeconds(sec)}
                    className={`flex-1 py-1.5 rounded text-xs font-mono border transition-colors ${
                      durationSeconds === sec
                        ? 'bg-accent text-accent-contrast border-ink font-semibold'
                        : 'bg-bg-alt border-line text-ink-muted hover:text-ink'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
                <input
                  type="number"
                  min={15}
                  max={300}
                  value={durationSeconds}
                  onChange={(e) => {
                    const n = parseInt(e.target.value, 10)
                    if (!isNaN(n)) setDurationSeconds(Math.max(15, Math.min(300, n)))
                  }}
                  className="w-12 bg-bg-alt border border-line rounded py-1.5 text-xs font-mono text-center text-ink focus:outline-none focus:border-ink/40"
                  title="Custom seconds"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-ink-muted mb-1">
                CEFR Level
              </label>
              <select
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value)}
                className="w-full bg-bg-alt border border-line text-ink text-xs rounded px-2.5 py-1.5 focus:outline-none focus:border-ink/40"
              >
                {CEFR_LEVELS.map((l) => (
                  <option key={l} value={l}>{l === 'ALL' ? 'All Levels' : l}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-ink-muted mb-1">
                Book Chapter
              </label>
              <select
                value={chapterFilter}
                onChange={(e) => setChapterFilter(e.target.value)}
                className="w-full bg-bg-alt border border-line text-ink text-xs rounded px-2.5 py-1.5 focus:outline-none focus:border-ink/40"
              >
                <option value="ALL">All Chapters</option>
                {chaptersList.map((ch) => (
                  <option key={ch.id} value={ch.name}>{ch.name}</option>
                ))}
              </select>
            </div>
          </div>

          {emptyNotice && (
            <p className="text-xs text-ink-2 bg-bg-alt border border-line rounded-lg px-4 py-2.5 max-w-md mx-auto">
              {emptyNotice}
            </p>
          )}

          <div className="pt-1">
            <button
              onClick={startGame}
              disabled={loading}
              className="px-8 py-3 rounded-lg bg-accent text-accent-contrast font-semibold text-sm hover:opacity-85 transition-opacity"
            >
              {loading ? 'Shuffling deck...' : 'Start Speed Match'}
            </button>
          </div>

          {/* High Scores Leaderboard */}
          {highScores.length > 0 && (
            <div className="pt-6 border-t border-line max-w-sm mx-auto text-left space-y-2.5">
              <h4 className="text-[11px] font-semibold text-ink-muted uppercase tracking-widest flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-ink-muted" />
                <span>Top High Scores</span>
              </h4>
              <div className="space-y-1.5">
                {highScores.map((h, i) => (
                  <div key={h.id || i} className="flex justify-between items-center text-xs px-3 py-2 rounded-lg bg-bg-alt border border-line">
                    <span className="font-mono text-ink-muted">#{i + 1}</span>
                    <span className="font-bold text-ink font-mono">{h.score} pts</span>
                    <span className="text-[11px] text-ink-2 font-medium">{h.pairs_matched} pairs</span>
                    <span className="text-[11px] font-mono text-ink-muted">{h.time_seconds}s</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : gameState === 'finished' ? (
        /* Game Over Screen */
        <div className="rounded-2xl bg-surface border border-line p-10 text-center space-y-6">
          <div className="w-12 h-12 rounded-xl bg-accent text-accent-contrast flex items-center justify-center mx-auto">
            <Sparkles className="w-6 h-6" />
          </div>

          <div className="space-y-1.5">
            <h3 className="font-display text-2xl font-bold text-ink">Session Finished</h3>
            <p className="text-sm text-ink-muted">
              Matched {Math.floor(matchedIds.size / 2)} of {cards.length / 2 || pairCount} word pairs
            </p>
          </div>

          <div className="p-5 rounded-xl bg-bg-alt border border-line max-w-xs mx-auto space-y-1">
            <span className="text-[11px] font-semibold tracking-widest text-ink-muted uppercase">Final Score</span>
            <p className="font-display text-4xl font-bold text-ink font-mono">{score}</p>
          </div>

          <div className="flex justify-center gap-3 pt-1">
            <button
              onClick={startGame}
              className="px-6 py-2.5 rounded-lg bg-accent text-accent-contrast font-semibold text-sm hover:opacity-85 transition-opacity flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Play Again</span>
            </button>
            {onBack && (
              <button
                onClick={onBack}
                className="px-5 py-2.5 rounded-lg bg-bg-alt border border-line text-ink hover:bg-raised text-sm font-medium transition-colors"
              >
                Back to Quizzes
              </button>
            )}
          </div>
        </div>
      ) : (
        /* Active Game Grid */
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {cards.map((card) => {
            const isMatched = matchedIds.has(card.id)
            const isSelected = selectedCard?.id === card.id
            const isWrong = wrongIds.includes(card.id)

            if (isMatched) {
              return (
                <div
                  key={card.id}
                  className="h-28 rounded-xl bg-bg-alt/50 border border-line p-3 flex items-center justify-center text-center opacity-35 transition-all pointer-events-none"
                >
                  <CheckCircle2 className="w-5 h-5 text-ink" />
                </div>
              )
            }

            let style = 'bg-surface border-line hover:border-ink/40 text-ink'
            if (isSelected) {
              style = 'bg-accent border-accent text-accent-contrast'
            } else if (isWrong) {
              style = 'bg-again/15 border-again text-again animate-shake'
            }

            return (
              <button
                key={card.id}
                type="button"
                onClick={() => handleCardClick(card)}
                className={`h-28 p-3.5 rounded-xl border text-center flex flex-col items-center justify-center transition-all duration-150 select-none cursor-pointer ${style}`}
              >
                <span className={`text-[10px] uppercase font-mono tracking-widest mb-1.5 ${
                  isSelected ? 'text-accent-contrast/60' : 'text-ink-muted'
                }`}>
                  {card.type === 'word' ? 'Word' : 'Definition'}
                </span>
                <p className={`font-semibold line-clamp-3 leading-snug ${
                  card.type === 'word' ? 'font-display text-base capitalize' : 'text-xs'
                } ${isSelected ? 'text-accent-contrast' : card.type === 'word' ? 'text-ink' : 'text-ink-2'}`}>
                  {card.text}
                </p>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
