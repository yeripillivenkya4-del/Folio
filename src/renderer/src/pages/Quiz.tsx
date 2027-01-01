import React, { useState, useEffect, lazy, Suspense } from 'react'
import { 
  BrainCircuit, 
  Volume2, 
  CheckCircle2, 
  XCircle, 
  ArrowRight, 
  HelpCircle,
  Keyboard,
  Headphones,
  Shuffle,
  Timer,
  GitFork,
  Star,
  BookOpen,
  Layers,
  PenTool
} from 'lucide-react'
import { QuizQuestion, ChapterSummary, PackSummary } from '../../../shared/types'
import { CEFR_LEVELS } from '../../../shared/constants'
import { useSpeech } from '../hooks/useSpeech'
import { useStatsStore } from '../store/useStatsStore'
import { useWordStore } from '../store/useWordStore'
import { useSettingsStore } from '../store/useSettingsStore'
import { useHotkeys } from '../hooks/useHotkeys'
import { celebrateCompletion } from '../utils/celebrate'

const SpeedMatchGame = lazy(() =>
  import('../components/SpeedMatchGame').then((m) => ({ default: m.SpeedMatchGame }))
)
const CollocationLab = lazy(() =>
  import('../components/CollocationLab').then((m) => ({ default: m.CollocationLab }))
)
const WordConstellationModal = lazy(() =>
  import('../components/WordConstellationModal').then((m) => ({ default: m.WordConstellationModal }))
)
const MorphemeBuilderGame = lazy(() =>
  import('../components/MorphemeBuilderGame').then((m) => ({ default: m.MorphemeBuilderGame }))
)
const ContextWriter = lazy(() =>
  import('../components/ContextWriter').then((m) => ({ default: m.ContextWriter }))
)

