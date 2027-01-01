import React, { useState, useEffect, useMemo, useCallback, lazy, Suspense } from 'react'
import { createPortal } from 'react-dom'
import { Search, Plus, Library, Loader2, Upload, Download, CheckSquare, Square, Star, Trash2, BookOpen, Sparkles, LayoutGrid, Table2, Volume2, Edit3, SlidersHorizontal, X } from 'lucide-react'
import { useSpeech } from '../hooks/useSpeech'
import { triggerHaptic } from '../mobile/haptics'
import { useWordStore } from '../store/useWordStore'
import { useSettingsStore } from '../store/useSettingsStore'
import { WordCard } from '../components/WordCard'
import { Word, PackSummary, ChapterSummary, CustomFolder } from '../../../shared/types'
import { CEFR_LEVELS } from '../../../shared/constants'

const AddWordModal = lazy(() =>
  import('../components/AddWordModal').then((m) => ({ default: m.AddWordModal }))
)

const PAGE_SIZE = 48

export const WordLibrary: React.FC = () => {
  const libraryWords = useWordStore((s) => s.libraryWords)
  const searchLibrary = useWordStore((s) => s.searchLibrary)
  const addWord = useWordStore((s) => s.addWord)
  const updateWord = useWordStore((s) => s.updateWord)
  const deleteWord = useWordStore((s) => s.deleteWord)
  const loadingLibrary = useWordStore((s) => s.loadingLibrary)
  const workspaceVersion = useSettingsStore((s) => s.workspaceVersion)

  const [searchTerm, setSearchTerm] = useState('')
  const [level, setLevel] = useState('ALL')
  const [status, setStatus] = useState('ALL')
  const [packFilter, setPackFilter] = useState('ALL')
  const [chapterFilter, setChapterFilter] = useState('ALL')
  const [sortBy, setSortBy] = useState<'newest' | 'az' | 'reviews' | 'weakest'>('newest')
  const [onlyIncomplete, setOnlyIncomplete] = useState(false)
  const [enrichingBulk, setEnrichingBulk] = useState(false)
  const [packs, setPacks] = useState<PackSummary[]>([])
  const [chapters, setChapters] = useState<ChapterSummary[]>([])
  const [folders, setFolders] = useState<CustomFolder[]>([])
  const [modalOpen, setModalOpen] = useState(false)
  const [editingWord, setEditingWord] = useState<Word | null>(null)
  const [csvMessage, setCsvMessage] = useState<string | null>(null)

  // Multi-select bulk management
  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [bulkChapterName, setBulkChapterName] = useState('')
  const [exportingAnki, setExportingAnki] = useState(false)
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards')
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false)
  const [deletedUndoWord, setDeletedUndoWord] = useState<Word | null>(null)
  const undoTimerRef = React.useRef<number | null>(null)
  const { speak } = useSpeech()

  const activeMobileFilterCount =
    (packFilter !== 'ALL' ? 1 : 0) +
    (chapterFilter !== 'ALL' ? 1 : 0) +
    (status !== 'ALL' ? 1 : 0) +
    (sortBy !== 'newest' ? 1 : 0) +
    (onlyIncomplete ? 1 : 0)

  const handleExportAnki = async () => {
    if (!window.api?.exportAnkiDeck) return
    setExportingAnki(true)
    try {
      const res = await window.api.exportAnkiDeck({
        chapter: chapterFilter !== 'ALL' ? chapterFilter : undefined,
        pack: packFilter !== 'ALL' ? packFilter : undefined
      })
      if (res?.tsvContent) {
        const blob = new Blob([res.tsvContent], { type: 'text/tab-separated-values;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = res.filename || 'LexiLearn_Anki_Deck.tsv'
        a.click()
        URL.revokeObjectURL(url)
        setCsvMessage(`Exported ${res.wordCount} words to Anki TSV (${res.filename})!`)
        setTimeout(() => setCsvMessage(null), 4000)
      }
    } catch {
      setCsvMessage('Failed to export Anki deck.')
    } finally {
      setExportingAnki(false)
    }
  }

  useEffect(() => {
    setPackFilter('ALL')
    setChapterFilter('ALL')
    setSelectedIds(new Set())
    if (window.api?.getPacksSummary) {
      window.api.getPacksSummary().then(setPacks).catch(() => {})
    }
    if (window.api?.getChapters) {
      window.api.getChapters().then(setChapters).catch(() => {})
    }
    if (window.api?.getFolders) {
      window.api.getFolders().then(setFolders).catch(() => {})
    }
    searchLibrary('', 'ALL', 'ALL', 'ALL', 'ALL')
  }, [workspaceVersion])

  const sortedWords = useMemo(() => {
    const copy = onlyIncomplete
      ? libraryWords.filter((w) => !w.translation?.trim() || !w.example?.trim() || !w.phonetic?.trim())
      : [...libraryWords]
    if (sortBy === 'az') {
      copy.sort((a, b) => a.word.localeCompare(b.word))
    } else if (sortBy === 'reviews') {
      copy.sort((a, b) => (b.repetitions || 0) - (a.repetitions || 0))
    } else if (sortBy === 'weakest') {
      copy.sort((a, b) => (a.ease_factor ?? 2.5) - (b.ease_factor ?? 2.5))
    } else {
      copy.sort((a, b) => b.id - a.id)
    }
    return copy
  }, [libraryWords, sortBy, onlyIncomplete])

  const handleExportFilteredCsv = () => {
    if (sortedWords.length === 0) return
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const headers = ['word', 'phonetic', 'part_of_speech', 'level', 'meaning', 'translation', 'example', 'roots', 'related_words', 'chapter', 'pack']
    const rows = sortedWords.map((w) =>
      [w.word, w.phonetic, w.part_of_speech, w.level, w.meaning, w.translation, w.example, w.roots, w.related_words, w.chapter, w.pack]
        .map(esc)
        .join(',')
    )
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `lexilearn_filtered_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleBulkEnrich = async () => {
    if (selectedIds.size === 0 || !window.api?.lookupWord || enrichingBulk) return
    setEnrichingBulk(true)
    let enriched = 0
    try {
      const targetWords = sortedWords.filter((w) => selectedIds.has(w.id))
      for (const w of targetWords) {
        const looked = await window.api.lookupWord(w.word).catch(() => null)
        if (!looked) continue
        const patch: Partial<Word> & { id: number } = { id: w.id }
        let changed = false
        if (!w.translation?.trim() && looked.translation?.trim()) { patch.translation = looked.translation.trim(); changed = true }
        if (!w.example?.trim() && looked.example?.trim()) { patch.example = looked.example.trim(); changed = true }
        if (!w.phonetic?.trim() && looked.phonetic?.trim()) { patch.phonetic = looked.phonetic.trim(); changed = true }
        if (!w.related_words?.trim() && looked.synonyms?.trim()) { patch.related_words = looked.synonyms.trim(); changed = true }
        if (changed) {
          await updateWord(patch)
          enriched++
        }
      }
      setCsvMessage(`Enriched ${enriched} selected word(s) with live definitions & translations.`)
      setTimeout(() => setCsvMessage(null), 3500)
      searchLibrary(searchTerm, level, status, packFilter, chapterFilter)
    } finally {
      setEnrichingBulk(false)
    }
  }

  const toggleSelectId = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const runBulkAction = async (
    action: { type: 'star' | 'unstar' | 'assign-chapter' | 'add-folder' | 'delete'; value?: string | number }
  ) => {
    if (selectedIds.size === 0 || !window.api?.bulkActionWords) return
    if (action.type === 'delete' && !window.confirm(`Delete ${selectedIds.size} selected words permanently?`)) {
      return
    }
    const count = await window.api.bulkActionWords(Array.from(selectedIds), action)
    setCsvMessage(`Updated ${count} selected words.`)
    setTimeout(() => setCsvMessage(null), 3500)
    setSelectedIds(new Set())
    searchLibrary(searchTerm, level, status, packFilter, chapterFilter)
    window.api.getChapters?.().then(setChapters).catch(() => {})
    window.api.getPacksSummary?.().then(setPacks).catch(() => {})
  }

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      if (window.api) {
        const res = await window.api.importCsv(text)
        setCsvMessage(res.message)
        searchLibrary(searchTerm, level, status, packFilter, chapterFilter)
        window.api.getPacksSummary?.().then(setPacks).catch(() => {})
        window.api.getChapters?.().then(setChapters).catch(() => {})
        setTimeout(() => setCsvMessage(null), 4000)
      }
    } catch (err: any) {
      setCsvMessage(`CSV Import failed: ${err.message}`)
    }
  }

  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      searchLibrary(searchTerm, level, status, packFilter, chapterFilter)
    }, 150)

    return () => clearTimeout(delayDebounce)
  }, [searchTerm, level, status, packFilter, chapterFilter])

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [searchTerm, level, status, packFilter, chapterFilter, sortBy, onlyIncomplete, workspaceVersion])

  const handleOpenAdd = () => {
    setEditingWord(null)
    setModalOpen(true)
  }

  const handleOpenEdit = useCallback((w: Word) => {
    setEditingWord(w)
    setModalOpen(true)
  }, [])

  const handleSaveWord = async (wordData: Partial<Word>) => {
    if (editingWord) {
      await updateWord({ ...wordData, id: editingWord.id })
    } else {
      await addWord(wordData)
    }
  }

  const handleDelete = useCallback(async (id: number) => {
    const target = useWordStore.getState().libraryWords.find((w) => w.id === id) || null
    triggerHaptic('warning')
    await deleteWord(id)
    if (target) {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current)
      setDeletedUndoWord(target)
      undoTimerRef.current = window.setTimeout(() => {
        setDeletedUndoWord(null)
      }, 5000)
    }
  }, [deleteWord])

  const handleUndoDelete = async () => {
    if (!deletedUndoWord) return
    const w = deletedUndoWord
    setDeletedUndoWord(null)
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current)
    await addWord({
      word: w.word,
      phonetic: w.phonetic,
      part_of_speech: w.part_of_speech,
      meaning: w.meaning,
      translation: w.translation,
      example: w.example,
      level: w.level,
      pack: w.pack,
      chapter: w.chapter,
      roots: w.roots,
      related_words: w.related_words,
      mnemonic: w.mnemonic
    })
    triggerHaptic('success')
  }

  return (
    <div className="p-3.5 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-3.5 sm:space-y-6 animate-in fade-in duration-150">
      {/* Top Header (Desktop >= md; Mobile uses TitleBar + FAB) */}
      <div className="hidden md:flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-line">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink tracking-tight">
            Word Library
          </h1>
          <p className="text-sm text-ink-muted mt-1">
            Search vocabulary, filter by CEFR level, or auto-fill via dictionary lookup
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto no-scrollbar pb-0.5 sm:pb-0 sm:flex-wrap">
          {sortedWords.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleExportFilteredCsv}
                className="px-3.5 py-2 rounded-xl sm:rounded-lg border border-line bg-surface hover:bg-bg-alt text-ink-2 hover:text-ink font-medium text-xs sm:text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap flex-shrink-0"
                title="Export filtered words to CSV"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={handleExportAnki}
                disabled={exportingAnki}
                className="px-3.5 py-2 rounded-xl sm:rounded-lg border border-line bg-surface hover:bg-bg-alt text-ink-2 hover:text-ink font-medium text-xs sm:text-sm flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap flex-shrink-0"
                title="Export filtered words to Anki TSV deck"
              >
                {exportingAnki ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>Export Anki</span>
              </button>
            </>
          )}

          <label className="px-3.5 sm:px-4 py-2 rounded-xl sm:rounded-lg border border-line bg-surface hover:bg-bg-alt text-ink-2 hover:text-ink font-medium text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 transition-colors cursor-pointer whitespace-nowrap flex-shrink-0">
            <Upload className="w-3.5 h-3.5" />
            <span>Import CSV</span>
            <input
              type="file"
              accept=".csv,.txt"
              onChange={handleCsvUpload}
              className="hidden"
            />
          </label>

          <button
            onClick={handleOpenAdd}
            className="hidden sm:flex px-4 py-2 rounded-lg bg-accent text-accent-contrast font-semibold text-sm items-center gap-1.5 hover:opacity-85 transition-opacity whitespace-nowrap flex-shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Word</span>
          </button>
        </div>
      </div>

      {csvMessage && (
        <div className="p-4 rounded-xl bg-surface border border-line text-sm font-medium text-ink animate-in fade-in flex items-center gap-2">
          <span>{csvMessage}</span>
        </div>
      )}

      {/* Mobile-First Search + Filter Sheet Trigger + CEFR Pill Rail (< md) */}
      <div className="md:hidden space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search words, meanings..."
              className="w-full h-11 bg-surface border border-line rounded-2xl pl-10 pr-3.5 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light')
              setMobileFilterOpen(true)
            }}
            className={`relative h-11 px-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-1.5 flex-shrink-0 active:scale-95 transition-transform ${
              activeMobileFilterCount > 0
                ? 'bg-accent text-accent-contrast border-accent'
                : 'bg-surface border-line text-ink'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Filters</span>
            {activeMobileFilterCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-surface text-accent text-[10px] font-mono font-bold">
                {activeMobileFilterCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {CEFR_LEVELS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => {
                triggerHaptic('light')
                setLevel(lvl)
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-mono font-semibold border whitespace-nowrap flex-shrink-0 active:scale-95 transition-all ${
                level === lvl
                  ? 'bg-accent text-accent-contrast border-accent'
                  : 'bg-surface border-line text-ink-muted'
              }`}
            >
              {lvl === 'ALL' ? 'All Levels' : lvl}
            </button>
          ))}
        </div>
      </div>

      {/* Desktop Filters & Search Row (>= md) */}
      <div className="hidden md:flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between bg-surface border border-line rounded-xl p-3">
        {/* Search Input */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search word, definition, or translation..."
            className="w-full bg-bg-alt border border-line rounded-lg pl-10 pr-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40 transition-colors"
          />
        </div>

        {/* Level, Pack and Status dropdowns */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={packFilter}
            onChange={(e) => setPackFilter(e.target.value)}
            className="bg-bg-alt border border-line text-ink text-sm rounded-lg px-3.5 py-2 focus:outline-none focus:border-ink/40 cursor-pointer"
          >
            <option value="ALL" className="bg-surface text-ink">All Packs</option>
            {packs.map((p) => (
              <option key={p.pack} value={p.pack} className="bg-surface text-ink">
                {p.label} ({p.totalWords})
              </option>
            ))}
          </select>

          {chapters.length > 0 && (
            <select
              value={chapterFilter}
              onChange={(e) => setChapterFilter(e.target.value)}
              className="bg-bg-alt border border-line text-ink text-sm rounded-lg px-3.5 py-2 focus:outline-none focus:border-ink/40 cursor-pointer max-w-[180px]"
            >
              <option value="ALL" className="bg-surface text-ink">All Chapters</option>
              {chapters.map((ch) => (
                <option key={ch.id} value={ch.name} className="bg-surface text-ink">
                  {ch.name} ({ch.totalWords})
                </option>
              ))}
            </select>
          )}

          <select
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className="bg-bg-alt border border-line text-ink text-sm rounded-lg px-3.5 py-2 focus:outline-none focus:border-ink/40 cursor-pointer"
          >
            {CEFR_LEVELS.map(lvl => (
              <option key={lvl} value={lvl} className="bg-surface text-ink">
                {lvl === 'ALL' ? 'All CEFR Levels' : `Level ${lvl}`}
              </option>
            ))}
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="bg-bg-alt border border-line text-ink text-sm rounded-lg px-3.5 py-2 focus:outline-none focus:border-ink/40 cursor-pointer"
          >
            <option value="ALL" className="bg-surface text-ink">All Statuses</option>
            <option value="starred" className="bg-surface text-ink font-semibold">Starred Favorites</option>
            <option value="new" className="bg-surface text-ink">New</option>
            <option value="learning" className="bg-surface text-ink">Learning</option>
            <option value="review" className="bg-surface text-ink">Due Review</option>
            <option value="mastered" className="bg-surface text-ink">Mastered</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="bg-bg-alt border border-line text-ink text-sm rounded-lg px-3.5 py-2 focus:outline-none focus:border-ink/40 cursor-pointer"
          >
            <option value="newest" className="bg-surface text-ink">Sort: Newest</option>
            <option value="az" className="bg-surface text-ink">Sort: A – Z</option>
            <option value="reviews" className="bg-surface text-ink">Sort: Most Reviewed</option>
            <option value="weakest" className="bg-surface text-ink">Sort: Lowest Ease</option>
          </select>

          <button
            type="button"
            onClick={() => setOnlyIncomplete((v) => !v)}
            className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
              onlyIncomplete
                ? 'bg-accent text-accent-contrast border-ink'
                : 'bg-bg-alt border-line text-ink-2 hover:text-ink'
            }`}
            title="Show words missing translation, example, or phonetic IPA"
          >
            Incomplete
          </button>
        </div>
      </div>

      {/* Multi-select Bulk Actions Bar */}
      {sortedWords.length > 0 && (
        <div className="bento-card rounded-xl p-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectMode((s) => !s)
                setSelectedIds(new Set())
              }}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                selectMode
                  ? 'bg-accent text-accent-contrast border-ink'
                  : 'bg-bg-alt border-line text-ink-2 hover:text-ink'
              }`}
            >
              {selectMode ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
              <span>{selectMode ? `Selecting (${selectedIds.size})` : 'Bulk Select'}</span>
            </button>

            {selectMode && (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set(sortedWords.map((w) => w.id)))}
                  className="text-xs text-ink-2 hover:text-ink underline"
                >
                  All ({sortedWords.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="text-xs text-ink-muted hover:text-ink underline"
                >
                  None
                </button>
              </>
            )}
          </div>

          {selectMode && selectedIds.size > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => runBulkAction({ type: 'star' })}
                className="px-2.5 py-1.5 rounded-lg bg-bg-alt border border-line text-xs text-ink hover:border-ink/40 flex items-center gap-1"
              >
                <Star className="w-3 h-3" />
                <span>Star</span>
              </button>

              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={bulkChapterName}
                  onChange={(e) => setBulkChapterName(e.target.value)}
                  list="lib-bulk-chapters"
                  placeholder="Assign chapter..."
                  className="bg-bg-alt border border-line rounded-lg px-2.5 py-1 text-xs text-ink w-36 focus:outline-none"
                />
                <datalist id="lib-bulk-chapters">
                  {chapters.map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
                <button
                  type="button"
                  disabled={!bulkChapterName.trim()}
                  onClick={() => {
                    runBulkAction({ type: 'assign-chapter', value: bulkChapterName.trim() })
                    setBulkChapterName('')
                  }}
                  className="px-2.5 py-1 rounded-lg bg-accent text-accent-contrast text-xs font-semibold disabled:opacity-40 flex items-center gap-1"
                >
                  <BookOpen className="w-3 h-3" />
                  <span>Move</span>
                </button>
              </div>

              {folders.length > 0 && (
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      runBulkAction({ type: 'add-folder', value: Number(e.target.value) })
                      e.target.value = ''
                    }
                  }}
                  className="bg-bg-alt border border-line rounded-lg px-2.5 py-1 text-xs text-ink"
                >
                  <option value="">+ Add to Folder...</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              )}

              <button
                type="button"
                disabled={enrichingBulk}
                onClick={handleBulkEnrich}
                className="px-2.5 py-1.5 rounded-lg bg-bg-alt border border-line text-xs text-ink hover:border-ink/40 disabled:opacity-50 flex items-center gap-1"
              >
                {enrichingBulk ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                <span>{enrichingBulk ? 'Enriching...' : 'Enrich'}</span>
              </button>

              <button
                type="button"
                onClick={() => runBulkAction({ type: 'delete' })}
                className="px-2.5 py-1.5 rounded-lg bg-again/15 border border-again/40 text-again text-xs font-semibold flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" />
                <span>Delete</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Words Grid */}
      {loadingLibrary ? (
        <div className="py-20 flex flex-col justify-center items-center gap-3 text-ink-muted">
          <Loader2 className="w-6 h-6 animate-spin text-ink" />
          <span className="text-xs font-mono">Searching database...</span>
        </div>
      ) : libraryWords.length === 0 ? (
        <div className="p-16 text-center rounded-2xl bg-surface border border-line space-y-2">
          <Library className="w-8 h-8 text-ink-muted mx-auto mb-3" />
          <h3 className="font-display text-lg font-semibold text-ink">No words found</h3>
          <p className="text-sm text-ink-muted max-w-sm mx-auto">
            Try adjusting your search criteria or add a custom word with automatic dictionary lookup.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex justify-between items-center text-xs font-mono text-ink-muted px-1">
            <span>
              {sortedWords.length > visibleCount
                ? `SHOWING ${visibleCount} OF ${sortedWords.length} WORDS`
                : `${sortedWords.length} WORDS`}
            </span>
            <div className="flex items-center gap-1 bg-bg-alt border border-line p-0.5 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`px-2 py-1 rounded-md text-[11px] font-sans font-medium flex items-center gap-1 transition-colors ${
                  viewMode === 'cards' ? 'bg-accent text-accent-contrast' : 'text-ink-muted hover:text-ink'
                }`}
                title="Card Grid View"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-2 py-1 rounded-md text-[11px] font-sans font-medium flex items-center gap-1 transition-colors ${
                  viewMode === 'table' ? 'bg-accent text-accent-contrast' : 'text-ink-muted hover:text-ink'
                }`}
                title="Compact Table View"
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Table</span>
              </button>
            </div>
          </div>

          {viewMode === 'table' ? (
            <>
              {/* Native Mobile Compact Dictionary List (< sm) */}
              <div className="sm:hidden divide-y divide-line rounded-2xl bg-surface border border-line overflow-hidden">
                {sortedWords.slice(0, visibleCount).map((word) => {
                  const isSelected = selectedIds.has(word.id)
                  return (
                    <div
                      key={word.id}
                      onClick={() => (selectMode ? toggleSelectId(word.id) : handleOpenEdit(word))}
                      className={`p-3.5 flex items-center gap-3 active:bg-bg-alt transition-colors ${
                        isSelected ? 'bg-accent/10' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          triggerHaptic('light')
                          speak(word.word)
                        }}
                        className="w-9 h-9 rounded-xl bg-bg-alt border border-line flex items-center justify-center text-ink-muted hover:text-ink flex-shrink-0"
                        aria-label={`Pronounce ${word.word}`}
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-display font-bold text-sm text-ink capitalize truncate">
                            {word.word}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-bg-alt border border-line text-[9px] font-mono font-semibold text-ink-2 flex-shrink-0">
                            {word.level || 'A1'}
                          </span>
                        </div>
                        <p className="text-xs text-ink-muted truncate mt-0.5">{word.meaning}</p>
                      </div>
                      <Edit3 className="w-3.5 h-3.5 text-ink-muted flex-shrink-0" />
                    </div>
                  )
                })}
              </div>

              {/* Desktop Table View (>= sm) */}
              <div className="hidden sm:block bento-card rounded-2xl overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-line text-[10px] font-mono uppercase tracking-widest text-ink-muted bg-bg-alt/60">
                    {selectMode && <th className="py-2.5 px-3 w-8"></th>}
                    <th className="py-2.5 px-3">Word</th>
                    <th className="py-2.5 px-3">Level</th>
                    <th className="py-2.5 px-3">Meaning &amp; Translation</th>
                    <th className="py-2.5 px-3 hidden md:table-cell">Chapter / Pack</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60 text-xs">
                  {sortedWords.slice(0, visibleCount).map((word) => {
                    const isSelected = selectedIds.has(word.id)
                    return (
                      <tr
                        key={word.id}
                        onClick={selectMode ? () => toggleSelectId(word.id) : undefined}
                        className={`hover:bg-bg-alt/50 transition-colors ${selectMode ? 'cursor-pointer' : ''} ${
                          isSelected ? 'bg-accent/10' : ''
                        }`}
                      >
                        {selectMode && (
                          <td className="py-2.5 px-3">
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-ink" />
                            ) : (
                              <Square className="w-4 h-4 text-ink-muted" />
                            )}
                          </td>
                        )}
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                speak(word.word)
                              }}
                              className="p-1 rounded hover:bg-bg-alt text-ink-muted hover:text-ink transition-colors"
                              title="Pronounce"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                            </button>
                            <div>
                              <div className="font-display font-bold text-sm text-ink capitalize">{word.word}</div>
                              <div className="text-[11px] font-mono text-ink-muted">
                                {word.phonetic || word.part_of_speech}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="px-1.5 py-0.5 rounded bg-bg-alt border border-line text-[10px] font-mono font-semibold text-ink">
                            {word.level || '—'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 max-w-xs">
                          <div className="text-ink truncate">{word.meaning}</div>
                          {word.translation && (
                            <div className="text-[11px] text-ink-muted truncate">{word.translation}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 hidden md:table-cell text-ink-muted">
                          <div className="truncate max-w-[160px]">{word.chapter || '—'}</div>
                          {word.pack && <div className="text-[10px] font-mono">{word.pack}</div>}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase bg-bg-alt border border-line text-ink-2">
                            {word.status || 'new'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(word)}
                              className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-bg-alt transition-colors"
                              title="Edit word"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(word.id)}
                              className="p-1.5 rounded-lg text-ink-muted hover:text-again hover:bg-again/10 transition-colors"
                              title="Delete word"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            </>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
              {sortedWords.slice(0, visibleCount).map((word) => {
                const isSelected = selectedIds.has(word.id)
                return (
                  <div
                    key={word.id}
                    onClick={selectMode ? () => toggleSelectId(word.id) : undefined}
                    className={
                      selectMode
                        ? `perf-card-auto relative cursor-pointer rounded-xl transition-all ${isSelected ? 'ring-2 ring-ink' : 'opacity-80 hover:opacity-100'}`
                        : 'perf-card-auto'
                    }
                  >
                    {selectMode && (
                      <div className="absolute top-2.5 left-2.5 z-20 px-1.5 py-0.5 rounded bg-accent text-accent-contrast text-[10px] font-mono font-bold">
                        {isSelected ? 'SELECTED' : 'SELECT'}
                      </div>
                    )}
                    <WordCard
                      word={word}
                      onEdit={handleOpenEdit}
                      onDelete={handleDelete}
                    />
                  </div>
                )
              })}
            </div>
          )}
          {sortedWords.length > visibleCount && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                className="px-5 py-2 rounded-lg border border-line bg-surface hover:bg-bg-alt text-xs font-mono font-medium text-ink transition-colors"
              >
                Load {Math.min(PAGE_SIZE, sortedWords.length - visibleCount)} more ({sortedWords.length - visibleCount} remaining)
              </button>
            </div>
          )}
        </div>
      )}

      {/* Mobile Floating Action Button (FAB) */}
      <button
        type="button"
        onClick={() => {
          triggerHaptic('light')
          handleOpenAdd()
        }}
        className="sm:hidden fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-20 h-12 px-4 rounded-2xl bg-accent text-accent-contrast font-semibold text-xs flex items-center gap-2 shadow-[0_8px_24px_rgba(0,0,0,0.28)] active:scale-95 transition-transform"
        aria-label="Add Word"
      >
        <Plus className="w-4 h-4" />
        <span>Add Word</span>
      </button>

      {/* Mobile Filter & Import/Export Bottom Sheet */}
      {mobileFilterOpen &&
        createPortal(
          <div
            className="md:hidden fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-end"
            onClick={() => setMobileFilterOpen(false)}
          >
            <div
              className="w-full max-h-[85dvh] rounded-t-3xl bg-bg-alt border-t border-line flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="pt-2.5 pb-3 px-5 border-b border-line flex-shrink-0">
                <div className="w-10 h-1 rounded-full bg-ink/25 mx-auto mb-2.5" />
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-ink">Filter &amp; Manage Library</h3>
                  <button
                    type="button"
                    onClick={() => setMobileFilterOpen(false)}
                    className="w-8 h-8 rounded-full bg-surface border border-line flex items-center justify-center text-ink-muted"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4">
                <div className="grid grid-cols-2 gap-2.5">
                  <select
                    value={packFilter}
                    onChange={(e) => setPackFilter(e.target.value)}
                    className="h-10 bg-surface border border-line text-ink text-xs rounded-xl px-3"
                  >
                    <option value="ALL">All Packs</option>
                    {packs.map((p) => (
                      <option key={p.pack} value={p.pack}>{p.label} ({p.totalWords})</option>
                    ))}
                  </select>
                  <select
                    value={chapterFilter}
                    onChange={(e) => setChapterFilter(e.target.value)}
                    className="h-10 bg-surface border border-line text-ink text-xs rounded-xl px-3"
                  >
                    <option value="ALL">All Chapters</option>
                    {chapters.map((ch) => (
                      <option key={ch.id} value={ch.name}>{ch.name} ({ch.totalWords})</option>
                    ))}
                  </select>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="h-10 bg-surface border border-line text-ink text-xs rounded-xl px-3"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="starred">Starred Favorites</option>
                    <option value="new">New</option>
                    <option value="learning">Learning</option>
                    <option value="review">Due Review</option>
                    <option value="mastered">Mastered</option>
                  </select>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    className="h-10 bg-surface border border-line text-ink text-xs rounded-xl px-3"
                  >
                    <option value="newest">Sort: Newest</option>
                    <option value="az">Sort: A – Z</option>
                    <option value="reviews">Most Reviewed</option>
                    <option value="weakest">Lowest Ease</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => setOnlyIncomplete((v) => !v)}
                  className={`w-full h-10 rounded-xl border text-xs font-semibold transition-colors ${
                    onlyIncomplete
                      ? 'bg-accent text-accent-contrast border-accent'
                      : 'bg-surface border-line text-ink'
                  }`}
                >
                  {onlyIncomplete ? '✓ Showing Incomplete Words Only' : 'Show Incomplete Words Only'}
                </button>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-line">
                  <label className="h-10 rounded-xl border border-line bg-surface text-xs font-medium text-ink flex items-center justify-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import</span>
                    <input type="file" accept=".csv,.txt" onChange={handleCsvUpload} className="hidden" />
                  </label>
                  <button
                    type="button"
                    onClick={handleExportFilteredCsv}
                    className="h-10 rounded-xl border border-line bg-surface text-xs font-medium text-ink flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportAnki}
                    disabled={exportingAnki}
                    className="h-10 rounded-xl border border-line bg-surface text-xs font-medium text-ink flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Anki</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Non-blocking Undo Delete Toast */}
      {deletedUndoWord &&
        createPortal(
          <div className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.2rem)] md:bottom-6 left-1/2 -translate-x-1/2 z-[110] px-4 py-2.5 rounded-2xl bg-surface border border-line shadow-deep flex items-center gap-3 text-xs animate-in slide-in-from-bottom duration-150">
            <span className="text-ink">
              Removed <strong className="capitalize">{deletedUndoWord.word}</strong>
            </span>
            <button
              type="button"
              onClick={handleUndoDelete}
              className="px-2.5 py-1 rounded-lg bg-accent text-accent-contrast font-semibold hover:opacity-90"
            >
              Undo
            </button>
          </div>,
          document.body
        )}

      {/* Add / Edit Word Modal */}
      {modalOpen && (
        <Suspense fallback={null}>
          <AddWordModal
            isOpen={modalOpen}
            onClose={() => setModalOpen(false)}
            onSave={handleSaveWord}
            initialData={editingWord}
          />
        </Suspense>
      )}
    </div>
  )
}
