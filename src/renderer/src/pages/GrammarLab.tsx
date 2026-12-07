import React, { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Search,
  Volume2,
  Loader2,
  Plus,
  CheckCircle2,
  XCircle,
  Sparkles,
  ExternalLink,
  BookOpen,
  RotateCcw,
  Check
} from 'lucide-react'
import { GrammarAnalysisResult, Word } from '../../../shared/types'
import { resolveLanguageOption } from '../../../shared/languages'
import { useSettingsStore } from '../store/useSettingsStore'
import { useWordStore } from '../store/useWordStore'
import { useSpeech } from '../hooks/useSpeech'

export const GrammarLab: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const { settings, workspaceVersion } = useSettingsStore()
  const { addWord } = useWordStore()
  const { speak } = useSpeech()

  const activeLang = resolveLanguageOption(settings.targetLanguage)
  const hasAiConfigured = Boolean(settings.aiApiKey?.trim() || settings.aiBaseUrl?.trim())

  const [queryWord, setQueryWord] = useState(searchParams.get('word') || '')
  const [libraryWords, setLibraryWords] = useState<Word[]>([])
  const [analysis, setAnalysis] = useState<GrammarAnalysisResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [includeAi, setIncludeAi] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedNotice, setSavedNotice] = useState(false)

  // Interactive Drill State
  const [activeTab, setActiveTab] = useState<'tables' | 'drill'>('tables')
  const [drillIdx, setDrillIdx] = useState(0)
  const [selectedOpt, setSelectedOpt] = useState<string | null>(null)
  const [drillScore, setDrillScore] = useState(0)
  const [drillFinished, setDrillFinished] = useState(false)

  const runAnalysis = async (wordToAnalyze: string, withAi = includeAi) => {
    const clean = wordToAnalyze.trim()
    if (!clean || !window.api?.analyzeWordGrammar) return
    setLoading(true)
    setError(null)
    setSavedNotice(false)
    setActiveTab('tables')
    setDrillIdx(0)
    setSelectedOpt(null)
    setDrillScore(0)
    setDrillFinished(false)

    try {
      const res = await window.api.analyzeWordGrammar(clean, {
        language: activeLang.code,
        includeAi: withAi
      })

      const libMatch = libraryWords.find((w) => w.word.toLowerCase() === clean.toLowerCase())
      let resolvedPos = res.partOfSpeech
      let resolvedMeaning = res.meaning
      let resolvedTranslation = res.translation

      if (!resolvedMeaning || resolvedMeaning.startsWith('No definition found')) {
        if (libMatch?.meaning) {
          resolvedMeaning = libMatch.meaning
          resolvedPos = libMatch.part_of_speech || resolvedPos
          resolvedTranslation = resolvedTranslation || libMatch.translation
        } else if (window.api?.lookupWord) {
          const looked = await window.api.lookupWord(clean, activeLang.code).catch(() => null)
          if (looked?.meaning) {
            resolvedMeaning = looked.meaning
            resolvedPos = looked.part_of_speech || resolvedPos
            resolvedTranslation = resolvedTranslation || looked.translation
          }
        }
      }

      let resolvedTables = res.tables || []
      let resolvedParts = res.principalParts || []
      let resolvedDrills = res.drills || []

      if (resolvedTables.length === 0 && activeLang.code === 'en') {
        const lowerPos = (resolvedPos || '').toLowerCase()
        if (lowerPos.includes('adj')) {
          resolvedParts = resolvedParts.length > 0 ? resolvedParts : [
            { label: 'Comparative', value: `more ${clean}` },
            { label: 'Superlative', value: `most ${clean}` }
          ]
          resolvedTables = [{
            title: 'Adjective Comparison Forms',
            rows: [
              [{ text: 'Degree', isHeader: true }, { text: 'Form', isHeader: true }],
              [{ text: 'Positive', isHeader: true }, { text: clean }],
              [{ text: 'Comparative', isHeader: true }, { text: resolvedParts[0]?.value || `more ${clean}` }],
              [{ text: 'Superlative', isHeader: true }, { text: resolvedParts[1]?.value || `most ${clean}` }]
            ]
          }]
        } else if (lowerPos.includes('verb')) {
          const sForm = clean.endsWith('s') || clean.endsWith('x') || clean.endsWith('ch') ? `${clean}es` : `${clean}s`
          const edForm = clean.endsWith('e') ? `${clean}d` : `${clean}ed`
          const ingForm = clean.endsWith('e') && !clean.endsWith('ee') ? `${clean.slice(0, -1)}ing` : `${clean}ing`
          resolvedParts = resolvedParts.length > 0 ? resolvedParts : [
            { label: '3rd Person Singular', value: sForm },
            { label: 'Past Tense', value: edForm },
            { label: 'Present Participle', value: ingForm }
          ]
          resolvedTables = [{
            title: 'Verb Conjugation Forms',
            rows: [
              [{ text: 'Tense / Form', isHeader: true }, { text: 'Inflection', isHeader: true }],
              [{ text: 'Base Infinitive', isHeader: true }, { text: clean }],
              [{ text: '3rd Person Present', isHeader: true }, { text: sForm }],
              [{ text: 'Simple Past', isHeader: true }, { text: edForm }],
              [{ text: 'Present Participle', isHeader: true }, { text: ingForm }]
            ]
          }]
        } else {
          const pluralVal = resolvedParts.find((p) => p.label.toLowerCase() === 'plural')?.value ||
            (clean.endsWith('s') || clean.endsWith('x') ? `${clean}es` : `${clean}s`)
          resolvedParts = resolvedParts.length > 0 ? resolvedParts : [{ label: 'Plural', value: pluralVal }]
          resolvedTables = [{
            title: 'Noun Inflection Forms',
            rows: [
              [{ text: 'Grammatical Form', isHeader: true }, { text: 'Inflection', isHeader: true }],
              [{ text: 'Singular', isHeader: true }, { text: clean }],
              [{ text: 'Plural', isHeader: true }, { text: pluralVal }],
              [{ text: 'Possessive Singular', isHeader: true }, { text: `${clean}'s` }],
              [{ text: 'Possessive Plural', isHeader: true }, { text: pluralVal.endsWith('s') ? `${pluralVal}'` : `${pluralVal}'s` }]
            ]
          }]
        }
      }

      if (resolvedDrills.length === 0 && resolvedParts.length > 0) {
        resolvedDrills = resolvedParts.slice(0, 3).map((part, idx) => {
          const pool = [part.value, clean, `${clean}s`, `${clean}es`, `more ${clean}`, `most ${clean}`, `${clean}'s`]
          const distractors = Array.from(new Set(pool.filter((x) => x.toLowerCase() !== part.value.toLowerCase()))).slice(0, 3)
          return {
            id: `drill_client_${clean}_${idx}`,
            prompt: `Identify the ${part.label} form for "${clean}"`,
            correctAnswer: part.value,
            options: [part.value, ...distractors].sort(() => Math.random() - 0.5),
            explanation: `${part.label}: ${part.value}`
          }
        })
      }

      setAnalysis({
        ...res,
        partOfSpeech: resolvedPos,
        meaning: resolvedMeaning,
        translation: resolvedTranslation,
        principalParts: resolvedParts,
        tables: resolvedTables,
        drills: resolvedDrills
      })
      setSearchParams({ word: clean }, { replace: true })
    } catch (err: any) {
      setAnalysis(null)
      setError(err?.message || 'Could not retrieve grammar & inflection tables for this word.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!window.api?.searchWords) return
    window.api
      .searchWords('')
      .then((words) => {
        setLibraryWords(words)
        const paramWord = searchParams.get('word')
        if (paramWord) {
          setQueryWord(paramWord)
          runAnalysis(paramWord)
        } else if (words.length > 0 && !analysis) {
          setQueryWord(words[0].word)
          runAnalysis(words[0].word)
        } else if (words.length === 0) {
          setAnalysis(null)
        }
      })
      .catch(() => {})
  }, [workspaceVersion])

  const handleSaveWordToLibrary = async () => {
    if (!analysis) return
    await addWord({
      word: analysis.word,
      part_of_speech: analysis.partOfSpeech,
      meaning: analysis.meaning,
      translation: analysis.translation || '',
      notes: [
        analysis.articleOrGender ? `Gender/Article: ${analysis.articleOrGender}` : '',
        ...analysis.principalParts.map((p) => `${p.label}: ${p.value}`)
      ]
        .filter(Boolean)
        .join(' · '),
      level: settings.selectedLevel && settings.selectedLevel !== 'ALL' ? settings.selectedLevel : 'B1'
    })
    setSavedNotice(true)
    window.api?.searchWords?.('').then(setLibraryWords).catch(() => {})
  }

  const alreadyInLibrary = Boolean(
    analysis && libraryWords.some((w) => w.word.toLowerCase() === analysis.word.toLowerCase())
  )

  const currentDrill = analysis?.drills?.[drillIdx]

  return (
    <div className="p-4 sm:p-7 max-w-6xl mx-auto space-y-6 animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-line">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-mono font-semibold uppercase tracking-widest px-2 py-0.5 rounded bg-bg-alt border border-line text-ink-2">
              {activeLang.badge} · {activeLang.name}
            </span>
            <span className="text-[11px] text-ink-muted">Real-time Wiktionary Inflections</span>
          </div>
          <h1 className="font-display text-3xl font-bold text-ink tracking-tight">
            Grammar &amp; Inflection Explorer
          </h1>
          <p className="text-sm text-ink-muted mt-1">
            Inspect live {activeLang.name} verb conjugations, noun cases, gender articles, and practice generated cloze drills.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            runAnalysis(queryWord)
          }}
          className="flex items-center gap-2 w-full sm:w-auto"
        >
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={queryWord}
              onChange={(e) => setQueryWord(e.target.value)}
              placeholder={`Inspect any ${activeLang.name} word...`}
              className="w-full h-9 pl-8 pr-3 rounded-lg bg-surface border border-line text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink-muted"
            />
          </div>
          {hasAiConfigured && (
            <button
              type="button"
              onClick={() => setIncludeAi((v) => !v)}
              className={`h-9 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                includeAi
                  ? 'bg-accent text-accent-contrast border-accent'
                  : 'bg-surface border-line text-ink-2 hover:text-ink'
              }`}
              title="Include optional AI grammar notes"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Note</span>
            </button>
          )}
          <button
            type="submit"
            disabled={loading || !queryWord.trim()}
            className="h-9 px-4 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 disabled:opacity-40 flex items-center gap-1.5 whitespace-nowrap"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookOpen className="w-3.5 h-3.5" />}
            <span>{loading ? 'Analyzing...' : 'Analyze'}</span>
          </button>
        </form>
      </div>

      {/* Quick Pick from User Library */}
      {libraryWords.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <span className="text-[10px] font-mono uppercase tracking-wider text-ink-muted flex-shrink-0 mr-1">
            Your {activeLang.name} Deck:
          </span>
          {libraryWords.slice(0, 14).map((w) => {
            const active = analysis?.word.toLowerCase() === w.word.toLowerCase()
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => {
                  setQueryWord(w.word)
                  runAnalysis(w.word)
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border flex-shrink-0 transition-colors ${
                  active
                    ? 'bg-accent text-accent-contrast border-accent font-semibold'
                    : 'bg-surface border-line text-ink-2 hover:text-ink hover:border-ink-muted'
                }`}
              >
                {w.word}
              </button>
            )
          })}
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-again/10 border border-again text-again text-xs font-medium">
          {error}
        </div>
      )}

      {loading && !analysis && (
        <div className="bento-card rounded-2xl p-8 space-y-5 animate-pulse">
          <div className="flex items-center justify-between">
            <div className="space-y-2">
              <div className="h-6 w-36 rounded-lg bg-bg-alt" />
              <div className="h-3.5 w-64 rounded bg-bg-alt" />
            </div>
            <div className="h-8 w-24 rounded-lg bg-bg-alt" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="h-32 rounded-xl bg-bg-alt border border-line" />
            <div className="h-32 rounded-xl bg-bg-alt border border-line" />
          </div>
          <p className="text-xs font-mono text-ink-muted flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
            <span>Fetching live Wiktionary inflections &amp; grammar tables for &ldquo;{queryWord || 'word'}&rdquo;...</span>
          </p>
        </div>
      )}

      {!loading && !analysis && !error && (
        <div className="bento-card rounded-2xl p-12 text-center space-y-3">
          <BookOpen className="w-8 h-8 text-ink-muted mx-auto" />
          <h2 className="font-display text-lg font-bold text-ink">
            Analyze any {activeLang.name} word in real time
          </h2>
          <p className="text-xs text-ink-muted max-w-md mx-auto leading-relaxed">
            Type any verb, noun, or adjective above to pull live conjugations, gender articles, case declensions, and practice interactive grammar drills.
          </p>
        </div>
      )}

      {analysis && (
        <div className="space-y-6">
          {/* Top Overview Bento Card */}
          <div className="bento-card rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-display text-3xl font-bold text-ink tracking-tight">
                    {analysis.word}
                  </h2>
                  <button
                    type="button"
                    onClick={() => speak(analysis.word)}
                    className="p-2 rounded-lg bg-bg-alt border border-line text-ink-muted hover:text-ink transition-colors"
                    title="Pronounce word"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                  <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-md bg-bg-alt border border-line text-ink-2 capitalize">
                    {analysis.partOfSpeech}
                  </span>
                  {analysis.articleOrGender && (
                    <span className="text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-md bg-accent text-accent-contrast">
                      {analysis.articleOrGender}
                    </span>
                  )}
                </div>
                <p className="text-sm text-ink-2 leading-relaxed">{analysis.meaning}</p>
                {analysis.translation && (
                  <p className="text-xs font-semibold text-ink">
                    {settings.nativeLanguage}: {analysis.translation}
                  </p>
                )}
                {analysis.headwordSummary && (
                  <p className="text-[11px] font-mono text-ink-muted pt-1">{analysis.headwordSummary}</p>
                )}
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                {!alreadyInLibrary && (
                  <button
                    type="button"
                    onClick={handleSaveWordToLibrary}
                    disabled={savedNotice}
                    className="px-3.5 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 flex items-center gap-1.5"
                  >
                    {savedNotice ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>{savedNotice ? 'Saved' : 'Save Word'}</span>
                  </button>
                )}
                {analysis.sourceUrl && (
                  <a
                    href={analysis.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-2 rounded-lg bg-bg-alt border border-line hover:border-ink-muted text-xs font-medium text-ink-2 hover:text-ink flex items-center gap-1.5"
                  >
                    <span>Wiktionary</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>

            {/* Principal Parts */}
            {analysis.principalParts.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-3 border-t border-line">
                {analysis.principalParts.map((part) => (
                  <button
                    key={part.label}
                    type="button"
                    onClick={() => speak(part.value)}
                    className="p-2.5 rounded-xl bg-bg-alt border border-line hover:border-ink-muted text-left transition-colors"
                    title="Click to hear form"
                  >
                    <p className="text-[10px] font-mono uppercase tracking-wider text-ink-muted truncate">
                      {part.label}
                    </p>
                    <p className="text-xs font-semibold text-ink mt-0.5 truncate">{part.value}</p>
                  </button>
                ))}
              </div>
            )}

            {analysis.aiExplanation && (
              <div className="p-4 rounded-xl bg-bg-alt border border-line space-y-1">
                <p className="text-[10px] font-mono uppercase tracking-widest text-ink-muted flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3" />
                  AI Grammar Note
                </p>
                <p className="text-xs text-ink-2 whitespace-pre-line leading-relaxed">
                  {analysis.aiExplanation}
                </p>
              </div>
            )}
          </div>

          {/* Mode Toggle: Inflection Tables vs Interactive Drill */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 bg-bg-alt p-1 rounded-xl border border-line">
              <button
                type="button"
                onClick={() => setActiveTab('tables')}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === 'tables' ? 'bg-accent text-accent-contrast' : 'text-ink-muted hover:text-ink'
                }`}
              >
                Inflection Tables ({analysis.tables.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('drill')}
                disabled={analysis.drills.length === 0}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-40 ${
                  activeTab === 'drill' ? 'bg-accent text-accent-contrast' : 'text-ink-muted hover:text-ink'
                }`}
              >
                Grammar Drill ({analysis.drills.length})
              </button>
            </div>
            {activeTab === 'tables' && analysis.tables.length > 0 && (
              <span className="text-[11px] text-ink-muted">Click any cell form to hear pronunciation</span>
            )}
          </div>

          {/* Inflection Tables */}
          {activeTab === 'tables' ? (
            analysis.tables.length === 0 ? (
              <div className="bento-card rounded-2xl p-10 text-center text-xs text-ink-muted">
                No structured Wiktionary inflection table was found for &ldquo;{analysis.word}&rdquo; in {analysis.languageName}. Try checking base infinitive or singular forms (e.g., verb infinitive or noun singular).
              </div>
            ) : (
              <div className="space-y-5">
                {analysis.tables.map((table, tIdx) => (
                  <div key={`${table.title}_${tIdx}`} className="bento-card rounded-2xl overflow-hidden">
                    <div className="px-5 py-3 border-b border-line bg-bg-alt flex items-center justify-between">
                      <h3 className="font-display text-sm font-bold text-ink">{table.title}</h3>
                      <span className="text-[10px] font-mono text-ink-muted">{table.rows.length} rows</span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <tbody>
                          {table.rows.map((row, rIdx) => (
                            <tr key={rIdx} className="border-b border-line last:border-b-0 hover:bg-bg-alt">
                              {row.map((cell, cIdx) =>
                                cell.isHeader ? (
                                  <th
                                    key={cIdx}
                                    className="px-3.5 py-2.5 font-mono text-[10px] uppercase tracking-wider text-ink-muted bg-bg-alt border-r border-line last:border-r-0 whitespace-nowrap"
                                  >
                                    {cell.text}
                                  </th>
                                ) : (
                                  <td
                                    key={cIdx}
                                    onClick={() => cell.text && cell.text !== '—' && speak(cell.text)}
                                    className="px-3.5 py-2.5 text-ink font-medium border-r border-line last:border-r-0 cursor-pointer hover:bg-raised transition-colors"
                                    title={cell.text && cell.text !== '—' ? `Listen: ${cell.text}` : undefined}
                                  >
                                    {cell.text || '—'}
                                  </td>
                                )
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (
            /* Live Grammar Cloze Drill */
            <div className="bento-card rounded-2xl p-6 max-w-2xl mx-auto space-y-5">
              {drillFinished ? (
                <div className="text-center space-y-4 py-6">
                  <CheckCircle2 className="w-9 h-9 text-ink mx-auto" />
                  <h3 className="font-display text-2xl font-bold text-ink">
                    Drill Complete · {drillScore}/{analysis.drills.length}
                  </h3>
                  <p className="text-xs text-ink-muted">
                    Tested dynamically against live Wiktionary inflections for &ldquo;{analysis.word}&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDrillIdx(0)
                      setSelectedOpt(null)
                      setDrillScore(0)
                      setDrillFinished(false)
                    }}
                    className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Retry Drill</span>
                  </button>
                </div>
              ) : currentDrill ? (
                <>
                  <div className="flex items-center justify-between text-xs font-mono text-ink-muted">
                    <span>
                      QUESTION {drillIdx + 1} OF {analysis.drills.length}
                    </span>
                    <span>SCORE: {drillScore}</span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-ink">{currentDrill.prompt}</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {currentDrill.options.map((opt) => {
                      const answered = selectedOpt !== null
                      const isCorrect = opt === currentDrill.correctAnswer
                      const isPicked = opt === selectedOpt
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={answered}
                          onClick={() => {
                            setSelectedOpt(opt)
                            if (opt === currentDrill.correctAnswer) {
                              setDrillScore((s) => s + 1)
                            }
                            speak(opt)
                          }}
                          className={`p-3.5 rounded-xl border text-left text-xs font-semibold flex items-center justify-between transition-colors ${
                            !answered
                              ? 'bg-bg-alt border-line text-ink hover:border-ink-muted'
                              : isCorrect
                                ? 'bg-accent text-accent-contrast border-ink'
                                : isPicked
                                  ? 'bg-again/15 border-again text-again'
                                  : 'bg-bg-alt border-line text-ink-muted opacity-50'
                          }`}
                        >
                          <span>{opt}</span>
                          {answered && isCorrect && <CheckCircle2 className="w-4 h-4 flex-shrink-0" />}
                          {answered && isPicked && !isCorrect && <XCircle className="w-4 h-4 flex-shrink-0" />}
                        </button>
                      )
                    })}
                  </div>
                  {selectedOpt !== null && (
                    <div className="p-3.5 rounded-xl bg-bg-alt border border-line flex items-center justify-between gap-3">
                      <p className="text-xs text-ink-2">{currentDrill.explanation}</p>
                      <button
                        type="button"
                        onClick={() => {
                          if (drillIdx + 1 < analysis.drills.length) {
                            setDrillIdx((i) => i + 1)
                            setSelectedOpt(null)
                          } else {
                            setDrillFinished(true)
                          }
                        }}
                        className="px-4 py-1.5 rounded-lg bg-accent text-accent-contrast text-xs font-semibold whitespace-nowrap"
                      >
                        {drillIdx + 1 < analysis.drills.length ? 'Next' : 'Finish'}
                      </button>
                    </div>
                  )}
                </>
              ) : null}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
