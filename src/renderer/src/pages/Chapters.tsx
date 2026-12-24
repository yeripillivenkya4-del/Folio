import React, { useState, useEffect, useMemo, lazy, Suspense } from 'react'
import { createPortal } from 'react-dom'
import {
  BookOpen,
  Plus,
  Play,
  ArrowLeft,
  Trash2,
  GitBranch,
  Search,
  Volume2,
  ClipboardList,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Edit3,
  X,
  Download,
  Sparkles,
  Loader2,
  Link2Off,
  AlertTriangle
} from 'lucide-react'
import { ChapterSummary, RootEntry, Word } from '../../../shared/types'
import { CEFR_LEVELS } from '../../../shared/constants'
import { WordCard } from '../components/WordCard'
import { Flashcard } from '../components/Flashcard'
import { useWordStore } from '../store/useWordStore'
import { useStatsStore } from '../store/useStatsStore'
import { useSettingsStore } from '../store/useSettingsStore'
import { useSpeech } from '../hooks/useSpeech'

const AddWordModal = lazy(() =>
  import('../components/AddWordModal').then((m) => ({ default: m.AddWordModal }))
)
const AddRootModal = lazy(() =>
  import('../components/AddRootModal').then((m) => ({ default: m.AddRootModal }))
)
const BookScannerPanel = lazy(() =>
  import('../components/BookScannerPanel').then((m) => ({ default: m.BookScannerPanel }))
)
const RootFamilyTreeModal = lazy(() =>
  import('../components/RootFamilyTreeModal').then((m) => ({ default: m.RootFamilyTreeModal }))
)

interface RootQuestion {
  prompt: string
  hintWord?: string
  correctRoot: string
  correctMeaning: string
  options: Array<{ root: string; meaning: string }>
}

