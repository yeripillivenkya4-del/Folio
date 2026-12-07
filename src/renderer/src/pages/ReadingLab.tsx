import React, { useState, useEffect, useMemo, useRef } from 'react'
import {
  BookOpenText,
  Sparkles,
  Volume2,
  CheckCircle2,
  BookmarkPlus,
  Compass,
  Layers,
  Clock,
  Gauge,
  BarChart2,
  FileText,
  RotateCcw,
  Plus,
  ExternalLink,
  ChevronRight,
  Filter,
  Search,
  Shuffle,
  Loader2,
  X
} from 'lucide-react'
import { useWordStore } from '../store/useWordStore'
import { useSpeech } from '../hooks/useSpeech'
import { ReaderAnalysisResult, ExtractedReadingWord, Word } from '../../../shared/types'
import { SemanticOrbitModal } from '../components/SemanticOrbitModal'

const LIVE_TOPICS = ['Etymology', 'Memory', 'Linguistics', 'Philosophy', 'Literature']

function parseSubtitleOrText(raw: string, filename: string): string {
  const lower = filename.toLowerCase()
  if (!lower.endsWith('.srt') && !lower.endsWith('.vtt')) {
    return raw.trim()
  }
  const lines = raw
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.replace(/<[^>]+>/g, '').trim())
    .filter((l) => {
      if (!l) return false
      if (/^WEBVTT/i.test(l) || /^NOTE\b/i.test(l) || /^Kind:/i.test(l) || /^Language:/i.test(l)) return false
      if (/^\d+$/.test(l)) return false
      if (/^\d{1,2}:\d{2}:\d{2}[.,]\d{3}\s*-->/.test(l) || /^\d{1,2}:\d{2}[.,]\d{3}\s*-->/.test(l)) return false
      return true
    })

  // Group into readable 4-line paragraphs
  const paragraphs: string[] = []
  for (let i = 0; i < lines.length; i += 4) {
    paragraphs.push(lines.slice(i, i + 4).join(' '))
  }
  return paragraphs.join('\n\n')
}

function extractSentenceContext(passage: string, targetWord: string): string {
  if (!passage || !targetWord) return ''
  const escaped = targetWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`\\b${escaped}\\b`, 'i')
  const sentences = passage.split(/(?<=[.!?])\s+|\n+/)
  const found = sentences.find((s) => re.test(s))
  return found ? found.replace(/\s+/g, ' ').trim().slice(0, 280) : ''
}

