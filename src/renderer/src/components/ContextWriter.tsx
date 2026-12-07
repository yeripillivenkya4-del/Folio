import React, { useState, useEffect } from 'react'
import {
  PenTool,
  Sparkles,
  CheckCircle2,
  XCircle,
  HelpCircle,
  ArrowRight,
  Shuffle,
  Volume2,
  Send,
  RotateCcw,
  BookOpen,
  Award,
  Sliders
} from 'lucide-react'
import { Word, ContextEvaluationResult } from '../../../shared/types'
import { useWordStore } from '../store/useWordStore'
import { useSpeech } from '../hooks/useSpeech'

interface ContextWriterProps {
  initialWord?: Word
  onNextWord?: () => void
}

export const ContextWriter: React.FC<ContextWriterProps> = ({ initialWord, onNextWord }) => {
  const { words, submitReview, searchLibrary } = useWordStore()
  const safeWords = React.useMemo(() => (Array.isArray(words) ? words : []), [words])
  const { speak } = useSpeech()

  const [chapterFilter, setChapterFilter] = useState('ALL')
  const [chaptersList, setChaptersList] = useState<string[]>([])
  const [currentWord, setCurrentWord] = useState<Word | null>(initialWord || null)
  const [userSentence, setUserSentence] = useState('')
  const [evaluating, setEvaluating] = useState(false)
  const [result, setResult] = useState<ContextEvaluationResult | null>(null)
  const [showHint, setShowHint] = useState(false)

  useEffect(() => {
    if (safeWords.length === 0) {
      searchLibrary().catch(() => {})
    }
    if (window.api?.getChapters) {
      window.api.getChapters().then((list) => {
        setChaptersList(list.map((c: any) => c.name))
      }).catch(() => {})
    }
  }, [])

  const eligibleWords = React.useMemo(() => {
    if (chapterFilter === 'ALL') return safeWords
    return safeWords.filter((w) => w.chapter?.trim().toLowerCase() === chapterFilter.trim().toLowerCase())
  }, [safeWords, chapterFilter])

  useEffect(() => {
    if (initialWord) {
      setCurrentWord(initialWord)
      setUserSentence('')
      setResult(null)
      setShowHint(false)
    } else if (eligibleWords.length > 0 && (!currentWord || !eligibleWords.some(w => w.id === currentWord.id))) {
      pickRandomWord()
    }
  }, [initialWord, eligibleWords])

  const pickRandomWord = () => {
    if (eligibleWords.length === 0) {
      setCurrentWord(null)
      return
    }
    const candidate = eligibleWords[Math.floor(Math.random() * eligibleWords.length)]
    setCurrentWord(candidate)
    setUserSentence('')
    setResult(null)
    setShowHint(false)
  }

  const handleEvaluate = async () => {
    if (!currentWord || !userSentence.trim() || evaluating) return

    try {
      setEvaluating(true)
      if (window.api?.evaluateContextSentence) {
        const evaluation = await window.api.evaluateContextSentence(
          currentWord.word,
          userSentence.trim(),
          currentWord.part_of_speech || 'noun',
          currentWord.meaning || ''
        )
        setResult(evaluation)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setEvaluating(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault()
      handleEvaluate()
    }
  }

  const handleSrsSubmit = async (quality: number) => {
    if (currentWord) {
      await submitReview(currentWord.id, quality, 'contextWriter')
    }
    if (onNextWord) {
      onNextWord()
    } else {
      pickRandomWord()
    }
  }

  if (!currentWord) {
    return (
      <div className="py-20 text-center text-ink-muted text-xs">
        Add vocabulary words to your library or select a chapter to begin context writing.
      </div>
    )
  }

  const wordCount = userSentence.trim() ? userSentence.trim().split(/\s+/).length : 0

  return (
    <div className="w-full max-w-3xl mx-auto space-y-6 animate-in fade-in duration-200">
      {/* Target Word Card */}
      <div className="p-6 rounded-2xl bg-surface/60 border border-line relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-ink/10 text-ink-muted">
                {currentWord.part_of_speech || 'noun'}
              </span>
              {currentWord.level && (
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-accent/15 text-accent">
                  {currentWord.level}
                </span>
              )}
              {currentWord.chapter && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-bg-alt text-ink-muted">
                  {currentWord.chapter}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 mt-2">
              <h2 className="text-3xl font-bold tracking-tight capitalize font-serif text-ink">
                {currentWord.word}
              </h2>
              <button
                onClick={() => speak(currentWord.word)}
                className="p-1.5 rounded-lg hover:bg-bg-alt text-ink-muted hover:text-ink transition-colors"
                title="Pronounce"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>

            {currentWord.phonetic && (
              <span className="text-xs font-mono text-ink-muted block mt-0.5">
                {currentWord.phonetic}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 self-start md:self-center">
            {chaptersList.length > 0 && (
              <select
                value={chapterFilter}
                onChange={(e) => setChapterFilter(e.target.value)}
                className="text-xs bg-bg-alt border border-line rounded-lg px-2.5 py-1.5 text-ink focus:outline-none"
              >
                <option value="ALL">All Chapters ({words.length})</option>
                {chaptersList.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={pickRandomWord}
              className="text-xs px-3 py-1.5 rounded-lg border border-line bg-bg-alt hover:bg-surface text-ink-muted hover:text-ink flex items-center gap-1.5 transition-colors"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Shuffle Word
            </button>
          </div>
        </div>

        {/* Definition & Roots */}
        <div className="mt-4 pt-4 border-t border-line/60 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <span className="font-mono text-ink-muted uppercase tracking-wider block mb-1">
              Definition
            </span>
            <p className="text-ink leading-relaxed">
              {currentWord.meaning}
            </p>
          </div>

          {currentWord.roots && (
            <div>
              <span className="font-mono text-ink-muted uppercase tracking-wider block mb-1">
                Root Origins
              </span>
              <p className="font-mono text-ink-muted">
                {currentWord.roots}
              </p>
            </div>
          )}
        </div>

        {/* Thematic Hint Toggle */}
        <div className="mt-3 flex items-center justify-between text-xs">
          <button
            onClick={() => setShowHint(!showHint)}
            className="text-ink-muted hover:text-ink flex items-center gap-1 transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            {showHint ? 'Hide Context Clues' : 'Show Context Clues'}
          </button>

          {showHint && (
            <span className="text-accent text-[11px] font-medium animate-in fade-in">
              Hint: Try anchoring with situations, behaviors, or consequences related to "{currentWord.meaning.slice(0, 40)}..."
            </span>
          )}
        </div>
      </div>

      {/* Writing Workspace */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs text-ink-muted px-1">
          <span className="flex items-center gap-1.5 font-medium">
            <PenTool className="w-3.5 h-3.5" />
            Compose your original sentence:
          </span>
          <span>{wordCount} words (Ctrl + Enter to evaluate)</span>
        </div>

        <div className="relative">
          <textarea
            value={userSentence}
            onChange={(e) => setUserSentence(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`Craft an expressive sentence showcasing accurate usage of "${currentWord.word}"...`}
            rows={4}
            className="w-full bg-surface/50 border border-line rounded-xl p-4 text-sm text-ink placeholder:text-ink-muted/50 focus:outline-none focus:ring-2 focus:ring-accent/40 leading-relaxed font-sans resize-none"
          />

          <button
            onClick={handleEvaluate}
            disabled={!userSentence.trim() || evaluating}
            className="absolute bottom-3 right-3 px-4 py-2 rounded-lg bg-accent text-accent-contrast disabled:opacity-40 hover:opacity-90 font-medium text-xs flex items-center gap-2 transition-all shadow-sm"
          >
            {evaluating ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-accent-contrast border-t-transparent rounded-full animate-spin" />
                Analyzing...
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                Evaluate Sentence
              </>
            )}
          </button>
        </div>
      </div>

      {/* Real-Time Evaluation Result */}
      {result && (
        <div className="p-6 rounded-2xl bg-surface border border-line space-y-5 animate-in slide-in-from-bottom-2 duration-300">
          {/* Header Score & Rating */}
          <div className="flex items-center justify-between border-b border-line pb-4">
            <div className="flex items-center gap-3">
              <div
                className={`w-12 h-12 rounded-xl flex items-center justify-center font-bold font-mono text-lg ${
                  result.score >= 80
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : result.score >= 60
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                }`}
              >
                {result.score}
              </div>
              <div>
                <span className="text-xs font-mono text-ink-muted uppercase tracking-wider block">
                  Evaluation
                </span>
                <span className="text-lg font-bold text-ink">
                  {result.rating}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-ink-muted">Complexity:</span>
              <span className="font-mono font-bold text-ink px-2 py-0.5 rounded bg-bg-alt">
                {result.complexityScore} / 10
              </span>
            </div>
          </div>

          {/* Feedback Points */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-bg-alt/50 border border-line flex items-start gap-2.5">
              {result.isPosAppropriate ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
              )}
              <div>
                <span className="font-semibold text-ink block">Syntactic Alignment</span>
                <p className="text-ink-muted mt-0.5 leading-relaxed">{result.posFeedback}</p>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-bg-alt/50 border border-line flex items-start gap-2.5">
              {result.thematicMatch ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
              ) : (
                <HelpCircle className="w-4 h-4 text-sky-400 flex-shrink-0 mt-0.5" />
              )}
              <div>
                <span className="font-semibold text-ink block">Thematic Context</span>
                <p className="text-ink-muted mt-0.5 leading-relaxed">{result.thematicFeedback}</p>
              </div>
            </div>
          </div>

          {/* Actionable Suggestions */}
          {result.improvements.length > 0 && (
            <div className="p-3.5 rounded-lg bg-bg-alt/30 border border-line text-xs space-y-1.5">
              <span className="font-semibold text-ink block">Actionable Enhancements:</span>
              <ul className="list-disc list-inside space-y-1 text-ink-muted">
                {result.improvements.map((imp, idx) => (
                  <li key={idx}>{imp}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Collegiate Alternative */}
          {result.collegiateAlternative && (
            <div className="p-3.5 rounded-lg bg-accent/10 border border-accent/20 text-xs">
              <span className="font-semibold text-accent flex items-center gap-1.5 mb-1">
                <Sparkles className="w-3.5 h-3.5" /> Collegiate Literature Model
              </span>
              <p className="text-ink/90 italic font-serif leading-relaxed">
                {result.collegiateAlternative}
              </p>
            </div>
          )}

          {/* SRS Rating Actions (Links directly to retention engine) */}
          <div className="pt-2 border-t border-line flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-ink-muted font-mono uppercase tracking-wider">
              Rate your recall ease:
            </span>

            <div className="flex items-center gap-2">
              <button
                onClick={() => handleSrsSubmit(1)}
                className="px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 text-xs font-semibold transition-colors"
              >
                Again
              </button>
              <button
                onClick={() => handleSrsSubmit(3)}
                className="px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 text-xs font-semibold transition-colors"
              >
                Hard
              </button>
              <button
                onClick={() => handleSrsSubmit(4)}
                className="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 text-xs font-semibold transition-colors"
              >
                Good
              </button>
              <button
                onClick={() => handleSrsSubmit(5)}
                className="px-3 py-1.5 rounded-lg bg-sky-500/15 text-sky-400 hover:bg-sky-500/25 text-xs font-semibold transition-colors"
              >
                Easy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
