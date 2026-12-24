import React, { useState, useEffect, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BookOpenText,
  RefreshCw,
  Volume2,
  Square,
  Snail,
  Star,
  CheckCircle2,
  EyeOff,
  Eye,
  Plus,
  Trash2,
  X,
  Globe,
  Sparkles,
  Search,
  ExternalLink,
  Loader2,
  Settings2,
  BookPlus,
  Shuffle,
  Rss,
  GitFork,
  BookmarkPlus
} from 'lucide-react'
import { ContextStory, Word, ChapterSummary, RssFeed, RssFeedItem, ScannedVocabCandidate } from '../../../shared/types'
import { CEFR_LEVELS } from '../../../shared/constants'
import { useSpeech } from '../hooks/useSpeech'
import { useWordStore } from '../store/useWordStore'
import { useSettingsStore } from '../store/useSettingsStore'
import { WordConstellationModal } from '../components/WordConstellationModal'

interface LiveLookupState {
  queriedWord: string
  loading: boolean
  notFound: boolean
  result: {
    word: string
    phonetic: string
    part_of_speech: string
    meaning: string
    example: string
    translation?: string
    synonyms?: string
  } | null
  targetChapter: string
  saving: boolean
}

export const Stories: React.FC = () => {
  const navigate = useNavigate()
  const { settings, workspaceVersion } = useSettingsStore()
  const { toggleFavorite, submitReview, addWord } = useWordStore()
  const { speak, speakSlow, stop, isSpeaking } = useSpeech()

  const hasAiConfigured = Boolean(settings.aiApiKey && settings.aiApiKey.trim().length > 0)
  const hasInitializedRef = useRef(false)
  const hasBootstrappedRef = useRef(false)

  const [level, setLevel] = useState<string>(settings.selectedLevel || 'ALL')
  const [chapterFilter, setChapterFilter] = useState<string>('ALL')
  const [chaptersList, setChaptersList] = useState<ChapterSummary[]>([])
  const [storySource, setStorySource] = useState<'learning' | 'starred' | 'random'>('learning')
  const [wordCount, setWordCount] = useState<number>(6)

  const [topicQuery, setTopicQuery] = useState<string>('')
  const [story, setStory] = useState<ContextStory | null>(null)
  const [savedStories, setSavedStories] = useState<ContextStory[]>([])
  const [selectedWord, setSelectedWord] = useState<Word | null>(null)
  const [liveLookup, setLiveLookup] = useState<LiveLookupState | null>(null)

  const [clozeMode, setClozeMode] = useState(false)
  const [revealedWords, setRevealedWords] = useState<Set<string>>(new Set())
  const [practicedIds, setPracticedIds] = useState<Set<number>>(new Set())
  const [isReadingStory, setIsReadingStory] = useState(false)
  const [loading, setLoading] = useState(false)
  const [loadingOnline, setLoadingOnline] = useState(false)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [showAiPrompt, setShowAiPrompt] = useState(false)
  const [graphWord, setGraphWord] = useState<string | null>(null)
  const [readerSize, setReaderSize] = useState<'sm' | 'md' | 'lg'>('md')
  const [highlightDiscoveries, setHighlightDiscoveries] = useState(false)
  const [savingPassage, setSavingPassage] = useState(false)
  const [passageSavedToast, setPassageSavedToast] = useState(false)
  const [passageUnknowns, setPassageUnknowns] = useState<ScannedVocabCandidate[]>([])
  const [scanningPassage, setScanningPassage] = useState(false)
  const [capturedPassageTokens, setCapturedPassageTokens] = useState<Set<string>>(new Set())

  // RSS Feeds & Web Reader state
  const [rssOpen, setRssOpen] = useState(false)
  const [rssFeeds, setRssFeeds] = useState<RssFeed[]>([])
  const [activeFeed, setActiveFeed] = useState<RssFeed | null>(null)
  const [rssItems, setRssItems] = useState<RssFeedItem[]>([])
  const [rssLoading, setRssLoading] = useState(false)
  const [newFeedName, setNewFeedName] = useState('')
  const [newFeedUrl, setNewFeedUrl] = useState('')

  // Custom story writer state
  const [writingCustom, setWritingCustom] = useState(false)
  const [customTitle, setCustomTitle] = useState('')
  const [customTheme, setCustomTheme] = useState('')
  const [customLevel, setCustomLevel] = useState('Mixed')
  const [customContent, setCustomContent] = useState('')

  const loadSavedStories = async () => {
    if (window.api?.getUserStories) {
      const list = await window.api.getUserStories()
      setSavedStories(list)
    }
  }

  const loadRssFeeds = async () => {
    if (window.api?.getRssFeeds) {
      const feeds = await window.api.getRssFeeds()
      setRssFeeds(feeds)
    }
  }

  const handleLoadFeedHeadlines = async (feed: RssFeed) => {
    if (!window.api?.fetchRssFeedItems) return
    setActiveFeed(feed)
    setRssLoading(true)
    setStatusError(null)
    try {
      const items = await window.api.fetchRssFeedItems(feed.url, feed.name)
      setRssItems(items)
    } catch (err: any) {
      setStatusError(err?.message || `Could not load headlines from ${feed.name}.`)
      setRssItems([])
    } finally {
      setRssLoading(false)
    }
  }

  const handleAddRssFeed = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newFeedUrl.trim() || !window.api?.addRssFeed) return
    setStatusError(null)
    try {
      const created = await window.api.addRssFeed(newFeedName.trim(), newFeedUrl.trim())
      setNewFeedName('')
      setNewFeedUrl('')
      await loadRssFeeds()
      handleLoadFeedHeadlines(created)
    } catch (err: any) {
      setStatusError(err?.message || 'Could not add RSS feed. Verify the URL and try again.')
    }
  }

  const handleDeleteRssFeed = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!window.api?.deleteRssFeed) return
    await window.api.deleteRssFeed(id)
    if (activeFeed?.id === id) {
      setActiveFeed(null)
      setRssItems([])
    }
    await loadRssFeeds()
  }

  const handleOpenWebUrl = async (targetUrl: string) => {
    try {
      setLoadingOnline(true)
      setStatusError(null)
      setShowAiPrompt(false)
      stop()
      setIsReadingStory(false)
      setRevealedWords(new Set())
      setLiveLookup(null)
      if (window.api?.fetchArticleFromUrl) {
        const article = await window.api.fetchArticleFromUrl(targetUrl)
        setStory(article)
        setSelectedWord(article.targetWords[0] || null)
        setRssOpen(false)
      }
    } catch (err: any) {
      setStatusError(err?.message || 'Could not extract readable text from that URL.')
    } finally {
      setLoadingOnline(false)
    }
  }

  const loadDeckPassage = async (
    lvl = level,
    src = storySource,
    cnt = wordCount,
    ch = chapterFilter,
    mode: 'auto' | 'ai' | 'examples' = 'auto'
  ) => {
    try {
      setLoading(true)
      setStatusError(null)
      stop()
      setIsReadingStory(false)
      setRevealedWords(new Set())
      setLiveLookup(null)
      if (window.api?.generateStory) {
        const res = await window.api.generateStory({
          level: lvl,
          count: cnt,
          source: src,
          chapter: ch,
          mode,
          topicHint: topicQuery.trim() || undefined
        })
        setStory(res)
        setSelectedWord(res.targetWords[0] || null)
      }
    } catch (err: any) {
      setStatusError(err?.message || 'Unable to prepare reading passage.')
    } finally {
      setLoading(false)
    }
  }

  const handleFetchOnlineArticle = async (explicitTopic?: string, silentFallback = false) => {
    try {
      setLoadingOnline(true)
      setStatusError(null)
      setShowAiPrompt(false)
      stop()
      setIsReadingStory(false)
      setRevealedWords(new Set())
      setLiveLookup(null)
      if (window.api?.fetchOnlineArticle) {
        const article = await window.api.fetchOnlineArticle(explicitTopic)
        setStory(article)
        setSelectedWord(article.targetWords[0] || null)
      }
    } catch (err: any) {
      if (silentFallback) {
        await loadDeckPassage(level, storySource, wordCount, chapterFilter, 'examples')
      } else {
        setStatusError(
          err?.message || 'Could not load an online article right now. Check your connection and try again.'
        )
      }
    } finally {
      setLoadingOnline(false)
    }
  }

  const handleGenerateAiClick = () => {
    if (!hasAiConfigured) {
      setShowAiPrompt((prev) => !prev)
      return
    }
    setShowAiPrompt(false)
    loadDeckPassage(level, storySource, wordCount, chapterFilter, 'ai')
  }

  useEffect(() => {
    if (!hasBootstrappedRef.current) {
      hasBootstrappedRef.current = true
    } else {
      setChapterFilter('ALL')
      setSelectedWord(null)
      setLiveLookup(null)
    }

    loadSavedStories()
    loadRssFeeds()
    if (window.api?.getChapters) {
      window.api.getChapters().then(setChaptersList).catch(() => {})
    }

    if (hasAiConfigured) {
      loadDeckPassage(level, storySource, wordCount, 'ALL', 'ai')
    } else {
      handleFetchOnlineArticle(undefined, true)
    }

    return () => {
      stop()
    }
  }, [workspaceVersion])

  // Only re-fetch deck passage when the user actively modifies deck filters after initial mount
  useEffect(() => {
    if (!hasInitializedRef.current) {
      hasInitializedRef.current = true
      return
    }
    loadDeckPassage(level, storySource, wordCount, chapterFilter, 'auto')
  }, [level, storySource, wordCount, chapterFilter])

  const handleSaveCustomStory = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!customTitle.trim() || !customContent.trim() || !window.api?.saveUserStory) return
    const saved = await window.api.saveUserStory(
      customTitle.trim(),
      customTheme.trim() || 'Custom',
      customLevel,
      customContent.trim()
    )
    setCustomTitle('')
    setCustomTheme('')
    setCustomContent('')
    setWritingCustom(false)
    await loadSavedStories()
    setStory(saved)
    setSelectedWord(saved.targetWords[0] || null)
    setLiveLookup(null)
    setRevealedWords(new Set())
  }

  const handleSaveCurrentPassage = async () => {
    if (!story || savingPassage || !window.api?.saveUserStory) return
    setSavingPassage(true)
    try {
      await window.api.saveUserStory(
        story.title,
        story.theme || 'Reading',
        story.level || 'B1',
        story.paragraphs.join('\n\n')
      )
      await loadSavedStories()
      setPassageSavedToast(true)
      setTimeout(() => setPassageSavedToast(false), 2500)
    } finally {
      setSavingPassage(false)
    }
  }

  const handleScanPassageUnknowns = async () => {
    if (!story || !window.api?.scanBookText || scanningPassage) return
    setScanningPassage(true)
    try {
      const res = await window.api.scanBookText(story.paragraphs.join('\n\n'), story.title, {
        minLength: 6,
        maxResults: 16
      })
      setPassageUnknowns(res.candidates)
    } finally {
      setScanningPassage(false)
    }
  }

  const handleQuickCaptureUnknown = async (cand: ScannedVocabCandidate) => {
    if (!window.api?.lookupWord) return
    const looked = await window.api.lookupWord(cand.word).catch(() => null)
    if (!looked || !looked.meaning) return
    await addWord({
      word: looked.word || cand.word,
      phonetic: looked.phonetic || '',
      part_of_speech: looked.part_of_speech || 'noun',
      meaning: looked.meaning,
      translation: looked.translation || '',
      example: looked.example || cand.sampleSentence,
      related_words: looked.synonyms || '',
      level: level !== 'ALL' ? level : 'B2',
      chapter: chapterFilter !== 'ALL' ? chapterFilter : ''
    })
    setCapturedPassageTokens((prev) => new Set(prev).add(cand.word.toLowerCase()))
  }

  const handleDeleteSavedStory = async (dbId: number, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!window.api?.deleteUserStory) return
    await window.api.deleteUserStory(dbId)
    await loadSavedStories()
    if (story?.dbId === dbId) {
      loadDeckPassage(level, storySource, wordCount, chapterFilter, 'auto')
    }
  }

  const wordLookupMap = useMemo(() => {
    const map = new Map<string, Word>()
    if (!story) return map
    for (const w of story.targetWords) {
      map.set(w.word.toLowerCase(), w)
    }
    return map
  }, [story])

  const readingMetrics = useMemo(() => {
    if (!story) return { words: 0, minutes: 1 }
    const count = story.paragraphs.join(' ').trim().split(/\s+/).filter(Boolean).length
    const minutes = Math.max(1, Math.round(count / 170))
    return { words: count, minutes }
  }, [story])

  useEffect(() => {
    if (!isSpeaking && isReadingStory) {
      setIsReadingStory(false)
    }
  }, [isSpeaking, isReadingStory])

  const handleToggleReadStory = () => {
    if (!story) return
    if (isReadingStory || isSpeaking) {
      stop()
      setIsReadingStory(false)
      return
    }
    setIsReadingStory(true)
    speak(story.paragraphs.join(' '))
  }

  const handleDeckWordClick = (matchedWord: Word) => {
    const lower = matchedWord.word.toLowerCase()
    if (clozeMode && !revealedWords.has(lower)) {
      setRevealedWords((prev) => new Set(prev).add(lower))
    }
    setLiveLookup(null)
    setSelectedWord(matchedWord)
    speak(matchedWord.word)
  }

  const handleAnyWordClick = async (rawToken: string) => {
    const clean = rawToken.replace(/[^a-zA-Z'-]/g, '').toLowerCase()
    if (clean.length < 2) return

    const matched = wordLookupMap.get(clean)
    if (matched) {
      handleDeckWordClick(matched)
      return
    }

    if (window.api?.searchWords) {
      try {
        const hits: Word[] = await window.api.searchWords(clean)
        const exact = hits.find((h) => h.word.toLowerCase() === clean)
        if (exact) {
          setStory((prev) =>
            prev
              ? {
                  ...prev,
                  targetWords: prev.targetWords.some((tw) => tw.id === exact.id)
                    ? prev.targetWords
                    : [...prev.targetWords, exact]
                }
              : prev
          )
          handleDeckWordClick(exact)
          return
        }
      } catch {
        // Proceed to online dictionary lookup
      }
    }

    setSelectedWord(null)
    setLiveLookup({
      queriedWord: clean,
      loading: true,
      notFound: false,
      result: null,
      targetChapter: chapterFilter !== 'ALL' ? chapterFilter : '',
      saving: false
    })
    speak(clean)

    try {
      const res = window.api?.lookupWord ? await window.api.lookupWord(clean) : null
      setLiveLookup((prev) =>
        prev && prev.queriedWord === clean
          ? {
              ...prev,
              loading: false,
              notFound: !res,
              result: res
                ? {
                    word: res.word || clean,
                    phonetic: res.phonetic || '',
                    part_of_speech: res.part_of_speech || 'noun',
                    meaning: res.meaning || '',
                    example: res.example || '',
                    translation: res.translation || '',
                    synonyms: res.synonyms || ''
                  }
                : null
            }
          : prev
      )
    } catch {
      setLiveLookup((prev) =>
        prev && prev.queriedWord === clean ? { ...prev, loading: false, notFound: true } : prev
      )
    }
  }

  const handleAddLookupWordToLibrary = async () => {
    if (!liveLookup?.result) return
    setLiveLookup((prev) => (prev ? { ...prev, saving: true } : prev))
    try {
      const created = await addWord({
        word: liveLookup.result.word.toLowerCase(),
        phonetic: liveLookup.result.phonetic,
        part_of_speech: liveLookup.result.part_of_speech,
        meaning: liveLookup.result.meaning,
        example: liveLookup.result.example,
        translation: liveLookup.result.translation || '',
        related_words: liveLookup.result.synonyms || '',
        level: level !== 'ALL' ? level : 'B1',
        chapter: liveLookup.targetChapter.trim(),
        pack: 'Reading Discovery'
      })
      if (created) {
        setStory((prev) =>
          prev
            ? {
                ...prev,
                targetWords: prev.targetWords.some((tw) => tw.id === created.id)
                  ? prev.targetWords
                  : [...prev.targetWords, created]
              }
            : prev
        )
        setLiveLookup(null)
        setSelectedWord(created)
      }
    } finally {
      setLiveLookup((prev) => (prev ? { ...prev, saving: false } : prev))
    }
  }

  const handleMarkPracticed = async (word: Word) => {
    await submitReview(word.id, 4, 'story')
    setPracticedIds((prev) => new Set(prev).add(word.id))
  }

  const handleToggleFav = async (word: Word) => {
    const nextFav = await toggleFavorite(word.id)
    if (selectedWord && selectedWord.id === word.id) {
      setSelectedWord({ ...selectedWord, is_favorite: nextFav ? 1 : 0 })
    }
  }

  const renderInlineTokens = (text: string, pIdx: number) => {
    const tokenRegex = /([A-Za-z]+(?:['-][A-Za-z]+)*)/g
    const parts: React.ReactNode[] = []
    let lastIndex = 0
    let match: RegExpExecArray | null

    while ((match = tokenRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parts.push(text.slice(lastIndex, match.index))
      }

      const tokenText = match[0]
      const lowerToken = tokenText.toLowerCase()
      const wObj = wordLookupMap.get(lowerToken)

      if (wObj) {
        const isSelected = selectedWord?.id === wObj.id
        const isHiddenBlank = clozeMode && !revealedWords.has(lowerToken)

        parts.push(
          <button
            key={`${pIdx}-${match.index}`}
            type="button"
            onClick={() => handleDeckWordClick(wObj)}
            className={`inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded text-[15px] font-semibold transition-all align-baseline cursor-pointer ${
              isHiddenBlank
                ? 'bg-bg-alt border border-dashed border-ink/50 text-ink-muted hover:border-ink min-w-[74px] justify-center font-mono text-xs'
                : isSelected
                  ? 'bg-accent text-accent-contrast'
                  : 'bg-bg-alt border-b-2 border-accent/50 text-ink hover:bg-accent hover:text-accent-contrast'
            }`}
            title={isHiddenBlank ? 'Click to reveal word' : 'In your library — click to inspect & hear'}
          >
            {isHiddenBlank ? '______' : tokenText}
          </button>
        )
      } else if (tokenText.length >= 2) {
        const isInspected = liveLookup?.queriedWord === lowerToken
        const isDiscovery = highlightDiscoveries && tokenText.length >= 7
        parts.push(
          <button
            key={`${pIdx}-${match.index}`}
            type="button"
            onClick={() => handleAnyWordClick(tokenText)}
            className={`inline rounded px-0.5 transition-colors cursor-pointer align-baseline ${
              isInspected
                ? 'bg-ink/15 text-ink underline decoration-ink'
                : isDiscovery
                  ? 'border-b border-dotted border-ink/45 text-ink hover:bg-bg-alt'
                  : 'hover:bg-bg-alt hover:text-ink hover:underline hover:decoration-ink/40 hover:decoration-dotted'
            }`}
            title={`Look up "${tokenText}"`}
          >
            {tokenText}
          </button>
        )
      } else {
        parts.push(tokenText)
      }

      lastIndex = match.index + tokenText.length
    }

    if (lastIndex < text.length) {
      parts.push(text.slice(lastIndex))
    }

    return parts
  }

  const sourceBadgeLabel = useMemo(() => {
    if (!story) return ''
    switch (story.sourceType) {
      case 'wikipedia':
        return 'Live Article'
      case 'web':
        return 'Web Article'
      case 'ai':
        return 'AI Story'
      case 'custom':
        return 'Saved Passage'
      case 'examples':
      default:
        return 'Library Examples'
    }
  }, [story])

  const isBusy = loading || loadingOnline

  return (
    <div className="p-3.5 sm:p-6 lg:p-7 max-w-7xl mx-auto space-y-4 sm:space-y-5 animate-in fade-in duration-150">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 pb-3 md:pb-4 md:border-b border-line">
        <div className="hidden md:block">
          <h1 className="font-display text-3xl font-bold text-ink tracking-tight">Context Stories</h1>
          <p className="text-sm text-ink-muted mt-1">
            Read real-world articles, weave AI stories from your deck, and click any word to look it up
          </p>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={() => {
              setClozeMode((c) => !c)
              setRevealedWords(new Set())
            }}
            className={`h-9 px-3.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              clozeMode
                ? 'bg-accent text-accent-contrast border-ink'
                : 'bg-surface border-line text-ink-2 hover:text-ink hover:border-ink/30'
            }`}
          >
            {clozeMode ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{clozeMode ? 'Cloze On' : 'Cloze Mode'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleReadStory}
            disabled={!story}
            className={`h-9 px-3.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              isReadingStory
                ? 'bg-accent text-accent-contrast border-ink'
                : 'bg-surface border-line text-ink-2 hover:text-ink hover:border-ink/30'
            }`}
          >
            {isReadingStory ? <Square className="w-3 h-3 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span>{isReadingStory ? 'Stop Audio' : 'Read Aloud'}</span>
          </button>

          <button
            type="button"
            onClick={() => setWritingCustom((w) => !w)}
            className={`h-9 px-3.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              writingCustom
                ? 'bg-accent text-accent-contrast border-ink'
                : 'bg-surface border-line text-ink-2 hover:text-ink hover:border-ink/30'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Write / Paste</span>
          </button>
        </div>
      </div>

      {/* Unified Two-Tier Command Card */}
      <div className="bento-card rounded-2xl p-4 space-y-3">
        {/* Tier 1: Live Article Search or Direct Web URL */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const q = topicQuery.trim()
            if (/^https?:\/\//i.test(q)) {
              handleOpenWebUrl(q)
            } else {
              handleFetchOnlineArticle(q || undefined)
            }
          }}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={topicQuery}
              onChange={(e) => setTopicQuery(e.target.value)}
              placeholder="Search any topic OR paste any https:// article URL..."
              className="w-full h-9 pl-9 pr-3 bg-bg-alt border border-line rounded-lg text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
            />
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="submit"
              disabled={isBusy}
              className="h-9 px-4 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 transition-opacity flex items-center gap-1.5 whitespace-nowrap"
            >
              {loadingOnline ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
              <span>
                {/^https?:\/\//i.test(topicQuery.trim())
                  ? 'Read URL'
                  : topicQuery.trim()
                    ? 'Load Article'
                    : 'Live Article'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleFetchOnlineArticle()}
              disabled={isBusy}
              className="h-9 px-3 rounded-lg bg-surface border border-line text-xs font-medium text-ink-2 hover:text-ink hover:border-ink/30 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              title="Discover a random real-world article"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>Random</span>
            </button>

            <button
              type="button"
              onClick={() => setRssOpen((o) => !o)}
              className={`h-9 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                rssOpen
                  ? 'bg-accent text-accent-contrast border-ink'
                  : 'bg-surface border-line text-ink-2 hover:text-ink hover:border-ink/30'
              }`}
              title="Manage & read your own RSS feeds"
            >
              <Rss className="w-3.5 h-3.5" />
              <span>RSS Feeds{rssFeeds.length > 0 ? ` (${rssFeeds.length})` : ''}</span>
            </button>
          </div>
        </form>

        {/* Tier 2: Deck Scope Filters & Generation Triggers */}
        <div className="pt-3 border-t border-line flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-mono uppercase tracking-widest text-ink-muted mr-0.5">
              Scope:
            </span>

            <select
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              className="h-8 bg-bg-alt border border-line text-ink text-xs font-medium rounded-lg px-2.5 focus:outline-none focus:border-ink/40 cursor-pointer"
            >
              {CEFR_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl} className="bg-surface text-ink">
                  {lvl === 'ALL' ? 'All Levels' : `Level ${lvl}`}
                </option>
              ))}
            </select>

            {chaptersList.length > 0 && (
              <select
                value={chapterFilter}
                onChange={(e) => setChapterFilter(e.target.value)}
                className="h-8 bg-bg-alt border border-line text-ink text-xs font-medium rounded-lg px-2.5 focus:outline-none focus:border-ink/40 cursor-pointer max-w-[180px]"
                title="Filter words by book chapter"
              >
                <option value="ALL">All Chapters</option>
                {chaptersList.map((ch) => (
                  <option key={ch.id} value={ch.name}>{ch.name}</option>
                ))}
              </select>
            )}

            <select
              value={storySource}
              onChange={(e) => setStorySource(e.target.value as any)}
              className="h-8 bg-bg-alt border border-line text-ink text-xs font-medium rounded-lg px-2.5 focus:outline-none focus:border-ink/40 cursor-pointer"
              title="Word selection priority"
            >
              <option value="learning">Active &amp; Learning</option>
              <option value="starred">Starred Favorites</option>
              <option value="random">Random Deck</option>
            </select>

            <div className="flex items-center gap-1 h-8 bg-bg-alt border border-line rounded-lg px-2 text-xs font-mono" title="Target words in passage (2-30)">
              <input
                type="number"
                min={2}
                max={30}
                value={wordCount}
                onChange={(e) => {
                  const n = parseInt(e.target.value, 10)
                  if (!isNaN(n)) setWordCount(Math.max(2, Math.min(30, n)))
                }}
                className="w-10 bg-transparent text-center text-ink focus:outline-none"
              />
              <span className="text-[10px] text-ink-muted">words</span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => loadDeckPassage(level, storySource, wordCount, chapterFilter, 'examples')}
              disabled={isBusy}
              className="h-8 px-3 rounded-lg bg-surface border border-line text-xs font-medium text-ink-2 hover:text-ink hover:border-ink/30 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              title="Review clean usage sentences from your library"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Deck Examples</span>
            </button>

            <button
              type="button"
              onClick={handleGenerateAiClick}
              disabled={isBusy}
              className={`h-8 px-3.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                hasAiConfigured
                  ? 'bg-accent text-accent-contrast border-ink hover:opacity-85'
                  : 'bg-surface border-line text-ink-2 hover:text-ink hover:border-ink/30'
              }`}
              title={hasAiConfigured ? 'Generate original story with your AI provider' : 'Add an optional AI key in Settings'}
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>AI Story</span>
            </button>
          </div>
        </div>

        {/* Helpful AI Setup Banner */}
        {showAiPrompt && !hasAiConfigured && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-line text-xs text-ink-2">
            <span>
              Add your own OpenAI-compatible or Gemini key in Settings to weave filtered words into original AI stories — or use <strong className="text-ink">Live Article</strong> above with no key needed.
            </span>
            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                type="button"
                onClick={() => navigate('/settings')}
                className="px-3 py-1.5 rounded-lg bg-accent text-accent-contrast font-semibold flex items-center gap-1.5 hover:opacity-85 whitespace-nowrap"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>Configure AI</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAiPrompt(false)}
                className="p-1 text-ink-muted hover:text-ink"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {statusError && (
          <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-line text-xs text-again">
            <span>{statusError}</span>
            <button type="button" onClick={() => setStatusError(null)} className="text-ink-muted hover:text-ink">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* User-Defined RSS Feeds Panel */}
      {rssOpen && (
        <div className="bento-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-ink flex items-center gap-2">
                <Rss className="w-4 h-4" />
                <span>Your RSS Reading Feeds</span>
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Add any blog, publication, or news RSS URL to fetch live headlines and open full articles in the reader.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRssOpen(false)}
              className="text-ink-muted hover:text-ink"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleAddRssFeed} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              value={newFeedName}
              onChange={(e) => setNewFeedName(e.target.value)}
              placeholder="Feed Name (e.g. Aeon Essays)"
              className="sm:col-span-4 bg-bg-alt border border-line rounded-lg px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
            />
            <input
              type="url"
              required
              value={newFeedUrl}
              onChange={(e) => setNewFeedUrl(e.target.value)}
              placeholder="https://example.com/rss.xml *"
              className="sm:col-span-6 bg-bg-alt border border-line rounded-lg px-3 py-2 text-xs font-mono text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
            />
            <button
              type="submit"
              className="sm:col-span-2 px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 whitespace-nowrap"
            >
              Add Feed
            </button>
          </form>

          {rssFeeds.length === 0 ? (
            <p className="text-xs text-ink-muted">
              No feeds added yet. Paste any public RSS or Atom URL above to follow it live.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {rssFeeds.map((f) => {
                  const active = activeFeed?.id === f.id
                  return (
                    <div
                      key={f.id}
                      onClick={() => handleLoadFeedHeadlines(f)}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                        active
                          ? 'bg-accent text-accent-contrast border-ink font-semibold'
                          : 'bg-bg-alt border-line text-ink-2 hover:text-ink hover:border-ink/30'
                      }`}
                    >
                      <span>{f.name}</span>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteRssFeed(f.id, e)}
                        className="opacity-70 hover:text-again"
                        title="Remove RSS feed"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )
                })}
              </div>

              {rssLoading ? (
                <div className="py-6 flex items-center gap-2 text-xs text-ink-muted">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading headlines from {activeFeed?.name}...</span>
                </div>
              ) : rssItems.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
                  {rssItems.map((item, idx) => (
                    <button
                      key={`${item.link}-${idx}`}
                      type="button"
                      onClick={() => handleOpenWebUrl(item.link)}
                      className="p-3 rounded-xl bg-bg-alt border border-line hover:border-ink/40 text-left transition-colors space-y-1"
                    >
                      <p className="text-xs font-semibold text-ink line-clamp-1">{item.title}</p>
                      {item.summary && (
                        <p className="text-[11px] text-ink-muted line-clamp-2 leading-relaxed">{item.summary}</p>
                      )}
                    </button>
                  ))}
                </div>
              ) : activeFeed ? (
                <p className="text-xs text-ink-muted">No headlines returned for {activeFeed.name}.</p>
              ) : null}
            </div>
          )}
        </div>
      )}

      {/* Custom Story Creator */}
      {writingCustom && (
        <form onSubmit={handleSaveCustomStory} className="bento-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-ink">Write or Paste Custom Passage</h2>
              <p className="text-xs text-ink-muted">
                Any word from your vocabulary library that appears in your text is automatically highlighted.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setWritingCustom(false)}
              className="text-ink-muted hover:text-ink"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Passage title *"
              className="bg-bg-alt border border-line rounded-lg px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
            />
            <input
              type="text"
              value={customTheme}
              onChange={(e) => setCustomTheme(e.target.value)}
              placeholder="Topic / Tag (e.g. Article, Essay)"
              className="bg-bg-alt border border-line rounded-lg px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
            />
            <select
              value={customLevel}
              onChange={(e) => setCustomLevel(e.target.value)}
              className="bg-bg-alt border border-line rounded-lg px-3.5 py-2 text-sm text-ink focus:outline-none focus:border-ink/40"
            >
              <option value="Mixed">Mixed Level</option>
              {CEFR_LEVELS.filter((l) => l !== 'ALL').map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>

          <textarea
            required
            rows={5}
            value={customContent}
            onChange={(e) => setCustomContent(e.target.value)}
            placeholder="Paste any article excerpt, essay, or write sentences using your vocabulary..."
            className="w-full bg-bg-alt border border-line rounded-lg p-3.5 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40 leading-relaxed"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setWritingCustom(false)}
              className="px-4 py-2 rounded-lg text-xs font-medium text-ink-muted hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85"
            >
              Save &amp; Highlight Words
            </button>
          </div>
        </form>
      )}

      {/* User Saved Stories Bar */}
      {savedStories.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[10px] font-mono uppercase tracking-widest text-ink-muted mr-1">
            Saved Passages:
          </span>
          {savedStories.map((s) => {
            const active = story?.id === s.id
            return (
              <div
                key={s.id}
                onClick={() => {
                  setStory(s)
                  setSelectedWord(s.targetWords[0] || null)
                  setLiveLookup(null)
                  setRevealedWords(new Set())
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs cursor-pointer transition-colors ${
                  active
                    ? 'bg-accent text-accent-contrast border-ink font-semibold'
                    : 'bg-surface border-line text-ink-2 hover:text-ink hover:border-ink/30'
                }`}
              >
                <span>{s.title}</span>
                {s.dbId && (
                  <button
                    type="button"
                    onClick={(e) => handleDeleteSavedStory(s.dbId!, e)}
                    className={`p-0.5 rounded hover:text-again ${
                      active ? 'text-accent-contrast/70' : 'text-ink-muted'
                    }`}
                    title="Delete saved passage"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Loading Skeleton before initial story settles */}
      {!story && isBusy && (
        <div className="bento-card rounded-2xl p-12 flex items-center justify-center gap-3 text-sm text-ink-muted">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading reading passage...</span>
        </div>
      )}

      {/* Main Reader Grid */}
      {story && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Passage Reader (7 cols) */}
          <div className="lg:col-span-7 bento-card bg-dot-grid rounded-2xl p-7 lg:p-8 space-y-6">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-line">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded bg-accent text-accent-contrast text-[10px] font-mono font-semibold uppercase tracking-wider">
                    {sourceBadgeLabel}
                  </span>
                  <span className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted">
                    {story.theme} · {story.level}
                  </span>
                  <span className="text-[10px] font-mono text-ink-muted">
                    · {readingMetrics.words} words · ~{readingMetrics.minutes} min read
                  </span>
                  {story.sourceUrl && (
                    <a
                      href={story.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] font-mono text-ink-muted hover:text-ink underline underline-offset-2"
                    >
                      <span>Source</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                </div>
                <h2 className="font-display text-2xl font-bold text-ink leading-snug">{story.title}</h2>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-1.5 flex-shrink-0">
                <div
                  className="inline-flex items-center rounded-lg border border-line bg-bg-alt p-0.5 text-[10px] font-mono"
                  title="Reader text size"
                >
                  {(['sm', 'md', 'lg'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setReaderSize(sz)}
                      className={`px-2 py-1 rounded-md uppercase transition-colors ${
                        readerSize === sz ? 'bg-accent text-accent-contrast font-semibold' : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setHighlightDiscoveries((v) => !v)}
                  className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap ${
                    highlightDiscoveries
                      ? 'bg-accent text-accent-contrast border-ink'
                      : 'bg-bg-alt border-line text-ink-2 hover:text-ink'
                  }`}
                  title="Underline longer unfamiliar words (7+ letters) while reading"
                >
                  Discover 7+
                </button>
                {!story.isCustom && (
                  <button
                    type="button"
                    onClick={handleSaveCurrentPassage}
                    disabled={savingPassage}
                    className="h-7 px-2.5 rounded-lg border border-line bg-surface hover:border-ink/40 text-[11px] font-medium text-ink flex items-center gap-1 transition-colors whitespace-nowrap disabled:opacity-50"
                    title="Save this passage to your offline Saved Passages list"
                  >
                    <BookmarkPlus className="w-3 h-3" />
                    <span>{passageSavedToast ? 'Saved!' : savingPassage ? 'Saving...' : 'Save'}</span>
                  </button>
                )}
              </div>
            </div>

            {story.errorNote && (
              <div className="px-3.5 py-2.5 rounded-lg bg-bg-alt border border-line text-xs text-ink-2">
                {story.errorNote}
              </div>
            )}

            {/* Target Words Bank */}
            {story.targetWords.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-ink-muted mr-1">
                  Library Matches ({story.targetWords.length}):
                </span>
                {story.targetWords.map((w) => {
                  const active = selectedWord?.id === w.id
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => handleDeckWordClick(w)}
                      className={`px-2 py-0.5 rounded-md text-xs font-medium border transition-colors capitalize ${
                        active
                          ? 'bg-accent text-accent-contrast border-ink'
                          : 'bg-bg-alt border-line text-ink-2 hover:text-ink hover:border-ink/30'
                      }`}
                    >
                      {w.word}
                    </button>
                  )
                })}
              </div>
            )}

            {/* Passage Body: Structured Example Cards vs Cohesive Prose */}
            {(() => {
              const sizeClass =
                readerSize === 'sm'
                  ? 'text-[14px] leading-[1.7]'
                  : readerSize === 'lg'
                    ? 'text-[18.5px] leading-[2.0]'
                    : 'text-[16px] leading-[1.9]'
              return story.sourceType === 'examples' ? (
                <div className="space-y-3">
                  {story.paragraphs.map((sentence, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-3.5 p-4 rounded-xl bg-bg-alt/70 border border-line"
                    >
                      <span className="text-[11px] font-mono font-semibold text-ink-muted pt-1 select-none w-5 flex-shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <p className={`${sizeClass} text-ink-2`}>
                        {renderInlineTokens(sentence, idx)}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-5">
                  {story.paragraphs.map((p, idx) => (
                    <p key={idx} className={`${sizeClass} text-ink-2`}>
                      {renderInlineTokens(p, idx)}
                    </p>
                  ))}
                </div>
              )
            })()}

            <div className="pt-3 border-t border-line space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-mono text-ink-muted">
                  Click any highlighted word to review, or click any unfamiliar word for a live lookup.
                </p>
                <button
                  type="button"
                  onClick={handleScanPassageUnknowns}
                  disabled={scanningPassage}
                  className="px-3 py-1 rounded-lg border border-line bg-bg-alt hover:border-ink/40 text-[11px] font-medium text-ink flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  {scanningPassage ? <Loader2 className="w-3 h-3 animate-spin" /> : <Search className="w-3 h-3" />}
                  <span>{scanningPassage ? 'Scanning...' : 'Discover Unfamiliar Words'}</span>
                </button>
              </div>

              {passageUnknowns.length > 0 && (
                <div className="p-3.5 rounded-xl bg-bg-alt border border-line space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-ink-muted">
                      Unfamiliar 6+ Letter Words in Passage ({passageUnknowns.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setPassageUnknowns([])}
                      className="text-ink-muted hover:text-ink"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {passageUnknowns.map((c) => {
                      const saved = capturedPassageTokens.has(c.word.toLowerCase())
                      return (
                        <button
                          key={c.word}
                          type="button"
                          disabled={saved}
                          onClick={() => handleQuickCaptureUnknown(c)}
                          className={`px-2.5 py-1 rounded-md border text-xs font-medium flex items-center gap-1 transition-colors ${
                            saved
                              ? 'bg-accent text-accent-contrast border-ink opacity-70'
                              : 'bg-surface border-line text-ink hover:border-ink/50'
                          }`}
                          title={`Click to look up & save "${c.word}" (seen ${c.frequency}x)`}
                        >
                          <span>{c.word}</span>
                          <span className="text-[10px] font-mono opacity-60">{saved ? 'Saved' : '+'}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Live Inspector Panel (5 cols) */}
          <div className="lg:col-span-5 sticky top-4 max-h-[calc(100vh-7.5rem)] overflow-y-auto">
            {liveLookup ? (
              <div className="bento-card rounded-2xl p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded bg-bg-alt border border-line text-[10px] font-mono font-semibold uppercase tracking-wider text-ink">
                    Live Dictionary Lookup
                  </span>
                  <button
                    type="button"
                    onClick={() => setLiveLookup(null)}
                    className="p-1 text-ink-muted hover:text-ink"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <h3 className="font-display text-3xl font-bold text-ink capitalize tracking-tight">
                    {liveLookup.result?.word || liveLookup.queriedWord}
                  </h3>
                  {liveLookup.result?.phonetic && (
                    <p className="font-mono text-xs text-ink-muted mt-1">{liveLookup.result.phonetic}</p>
                  )}

                  <div className="flex items-center gap-2 mt-3.5">
                    <button
                      type="button"
                      onClick={() => speak(liveLookup.result?.word || liveLookup.queriedWord)}
                      className={`px-3 py-1.5 rounded-lg bg-bg-alt border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                        isSpeaking ? 'border-ink text-ink' : 'border-line text-ink-2 hover:text-ink'
                      }`}
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Pronounce</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGraphWord(liveLookup.result?.word || liveLookup.queriedWord)}
                      className="px-3 py-1.5 rounded-lg bg-bg-alt border border-line text-xs font-medium text-ink-2 hover:text-ink flex items-center gap-1.5 transition-colors"
                      title="Open Word Constellation Graph"
                    >
                      <GitFork className="w-3.5 h-3.5" />
                      <span>Constellation</span>
                    </button>
                    {liveLookup.result?.part_of_speech && (
                      <span className="px-2 py-1 rounded bg-bg-alt border border-line text-[10px] font-mono uppercase text-ink-muted">
                        {liveLookup.result.part_of_speech}
                      </span>
                    )}
                  </div>
                </div>

                {liveLookup.loading ? (
                  <div className="py-6 flex items-center justify-center gap-2 text-xs text-ink-muted">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Fetching definition...</span>
                  </div>
                ) : liveLookup.notFound || !liveLookup.result ? (
                  <div className="py-4 text-xs text-ink-muted border-t border-line">
                    No dictionary entry found for &ldquo;{liveLookup.queriedWord}&rdquo;. Try another base word form in the passage.
                  </div>
                ) : (
                  <>
                    <div className="space-y-3.5 pt-3 border-t border-line">
                      <div>
                        <p className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted mb-1">
                          Definition
                        </p>
                        <p className="text-sm text-ink leading-relaxed">{liveLookup.result.meaning}</p>
                      </div>

                      {liveLookup.result.translation && (
                        <div>
                          <p className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted mb-1">
                            Translation ({settings.nativeLanguage})
                          </p>
                          <p className="text-sm font-semibold text-ink">{liveLookup.result.translation}</p>
                        </div>
                      )}

                      {liveLookup.result.synonyms && (
                        <div>
                          <p className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted mb-1">
                            Related Words
                          </p>
                          <p className="text-xs font-mono text-ink-2">{liveLookup.result.synonyms}</p>
                        </div>
                      )}

                      {liveLookup.result.example && (
                        <div>
                          <p className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted mb-1">
                            Example
                          </p>
                          <p className="text-xs italic text-ink-2 bg-bg-alt p-3 rounded-lg border border-line leading-relaxed">
                            &ldquo;{liveLookup.result.example}&rdquo;
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2.5 pt-3 border-t border-line">
                      <label className="block text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted">
                        Assign to Book Chapter (Optional)
                      </label>
                      <input
                        type="text"
                        value={liveLookup.targetChapter}
                        onChange={(e) =>
                          setLiveLookup((prev) => (prev ? { ...prev, targetChapter: e.target.value } : prev))
                        }
                        list="story-chapters-list"
                        placeholder="e.g. Session 4"
                        className="w-full bg-bg-alt border border-line rounded-lg px-3 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
                      />
                      <datalist id="story-chapters-list">
                        {chaptersList.map((ch) => (
                          <option key={ch.id} value={ch.name} />
                        ))}
                      </datalist>

                      <button
                        type="button"
                        onClick={handleAddLookupWordToLibrary}
                        disabled={liveLookup.saving}
                        className="w-full py-2.5 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 transition-opacity flex items-center justify-center gap-1.5"
                      >
                        {liveLookup.saving ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <BookPlus className="w-4 h-4" />
                        )}
                        <span>{liveLookup.saving ? 'Saving...' : 'Add Word to Library'}</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : selectedWord ? (
              <div className="bento-card rounded-2xl p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded bg-bg-alt border border-line text-[10px] font-mono font-semibold text-ink-2">
                      {selectedWord.level || 'A1'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-bg-alt border border-line text-[10px] font-mono uppercase text-ink-muted">
                      {selectedWord.part_of_speech || 'noun'}
                    </span>
                    {selectedWord.chapter && (
                      <span className="px-2 py-0.5 rounded bg-bg-alt border border-line text-[10px] font-mono text-ink-muted">
                        {selectedWord.chapter}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleFav(selectedWord)}
                    className={`p-1.5 rounded-md transition-colors ${
                      selectedWord.is_favorite ? 'text-ink' : 'text-ink-muted hover:text-ink'
                    }`}
                    title={selectedWord.is_favorite ? 'Remove favorite' : 'Star word'}
                  >
                    <Star className={`w-4 h-4 ${selectedWord.is_favorite ? 'fill-ink' : ''}`} />
                  </button>
                </div>

                <div>
                  <h3 className="font-display text-3xl font-bold text-ink capitalize tracking-tight">
                    {selectedWord.word}
                  </h3>
                  {selectedWord.phonetic && (
                    <p className="font-mono text-xs text-ink-muted mt-1">{selectedWord.phonetic}</p>
                  )}

                  <div className="flex items-center gap-2 mt-3.5">
                    <button
                      type="button"
                      onClick={() => speak(selectedWord.word)}
                      className={`px-3 py-1.5 rounded-lg bg-bg-alt border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                        isSpeaking ? 'border-ink text-ink' : 'border-line text-ink-2 hover:text-ink'
                      }`}
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Pronounce</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => speakSlow(selectedWord.word)}
                      className="px-3 py-1.5 rounded-lg bg-bg-alt border border-line text-xs font-medium text-ink-muted hover:text-ink flex items-center gap-1.5 transition-colors"
                    >
                      <Snail className="w-3.5 h-3.5" />
                      <span>Slow</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGraphWord(selectedWord.word)}
                      className="px-3 py-1.5 rounded-lg bg-bg-alt border border-line text-xs font-medium text-ink-2 hover:text-ink flex items-center gap-1.5 transition-colors"
                      title="Open Word Constellation Graph"
                    >
                      <GitFork className="w-3.5 h-3.5" />
                      <span>Constellation</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-3.5 pt-3 border-t border-line">
                  <div>
                    <p className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted mb-1">
                      Definition
                    </p>
                    <p className="text-sm text-ink leading-relaxed">{selectedWord.meaning}</p>
                  </div>

                  {selectedWord.roots && (
                    <div>
                      <p className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted mb-1">
                        Root Origin
                      </p>
                      <p className="text-xs font-mono text-ink-2 bg-bg-alt px-2.5 py-1.5 rounded border border-line inline-block">
                        {selectedWord.roots}
                      </p>
                    </div>
                  )}

                  {selectedWord.translation && (
                    <div>
                      <p className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted mb-1">
                        Translation
                      </p>
                      <p className="text-sm font-semibold text-ink">{selectedWord.translation}</p>
                    </div>
                  )}

                  {selectedWord.example && (
                    <div>
                      <p className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted mb-1">
                        Example Sentence
                      </p>
                      <p className="text-xs italic text-ink-2 bg-bg-alt p-3 rounded-lg border border-line leading-relaxed">
                        &ldquo;{selectedWord.example}&rdquo;
                      </p>
                    </div>
                  )}
                </div>

                <div className="pt-2">
                  {practicedIds.has(selectedWord.id) ? (
                    <div className="w-full py-2.5 rounded-lg bg-bg-alt border border-line text-xs font-semibold text-ink flex items-center justify-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Recorded in Review Progress</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleMarkPracticed(selectedWord)}
                      className="w-full py-2.5 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 transition-opacity flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Mark Practiced (+10 XP)</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="bento-card rounded-2xl p-8 text-center text-xs text-ink-muted leading-relaxed">
                Click <strong className="text-ink">any word</strong> in this passage to see its live dictionary definition, pronunciation, and add it straight to your vocabulary library.
              </div>
            )}
          </div>
        </div>
      )}

      {graphWord && (
        <WordConstellationModal
          initialWord={graphWord}
          onClose={() => setGraphWord(null)}
        />
      )}
    </div>
  )
}