export const ReadingLab: React.FC = () => {
  const { words, addWord, searchLibrary } = useWordStore()
  const safeWords = useMemo(() => (Array.isArray(words) ? words : []), [words])
  const { speak, isSpeaking } = useSpeech()

  const [rawText, setRawText] = useState('')
  const [selectedPreset, setSelectedPreset] = useState<string>('live_Etymology')
  const [topicsList, setTopicsList] = useState<string[]>(LIVE_TOPICS)
  const [customTopic, setCustomTopic] = useState('')
  const [activeTitle, setActiveTitle] = useState('Etymology')
  const [loadingLive, setLoadingLive] = useState(false)
  const [pasteModalOpen, setPasteModalOpen] = useState(false)
  const [pasteDraft, setPasteDraft] = useState('')
  const [saveModalOpen, setSaveModalOpen] = useState(false)
  const [saveTitleDraft, setSaveTitleDraft] = useState('')
  const [savedToast, setSavedToast] = useState<string | null>(null)
  const [savedStories, setSavedStories] = useState<any[]>([])
  const [analysis, setAnalysis] = useState<ReaderAnalysisResult | null>(null)
  const [selectedWord, setSelectedWord] = useState<string | null>(null)
  const [lookupData, setLookupData] = useState<any | null>(null)
  const [lookupLoading, setLookupLoading] = useState(false)
  const [selectedChapter, setSelectedChapter] = useState('')
  const [chaptersList, setChaptersList] = useState<string[]>([])
  const [saveSuccess, setSaveSuccess] = useState(false)
  const [orbitWord, setOrbitWord] = useState<string | null>(null)
  const [viewDrawer, setViewDrawer] = useState<'inspector' | 'extracted'>('inspector')

  const loadLiveArticle = async (topic: string) => {
    const cleanTopic = topic.trim()
    if (!cleanTopic || !window.api?.fetchOnlineArticle) return
    setLoadingLive(true)
    setSelectedWord(null)
    try {
      const article = await window.api.fetchOnlineArticle(cleanTopic)
      const text = Array.isArray(article?.paragraphs)
        ? article.paragraphs.join('\n\n')
        : String((article as any)?.content || '')
      if (text.trim()) {
        const resolvedTitle = article?.title || cleanTopic
        setRawText(text.trim())
        setActiveTitle(resolvedTitle)
        setTopicsList((prev) =>
          prev.some((t) => t.toLowerCase() === cleanTopic.toLowerCase()) ? prev : [cleanTopic, ...prev]
        )
        setSelectedPreset(`live_${cleanTopic}`)
      }
    } catch {
      // Ignore network failure
    } finally {
      setLoadingLive(false)
    }
  }

  const loadRandomLiveArticle = async () => {
    setLoadingLive(true)
    setSelectedWord(null)
    try {
      const r = await fetch('https://en.wikipedia.org/api/rest_v1/page/random/summary')
      if (r.ok) {
        const d = await r.json()
        if (d?.title) {
          await loadLiveArticle(String(d.title))
          return
        }
      }
    } catch {
      // Fallback to topic list
    } finally {
      setLoadingLive(false)
    }
  }

  // Load user chapters, saved stories, or a live article in real time
  useEffect(() => {
    if (safeWords.length === 0) {
      searchLibrary().catch(() => {})
    }
    if (window.api?.getChapters) {
      window.api.getChapters().then((list) => {
        const names = list.map((c: any) => c.name)
        setChaptersList(names)
        if (names.length > 0) setSelectedChapter(names[0])
      }).catch(() => {})
    }
    if (window.api?.getUserStories) {
      window.api
        .getUserStories()
        .then((stories) => {
          setSavedStories(stories)
          if (stories.length > 0) {
            const first = stories[0]
            setSelectedPreset(`saved_${first.id}`)
            setRawText(
              Array.isArray(first.paragraphs)
                ? first.paragraphs.join('\n\n')
                : String(first.paragraphs || '')
            )
          } else {
            loadLiveArticle(LIVE_TOPICS[0])
          }
        })
        .catch(() => loadLiveArticle(LIVE_TOPICS[0]))
    } else {
      loadLiveArticle(LIVE_TOPICS[0])
    }
  }, [])

  // Analyze text whenever rawText or words change
  useEffect(() => {
    if (!rawText.trim()) {
      setAnalysis(null)
      return
    }

    if (window.api?.analyzeReadingPassage) {
      let cancelled = false
      Promise.resolve(window.api.analyzeReadingPassage(rawText, safeWords))
        .then((res) => {
          if (!cancelled && res && Array.isArray(res.extractedWords)) {
            setAnalysis(res)
          }
        })
        .catch(() => {})
      return () => {
        cancelled = true
      }
    }
  }, [rawText, safeWords])

  // Dictionary of known words in library for instant O(1) matching
  const libraryMap = useMemo(() => {
    const map = new Map<string, Word>()
    for (const w of safeWords) {
      if (w?.word) map.set(w.word.trim().toLowerCase(), w)
    }
    return map
  }, [safeWords])

  // Handle clicking a word in the text
  const handleWordClick = async (clickedWord: string) => {
    const clean = clickedWord.trim().toLowerCase().replace(/[^a-z0-9-]/g, '')
    if (!clean || clean.length < 2) return

    setSelectedWord(clean)
    setViewDrawer('inspector')
    setSaveSuccess(false)

    // Check if word is already in library
    const existing = libraryMap.get(clean)
    if (existing) {
      setLookupData({
        word: existing.word,
        phonetic: existing.phonetic,
        part_of_speech: existing.part_of_speech || 'noun',
        meaning: existing.meaning,
        translation: existing.translation,
        roots: existing.roots,
        level: existing.level,
        inLibrary: true,
        status: existing.status
      })
      return
    }

    // Otherwise, perform real-time live lookup
    try {
      setLookupLoading(true)
      let res = await window.api.lookupWord(clean).catch(() => null)
      if (!res) {
        try {
          const dictRes = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`)
          if (dictRes.ok) {
            const d = await dictRes.json()
            const entry = d?.[0]
            const m = entry?.meanings?.[0]
            const def = m?.definitions?.[0]?.definition
            if (def) {
              res = {
                word: clean,
                phonetic: entry?.phonetic || entry?.phonetics?.find((p: any) => p.text)?.text || '',
                part_of_speech: m?.partOfSpeech || 'noun',
                meaning: def,
                example: m?.definitions?.[0]?.example || ''
              }
            }
          }
        } catch {
          // Ignore network error
        }
      }
      const minedExample = extractSentenceContext(rawText, clean)
      if (res) {
        setLookupData({
          ...res,
          example: minedExample || res.example || '',
          inLibrary: false
        })
      } else {
        setLookupData({
          word: clean,
          meaning: 'Could not fetch live dictionary definition (check internet connection).',
          example: minedExample,
          part_of_speech: 'word',
          inLibrary: false
        })
      }
    } catch {
      setLookupData({
        word: clean,
        meaning: `Contextual occurrence: "${clean}"`,
        part_of_speech: 'noun',
        inLibrary: false
      })
    } finally {
      setLookupLoading(false)
    }
  }

  // Save selected word to library
  const handleSaveToLibrary = async () => {
    if (!lookupData || lookupData.inLibrary) return
    try {
      await addWord({
        word: lookupData.word,
        meaning: lookupData.meaning || `Word: ${lookupData.word}`,
        phonetic: lookupData.phonetic || '',
        part_of_speech: lookupData.part_of_speech || 'noun',
        translation: lookupData.translation || '',
        roots: lookupData.roots || '',
        chapter: selectedChapter,
        level: lookupData.level || 'B2'
      })
      setSaveSuccess(true)
      setLookupData((prev: any) => ({ ...prev, inLibrary: true, status: 'new' }))
      setTimeout(() => setSaveSuccess(false), 3000)
    } catch (e) {
      console.error(e)
    }
  }

  // Tokenize the article text into paragraphs, sentences, and words
  const renderedParagraphs = useMemo(() => {
    const paragraphs = rawText.split(/\n\s*\n/)
    return paragraphs.map((para, pIdx) => {
      // Split preserving spaces and punctuation
      const tokens = para.split(/(\s+|[.,!?;:"'()[\]{}—–])/g)
      return (
        <p key={pIdx} className="mb-6 leading-relaxed text-ink/90 font-serif text-[1.12rem] tracking-[0.01em]">
          {tokens.map((token, tIdx) => {
            const clean = token.toLowerCase().replace(/[^a-z0-9-]/g, '')
            if (!clean) {
              return <span key={tIdx}>{token}</span>
            }

            const inLibrary = libraryMap.get(clean)
            const isSelected = selectedWord === clean

            let badgeClass = 'hover:bg-ink/10 cursor-pointer rounded px-0.5 transition-colors'
            if (isSelected) {
              badgeClass += ' bg-accent/25 text-ink font-medium ring-1 ring-accent/40'
            } else if (inLibrary) {
              if (inLibrary.status === 'mastered') {
                badgeClass += ' border-b-2 border-emerald-500/70 text-emerald-400 font-normal hover:bg-emerald-500/10'
              } else if (inLibrary.status === 'learning') {
                badgeClass += ' border-b-2 border-amber-500/70 text-amber-300 font-normal hover:bg-amber-500/10'
              } else {
                badgeClass += ' border-b-2 border-purple-500/70 text-purple-300 font-normal hover:bg-purple-500/10'
              }
            }

            return (
              <span
                key={tIdx}
                onClick={() => handleWordClick(clean)}
                className={badgeClass}
                title={inLibrary ? `[${inLibrary.status?.toUpperCase()}] ${inLibrary.meaning?.slice(0, 50)}...` : 'Click to inspect word'}
              >
                {token}
              </span>
            )
          })}
        </p>
      )
    })
  }, [rawText, libraryMap, selectedWord])

  return (
    <div className="flex flex-col lg:h-full bg-bg text-ink lg:overflow-hidden">
      {/* Top Header */}
      <div className="border-b border-line px-4 sm:px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-surface/40 flex-shrink-0">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-ink/10 flex items-center justify-center text-ink">
              <BookOpenText className="w-4.5 h-4.5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">Smart Reading Lab</h1>
            <span className="text-xs px-2 py-0.5 rounded-full bg-accent/15 text-accent font-semibold">
              Live Word Coverage
            </span>
          </div>
          <p className="text-xs text-ink-muted mt-1">
            Read high-level articles with live lexicon tracking, 1-click morpheme inspection, and candidate vocabulary extraction.
          </p>
        </div>

        {/* Live Topic Search, Random Discovery & Library Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (customTopic.trim()) {
                loadLiveArticle(customTopic.trim())
                setCustomTopic('')
              }
            }}
            className="flex items-center gap-1.5"
          >
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={customTopic}
                onChange={(e) => setCustomTopic(e.target.value)}
                placeholder="Any topic (e.g. Stoicism, AI)..."
                className="w-44 sm:w-52 h-8 pl-8 pr-2.5 text-xs bg-bg-alt border border-line rounded-lg text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent"
              />
            </div>
            <button
              type="submit"
              disabled={loadingLive || !customTopic.trim()}
              className="h-8 px-3 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-90 disabled:opacity-40 flex items-center gap-1.5 transition-opacity"
            >
              {loadingLive ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>Fetch</span>
            </button>
          </form>

          <button
            type="button"
            onClick={loadRandomLiveArticle}
            disabled={loadingLive}
            className="h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-bg-alt text-ink text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-40"
            title="Discover a random live article"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Random</span>
          </button>

          <label
            className="h-8 px-2.5 rounded-lg border border-line bg-surface hover:bg-bg-alt text-ink text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
            title="Import .srt / .vtt subtitles or .txt / .md file for 1-click sentence mining"
          >
            <FileText className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">.srt / .txt</span>
            <input
              type="file"
              accept=".srt,.vtt,.txt,.md"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                if (!file) return
                const raw = await file.text()
                const parsed = parseSubtitleOrText(raw, file.name)
                if (parsed) {
                  setRawText(parsed)
                  setActiveTitle(file.name.replace(/\.(srt|vtt|txt|md)$/i, ''))
                  setSelectedWord(null)
                }
                e.target.value = ''
              }}
            />
          </label>

          <select
            value={selectedPreset}
            onChange={(e) => {
              const val = e.target.value
              setSelectedPreset(val)
              setSelectedWord(null)

              if (val.startsWith('saved_')) {
                const sId = val.replace('saved_', '')
                const story = savedStories.find((s) => String(s.id) === sId)
                if (story) {
                  setActiveTitle(story.title)
                  setRawText(Array.isArray(story.paragraphs) ? story.paragraphs.join('\n\n') : String(story.paragraphs || ''))
                }
              } else if (val.startsWith('live_')) {
                const topic = val.replace('live_', '')
                loadLiveArticle(topic)
              }
            }}
            disabled={loadingLive}
            className="h-8 text-xs bg-bg-alt border border-line rounded-lg px-2.5 text-ink focus:outline-none focus:ring-1 focus:ring-accent max-w-[175px] truncate"
          >
            <optgroup label="Live Online Articles">
              {topicsList.map((topic) => (
                <option key={topic} value={`live_${topic}`}>
                  Live: {topic}
                </option>
              ))}
            </optgroup>
            {savedStories.length > 0 && (
              <optgroup label="Your Saved Stories">
                {savedStories.map((s) => (
                  <option key={s.id} value={`saved_${s.id}`}>
                    {s.title}
                  </option>
                ))}
              </optgroup>
            )}
          </select>

          <button
            type="button"
            onClick={() => {
              setPasteDraft('')
              setPasteModalOpen(true)
            }}
            className="h-8 text-xs px-2.5 rounded-lg border border-line bg-surface hover:bg-bg-alt text-ink font-medium flex items-center gap-1.5 transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Paste</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSaveTitleDraft(activeTitle || 'Custom Reading Passage')
              setSaveModalOpen(true)
            }}
            disabled={!rawText.trim()}
            className="h-8 text-xs px-2.5 rounded-lg border border-line bg-surface hover:bg-bg-alt text-ink font-medium flex items-center gap-1.5 transition-colors disabled:opacity-40"
            title="Save current article to your library"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>Save</span>
          </button>
        </div>
      </div>

      {savedToast && (
        <div className="bg-accent/15 border-b border-accent/30 px-6 py-1.5 text-xs font-medium text-accent flex items-center justify-between">
          <span>{savedToast}</span>
          <button type="button" onClick={() => setSavedToast(null)} className="text-ink-muted hover:text-ink">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Metrics Bar */}
      {analysis && (
        <div className="bg-bg-alt/60 border-b border-line px-6 py-2.5 flex flex-wrap items-center justify-between gap-4 text-xs flex-shrink-0">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-ink-muted" />
              <span className="text-ink-muted">Read Time:</span>
              <span className="font-semibold text-ink">{analysis.readingTimeMinutes} min</span>
            </div>

            <div className="flex items-center gap-2">
              <Gauge className="w-3.5 h-3.5 text-ink-muted" />
              <span className="text-ink-muted">Readability:</span>
              <span className="font-semibold px-2 py-0.5 rounded bg-ink/10 text-ink">
                CEFR {analysis.cefrLevel} (Flesch {analysis.fleschScore})
              </span>
            </div>

            <div className="flex items-center gap-2">
              <BarChart2 className="w-3.5 h-3.5 text-ink-muted" />
              <span className="text-ink-muted">Words:</span>
              <span className="font-semibold text-ink">{analysis.totalWords} total ({analysis.uniqueWords} unique)</span>
            </div>
          </div>

          {/* Lexicon Coverage Progress */}
          <div className="flex items-center gap-3">
            <span className="text-ink-muted">Lexicon Coverage:</span>
            <div className="w-32 h-2 rounded-full bg-surface overflow-hidden border border-line">
              <div
                className="h-full bg-gradient-to-r from-amber-500 to-emerald-500 transition-all duration-300"
                style={{ width: `${analysis.coveragePercent}%` }}
              />
            </div>
            <span className="font-bold text-ink">{analysis.coveragePercent}%</span>
          </div>
        </div>
      )}

      {/* Split Main Area: Reader Pane on Left, Inspector / Extraction Drawer on Right */}
      <div className="flex-1 flex flex-col lg:flex-row lg:overflow-hidden min-h-0">
        {/* Left: Reading Pane */}
        <div className="flex-1 lg:overflow-y-auto px-4 sm:px-8 py-5 sm:py-8 selection:bg-accent/20">
          <div className="max-w-3xl mx-auto">
            {renderedParagraphs}
          </div>
        </div>

        {/* Right: LexiInspector & Extraction Drawer */}
        <div className="w-full lg:w-96 border-t lg:border-t-0 lg:border-l border-line bg-surface/30 flex flex-col flex-shrink-0 overflow-hidden">
          {/* Drawer Tabs */}
          <div className="flex items-center border-b border-line bg-surface/60 flex-shrink-0">
            <button
              onClick={() => setViewDrawer('inspector')}
              className={`flex-1 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                viewDrawer === 'inspector'
                  ? 'border-accent text-ink bg-bg-alt/30'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              Word Inspector
            </button>
            <button
              onClick={() => setViewDrawer('extracted')}
              className={`flex-1 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                viewDrawer === 'extracted'
                  ? 'border-accent text-ink bg-bg-alt/30'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Passage Vocab ({analysis?.extractedWords?.length || 0})
            </button>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto p-5">
            {viewDrawer === 'inspector' ? (
              <div>
                {lookupLoading ? (
                  <div className="py-16 text-center text-ink-muted text-xs flex flex-col items-center justify-center gap-2">
                    <div className="w-6 h-6 border-2 border-accent border-t-transparent rounded-full animate-spin" />
                    <span>Resolving live etymology & dictionary...</span>
                  </div>
                ) : lookupData ? (
                  <div className="space-y-4">
                    {/* Word Title Header */}
                    <div>
                      <div className="flex items-start justify-between">
                        <div>
                          <h3 className="text-2xl font-bold tracking-tight capitalize font-serif text-ink">
                            {lookupData.word}
                          </h3>
                          {lookupData.phonetic && (
                            <span className="text-xs font-mono text-ink-muted block mt-0.5">
                              {lookupData.phonetic}
                            </span>
                          )}
                        </div>

                        <button
                          onClick={() => speak(lookupData.word)}
                          className="p-2 rounded-lg bg-surface hover:bg-surface-hover text-ink-muted hover:text-ink transition-colors"
                          title="Pronounce word"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Badges */}
                      <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                        <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-ink/10 text-ink">
                          {lookupData.part_of_speech || 'noun'}
                        </span>
                        {lookupData.level && (
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-accent/20 text-accent">
                            {lookupData.level}
                          </span>
                        )}
                        {lookupData.inLibrary && (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> In Library
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Definition */}
                    <div className="p-3.5 rounded-lg bg-bg-alt/70 border border-line">
                      <span className="text-[11px] font-mono text-ink-muted uppercase tracking-wider block mb-1">
                        Definition
                      </span>
                      <p className="text-sm text-ink leading-relaxed">
                        {lookupData.meaning}
                      </p>
                    </div>

                    {/* Telugu Translation */}
                    {lookupData.translation && (
                      <div className="p-3 rounded-lg bg-bg-alt/50 border border-line">
                        <span className="text-[11px] font-mono text-ink-muted uppercase tracking-wider block mb-1">
                          Native Translation
                        </span>
                        <p className="text-sm font-semibold text-ink">
                          {lookupData.translation}
                        </p>
                      </div>
                    )}

                    {/* Roots */}
                    {lookupData.roots && (
                      <div className="p-3 rounded-lg bg-bg-alt/50 border border-line">
                        <span className="text-[11px] font-mono text-ink-muted uppercase tracking-wider block mb-1">
                          Etymology Roots
                        </span>
                        <p className="text-xs font-mono text-ink-muted">
                          {lookupData.roots}
                        </p>
                      </div>
                    )}

                    {/* Action Buttons */}
                    <div className="pt-2 space-y-2">
                      {!lookupData.inLibrary ? (
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-ink-muted">Save to:</span>
                            <select
                              value={selectedChapter}
                              onChange={(e) => setSelectedChapter(e.target.value)}
                              className="text-xs bg-bg-alt border border-line rounded px-2 py-1 text-ink flex-1"
                            >
                              {chaptersList.map((ch) => (
                                <option key={ch} value={ch}>
                                  {ch}
                                </option>
                              ))}
                            </select>
                          </div>
                          <button
                            onClick={handleSaveToLibrary}
                            className="w-full py-2.5 rounded-lg bg-accent text-accent-contrast hover:opacity-90 font-medium text-xs flex items-center justify-center gap-1.5 transition-opacity"
                          >
                            <BookmarkPlus className="w-4 h-4" />
                            Add to Vocabulary Library
                          </button>
                        </div>
                      ) : (
                        saveSuccess && (
                          <div className="p-2 rounded bg-emerald-500/15 text-emerald-400 text-xs text-center font-medium">
                            ✓ Word saved successfully!
                          </div>
                        )
                      )}

                      {/* Open Semantic Orbit */}
                      <button
                        onClick={() => setOrbitWord(lookupData.word)}
                        className="w-full py-2 rounded-lg border border-line bg-surface hover:bg-surface-hover text-ink text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Compass className="w-3.5 h-3.5" />
                        Open Semantic Nuance Orbit
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="py-20 text-center text-ink-muted text-xs">
                    <Compass className="w-8 h-8 mx-auto mb-2.5 opacity-30" />
                    <span>Click any word in the passage to inspect definitions, Telugu translation, roots, and semantic nuance.</span>
                  </div>
                )}
              </div>
            ) : (
              /* Extracted Words List */
              <div className="space-y-2.5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-ink-muted font-mono uppercase tracking-wider">
                    High-Value Candidates
                  </span>
                  <span className="text-xs text-ink-muted">
                    {analysis?.extractedWords?.length || 0} terms
                  </span>
                </div>

                {(analysis?.extractedWords || []).map((item, idx) => (
                  <div
                    key={idx}
                    onClick={() => handleWordClick(item.word)}
                    className="p-2.5 rounded-lg border border-line bg-bg-alt/50 hover:bg-surface cursor-pointer flex items-center justify-between transition-colors group"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm capitalize text-ink">
                          {item.word}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-ink/10 text-ink-muted">
                          {item.level || 'B2'}
                        </span>
                      </div>
                      {item.meaning && (
                        <p className="text-xs text-ink-muted line-clamp-1 mt-0.5">
                          {item.meaning}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {item.inLibrary ? (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400">
                          Saved
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-accent/15 text-accent group-hover:bg-accent group-hover:text-accent-contrast transition-colors">
                          + Inspect
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Semantic Orbit Modal */}
      {orbitWord && (
        <SemanticOrbitModal
          word={orbitWord}
          meaning={lookupData?.meaning}
          partOfSpeech={lookupData?.part_of_speech}
          onClose={() => setOrbitWord(null)}
        />
      )}

      {/* Paste Custom Passage Modal */}
      {pasteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
          onClick={() => setPasteModalOpen(false)}
        >
          <div
            className="bg-surface border border-line rounded-2xl w-full max-w-xl p-5 shadow-deep space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-ink">Paste Custom Article or Passage</h3>
              <button type="button" onClick={() => setPasteModalOpen(false)} className="text-ink-muted hover:text-ink">
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              value={pasteDraft}
              onChange={(e) => setPasteDraft(e.target.value)}
              placeholder="Paste any English article, book excerpt, or essay here for live vocabulary analysis..."
              rows={8}
              autoFocus
              className="w-full bg-bg-alt border border-line rounded-xl p-3 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent resize-y"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPasteModalOpen(false)}
                className="px-3.5 py-2 rounded-lg text-xs text-ink-muted hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!pasteDraft.trim()}
                onClick={() => {
                  setRawText(pasteDraft.trim())
                  setActiveTitle('Custom Passage')
                  setSelectedWord(null)
                  setPasteModalOpen(false)
                }}
                className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-90 disabled:opacity-40"
              >
                Load &amp; Analyze
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Save Passage Modal */}
      {saveModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
          onClick={() => setSaveModalOpen(false)}
        >
          <div
            className="bg-surface border border-line rounded-2xl w-full max-w-md p-5 shadow-deep space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-ink">Save Passage to Library</h3>
              <button type="button" onClick={() => setSaveModalOpen(false)} className="text-ink-muted hover:text-ink">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={saveTitleDraft}
              onChange={(e) => setSaveTitleDraft(e.target.value)}
              placeholder="Passage title..."
              autoFocus
              className="w-full h-9 px-3 bg-bg-alt border border-line rounded-lg text-xs text-ink focus:outline-none focus:border-accent"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSaveModalOpen(false)}
                className="px-3.5 py-2 rounded-lg text-xs text-ink-muted hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!saveTitleDraft.trim()}
                onClick={async () => {
                  if (window.api?.saveUserStory) {
                    const paras = rawText.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
                    await window.api.saveUserStory({
                      title: saveTitleDraft.trim(),
                      theme: 'User Library',
                      level: analysis?.cefrLevel || 'B2',
                      paragraphs: paras,
                      targetWordIds: []
                    })
                    const updated = await window.api.getUserStories()
                    setSavedStories(updated)
                    setSaveModalOpen(false)
                    setSavedToast(`Saved "${saveTitleDraft.trim()}" to your permanent library.`)
                  }
                }}
                className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-90 disabled:opacity-40"
              >
                Save Passage
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