export const Quiz: React.FC = () => {
  const { speak, isSpeaking } = useSpeech()
  const loadStats = useStatsStore((s) => s.loadStats)
  const submitReview = useWordStore((s) => s.submitReview)
  const toggleFavorite = useWordStore((s) => s.toggleFavorite)
  const settings = useSettingsStore((s) => s.settings)
  const workspaceVersion = useSettingsStore((s) => s.workspaceVersion)

  const [activeTab, setActiveTab] = useState<'standard' | 'speed' | 'collocations' | 'morphemes' | 'contextWriter'>('standard')
  const [selectedMode, setSelectedMode] = useState<
    'mixed' | 'mcq' | 'context' | 'synonym' | 'typing' | 'listening'
  >('mixed')
  const [questionCount, setQuestionCount] = useState<number>(5)
  const [levelFilter, setLevelFilter] = useState<string>(settings.selectedLevel || 'ALL')
  const [chapterFilter, setChapterFilter] = useState<string>('ALL')
  const [packFilter, setPackFilter] = useState<string>('ALL')
  const [sourceFocus, setSourceFocus] = useState<'active' | 'chapters' | 'leeches' | 'starred' | 'mastered' | 'all'>('active')
  const [secondsPerQuestion, setSecondsPerQuestion] = useState<number>(0) // 0 = untimed

  const [chaptersList, setChaptersList] = useState<ChapterSummary[]>([])
  const [packsList, setPacksList] = useState<PackSummary[]>([])
  const [questions, setQuestions] = useState<QuizQuestion[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [typedAnswer, setTypedAnswer] = useState('')
  const [selectedOptionId, setSelectedOptionId] = useState<number | null>(null)
  const [isAnswerChecked, setIsAnswerChecked] = useState(false)
  const [isCorrect, setIsCorrect] = useState(false)
  const [score, setScore] = useState(0)
  const [combo, setCombo] = useState(0)
  const [bestCombo, setBestCombo] = useState(0)
  const [missedQuestions, setMissedQuestions] = useState<QuizQuestion[]>([])
  const [timeLeft, setTimeLeft] = useState<number>(0)
  const [graphWord, setGraphWord] = useState<string | null>(null)
  const [quizFinished, setQuizFinished] = useState(false)
  const [emptyNotice, setEmptyNotice] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [libraryWords, setLibraryWords] = useState<any[]>([])

  useEffect(() => {
    setQuestions([])
    setQuizFinished(false)
    setEmptyNotice(null)
    setChapterFilter('ALL')
    setPackFilter('ALL')
    if (window.api?.getChapters) {
      window.api.getChapters().then(setChaptersList).catch(() => {})
    }
    if (window.api?.getPacksSummary) {
      window.api.getPacksSummary().then(setPacksList).catch(() => {})
    }
    if (window.api?.searchWords) {
      window.api.searchWords('').then(setLibraryWords).catch(() => {})
    }
  }, [workspaceVersion])

  const sourceCounts = React.useMemo(() => {
    const active = libraryWords.filter((w) => w.status !== 'new' || w.chapter).length
    const chapters = libraryWords.filter((w) => Boolean(w.chapter)).length
    const leeches = libraryWords.filter((w) => (w.lapses || 0) >= 2 || (w.ease_factor || 2.5) < 2.2).length
    const starred = libraryWords.filter((w) => Boolean(w.is_favorite)).length
    const mastered = libraryWords.filter((w) => w.status === 'mastered').length
    return {
      active,
      chapters,
      leeches,
      starred,
      mastered,
      all: libraryWords.length
    }
  }, [libraryWords])

  const startNewQuiz = async () => {
    try {
      setLoading(true)
      setEmptyNotice(null)
      setQuizFinished(false)
      setCurrentIndex(0)
      setScore(0)
      setCombo(0)
      setBestCombo(0)
      setMissedQuestions([])
      setIsAnswerChecked(false)
      setSelectedOptionId(null)
      setTypedAnswer('')

      if (window.api) {
        const generated = await window.api.generateQuiz({
          mode: selectedMode,
          count: Math.max(1, Math.min(50, questionCount)),
          level: levelFilter !== 'ALL' ? levelFilter : undefined,
          chapter: chapterFilter !== 'ALL' ? chapterFilter : undefined,
          pack: packFilter !== 'ALL' ? packFilter : undefined,
          source: sourceFocus
        })
        if (generated.length === 0) {
          setEmptyNotice('No vocabulary words matched this filter yet. Add words or broaden your Level / Pack / Chapter filters.')
        }
        setQuestions(generated)
        if (secondsPerQuestion > 0) {
          setTimeLeft(secondsPerQuestion)
        }
      }
    } catch (err) {
      console.error('Quiz start failed:', err)
    } finally {
      setLoading(false)
    }
  }

  const currentQ = questions[currentIndex]

  // Play audio automatically for listening questions and reset countdown timer
  useEffect(() => {
    if (currentQ?.type === 'listening' && currentQ.correctWord) {
      speak(currentQ.correctWord)
    }
    setIsAnswerChecked(false)
    setSelectedOptionId(null)
    setTypedAnswer('')
    if (secondsPerQuestion > 0 && currentQ) {
      setTimeLeft(secondsPerQuestion)
    }
  }, [currentIndex, currentQ?.id])

  // Optional per-question countdown timer
  useEffect(() => {
    if (secondsPerQuestion <= 0 || !currentQ || isAnswerChecked || quizFinished || activeTab !== 'standard') {
      return
    }
    const timer = setInterval(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1))
    }, 1000)
    return () => clearInterval(timer)
  }, [secondsPerQuestion, currentQ?.id, isAnswerChecked, quizFinished, activeTab])

  useEffect(() => {
    if (
      secondsPerQuestion <= 0 ||
      timeLeft !== 0 ||
      !currentQ ||
      isAnswerChecked ||
      quizFinished ||
      activeTab !== 'standard'
    ) {
      return
    }
    setIsCorrect(false)
    setIsAnswerChecked(true)
    setMissedQuestions((m) => (m.some((q) => q.id === currentQ.id) ? m : [...m, currentQ]))
    submitReview(currentQ.wordId, 1, 'quiz')
  }, [timeLeft, secondsPerQuestion, currentQ, isAnswerChecked, quizFinished, activeTab, submitReview])

  const handleSelectOption = (optionId: number) => {
    if (isAnswerChecked || !currentQ) return
    setSelectedOptionId(optionId)
    const correct = optionId === currentQ?.correctAnswerId
    setIsCorrect(correct)
    setIsAnswerChecked(true)
    if (correct) {
      setScore((prev) => prev + 1)
      setCombo((c) => {
        const next = c + 1
        setBestCombo((b) => Math.max(b, next))
        return next
      })
      submitReview(currentQ.wordId, 5, 'quiz')
    } else {
      setCombo(0)
      setMissedQuestions((m) => (m.some((q) => q.id === currentQ.id) ? m : [...m, currentQ]))
      submitReview(currentQ.wordId, 1, 'quiz')
    }
  }

  const handleCheckTypedAnswer = (e: React.FormEvent) => {
    e.preventDefault()
    if (isAnswerChecked || !typedAnswer.trim() || !currentQ) return

    const userClean = typedAnswer.trim().toLowerCase()
    const targetClean = currentQ.correctWord.trim().toLowerCase()
    const correct = userClean === targetClean

    setIsCorrect(correct)
    setIsAnswerChecked(true)
    if (correct) {
      setScore((prev) => prev + 1)
      setCombo((c) => {
        const next = c + 1
        setBestCombo((b) => Math.max(b, next))
        return next
      })
      submitReview(currentQ.wordId, 5, 'quiz')
    } else {
      setCombo(0)
      setMissedQuestions((m) => (m.some((q) => q.id === currentQ.id) ? m : [...m, currentQ]))
      submitReview(currentQ.wordId, 1, 'quiz')
    }
  }

  const handleNextQuestion = () => {
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex(prev => prev + 1)
    } else {
      setQuizFinished(true)
      if (score >= Math.ceil(questions.length * 0.6)) {
        celebrateCompletion()
      }
      loadStats()
    }
  }

  // Keyboard shortcuts for options [1, 2, 3, 4]
  useHotkeys({
    '1': () => { if (!isAnswerChecked && currentQ?.options?.[0]) handleSelectOption(currentQ.options[0].id) },
    '2': () => { if (!isAnswerChecked && currentQ?.options?.[1]) handleSelectOption(currentQ.options[1].id) },
    '3': () => { if (!isAnswerChecked && currentQ?.options?.[2]) handleSelectOption(currentQ.options[2].id) },
    '4': () => { if (!isAnswerChecked && currentQ?.options?.[3]) handleSelectOption(currentQ.options[3].id) },
    space: () => { if (isAnswerChecked) handleNextQuestion() }
  }, !quizFinished && questions.length > 0)

  return (
    <div className="px-4 py-3.5 sm:px-6 sm:py-5 max-w-5xl mx-auto space-y-4 sm:space-y-5 animate-in fade-in duration-150">
      {/* Top Banner */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-2.5 pb-2.5 md:pb-3.5 md:border-b border-line">
        <div className="hidden md:block">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink tracking-tight">
            Quiz Arena
          </h1>
          <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
            Evaluate retention with multi-mode quizzes and speed matching
          </p>
        </div>

        {/* Tab Switcher (Horizontal scrollable rail on mobile) */}
        <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1 bg-bg-alt border border-line p-1 rounded-xl md:rounded-lg w-full xl:w-auto">
          <button
            onClick={() => setActiveTab('standard')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
              activeTab === 'standard'
                ? 'bg-accent text-accent-contrast font-semibold'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Quizzes
          </button>
          <button
            onClick={() => setActiveTab('speed')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1 ${
              activeTab === 'speed'
                ? 'bg-accent text-accent-contrast font-semibold'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <span>Speed Match</span>
          </button>
          <button
            onClick={() => setActiveTab('collocations')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1 ${
              activeTab === 'collocations'
                ? 'bg-accent text-accent-contrast font-semibold'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <span>Collocations</span>
          </button>
          <button
            onClick={() => setActiveTab('morphemes')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 ${
              activeTab === 'morphemes'
                ? 'bg-accent text-accent-contrast font-semibold'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <GitFork className="w-3.5 h-3.5" />
            <span>Morphemes</span>
          </button>
          <button
            onClick={() => setActiveTab('contextWriter')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 ${
              activeTab === 'contextWriter'
                ? 'bg-accent text-accent-contrast font-semibold'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" />
            <span>Context Writer</span>
          </button>
        </div>
      </div>

      {activeTab === 'speed' ? (
        <Suspense fallback={null}>
          <SpeedMatchGame onBack={() => setActiveTab('standard')} />
        </Suspense>
      ) : activeTab === 'collocations' ? (
        <Suspense fallback={null}>
          <CollocationLab />
        </Suspense>
      ) : activeTab === 'morphemes' ? (
        <Suspense fallback={null}>
          <MorphemeBuilderGame
            chapterFilter={chapterFilter !== 'ALL' ? chapterFilter : undefined}
            onClose={() => setActiveTab('standard')}
          />
        </Suspense>
      ) : activeTab === 'contextWriter' ? (
        <Suspense fallback={null}>
          <ContextWriter />
        </Suspense>
      ) : (
        <>
          {/* Active Quiz Score Counter */}
          {questions.length > 0 && !quizFinished && (
            <div className="flex items-center justify-end gap-2">
              {combo > 1 && (
                <span className="text-xs font-mono font-semibold text-accent-contrast bg-accent px-2.5 py-1 rounded-md">
                  STREAK ×{combo}
                </span>
              )}
              <span className="text-xs font-mono font-semibold text-ink bg-bg-alt border border-line px-3 py-1 rounded-md">
                SCORE: {score} / {questions.length}
              </span>
            </div>
          )}

      {/* Setup Panel */}
      {questions.length === 0 || quizFinished ? (
        <div className="rounded-2xl bento-card p-8 space-y-6">
          {quizFinished && (
            <div className="space-y-4">
              <div className="p-6 bg-bg-alt border border-line rounded-xl text-center space-y-2">
                <h2 className="font-display text-2xl font-bold text-ink">Quiz Finished</h2>
                <p className="text-sm text-ink-2">
                  Score: <span className="font-bold text-ink font-mono">{score}</span> / <span className="font-mono text-ink">{questions.length}</span> ({Math.round((score / Math.max(1, questions.length)) * 100)}% accuracy{bestCombo > 1 ? ` · Best Streak ×${bestCombo}` : ''})
                </p>
                <p className="text-xs text-ink-muted">Your quiz results and progress have been saved.</p>
              </div>

              {missedQuestions.length > 0 && (
                <div className="p-5 bg-bg-alt/60 border border-line rounded-xl space-y-3">
                  <h3 className="text-[11px] font-mono font-semibold uppercase tracking-widest text-ink-muted">
                    Missed Words Breakdown ({missedQuestions.length})
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {missedQuestions.map((mq) => (
                      <div key={mq.id} className="p-3 rounded-lg bg-surface border border-line flex items-start justify-between gap-2">
                        <div>
                          <p className="font-display text-sm font-bold text-ink capitalize">{mq.correctWord}</p>
                          <p className="text-xs text-ink-muted mt-0.5 leading-snug">{mq.meaning}</p>
                        </div>
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => speak(mq.correctWord)}
                            className="p-1.5 rounded bg-bg-alt border border-line text-ink-muted hover:text-ink"
                            title="Pronounce"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleFavorite(mq.wordId)}
                            className="p-1.5 rounded bg-bg-alt border border-line text-ink-muted hover:text-ink"
                            title="Star for extra practice"
                          >
                            <Star className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setGraphWord(mq.correctWord)}
                            className="p-1.5 rounded bg-bg-alt border border-line text-ink-muted hover:text-ink"
                            title="Explore Constellation"
                          >
                            <GitFork className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="space-y-5">
            <h3 className="text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
              Select Mode
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {[
                { id: 'mixed', label: 'Mixed', icon: Shuffle, desc: 'All formats' },
                { id: 'mcq', label: 'Multiple Choice', icon: HelpCircle, desc: 'Pick meaning' },
                { id: 'context', label: 'Context Cloze', icon: BookOpen, desc: 'Complete sentence' },
                { id: 'synonym', label: 'Reverse / Forms', icon: Layers, desc: 'Match term' },
                { id: 'typing', label: 'Typing / Cloze', icon: Keyboard, desc: 'Type word' },
                { id: 'listening', label: 'Listening', icon: Headphones, desc: 'Hear & spell' }
              ].map((m) => {
                const Icon = m.icon
                const isSelected = selectedMode === m.id
                return (
                  <button
                    key={m.id}
                    onClick={() => setSelectedMode(m.id as any)}
                    className={`p-4 rounded-xl border text-left transition-colors ${
                      isSelected
                        ? 'bg-accent text-accent-contrast border-ink'
                        : 'bg-bg-alt border-line text-ink-muted hover:text-ink hover:border-ink/30'
                    }`}
                  >
                    <Icon className={`w-4 h-4 mb-2.5 ${isSelected ? 'text-accent-contrast' : 'text-ink-muted'}`} />
                    <p className={`font-display text-sm font-bold ${isSelected ? 'text-accent-contrast' : 'text-ink'}`}>{m.label}</p>
                    <p className={`text-[11px] mt-0.5 ${isSelected ? 'text-accent-contrast/70' : 'text-ink-muted'}`}>{m.desc}</p>
                  </button>
                )
              })}
            </div>

            <div className={`grid grid-cols-1 ${chaptersList.length > 0 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-4`}>
              <div>
                <label className="block text-[11px] font-semibold text-ink-muted uppercase tracking-widest mb-2.5">
                  Question Count (1–50)
                </label>
                <div className="flex items-center gap-1.5">
                  {[5, 10, 15, 20].map((num) => (
                    <button
                      key={num}
                      onClick={() => setQuestionCount(num)}
                      className={`px-2.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                        questionCount === num
                          ? 'bg-accent border-accent text-accent-contrast font-semibold'
                          : 'bg-bg-alt border-line text-ink-muted hover:text-ink hover:border-ink/30'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={questionCount}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10)
                      if (!isNaN(val)) setQuestionCount(Math.max(1, Math.min(50, val)))
                    }}
                    className="w-12 bg-bg-alt border border-line rounded-lg px-2 py-2 text-xs font-mono text-center text-ink focus:outline-none focus:border-ink/40"
                    title="Custom question count"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-ink-muted uppercase tracking-widest mb-2.5">
                  CEFR Level Filter
                </label>
                <select
                  value={levelFilter}
                  onChange={(e) => setLevelFilter(e.target.value)}
                  className="w-full bg-bg-alt border border-line text-ink text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-ink/40 cursor-pointer"
                >
                  {CEFR_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl === 'ALL' ? 'All Levels (Mixed)' : `Level ${lvl}`}
                    </option>
                  ))}
                </select>
              </div>

              {chaptersList.length > 0 && (
                <div>
                  <label className="block text-[11px] font-semibold text-ink-muted uppercase tracking-widest mb-2.5">
                    Book Chapter Filter
                  </label>
                  <select
                    value={chapterFilter}
                    onChange={(e) => setChapterFilter(e.target.value)}
                    className="w-full bg-bg-alt border border-line text-ink text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-ink/40 cursor-pointer"
                  >
                    <option value="ALL">All Chapters</option>
                    {chaptersList.map((ch) => (
                      <option key={ch.id} value={ch.name}>{ch.name}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              <div>
                <label className="block text-[11px] font-semibold text-ink-muted uppercase tracking-widest mb-2.5">
                  Word Source Focus
                </label>
                <select
                  value={sourceFocus}
                  onChange={(e) => setSourceFocus(e.target.value as any)}
                  className="w-full bg-bg-alt border border-line text-ink text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-ink/40 cursor-pointer"
                >
                  <option value="active">Active &amp; Book Chapters ({sourceCounts.active})</option>
                  <option value="chapters">Book Chapters &amp; Custom Only ({sourceCounts.chapters})</option>
                  <option value="leeches">Hard &amp; Struggling Words ({sourceCounts.leeches})</option>
                  <option value="starred">Starred Favorites ({sourceCounts.starred})</option>
                  <option value="mastered">Mastered Check ({sourceCounts.mastered})</option>
                  <option value="all">Entire Library Random ({sourceCounts.all})</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-ink-muted uppercase tracking-widest mb-2.5">
                  Word Pack Filter
                </label>
                <select
                  value={packFilter}
                  onChange={(e) => setPackFilter(e.target.value)}
                  className="w-full bg-bg-alt border border-line text-ink text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-ink/40 cursor-pointer"
                >
                  <option value="ALL">All Packs</option>
                  {packsList.map((p) => (
                    <option key={p.pack} value={p.pack}>{p.label} ({p.totalWords})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-ink-muted uppercase tracking-widest mb-2.5">
                  Timer Per Question (sec)
                </label>
                <div className="flex items-center gap-1.5">
                  {[0, 15, 30].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setSecondsPerQuestion(sec)}
                      className={`px-3 py-2 rounded-lg text-xs font-mono border transition-colors ${
                        secondsPerQuestion === sec
                          ? 'bg-accent border-accent text-accent-contrast font-semibold'
                          : 'bg-bg-alt border-line text-ink-muted hover:text-ink'
                      }`}
                    >
                      {sec === 0 ? 'Off' : `${sec}s`}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={0}
                    max={180}
                    value={secondsPerQuestion}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10)
                      if (!isNaN(v)) setSecondsPerQuestion(Math.max(0, Math.min(180, v)))
                    }}
                    className="w-16 bg-bg-alt border border-line rounded-lg px-2 py-2 text-xs font-mono text-center text-ink focus:outline-none"
                    title="0 = untimed"
                  />
                </div>
              </div>
            </div>

            {emptyNotice && (
              <div className="p-3.5 rounded-xl bg-bg-alt border border-line text-xs text-ink-2">
                {emptyNotice}
              </div>
            )}

            <button
              onClick={startNewQuiz}
              disabled={loading}
              className="w-full py-3 rounded-lg bg-accent text-accent-contrast font-semibold text-sm hover:opacity-85 flex items-center justify-center gap-2 transition-opacity"
            >
              <BrainCircuit className="w-4 h-4" />
              <span>{loading ? 'Preparing questions...' : 'Start Quiz'}</span>
            </button>
          </div>
        </div>
      ) : currentQ ? (
        /* Active Question Card */
        <div className="rounded-2xl bento-card p-8 space-y-6">
          {/* Progress */}
          <div className="space-y-2">
            <div className="flex justify-between items-center text-xs text-ink-muted font-mono">
              <span className="uppercase font-semibold text-ink">{currentQ.type} Mode</span>
              <div className="flex items-center gap-3">
                {secondsPerQuestion > 0 && (
                  <span className={`inline-flex items-center gap-1 font-semibold ${timeLeft <= 5 ? 'text-again' : 'text-ink'}`}>
                    <Timer className="w-3.5 h-3.5" />
                    <span>{timeLeft}s</span>
                  </span>
                )}
                <span>Question {currentIndex + 1} / {questions.length}</span>
              </div>
            </div>
            <div className="w-full bg-bg-alt h-1.5 rounded-full overflow-hidden border border-line/50">
              <div
                className="bg-ink h-full rounded-full transition-all duration-300"
                style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
              />
            </div>
          </div>

          {/* Question Prompt */}
          <div className="space-y-3">
            <h2 className="font-display text-2xl font-bold text-ink tracking-tight">
              {currentQ.questionPrompt}
            </h2>

            {currentQ.type === 'listening' && (
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => speak(currentQ.correctWord)}
                  className={`px-4 py-2 rounded-lg bg-bg-alt hover:bg-raised text-ink font-medium text-xs flex items-center gap-2 border transition-colors ${
                    isSpeaking ? 'border-ink' : 'border-line'
                  }`}
                >
                  <Volume2 className="w-4 h-4" />
                  <span>{isSpeaking ? 'Playing...' : 'Play Pronunciation'}</span>
                </button>
                {currentQ.meaning && (
                  <span className="text-xs text-ink-muted italic">
                    Hint: {currentQ.meaning}
                  </span>
                )}
              </div>
            )}

            {currentQ.example && currentQ.type === 'typing' && (
              <p className="text-sm italic text-ink-2 bg-bg-alt p-3.5 rounded-lg border border-line">
                “{currentQ.example}”
              </p>
            )}
          </div>

          {/* Question Mode Form */}
          {(currentQ.type === 'mcq' || currentQ.type === 'context' || currentQ.type === 'synonym') && currentQ.options ? (
            /* MCQ Options List */
            <div className="space-y-2.5">
              {currentQ.options.map((opt, optIndex) => {
                let btnStyle = 'bg-bg-alt border-line text-ink hover:border-ink/40'
                if (isAnswerChecked) {
                  if (opt.id === currentQ.correctAnswerId) {
                    btnStyle = 'bg-accent border-accent text-accent-contrast'
                  } else if (opt.id === selectedOptionId) {
                    btnStyle = 'bg-again/15 border-again text-again'
                  } else {
                    btnStyle = 'bg-bg-alt border-line text-ink-muted opacity-45'
                  }
                }

                const keyLabel = ['1', '2', '3', '4'][optIndex]

                return (
                  <button
                    key={opt.id}
                    disabled={isAnswerChecked}
                    onClick={() => handleSelectOption(opt.id)}
                    className={`w-full p-4 rounded-xl border text-left text-sm font-medium transition-all flex items-center justify-between ${btnStyle}`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-md bg-surface border border-line text-ink-muted font-mono text-[11px] flex items-center justify-center font-bold flex-shrink-0">
                        {keyLabel}
                      </span>
                      <span>{opt.text}</span>
                    </div>
                    {isAnswerChecked && opt.id === currentQ.correctAnswerId && (
                      <CheckCircle2 className="w-4 h-4 flex-shrink-0 ml-2" />
                    )}
                    {isAnswerChecked && opt.id === selectedOptionId && opt.id !== currentQ.correctAnswerId && (
                      <XCircle className="w-4 h-4 text-again flex-shrink-0 ml-2" />
                    )}
                  </button>
                )
              })}
            </div>
          ) : (
            /* Typing / Listening Input */
            <form onSubmit={handleCheckTypedAnswer} className="space-y-3">
              <input
                type="text"
                autoFocus
                disabled={isAnswerChecked}
                value={typedAnswer}
                onChange={(e) => setTypedAnswer(e.target.value)}
                placeholder="Type the English word here..."
                className="w-full bg-bg-alt border border-line rounded-lg px-4 py-3 text-sm text-ink focus:outline-none focus:border-ink/40 font-medium transition-colors"
              />
              {!isAnswerChecked && (
                <button
                  type="submit"
                  disabled={!typedAnswer.trim()}
                  className="px-5 py-2.5 rounded-lg bg-accent text-accent-contrast font-semibold text-sm hover:opacity-85 disabled:opacity-40 transition-opacity"
                >
                  Check Answer
                </button>
              )}
            </form>
          )}

          {/* Feedback banner (sticky above bottom dock on mobile) */}
          {isAnswerChecked && (
            <div className={`sticky bottom-2 md:static z-20 p-3.5 sm:p-4 rounded-2xl md:rounded-xl border shadow-lg md:shadow-none flex items-center justify-between gap-3 ${
              isCorrect
                ? 'bg-surface md:bg-bg-alt border-accent/50 md:border-ink/40 text-ink'
                : 'bg-surface md:bg-again/10 border-again/50 text-again'
            }`}>
              <div className="flex items-center gap-2.5">
                {isCorrect ? <CheckCircle2 className="w-4 h-4 text-ink" /> : <XCircle className="w-4 h-4 text-again" />}
                <div>
                  <p className="text-sm font-semibold">{isCorrect ? 'Correct!' : 'Incorrect'}</p>
                  {!isCorrect && (
                    <p className="text-xs text-ink-2 mt-0.5">
                      Correct word: <strong className="text-ink capitalize">{currentQ.correctWord}</strong>
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={handleNextQuestion}
                className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold flex items-center gap-1.5 hover:opacity-85 transition-opacity"
              >
                <span>Continue</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      ) : null}
      </>
      )}

      {graphWord && (
        <Suspense fallback={null}>
          <WordConstellationModal
            initialWord={graphWord}
            onClose={() => setGraphWord(null)}
          />
        </Suspense>
      )}
    </div>
  )
}