export const Chapters: React.FC = () => {
  const { addWord, updateWord, deleteWord, submitReview } = useWordStore()
  const { loadStats } = useStatsStore()
  const { workspaceVersion } = useSettingsStore()
  const { speak } = useSpeech()

  const [activeTab, setActiveTab] = useState<'chapters' | 'roots' | 'drill' | 'scanner'>('chapters')
  const [chapters, setChapters] = useState<ChapterSummary[]>([])
  const [bookFilter, setBookFilter] = useState<string>('ALL')
  const [roots, setRoots] = useState<RootEntry[]>([])

  // Selected Chapter detail
  const [selectedChapter, setSelectedChapter] = useState<ChapterSummary | null>(null)
  const [chapterWords, setChapterWords] = useState<Word[]>([])
  const [studying, setStudying] = useState(false)
  const [studyIdx, setStudyIdx] = useState(0)

  // New / Edit chapter form
  const [chapterFormOpen, setChapterFormOpen] = useState(false)
  const [editingChapterId, setEditingChapterId] = useState<number | null>(null)
  const [formName, setFormName] = useState('')
  const [formSubtitle, setFormSubtitle] = useState('')
  const [formBook, setFormBook] = useState('')

  // Bulk paste words into chapter
  const [bulkOpen, setBulkOpen] = useState(false)
  const [bulkText, setBulkText] = useState('')
  const [bulkLevel, setBulkLevel] = useState('B1')
  const [bulkPos, setBulkPos] = useState('noun')
  const [bulkStatus, setBulkStatus] = useState<string | null>(null)
  const [bulkLoading, setBulkLoading] = useState(false)

  // Add / Edit Word modal inside chapter
  const [modalOpen, setModalOpen] = useState(false)
  const [editingWord, setEditingWord] = useState<Word | null>(null)

  // Root explorer
  const [rootSearch, setRootSearch] = useState('')
  const [rootChapterFilter, setRootChapterFilter] = useState('ALL')
  const [activeRoot, setActiveRoot] = useState<RootEntry | null>(null)

  // Chapter enrichment & export feedback
  const [enrichLoading, setEnrichLoading] = useState(false)
  const [chapterStatusMsg, setChapterStatusMsg] = useState<string | null>(null)
  const [chapterQuery, setChapterQuery] = useState('')

  // Root Word Modal & Auto-detection state
  const [rootModalOpen, setRootModalOpen] = useState(false)
  const [rootAutoDetectLoading, setRootAutoDetectLoading] = useState(false)
  const [modalDefaultRoots, setModalDefaultRoots] = useState('')
  const [modalDefaultChapter, setModalDefaultChapter] = useState('')
  const [rootModalInitialRoot, setRootModalInitialRoot] = useState('')
  const [rootModalInitialMeaning, setRootModalInitialMeaning] = useState('')
  const [rootModalDefaultChapter, setRootModalDefaultChapter] = useState('')
  const [visualTreeOpen, setVisualTreeOpen] = useState(false)
  const [exportingAnki, setExportingAnki] = useState(false)
  const [rootDeleteModal, setRootDeleteModal] = useState<RootEntry | null>(null)
  const [rootDeleteBusy, setRootDeleteBusy] = useState(false)

  // Dynamic Root Drill state
  const [drillChapter, setDrillChapter] = useState('ALL')
  const [drillLimit, setDrillLimit] = useState<number>(8)
  const [drillQuestions, setDrillQuestions] = useState<RootQuestion[]>([])
  const [drillIdx, setDrillIdx] = useState(0)
  const [drillSelected, setDrillSelected] = useState<string | null>(null)
  const [drillScore, setDrillScore] = useState(0)
  const [drillFinished, setDrillFinished] = useState(false)

  const loadData = async (rChapter = rootChapterFilter) => {
    if (!window.api) return
    const [chList, rootList] = await Promise.all([
      window.api.getChapters(),
      window.api.getEtymologyRoots(rChapter)
    ])
    setChapters(chList)
    const cleanRoots = rootList.filter((r) => r.root && r.root.trim().length > 0 && !/^[:=\d\W]+$/.test(r.root.trim()))
    setRoots(cleanRoots)
    if (cleanRoots.length > 0) {
      const match = activeRoot
        ? cleanRoots.find((r) => r.root.toLowerCase() === activeRoot.root.toLowerCase())
        : null
      setActiveRoot(match || cleanRoots[0])
    } else {
      setActiveRoot(null)
    }
  }

  useEffect(() => {
    setSelectedChapter(null)
    setChapterWords([])
    setStudying(false)
    setBookFilter('ALL')
    loadData('ALL')
  }, [workspaceVersion])

  useEffect(() => {
    loadData(rootChapterFilter)
  }, [rootChapterFilter])

  useEffect(() => {
    if (activeTab === 'roots') {
      loadData(rootChapterFilter)
    }
  }, [activeTab])

  const uniqueBooks = useMemo(() => {
    const set = new Set<string>()
    for (const c of chapters) {
      if (c.book_name?.trim()) set.add(c.book_name.trim())
    }
    return Array.from(set)
  }, [chapters])

  const visibleChapters = useMemo(() => {
    if (bookFilter === 'ALL') return chapters
    return chapters.filter((c) => c.book_name === bookFilter)
  }, [chapters, bookFilter])

  const openChapter = async (ch: ChapterSummary, startStudy = false) => {
    if (!window.api) return
    const words = await window.api.getWordsByChapter(ch.name)
    setSelectedChapter(ch)
    setChapterWords(words)
    setStudying(startStudy && words.length > 0)
    setStudyIdx(0)
    setBulkOpen(false)
    setBulkStatus(null)
    setChapterStatusMsg(null)
    setChapterQuery('')
  }

  const refreshSelectedChapter = async () => {
    if (!selectedChapter || !window.api) return
    const words = await window.api.getWordsByChapter(selectedChapter.name)
    setChapterWords(words)
    await loadData()
    useWordStore.getState().searchLibrary().catch(() => {})
    useWordStore.getState().loadTodayWords().catch(() => {})
  }

  const needsEnrichment = (w: Word) =>
    !w.translation?.trim() ||
    !w.example?.trim() ||
    !w.phonetic?.trim() ||
    !w.meaning?.trim() ||
    w.meaning.startsWith('Word derived from root')

  const enrichWordsBatch = async (candidates: Word[]): Promise<number> => {
    if (!window.api?.lookupWord || candidates.length === 0) return 0
    let updatedCount = 0
    for (const w of candidates) {
      const looked = await window.api.lookupWord(w.word).catch(() => null)
      if (!looked) continue
      const patch: Partial<Word> & { id: number } = { id: w.id }
      let changed = false
      if (
        (!w.meaning?.trim() || w.meaning.startsWith('Word derived from root')) &&
        looked.meaning?.trim()
      ) {
        patch.meaning = looked.meaning.trim()
        changed = true
      }
      if (!w.translation?.trim() && looked.translation?.trim()) {
        patch.translation = looked.translation.trim()
        changed = true
      }
      if (!w.example?.trim()) {
        let resolvedExample = looked.example?.trim() || ''
        if (!resolvedExample) {
          try {
            const exRes = await fetch(
              `https://api.tatoeba.org/unstable/sentences?lang=eng&q=${encodeURIComponent(w.word.trim().toLowerCase())}&sort=relevance`
            )
            if (exRes.ok) {
              const exData = await exRes.json()
              const texts = (exData?.data || [])
                .map((item: any) => String(item?.text || '').trim())
                .filter((t: string) => t.length >= 12 && t.length <= 160)
              if (texts.length > 0) {
                resolvedExample = texts.find((t: string) => t.length >= 25 && t.length <= 130) || texts[0]
              }
            }
          } catch {
            // Ignore
          }
        }
        if (resolvedExample) {
          patch.example = resolvedExample
          changed = true
        }
      }
      if (!w.phonetic?.trim() && looked.phonetic?.trim()) {
        patch.phonetic = looked.phonetic.trim()
        changed = true
      }
      if (!w.part_of_speech?.trim() && looked.part_of_speech?.trim()) {
        patch.part_of_speech = looked.part_of_speech.trim()
        changed = true
      }
      if (looked.level?.trim() && (!w.level?.trim() || w.level === 'B2')) {
        patch.level = looked.level.trim() as Word['level']
        changed = true
      }
      if (!w.related_words?.trim() && looked.synonyms?.trim()) {
        patch.related_words = looked.synonyms.trim()
        changed = true
      }
      if (changed) {
        await updateWord(patch)
        updatedCount++
      }
    }
    return updatedCount
  }

  const handleEnrichMissing = async () => {
    if (!selectedChapter || !window.api?.lookupWord || enrichLoading) return
    const candidates = chapterWords.filter(needsEnrichment)
    if (candidates.length === 0) {
      setChapterStatusMsg('All words in this chapter already have complete definitions, translations, examples, and phonetics.')
      return
    }
    setEnrichLoading(true)
    setChapterStatusMsg(`Looking up details for ${candidates.length} word(s)...`)
    try {
      const updatedCount = await enrichWordsBatch(candidates)
      await refreshSelectedChapter()
      setChapterStatusMsg(
        updatedCount > 0
          ? `Enriched ${updatedCount} word${updatedCount === 1 ? '' : 's'} with live dictionary & translation details.`
          : 'No additional dictionary or translation fields were found for the missing items.'
      )
    } finally {
      setEnrichLoading(false)
    }
  }

  const handleExportChapterCsv = () => {
    if (!selectedChapter || chapterWords.length === 0) return
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const headers = [
      'word',
      'phonetic',
      'part_of_speech',
      'level',
      'meaning',
      'translation',
      'example',
      'roots',
      'related_words',
      'chapter'
    ]
    const rows = chapterWords.map((w) =>
      [
        w.word,
        w.phonetic,
        w.part_of_speech,
        w.level,
        w.meaning,
        w.translation,
        w.example,
        w.roots,
        w.related_words,
        w.chapter || selectedChapter.name
      ]
        .map(esc)
        .join(',')
    )
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${selectedChapter.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleExportAnki = async () => {
    if (!window.api?.exportAnkiDeck) return
    setExportingAnki(true)
    try {
      const res = await window.api.exportAnkiDeck({
        chapter: selectedChapter?.name
      })
      if (res?.tsvContent) {
        const blob = new Blob([res.tsvContent], { type: 'text/tab-separated-values;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = res.filename || 'LexiLearn_Anki_Deck.tsv'
        a.click()
        URL.revokeObjectURL(url)
        setChapterStatusMsg(`Exported ${res.wordCount} words to Anki TSV (${res.filename})!`)
      }
    } catch {
      setChapterStatusMsg('Failed to export Anki deck.')
    } finally {
      setExportingAnki(false)
    }
  }

  const openNewChapterForm = () => {
    setEditingChapterId(null)
    setFormName('')
    setFormSubtitle('')
    setFormBook(uniqueBooks[0] || '')
    setChapterFormOpen(true)
  }

  const openEditChapterForm = (ch: ChapterSummary, e?: React.MouseEvent) => {
    e?.stopPropagation()
    setEditingChapterId(ch.id)
    setFormName(ch.name)
    setFormSubtitle(ch.subtitle || '')
    setFormBook(ch.book_name || '')
    setChapterFormOpen(true)
  }

  const handleSaveChapter = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formName.trim() || !window.api) return
    try {
      if (editingChapterId) {
        const updated = await window.api.updateChapter(
          editingChapterId,
          formName.trim(),
          formSubtitle.trim(),
          formBook.trim()
        )
        setChapterFormOpen(false)
        await loadData()
        if (updated && selectedChapter?.id === editingChapterId) {
          openChapter(updated, false)
        }
      } else {
        const created = await window.api.createChapter(
          formName.trim(),
          formSubtitle.trim(),
          formBook.trim()
        )
        setChapterFormOpen(false)
        await loadData()
        openChapter(created, false)
      }
    } catch {
      alert('A chapter with this name already exists.')
    }
  }

  const handleDeleteChapter = async (chId: number, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!window.api) return
    if (window.confirm('Remove this chapter heading? Words inside stay safe in your Word Library.')) {
      await window.api.deleteChapter(chId)
      if (selectedChapter?.id === chId) {
        setSelectedChapter(null)
      }
      await loadData()
    }
  }

  const handleBulkAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedChapter || !bulkText.trim() || !window.api) return

    setBulkLoading(true)
    setBulkStatus('Looking up any missing word definitions...')

    try {
      const rawLines = bulkText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)

      const enrichedLines = await Promise.all(
        rawLines.map(async (line) => {
          const hasSeparator = line.includes('|') || line.includes(' - ') || line.includes(',')
          if (!hasSeparator && window.api?.lookupWord) {
            const cleanWord = line.toLowerCase()
            const lookedUp = await window.api.lookupWord(cleanWord).catch(() => null)
            if (lookedUp && lookedUp.meaning) {
              const safeMeaning = lookedUp.meaning.replace(/\|/g, '/')
              const safeExample = (lookedUp.example || '').replace(/\|/g, '/')
              const safeRelated = (lookedUp.synonyms || '').replace(/\|/g, ',')
              const safeTranslation = (lookedUp.translation || '').replace(/\|/g, '/')
              const pos = lookedUp.part_of_speech || bulkPos
              const phonetic = (lookedUp.phonetic || '').replace(/\|/g, '')
              return `${cleanWord} |  | ${safeMeaning} | ${safeExample} | ${safeRelated} | ${bulkLevel} | ${pos} | ${phonetic} | ${safeTranslation}`
            }
          }
          return line
        })
      )

      const res = await window.api.bulkAddWordsToChapter(
        selectedChapter.name,
        enrichedLines.join('\n'),
        {
          defaultLevel: bulkLevel,
          defaultPos: bulkPos
        }
      )
      const skipped = rawLines.length - (res.added + res.updated)
      setBulkStatus(
        `Added ${res.added} new, updated ${res.updated} existing words in ${selectedChapter.name}.${
          skipped > 0 ? ` (${skipped} could not be resolved — add meaning after a hyphen or pipe.)` : ''
        }`
      )
      setBulkText('')
      await refreshSelectedChapter()
    } finally {
      setBulkLoading(false)
    }
  }

  const handleSaveWord = async (wordData: Partial<Word>) => {
    if (editingWord) {
      await updateWord({ ...wordData, id: editingWord.id })
    } else {
      await addWord({ ...wordData, chapter: wordData.chapter || selectedChapter?.name })
    }
    await refreshSelectedChapter()
    await loadData(rootChapterFilter)
  }

  const handleSaveRoot = async (data: {
    chapterName: string
    rootName: string
    rootMeaning: string
    origin?: string
    words: string[]
  }) => {
    if (!window.api?.addRootToChapter) return
    const res = await window.api.addRootToChapter(data)
    await refreshSelectedChapter()
    await loadData(rootChapterFilter)

    const targetNames = new Set(data.words.map((w) => w.trim().toLowerCase()).filter(Boolean))
    let enrichedCount = 0
    if (targetNames.size > 0 && window.api.getWordsByChapter && window.api.lookupWord) {
      const chWords = await window.api.getWordsByChapter(data.chapterName).catch(() => [])
      const candidates = chWords.filter(
        (w) => targetNames.has(w.word.trim().toLowerCase()) && needsEnrichment(w)
      )
      if (candidates.length > 0) {
        setChapterStatusMsg(
          `Root "${data.rootName}" saved! Auto-filling definitions & translations for ${candidates.length} word(s)...`
        )
        enrichedCount = await enrichWordsBatch(candidates)
        await refreshSelectedChapter()
        await loadData(rootChapterFilter)
      }
    }

    setChapterStatusMsg(
      `Root "${data.rootName}" (${data.rootMeaning}) saved! Updated ${res.updated}, added ${res.added} word(s)${
        enrichedCount > 0 ? `, and auto-filled ${enrichedCount} with definitions & translations` : ''
      } in "${data.chapterName}".`
    )
  }

  const handleAddWordToActiveRoot = (rootEntry: RootEntry) => {
    setEditingWord(null)
    const rootToken = `${rootEntry.root}${rootEntry.meaning ? ` (${rootEntry.meaning})` : ''}`
    const targetChapter =
      rootEntry.words[0]?.chapter ||
      selectedChapter?.name ||
      (rootChapterFilter !== 'ALL' ? rootChapterFilter : chapters[0]?.name || '')
    setModalDefaultRoots(rootToken)
    setModalDefaultChapter(targetChapter)
    setModalOpen(true)
  }

  const handleEditActiveRoot = (rootEntry: RootEntry) => {
    setRootModalInitialRoot(rootEntry.root)
    setRootModalInitialMeaning(rootEntry.meaning)
    const targetChapter =
      rootEntry.words[0]?.chapter ||
      selectedChapter?.name ||
      (rootChapterFilter !== 'ALL' ? rootChapterFilter : chapters[0]?.name || '')
    setRootModalDefaultChapter(targetChapter)
    setRootModalOpen(true)
  }

  const openNewRootModal = (presetChapter?: string) => {
    setRootModalInitialRoot('')
    setRootModalInitialMeaning('')
    setRootModalDefaultChapter(
      presetChapter ||
      selectedChapter?.name ||
      (rootChapterFilter !== 'ALL' ? rootChapterFilter : chapters[0]?.name || '')
    )
    setRootModalOpen(true)
  }

  const handleDeleteRoot = async (mode: 'unlink' | 'delete_words') => {
    if (!rootDeleteModal || !window.api?.deleteRoot) return
    setRootDeleteBusy(true)
    try {
      const targetRoot = rootDeleteModal.root
      const chFilter = rootChapterFilter !== 'ALL' ? rootChapterFilter : undefined
      const res = await window.api.deleteRoot(targetRoot, mode, chFilter)
      setRootDeleteModal(null)
      if (activeRoot?.root.toLowerCase() === targetRoot.toLowerCase()) {
        setActiveRoot(null)
      }
      await loadData(rootChapterFilter)
      if (selectedChapter && window.api?.getWordsByChapter) {
        const updatedWords = await window.api.getWordsByChapter(selectedChapter.name)
        setChapterWords(updatedWords)
      }
      useWordStore.getState().searchLibrary().catch(() => {})
      loadStats()
      setChapterStatusMsg(
        mode === 'delete_words'
          ? `Deleted root "${targetRoot}" and ${res.deletedWords} connected word${res.deletedWords === 1 ? '' : 's'}.`
          : `Unlinked root "${targetRoot}" from ${res.affectedWords} word${res.affectedWords === 1 ? '' : 's'} (words preserved).`
      )
      setTimeout(() => setChapterStatusMsg(null), 4000)
    } finally {
      setRootDeleteBusy(false)
    }
  }

  const handleUnlinkWordFromRoot = async (wordId: number, rootName: string) => {
    if (!window.api?.unlinkWordFromRoot) return
    await window.api.unlinkWordFromRoot(wordId, rootName)
    await loadData(rootChapterFilter)
    if (selectedChapter && window.api?.getWordsByChapter) {
      const updatedWords = await window.api.getWordsByChapter(selectedChapter.name)
      setChapterWords(updatedWords)
    }
    useWordStore.getState().searchLibrary().catch(() => {})
  }

  const handleDeleteRootWord = async (w: Word) => {
    if (!window.confirm(`Permanently delete "${w.word}" from your library and root family?`)) return
    await deleteWord(w.id)
    await loadData(rootChapterFilter)
    if (selectedChapter && window.api?.getWordsByChapter) {
      const updatedWords = await window.api.getWordsByChapter(selectedChapter.name)
      setChapterWords(updatedWords)
    }
    loadStats()
  }

  const handleAutoDetectRoots = async (chName?: string) => {
    const targetChapter = chName || selectedChapter?.name || (rootChapterFilter !== 'ALL' ? rootChapterFilter : undefined)
    if (!window.api?.autoDetectRoots) return
    setRootAutoDetectLoading(true)
    try {
      const res = await window.api.autoDetectRoots(targetChapter)
      await refreshSelectedChapter()
      await loadData(rootChapterFilter)
      if (res.enriched > 0) {
        setChapterStatusMsg(
          `Detected Latin/Greek roots for ${res.enriched} word(s) across ${res.scanned} scanned item(s): ${res.detectedRoots.slice(0, 3).join(', ')}${res.detectedRoots.length > 3 ? '...' : ''}`
        )
      } else {
        setChapterStatusMsg(
          `Scanned ${res.scanned} word(s). No unassigned roots were detected, or words already have roots assigned.`
        )
      }
    } finally {
      setRootAutoDetectLoading(false)
    }
  }

  const handleDeleteWord = async (id: number) => {
    if (window.confirm('Delete this word from your library?')) {
      await deleteWord(id)
      await refreshSelectedChapter()
    }
  }

  const handleRateCard = async (quality: number) => {
    const current = chapterWords[studyIdx]
    if (current) {
      await submitReview(current.id, quality, 'flashcard')
    }
    if (studyIdx + 1 < chapterWords.length) {
      setStudyIdx((i) => i + 1)
    } else {
      setStudying(false)
      setStudyIdx(0)
      loadStats()
      refreshSelectedChapter()
    }
  }

  const filteredRoots = useMemo(() => {
    const q = rootSearch.trim().toLowerCase()
    if (!q) return roots
    return roots.filter(
      (r) =>
        r.root.toLowerCase().includes(q) ||
        r.meaning.toLowerCase().includes(q) ||
        r.words.some((w) => w.word.toLowerCase().includes(q))
    )
  }, [roots, rootSearch])

  const startRootDrill = async (chFilter = drillChapter, countLim = drillLimit) => {
    if (!window.api) return
    const scopedRoots = await window.api.getEtymologyRoots(chFilter)
    const validRoots = scopedRoots.filter((r) => r.meaning && r.meaning.trim().length > 0)
    if (validRoots.length < 2) {
      setDrillQuestions([])
      return
    }

    const poolSize = countLim <= 0 ? validRoots.length : Math.min(countLim, validRoots.length)
    const shuffled = [...validRoots].sort(() => Math.random() - 0.5).slice(0, poolSize)

    const generated: RootQuestion[] = shuffled.map((target) => {
      const distractorPool = roots.filter((r) => r.meaning && r.root.toLowerCase() !== target.root.toLowerCase())
      const distractors = distractorPool.sort(() => Math.random() - 0.5).slice(0, 3)

      const options = [target, ...distractors]
        .map((r) => ({ root: r.root, meaning: r.meaning }))
        .sort(() => Math.random() - 0.5)

      const sampleWord = target.words[0]?.word
      return {
        prompt: `Which root means "${target.meaning}"?`,
        hintWord: sampleWord,
        correctRoot: target.root,
        correctMeaning: target.meaning,
        options
      }
    })

    setDrillQuestions(generated)
    setDrillIdx(0)
    setDrillSelected(null)
    setDrillScore(0)
    setDrillFinished(false)
  }

  useEffect(() => {
    if (activeTab === 'drill' && roots.length >= 2) {
      startRootDrill(drillChapter, drillLimit)
    }
  }, [activeTab, drillChapter, drillLimit])

  const currentDrill = drillQuestions[drillIdx]

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 sm:space-y-7 animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-line">
        <div>
          {activeTab === 'chapters' && selectedChapter && (
            <button
              type="button"
              onClick={() => {
                setSelectedChapter(null)
                setStudying(false)
                setBulkOpen(false)
              }}
              className="text-xs font-medium text-ink-muted hover:text-ink flex items-center gap-1.5 mb-2 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Chapters</span>
            </button>
          )}
          <h1 className="hidden md:block font-display text-3xl font-bold text-ink tracking-tight">
            {activeTab === 'chapters' && selectedChapter ? selectedChapter.name : 'Book Chapters & Roots'}
          </h1>
          <p className="hidden md:block text-sm text-ink-muted mt-1">
            {activeTab === 'chapters' && selectedChapter
              ? `${selectedChapter.book_name || 'Book'} · ${chapterWords.length} words`
              : 'Organize chapter-wise vocabulary, Greek/Latin roots, and word families'}
          </p>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="flex items-center gap-1 bg-bg-alt border border-line p-1 rounded-lg self-start sm:self-auto overflow-x-auto max-w-full scrollbar-none shrink-0">
          {[
            { id: 'chapters' as const, label: 'Chapters' },
            { id: 'roots' as const, label: `Roots (${roots.length})` },
            { id: 'drill' as const, label: 'Root Drill' },
            { id: 'scanner' as const, label: 'Book / PDF Scanner' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? 'bg-accent text-accent-contrast font-semibold'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: CHAPTERS */}
      {activeTab === 'chapters' && (
        <>
          {/* Action bar for Chapters */}
          {!selectedChapter ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {uniqueBooks.length > 0 && (
                  <select
                    value={bookFilter}
                    onChange={(e) => setBookFilter(e.target.value)}
                    className="h-9 bg-surface border border-line text-ink text-xs font-medium rounded-lg px-3 focus:outline-none focus:border-ink/40 cursor-pointer"
                  >
                    <option value="ALL">All Books ({chapters.length})</option>
                    {uniqueBooks.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                )}
              </div>

              <button
                type="button"
                onClick={openNewChapterForm}
                className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 transition-opacity flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Chapter / Session</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-ink-muted font-mono">
                <span>{selectedChapter.subtitle || 'Chapter vocabulary collection'}</span>
                <button
                  type="button"
                  onClick={() => openEditChapterForm(selectedChapter)}
                  className="p-1 rounded hover:bg-surface text-ink-muted hover:text-ink transition-colors"
                  title="Edit chapter details"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {chapterWords.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={handleEnrichMissing}
                      disabled={enrichLoading}
                      className="px-3 py-2 rounded-lg bg-surface border border-line hover:border-ink/40 text-xs font-medium text-ink flex items-center gap-1.5 transition-colors disabled:opacity-50"
                      title="Fill missing translations, examples, and phonetics via live dictionary & translation lookup"
                    >
                      {enrichLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>{enrichLoading ? 'Enriching...' : 'Enrich Missing'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportChapterCsv}
                      className="px-3 py-2 rounded-lg bg-surface border border-line hover:border-ink/40 text-xs font-medium text-ink flex items-center gap-1.5 transition-colors"
                      title="Download chapter words as CSV"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportAnki}
                      disabled={exportingAnki}
                      className="px-3 py-2 rounded-lg bg-surface border border-line hover:border-ink/40 text-xs font-medium text-ink flex items-center gap-1.5 transition-colors disabled:opacity-50"
                      title="Export chapter words to standard Anki TSV format"
                    >
                      {exportingAnki ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>Anki Export</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setBulkOpen((b) => !b)}
                  className="px-3.5 py-2 rounded-lg bg-surface border border-line hover:border-ink/40 text-xs font-medium text-ink flex items-center gap-1.5 transition-colors"
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  <span>{bulkOpen ? 'Close Bulk Import' : 'Bulk Paste Words'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingWord(null)
                    setModalDefaultRoots('')
                    setModalOpen(true)
                  }}
                  className="px-3.5 py-2 rounded-lg bg-surface border border-line hover:border-ink/40 text-xs font-medium text-ink flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Word</span>
                </button>
                <button
                  type="button"
                  onClick={() => openNewRootModal(selectedChapter?.name)}
                  className="px-3 py-2 rounded-lg bg-surface border border-line hover:border-ink/40 text-xs font-medium text-ink flex items-center gap-1.5 transition-colors"
                  title="Add or link etymology root in this chapter"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Add Root</span>
                </button>
                {chapterWords.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleAutoDetectRoots(selectedChapter.name)}
                    disabled={rootAutoDetectLoading}
                    className="px-3 py-2 rounded-lg bg-surface border border-line hover:border-ink/40 text-xs font-medium text-ink flex items-center gap-1.5 transition-colors disabled:opacity-50"
                    title="Scan chapter words and auto-assign Latin & Greek roots"
                  >
                    {rootAutoDetectLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <GitBranch className="w-3.5 h-3.5" />
                    )}
                    <span>{rootAutoDetectLoading ? 'Detecting...' : 'Detect Roots'}</span>
                  </button>
                )}
                {chapterWords.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setStudying((s) => !s)
                      setStudyIdx(0)
                    }}
                    className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 transition-opacity flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{studying ? 'Exit Study' : 'Study Chapter'}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {chapterStatusMsg && (
            <div className="px-4 py-2.5 rounded-xl bg-bg-alt border border-line flex items-center justify-between gap-3 text-xs text-ink-2">
              <span>{chapterStatusMsg}</span>
              <button
                type="button"
                onClick={() => setChapterStatusMsg(null)}
                className="text-ink-muted hover:text-ink"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Create / Edit Chapter Form */}
          {chapterFormOpen && (
            <form onSubmit={handleSaveChapter} className="bento-card rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-ink">
                  {editingChapterId ? 'Edit Chapter' : 'Create New Chapter / Session'}
                </h2>
                <button type="button" onClick={() => setChapterFormOpen(false)} className="text-ink-muted hover:text-ink">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  autoFocus
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Chapter / Session name *"
                  className="bg-bg-alt border border-line rounded-lg px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
                />
                <input
                  type="text"
                  value={formSubtitle}
                  onChange={(e) => setFormSubtitle(e.target.value)}
                  placeholder="Theme (e.g. Doctors & Specialists)"
                  className="bg-bg-alt border border-line rounded-lg px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
                />
                <input
                  type="text"
                  value={formBook}
                  onChange={(e) => setFormBook(e.target.value)}
                  placeholder="Book title (e.g. Word Power Made Easy)"
                  className="bg-bg-alt border border-line rounded-lg px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setChapterFormOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-ink-muted hover:text-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85"
                >
                  {editingChapterId ? 'Save Changes' : 'Create Chapter'}
                </button>
              </div>
            </form>
          )}

          {/* Selected Chapter Study Mode */}
          {selectedChapter && studying && chapterWords[studyIdx] ? (
            <div className="space-y-6">
              <div className="max-w-xl mx-auto space-y-2">
                <div className="flex justify-between text-xs text-ink-muted font-mono">
                  <span>CARD {studyIdx + 1} OF {chapterWords.length}</span>
                  <span className="text-ink font-semibold">
                    {Math.round(((studyIdx + 1) / chapterWords.length) * 100)}%
                  </span>
                </div>
                <div className="w-full bg-bg-alt border border-line h-1.5 rounded-full overflow-hidden">
                  <div
                    className="bg-ink h-full rounded-full transition-all duration-300"
                    style={{ width: `${((studyIdx + 1) / chapterWords.length) * 100}%` }}
                  />
                </div>
              </div>
              <Flashcard
                word={chapterWords[studyIdx]}
                onRate={handleRateCard}
                showRatingButtons={true}
              />
            </div>
          ) : selectedChapter ? (
            /* Selected Chapter Detail & Bulk Paste */
            <div className="space-y-5">
              {bulkOpen && (
                <form onSubmit={handleBulkAdd} className="bento-card rounded-2xl p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-bold text-ink">
                        Bulk Add Words to {selectedChapter.name}
                      </h3>
                      <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                        Paste plain words (auto-looked up online) OR use <code className="font-mono text-ink bg-bg-alt px-1 rounded">word | roots | meaning | example</code> / <code className="font-mono text-ink bg-bg-alt px-1 rounded">word - meaning</code>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={bulkLevel}
                        onChange={(e) => setBulkLevel(e.target.value)}
                        className="bg-bg-alt border border-line text-ink text-xs rounded-lg px-2.5 py-1.5 focus:outline-none"
                        title="Default CEFR Level"
                      >
                        {CEFR_LEVELS.filter((l) => l !== 'ALL').map((l) => (
                          <option key={l} value={l}>{l}</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        list="bulk-pos-list"
                        value={bulkPos}
                        onChange={(e) => setBulkPos(e.target.value)}
                        placeholder="noun"
                        className="w-28 bg-bg-alt border border-line text-ink text-xs rounded-lg px-2.5 py-1.5 focus:outline-none"
                        title="Default Part of Speech"
                      />
                      <datalist id="bulk-pos-list">
                        {['noun', 'verb', 'adjective', 'adverb', 'idiom', 'phrase', 'phrasal verb', 'preposition'].map((p) => (
                          <option key={p} value={p} />
                        ))}
                      </datalist>
                    </div>
                  </div>
                  <textarea
                    rows={5}
                    required
                    value={bulkText}
                    onChange={(e) => setBulkText(e.target.value)}
                    placeholder={`internist | internus (inside) | Specialist in diagnosing internal organ conditions | The internist ordered routine tests.\npediatrician | paidos (child), iatreia (healing) | Doctor specializing in infant and child care`}
                    className="w-full bg-bg-alt border border-line rounded-lg p-3.5 text-xs font-mono text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40 leading-relaxed"
                  />
                  {bulkStatus && (
                    <p className="text-xs font-medium text-ink">{bulkStatus}</p>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={bulkLoading}
                      className="px-5 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 disabled:opacity-50"
                    >
                      {bulkLoading ? 'Looking up & Importing...' : 'Import Lines into Chapter'}
                    </button>
                  </div>
                </form>
              )}

              {chapterWords.length === 0 ? (
                <div className="bento-card rounded-2xl p-14 text-center space-y-3">
                  <BookOpen className="w-8 h-8 text-ink-muted mx-auto" />
                  <h3 className="font-display text-lg font-bold text-ink">No words in this chapter yet</h3>
                  <p className="text-sm text-ink-muted max-w-sm mx-auto">
                    Use &ldquo;Add Word&rdquo; or &ldquo;Bulk Paste Words&rdquo; to build this chapter from your book notes.
                  </p>
                </div>
              ) : (() => {
                const studiedCount = chapterWords.filter((w) => w.status && w.status !== 'new').length
                const masteredCount = chapterWords.filter((w) => w.status === 'mastered').length
                const easeList = chapterWords.filter((w) => (w.repetitions || 0) > 0).map((w) => w.ease_factor ?? 2.5)
                const avgEase = easeList.length > 0 ? (easeList.reduce((a, b) => a + b, 0) / easeList.length).toFixed(2) : '—'
                const q = chapterQuery.trim().toLowerCase()
                const filteredChapterWords = q
                  ? chapterWords.filter((w) =>
                      [w.word, w.meaning, w.translation, w.roots, w.related_words]
                        .filter(Boolean)
                        .some((field) => String(field).toLowerCase().includes(q))
                    )
                  : chapterWords

                return (
                  <div className="space-y-4">
                    <div className="bento-card rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-4 text-xs font-mono">
                        <span>
                          <strong className="text-ink">{chapterWords.length}</strong>{' '}
                          <span className="text-ink-muted">words</span>
                        </span>
                        <span>
                          <strong className="text-ink">{studiedCount}</strong>{' '}
                          <span className="text-ink-muted">studied</span>
                        </span>
                        <span>
                          <strong className="text-ink">{masteredCount}</strong>{' '}
                          <span className="text-ink-muted">mastered</span>
                        </span>
                        <span>
                          <span className="text-ink-muted">avg ease </span>
                          <strong className="text-ink">{avgEase}</strong>
                        </span>
                      </div>
                      <div className="relative w-full sm:w-64">
                        <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={chapterQuery}
                          onChange={(e) => setChapterQuery(e.target.value)}
                          placeholder="Filter words, roots, meanings..."
                          className="w-full h-8 pl-8 pr-3 bg-bg-alt border border-line rounded-lg text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {filteredChapterWords.map((w) => (
                        <WordCard
                          key={w.id}
                          word={w}
                          onEdit={(word) => {
                            setEditingWord(word)
                            setModalOpen(true)
                          }}
                          onDelete={handleDeleteWord}
                        />
                      ))}
                    </div>
                  </div>
                )
              })()}
            </div>
          ) : (
            /* Chapters Overview Grid */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleChapters.map((ch) => {
                const studiedPct = ch.totalWords
                  ? Math.round((ch.learnedWords / ch.totalWords) * 100)
                  : 0
                return (
                  <div
                    key={ch.id}
                    onClick={() => openChapter(ch, false)}
                    className="bento-card bento-card-interactive rounded-xl p-5 flex flex-col justify-between gap-4 cursor-pointer group"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] font-mono uppercase tracking-widest text-ink-muted truncate block">
                          {ch.book_name || 'Book Chapter'}
                        </span>
                        <h3 className="font-display text-lg font-bold text-ink mt-0.5">{ch.name}</h3>
                        {ch.subtitle && (
                          <p className="text-xs text-ink-muted mt-1">{ch.subtitle}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-0.5 flex-shrink-0">
                        <button
                          type="button"
                          onClick={(e) => openEditChapterForm(ch, e)}
                          className="p-1.5 rounded-md text-ink-muted hover:text-ink hover:bg-bg-alt opacity-0 group-hover:opacity-100 transition-all"
                          title="Edit chapter"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteChapter(ch.id, e)}
                          className="p-1.5 rounded-md text-ink-muted hover:text-again hover:bg-again/10 opacity-0 group-hover:opacity-100 transition-all"
                          title="Remove chapter"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex justify-between text-[11px] font-mono text-ink-muted">
                        <span>{ch.learnedWords} / {ch.totalWords} studied</span>
                        <span>{ch.masteredWords} mastered</span>
                      </div>
                      <div className="w-full h-1.5 bg-bg-alt rounded-full overflow-hidden">
                        <div
                          className="h-full bg-ink rounded-full transition-all duration-300"
                          style={{ width: `${studiedPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-line" onClick={(e) => e.stopPropagation()}>
                      <span className="text-xs font-mono text-ink-2">{ch.totalWords} words</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openChapter(ch, false)}
                          className="px-3 py-1.5 rounded-md bg-bg-alt border border-line hover:border-ink/30 text-xs font-medium text-ink transition-colors"
                        >
                          Open
                        </button>
                        {ch.totalWords > 0 && (
                          <button
                            type="button"
                            onClick={() => openChapter(ch, true)}
                            className="px-3 py-1.5 rounded-md bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 transition-opacity flex items-center gap-1"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Study</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {/* TAB 2: ETYMOLOGY ROOT EXPLORER */}
      {activeTab === 'roots' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Root Index */}
          <div className="lg:col-span-5 bento-card rounded-2xl p-4 sm:p-5 space-y-3 min-w-0">
            {/* Header with Title and Add Root Button */}
            <div className="flex items-center justify-between gap-2 pb-1 border-b border-line">
              <div className="flex items-center gap-2 min-w-0">
                <GitBranch className="w-4 h-4 text-ink-muted shrink-0" />
                <h3 className="text-sm font-display font-bold text-ink truncate">Root Words</h3>
                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-bg-alt text-ink-muted border border-line shrink-0">
                  {filteredRoots.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => openNewRootModal()}
                className="px-3 py-1.5 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 transition-opacity flex items-center gap-1.5 shrink-0"
                title="Add new root word"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Root</span>
              </button>
            </div>

            {/* Responsive Filter Row: Search & Chapter Selector */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={rootSearch}
                  onChange={(e) => setRootSearch(e.target.value)}
                  placeholder="Search roots, meanings..."
                  className="w-full bg-bg-alt border border-line rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40 transition-colors"
                />
              </div>
              <select
                value={rootChapterFilter}
                onChange={(e) => setRootChapterFilter(e.target.value)}
                className="bg-bg-alt border border-line text-ink text-xs rounded-lg px-2.5 py-1.5 focus:outline-none shrink-0 w-28 sm:w-32 truncate"
              >
                <option value="ALL">All Chapters</option>
                {chapters.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>

            {filteredRoots.length === 0 ? (
              <div className="bento-card rounded-xl p-8 text-center space-y-3 bg-bg-alt/30 border border-line">
                <GitBranch className="w-8 h-8 text-ink-muted mx-auto" />
                <h4 className="font-display text-sm font-bold text-ink">No roots found</h4>
                <p className="text-xs text-ink-muted max-w-xs mx-auto">
                  Organize your words into Greek &amp; Latin root families or automatically detect roots across your chapters.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => openNewRootModal()}
                    className="px-3 py-1.5 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 transition-opacity flex items-center gap-1 shadow-xs"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Create Root</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAutoDetectRoots(rootChapterFilter !== 'ALL' ? rootChapterFilter : undefined)}
                    disabled={rootAutoDetectLoading}
                    className="px-3 py-1.5 rounded-lg bg-surface border border-line hover:border-ink/40 text-xs font-medium text-ink transition-colors flex items-center gap-1"
                  >
                    {rootAutoDetectLoading ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Sparkles className="w-3 h-3" />
                    )}
                    <span>Auto-Detect Roots</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5 max-h-[460px] overflow-y-auto pr-1">
                {filteredRoots.map((r) => {
                  const isSel = activeRoot?.root.toLowerCase() === r.root.toLowerCase()
                  return (
                    <div
                      key={r.root}
                      onClick={() => setActiveRoot(r)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setActiveRoot(r)
                        }
                      }}
                      className={`w-full p-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer group ${
                        isSel
                          ? 'bg-accent text-accent-contrast border-ink'
                          : 'bg-bg-alt/60 border-line text-ink hover:border-ink/30'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-sm font-bold truncate">{r.root}</p>
                        <p className={`text-xs truncate ${isSel ? 'text-accent-contrast/75' : 'text-ink-muted'}`}>
                          {r.meaning || 'Root family'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-[10px] font-mono px-2 py-0.5 rounded ${
                            isSel
                              ? 'bg-accent-contrast/15 text-accent-contrast'
                              : 'bg-surface border border-line text-ink-2'
                          }`}
                        >
                          {r.words.length}w
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setRootDeleteModal(r)
                          }}
                          className={`p-1 rounded-md transition-opacity opacity-0 group-hover:opacity-100 ${
                            isSel
                              ? 'text-accent-contrast/80 hover:text-accent-contrast hover:bg-accent-contrast/15'
                              : 'text-ink-muted hover:text-again hover:bg-again/10'
                          }`}
                          title={`Delete root "${r.root}"`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Right Connected Words */}
          <div className="lg:col-span-7">
            {activeRoot ? (
              <div className="bento-card rounded-2xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-line pb-4">
                  <div className="min-w-0">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-ink-muted flex items-center gap-1.5">
                      <GitBranch className="w-3 h-3" />
                      <span>Root Origin</span>
                    </span>
                    <h2 className="font-display text-3xl font-bold text-ink mt-1 truncate">{activeRoot.root}</h2>
                    {activeRoot.meaning && (
                      <p className="text-sm text-ink-2 mt-1">
                        Core Meaning: <strong className="text-ink">{activeRoot.meaning}</strong>
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="text-xs font-mono text-ink-muted px-2.5 py-1.5 rounded bg-bg-alt border border-line">
                      {activeRoot.words.length} {activeRoot.words.length === 1 ? 'word' : 'words'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setVisualTreeOpen(true)}
                      className="px-3 py-1.5 rounded-lg bg-surface border border-line hover:border-ink/40 text-xs font-semibold text-ink flex items-center gap-1.5 transition-colors shadow-xs"
                      title="Open interactive radial etymology mind map"
                    >
                      <GitBranch className="w-3.5 h-3.5 text-ink" />
                      <span>Visual Tree</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddWordToActiveRoot(activeRoot)}
                      className="px-3 py-1.5 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 transition-opacity flex items-center gap-1.5 shadow-xs"
                      title="Add a new vocabulary word derived from this root"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Word to Root</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEditActiveRoot(activeRoot)}
                      className="p-1.5 rounded-lg bg-bg-alt border border-line hover:border-ink/40 text-ink-muted hover:text-ink transition-colors"
                      title="Edit root or attach existing words"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRootDeleteModal(activeRoot)}
                      className="p-1.5 rounded-lg bg-bg-alt border border-line hover:border-again/50 text-ink-muted hover:text-again hover:bg-again/10 transition-colors"
                      title="Delete root or root-related words"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {activeRoot.words.map((w) => (
                    <div key={w.id} className="p-4 rounded-xl bg-bg-alt/60 border border-line space-y-1.5 group">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-baseline gap-2 min-w-0">
                          <h3 className="font-display text-lg font-bold text-ink capitalize break-words">{w.word}</h3>
                          {w.phonetic && <span className="text-xs font-mono text-ink-muted">{w.phonetic}</span>}
                          {w.chapter && (
                            <span className="text-[10px] font-mono text-ink-muted px-1.5 py-0.5 rounded bg-surface border border-line shrink-0">
                              {w.chapter}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => speak(w.word)}
                            className="p-1.5 rounded-md text-ink-muted hover:text-ink hover:bg-surface transition-colors"
                            title="Pronounce"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingWord(w)
                              setModalDefaultRoots(w.roots || '')
                              setModalDefaultChapter(w.chapter || '')
                              setModalOpen(true)
                            }}
                            className="p-1.5 rounded-md text-ink-muted hover:text-ink hover:bg-surface transition-colors opacity-70 group-hover:opacity-100"
                            title="Edit word"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUnlinkWordFromRoot(w.id, activeRoot.root)}
                            className="p-1.5 rounded-md text-ink-muted hover:text-amber-400 hover:bg-amber-500/10 transition-colors opacity-70 group-hover:opacity-100"
                            title={`Unlink "${w.word}" from root "${activeRoot.root}" (keeps word in chapter)`}
                          >
                            <Link2Off className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRootWord(w)}
                            className="p-1.5 rounded-md text-ink-muted hover:text-again hover:bg-again/10 transition-colors opacity-70 group-hover:opacity-100"
                            title={`Permanently delete "${w.word}" from library`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-sm text-ink-2">{w.meaning}</p>
                      {w.related_words && (
                        <p className="text-[11px] text-ink-muted font-mono">
                          Forms: {w.related_words}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="bento-card rounded-2xl p-12 text-center text-sm text-ink-muted">
                Select a root on the left to inspect all words derived from it.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: DYNAMIC ROOT MATCH DRILL */}
      {activeTab === 'drill' && (
        <div className="max-w-2xl mx-auto space-y-4">
          {/* User-defined Drill Scope Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 bento-card rounded-xl p-3">
            <select
              value={drillChapter}
              onChange={(e) => setDrillChapter(e.target.value)}
              className="bg-bg-alt border border-line text-ink text-xs rounded-lg px-3 py-1.5 focus:outline-none"
            >
              <option value="ALL">All Chapters</option>
              {chapters.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-ink-muted mr-1">Questions:</span>
              {[
                { label: '5', val: 5 },
                { label: '8', val: 8 },
                { label: '12', val: 12 },
                { label: 'All', val: 0 }
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setDrillLimit(opt.val)}
                  className={`px-2.5 py-1 rounded text-xs font-mono border transition-colors ${
                    drillLimit === opt.val
                      ? 'bg-accent text-accent-contrast border-ink font-semibold'
                      : 'bg-bg-alt border-line text-ink-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {drillQuestions.length === 0 ? (
            <div className="bento-card rounded-2xl p-12 text-center space-y-3">
              <GitBranch className="w-8 h-8 text-ink-muted mx-auto" />
              <h3 className="font-display text-xl font-bold text-ink">Add more roots in this scope to run the Root Drill</h3>
              <p className="text-sm text-ink-muted max-w-md mx-auto">
                Add at least 2 words with root meanings (e.g. <code className="font-mono text-ink">ego (self)</code>) or switch to &ldquo;All Chapters&rdquo;.
              </p>
            </div>
          ) : drillFinished ? (
            <div className="bento-card rounded-2xl p-10 text-center space-y-5">
              <h2 className="font-display text-2xl font-bold text-ink">Root Drill Complete</h2>
              <p className="text-sm text-ink-2">
                Score: <strong className="font-mono text-ink">{drillScore} / {drillQuestions.length}</strong> ({Math.round((drillScore / drillQuestions.length) * 100)}%)
              </p>
              <button
                type="button"
                onClick={() => startRootDrill(drillChapter, drillLimit)}
                className="px-6 py-2.5 rounded-lg bg-accent text-accent-contrast text-sm font-semibold hover:opacity-85"
              >
                New Root Drill
              </button>
            </div>
          ) : currentDrill ? (
            <div className="bento-card rounded-2xl p-8 space-y-6">
              <div className="flex justify-between text-xs font-mono text-ink-muted">
                <span>ROOT QUESTION {drillIdx + 1} / {drillQuestions.length}</span>
                <span>SCORE: {drillScore}</span>
              </div>

              <div>
                <h2 className="font-display text-2xl font-bold text-ink">{currentDrill.prompt}</h2>
                {currentDrill.hintWord && (
                  <p className="text-xs text-ink-muted mt-1.5">
                    Example word from your deck: <strong className="text-ink capitalize">{currentDrill.hintWord}</strong>
                  </p>
                )}
              </div>

              <div className="space-y-2.5">
                {currentDrill.options.map((opt) => {
                  const isChosen = drillSelected === opt.root
                  const isRight = opt.root === currentDrill.correctRoot
                  let style = 'bg-bg-alt border-line text-ink hover:border-ink/40'
                  if (drillSelected) {
                    if (isRight) style = 'bg-accent border-accent text-accent-contrast'
                    else if (isChosen) style = 'bg-again/15 border-again text-again'
                    else style = 'bg-bg-alt border-line text-ink-muted opacity-45'
                  }

                  return (
                    <button
                      key={opt.root}
                      type="button"
                      disabled={Boolean(drillSelected)}
                      onClick={() => {
                        setDrillSelected(opt.root)
                        if (opt.root === currentDrill.correctRoot) {
                          setDrillScore((s) => s + 1)
                        }
                      }}
                      className={`w-full p-4 rounded-xl border text-left flex items-center justify-between transition-colors ${style}`}
                    >
                      <span className="font-mono text-sm font-bold">{opt.root}</span>
                      {drillSelected && isRight && <CheckCircle2 className="w-4 h-4" />}
                      {drillSelected && isChosen && !isRight && <XCircle className="w-4 h-4 text-again" />}
                    </button>
                  )
                })}
              </div>

              {drillSelected && (
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (drillIdx + 1 < drillQuestions.length) {
                        setDrillIdx((i) => i + 1)
                        setDrillSelected(null)
                      } else {
                        setDrillFinished(true)
                      }
                    }}
                    className="px-5 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold flex items-center gap-1.5 hover:opacity-85"
                  >
                    <span>{drillIdx + 1 < drillQuestions.length ? 'Next Root' : 'Finish Drill'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* TAB 4: BOOK / PDF VOCABULARY SCANNER */}
      {activeTab === 'scanner' && (
        <Suspense fallback={null}>
          <BookScannerPanel
            chapters={chapters}
            onImported={async () => {
              await loadData(rootChapterFilter)
              useWordStore.getState().searchLibrary().catch(() => {})
              useWordStore.getState().loadTodayWords().catch(() => {})
            }}
          />
        </Suspense>
      )}

      {/* Add / Edit Word Modal */}
      {modalOpen && (
        <Suspense fallback={null}>
          <AddWordModal
            isOpen={modalOpen}
            onClose={() => {
              setModalOpen(false)
              setModalDefaultRoots('')
              setModalDefaultChapter('')
            }}
            onSave={handleSaveWord}
            initialData={editingWord}
            defaultChapter={
              modalDefaultChapter ||
              selectedChapter?.name ||
              (rootChapterFilter !== 'ALL' ? rootChapterFilter : chapters[0]?.name || '')
            }
            defaultRoots={modalDefaultRoots}
          />
        </Suspense>
      )}

      {/* Add / Manage Root Word Modal */}
      {rootModalOpen && (
        <Suspense fallback={null}>
          <AddRootModal
            isOpen={rootModalOpen}
            onClose={() => {
              setRootModalOpen(false)
              setRootModalInitialRoot('')
              setRootModalInitialMeaning('')
            }}
            defaultChapter={rootModalDefaultChapter || selectedChapter?.name || (rootChapterFilter !== 'ALL' ? rootChapterFilter : '')}
            initialRoot={rootModalInitialRoot}
            initialMeaning={rootModalInitialMeaning}
            chapters={chapters}
            chapterWords={chapterWords}
            onSaveRoot={handleSaveRoot}
          />
        </Suspense>
      )}

      {/* Visual Root Family Tree Modal */}
      {activeRoot && visualTreeOpen && (
        <Suspense fallback={null}>
          <RootFamilyTreeModal
            isOpen={visualTreeOpen}
            onClose={() => setVisualTreeOpen(false)}
            rootName={activeRoot.root}
            rootMeaning={activeRoot.meaning || ''}
            words={activeRoot.words}
            onAddWord={() => {
              setVisualTreeOpen(false)
              handleAddWordToActiveRoot(activeRoot)
            }}
          />
        </Suspense>
      )}

      {/* Advanced Root Deletion Modal */}
      {rootDeleteModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] no-drag flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
            onClick={() => !rootDeleteBusy && setRootDeleteModal(null)}
          >
            <div
              className="bg-surface border border-line rounded-2xl w-full max-w-md max-h-[88vh] overflow-y-auto p-6 space-y-4 shadow-deep"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-again/15 text-again flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-display font-bold text-ink">
                      Delete Root &ldquo;{rootDeleteModal.root}&rdquo;
                    </h3>
                    <p className="text-[11px] font-mono text-ink-muted">
                      {rootDeleteModal.words.length} connected {rootDeleteModal.words.length === 1 ? 'word' : 'words'}
                      {rootChapterFilter !== 'ALL' ? ` in ${rootChapterFilter}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={rootDeleteBusy}
                  onClick={() => setRootDeleteModal(null)}
                  className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-bg-alt"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-ink-2 leading-relaxed">
                Choose whether to remove only the etymology root link (preserving all vocabulary words) or permanently delete both the root and all connected words.
              </p>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  disabled={rootDeleteBusy}
                  onClick={() => handleDeleteRoot('unlink')}
                  className="w-full p-3.5 rounded-xl border border-line bg-bg-alt/70 hover:border-ink/40 text-left transition-colors disabled:opacity-50"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink flex items-center gap-2">
                      <Link2Off className="w-3.5 h-3.5 text-amber-400" />
                      <span>Unlink Root Tag Only (Keep All Words)</span>
                    </span>
                    <span className="text-[10px] font-mono text-ink-muted">Safe</span>
                  </div>
                  <p className="text-[11px] text-ink-muted mt-1">
                    Removes &ldquo;{rootDeleteModal.root}&rdquo; from the root index while keeping all {rootDeleteModal.words.length} words in your chapters and review queue.
                  </p>
                </button>

                <button
                  type="button"
                  disabled={rootDeleteBusy}
                  onClick={() => handleDeleteRoot('delete_words')}
                  className="w-full p-3.5 rounded-xl border border-again/40 bg-again/10 hover:bg-again/20 text-left transition-colors disabled:opacity-50"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-again flex items-center gap-2">
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Root &amp; All {rootDeleteModal.words.length} Connected Words</span>
                    </span>
                    <span className="text-[10px] font-mono text-again uppercase">Permanent</span>
                  </div>
                  <p className="text-[11px] text-ink-muted mt-1">
                    Permanently deletes &ldquo;{rootDeleteModal.root}&rdquo; and every word linked to it from your library and spaced repetition history.
                  </p>
                </button>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  disabled={rootDeleteBusy}
                  onClick={() => setRootDeleteModal(null)}
                  className="px-4 py-2 rounded-lg border border-line text-xs font-medium text-ink hover:bg-bg-alt"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  )
}
