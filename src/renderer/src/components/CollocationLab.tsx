import React, { useState, useEffect } from 'react'
import {
  Search,
  Volume2,
  Loader2,
  BookPlus,
  Sparkles,
  CheckCircle2,
  Quote
} from 'lucide-react'
import { CollocationMiningData, Word } from '../../../shared/types'
import { useSpeech } from '../hooks/useSpeech'
import { useWordStore } from '../store/useWordStore'
import { useSettingsStore } from '../store/useSettingsStore'

export const CollocationLab: React.FC = () => {
  const { speak } = useSpeech()
  const { addWord } = useWordStore()
  const { settings } = useSettingsStore()

  const [queryWord, setQueryWord] = useState('')
  const [deckSuggestions, setDeckSuggestions] = useState<Word[]>([])
  const [data, setData] = useState<CollocationMiningData | null>(null)
  const [loading, setLoading] = useState(false)
  const [savedPhrases, setSavedPhrases] = useState<Set<string>>(new Set())

  // Live Sentence Cloze Practice inside the Lab
  const [clozeIndex, setClozeIndex] = useState(0)
  const [clozeInput, setClozeInput] = useState('')
  const [clozeResult, setClozeResult] = useState<'idle' | 'correct' | 'wrong'>('idle')

  const mineWord = async (wordStr: string) => {
    const clean = wordStr.trim().toLowerCase()
    if (!clean || !window.api?.mineCollocations) return
    setQueryWord(clean)
    setLoading(true)
    setClozeIndex(0)
    setClozeInput('')
    setClozeResult('idle')
    try {
      const res = await window.api.mineCollocations(clean)
      setData(res)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (window.api?.searchWords) {
      window.api
        .searchWords('', 'ALL', 'ALL')
        .then((words: Word[]) => {
          const subset = words.slice(0, 8)
          setDeckSuggestions(subset)
          if (subset.length > 0 && !data) {
            mineWord(subset[0].word)
          }
        })
        .catch(() => {})
    }
  }, [])

  const handleSavePhrase = async (phrase: string, sampleSentence?: string) => {
    if (!data) return
    await addWord({
      word: phrase.toLowerCase(),
      part_of_speech: 'phrase',
      meaning: `Common collocation paired with "${data.word}"`,
      example: sampleSentence || '',
      level: settings.selectedLevel && settings.selectedLevel !== 'ALL' ? settings.selectedLevel : 'B2',
      pack: 'Collocation Lab'
    })
    setSavedPhrases((prev) => new Set(prev).add(phrase.toLowerCase()))
  }

  const activeExample = data?.examples[clozeIndex]
  const maskedSentence = activeExample && data?.word
    ? activeExample.sentence.replace(
        new RegExp(`\\b${data.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'),
        '________'
      )
    : ''

  const handleCheckCloze = (e: React.FormEvent) => {
    e.preventDefault()
    if (!data || !clozeInput.trim()) return
    const ok = clozeInput.trim().toLowerCase() === data.word.toLowerCase()
    setClozeResult(ok ? 'correct' : 'wrong')
  }

  return (
    <div className="space-y-6">
      {/* Search & Live Deck Quick Picks */}
      <div className="bento-card rounded-2xl p-6 space-y-4">
        <div>
          <h2 className="font-display text-xl font-bold text-ink">
            Real-Time Collocation &amp; Example Mining Lab
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Discover natural partner phrases from live linguistic corpora and real-world sentences for any word.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            mineWord(queryWord)
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={queryWord}
              onChange={(e) => setQueryWord(e.target.value)}
              placeholder="Enter any English word to mine collocations & real sentences..."
              className="w-full h-10 pl-9 pr-3 bg-bg-alt border border-line rounded-lg text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !queryWord.trim()}
            className="h-10 px-5 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 disabled:opacity-40 flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>Mine Collocations</span>
          </button>
        </form>

        {deckSuggestions.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap pt-1">
            <span className="text-[10px] font-mono uppercase tracking-wider text-ink-muted mr-1">
              From your deck:
            </span>
            {deckSuggestions.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => mineWord(w.word)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors capitalize ${
                  data?.word === w.word.toLowerCase()
                    ? 'bg-accent text-accent-contrast border-ink'
                    : 'bg-bg-alt border-line text-ink-2 hover:text-ink'
                }`}
              >
                {w.word}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="bento-card rounded-2xl p-12 flex items-center justify-center gap-2 text-xs text-ink-muted">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Mining live collocations and usage sentences...</span>
        </div>
      ) : data ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Collocation Pairings + Mined Sentences (7 cols) */}
          <div className="lg:col-span-7 space-y-5">
            <div className="bento-card rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted">
                  Natural Collocations ({data.collocations.length})
                </h3>
                <button
                  type="button"
                  onClick={() => speak(data.word)}
                  className="px-2.5 py-1 rounded-md bg-bg-alt border border-line text-xs text-ink-2 hover:text-ink flex items-center gap-1"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span className="capitalize">{data.word}</span>
                </button>
              </div>

              {data.collocations.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  No live collocations returned right now. Verify internet connectivity or try another base word.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {data.collocations.map((col) => {
                    const isSaved = savedPhrases.has(col.phrase.toLowerCase())
                    return (
                      <div
                        key={col.phrase}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-bg-alt border border-line text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => speak(col.phrase)}
                          className="font-medium text-ink hover:underline"
                          title="Pronounce phrase"
                        >
                          {col.phrase}
                        </button>
                        <span className="text-[9px] font-mono uppercase text-ink-muted">
                          {col.kind}
                        </span>
                        <button
                          type="button"
                          disabled={isSaved}
                          onClick={() => handleSavePhrase(col.phrase, activeExample?.sentence)}
                          className="p-0.5 text-ink-muted hover:text-ink disabled:text-good"
                          title={isSaved ? 'Saved to library' : 'Save phrase to library'}
                        >
                          {isSaved ? <CheckCircle2 className="w-3.5 h-3.5" /> : <BookPlus className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="bento-card rounded-2xl p-6 space-y-4">
              <h3 className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted">
                Authentic Usage Sentences ({data.examples.length})
              </h3>
              {data.examples.length === 0 ? (
                <p className="text-xs text-ink-muted">No live example sentences found for this word.</p>
              ) : (
                <div className="space-y-3">
                  {data.examples.map((ex, i) => (
                    <div
                      key={i}
                      onClick={() => {
                        setClozeIndex(i)
                        setClozeInput('')
                        setClozeResult('idle')
                      }}
                      className={`p-3.5 rounded-xl border text-xs leading-relaxed cursor-pointer transition-colors space-y-1.5 ${
                        clozeIndex === i
                          ? 'bg-bg-alt border-ink/50 text-ink'
                          : 'bg-surface border-line text-ink-2 hover:border-ink/30'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <Quote className="w-3.5 h-3.5 text-ink-muted flex-shrink-0 mt-0.5" />
                        <p>{ex.sentence}</p>
                      </div>
                      <p className="text-[10px] font-mono text-ink-muted pl-5">{ex.source}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Live Collocation Cloze Drill (5 cols) */}
          <div className="lg:col-span-5 sticky top-4">
            <div className="bento-card bg-dot-grid rounded-2xl p-6 space-y-5">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-ink-muted">
                  Context Cloze Practice
                </span>
                <h3 className="font-display text-lg font-bold text-ink mt-1">
                  Complete the Real-World Sentence
                </h3>
              </div>

              {activeExample ? (
                <>
                  <p className="text-sm text-ink leading-relaxed bg-surface p-4 rounded-xl border border-line">
                    &ldquo;{maskedSentence}&rdquo;
                  </p>

                  <form onSubmit={handleCheckCloze} className="space-y-3">
                    <input
                      type="text"
                      value={clozeInput}
                      onChange={(e) => {
                        setClozeInput(e.target.value)
                        if (clozeResult !== 'idle') setClozeResult('idle')
                      }}
                      placeholder="Type the missing word..."
                      className="w-full bg-surface border border-line rounded-lg px-3.5 py-2.5 text-sm font-mono text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-ink-muted">
                        Hint: {data.word.length} letters ({data.word[0]}…)
                      </span>
                      <button
                        type="submit"
                        disabled={!clozeInput.trim()}
                        className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 disabled:opacity-40"
                      >
                        Check
                      </button>
                    </div>
                  </form>

                  {clozeResult === 'correct' && (
                    <div className="p-3 rounded-lg bg-bg-alt border border-good/40 text-xs text-good font-semibold flex items-center justify-between">
                      <span>Exact match — "{data.word}"</span>
                      {data.examples.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setClozeIndex((idx) => (idx + 1) % data.examples.length)
                            setClozeInput('')
                            setClozeResult('idle')
                          }}
                          className="underline"
                        >
                          Next Sentence
                        </button>
                      )}
                    </div>
                  )}

                  {clozeResult === 'wrong' && (
                    <div className="p-3 rounded-lg bg-bg-alt border border-again/40 text-xs text-again">
                      Not quite — expected &ldquo;{data.word}&rdquo;. Try the next sentence or review collocations on the left.
                    </div>
                  )}
                </>
              ) : (
                <p className="text-xs text-ink-muted">
                  Mine a word with live usage sentences to practice interactive fill-in-the-blank context drills.
                </p>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
