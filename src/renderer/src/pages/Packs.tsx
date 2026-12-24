import React, { useState, useEffect } from 'react'
import {
  FolderKanban,
  Plus,
  Play,
  ArrowLeft,
  Trash2,
  BookMarked,
  Layers,
  Search,
  Check,
  X,
  Download,
  Edit3,
  Shuffle,
  Sparkles,
  Loader2
} from 'lucide-react'
import { PackSummary, CustomFolder, Word } from '../../../shared/types'
import { CEFR_LEVELS } from '../../../shared/constants'
import { WordCard } from '../components/WordCard'
import { Flashcard } from '../components/Flashcard'
import { useWordStore } from '../store/useWordStore'
import { useStatsStore } from '../store/useStatsStore'
import { useSettingsStore } from '../store/useSettingsStore'
import { resolveLanguageOption } from '../../../shared/languages'

type ActiveSelection =
  | { kind: 'pack'; id: string; title: string }
  | { kind: 'folder'; id: number; title: string; description?: string }

export const Packs: React.FC = () => {
  const { submitReview, deleteWord } = useWordStore()
  const { loadStats } = useStatsStore()
  const { settings, workspaceVersion } = useSettingsStore()
  const activeTargetMeta = resolveLanguageOption(settings.targetLanguage)

  const [packs, setPacks] = useState<PackSummary[]>([])
  const [folders, setFolders] = useState<CustomFolder[]>([])
  const [selection, setSelection] = useState<ActiveSelection | null>(null)
  const [words, setWords] = useState<Word[]>([])

  // Study mode state
  const [studying, setStudying] = useState(false)
  const [studyIndex, setStudyIndex] = useState(0)

  // New folder modal/inline form
  const [creatingFolder, setCreatingFolder] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const [newFolderDesc, setNewFolderDesc] = useState('')

  // Add-word-to-folder picker
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerQuery, setPickerQuery] = useState('')
  const [pickerResults, setPickerResults] = useState<Word[]>([])

  // Collection search, root drill-down & rename folder
  const [collectionFilter, setCollectionFilter] = useState('')
  const [selectedRoot, setSelectedRoot] = useState<string | null>(null)
  const [showAllRootWords, setShowAllRootWords] = useState(false)
  const [renamingFolder, setRenamingFolder] = useState(false)
  const [renameName, setRenameName] = useState('')
  const [renameDesc, setRenameDesc] = useState('')

  // Live Topic Pack Generator
  const [topicOpen, setTopicOpen] = useState(false)
  const [topicQuery, setTopicQuery] = useState('')
  const [topicPackName, setTopicPackName] = useState('')
  const [topicLevel, setTopicLevel] = useState('B2')
  const [topicCount, setTopicCount] = useState(10)
  const [topicLoading, setTopicLoading] = useState(false)
  const [topicError, setTopicError] = useState<string | null>(null)

  const loadAll = async () => {
    if (!window.api) return
    const [p, f] = await Promise.all([
      window.api.getPacksSummary(),
      window.api.getFolders()
    ])
    setPacks(p)
    setFolders(f)
  }

  useEffect(() => {
    setSelection(null)
    setStudying(false)
    setPickerOpen(false)
    setSelectedRoot(null)
    setShowAllRootWords(false)
    setWords([])
    loadAll()
  }, [workspaceVersion])

  const openPack = async (pack: PackSummary, startStudy = false) => {
    if (!window.api) return
    const list = await window.api.getWordsByPack(pack.pack)
    setSelection({ kind: 'pack', id: pack.pack, title: pack.label })
    setWords(list)
    setStudying(startStudy && list.length > 0)
    setStudyIndex(0)
    setPickerOpen(false)
    setCollectionFilter('')
    setSelectedRoot(null)
    setShowAllRootWords(false)
    setRenamingFolder(false)
  }

  const openFolder = async (folder: CustomFolder, startStudy = false) => {
    if (!window.api) return
    const list = await window.api.getFolderWords(folder.id)
    setSelection({ kind: 'folder', id: folder.id, title: folder.name, description: folder.description })
    setWords(list)
    setStudying(startStudy && list.length > 0)
    setStudyIndex(0)
    setPickerOpen(false)
    setCollectionFilter('')
    setSelectedRoot(null)
    setShowAllRootWords(false)
    setRenamingFolder(false)
  }

  const handleRenameFolder = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selection || selection.kind !== 'folder' || !renameName.trim() || !window.api?.renameFolder) return
    const updated = await window.api.renameFolder(selection.id, renameName.trim(), renameDesc.trim())
    if (updated) {
      setSelection({ kind: 'folder', id: updated.id, title: updated.name, description: updated.description })
      setRenamingFolder(false)
      await loadAll()
    }
  }

  const handleGenerateTopicPack = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!topicQuery.trim() || !window.api?.generateLiveTopicPack || topicLoading) return
    setTopicLoading(true)
    setTopicError(null)
    try {
      const res = await window.api.generateLiveTopicPack({
        topic: topicQuery.trim(),
        packName: topicPackName.trim() || topicQuery.trim(),
        level: topicLevel,
        count: topicCount
      })
      await loadAll()
      if (res.addedWords.length === 0) {
        setTopicError('No new unlearned words with definitions were found for that topic. Try a broader term.')
        return
      }
      setTopicOpen(false)
      setTopicQuery('')
      setTopicPackName('')
      const packWords = await window.api.getWordsByPack(res.pack)
      setSelection({ kind: 'pack', id: res.pack, title: `${topicQuery.trim()} (Live Pack)` })
      setWords(packWords)
      setStudying(false)
      setCollectionFilter('')
    } catch (err: any) {
      setTopicError(String(err?.message || 'Could not reach live vocabulary service.'))
    } finally {
      setTopicLoading(false)
    }
  }

  const handleExportCollectionCsv = () => {
    if (words.length === 0 || !selection) return
    const csvEscape = (v: string) => `"${String(v || '').replace(/"/g, '""')}"`
    const rows = [
      'word,meaning,example,level,translation,roots',
      ...words.map((w) =>
        [
          csvEscape(w.word),
          csvEscape(w.meaning),
          csvEscape(w.example || ''),
          csvEscape(w.level || 'A1'),
          csvEscape(w.translation || ''),
          csvEscape(w.roots || '')
        ].join(',')
      )
    ]
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${selection.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleShuffleStudy = () => {
    if (words.length === 0) return
    setWords((prev) => [...prev].sort(() => Math.random() - 0.5))
    setStudying(true)
    setStudyIndex(0)
    setPickerOpen(false)
  }

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newFolderName.trim() || !window.api) return
    try {
      await window.api.createFolder(newFolderName.trim(), newFolderDesc.trim())
      setNewFolderName('')
      setNewFolderDesc('')
      setCreatingFolder(false)
      await loadAll()
    } catch {
      alert('A folder with this name already exists.')
    }
  }

  const handleDeleteFolder = async (folderId: number, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!window.api) return
    if (window.confirm('Delete this custom folder? Words inside remain in your main library.')) {
      await window.api.deleteFolder(folderId)
      if (selection?.kind === 'folder' && selection.id === folderId) {
        setSelection(null)
      }
      await loadAll()
    }
  }

  useEffect(() => {
    if (!pickerOpen || !window.api) return
    const timer = setTimeout(async () => {
      const res = await window.api.searchWords(pickerQuery, 'ALL', 'ALL')
      setPickerResults(res.slice(0, 20))
    }, 120)
    return () => clearTimeout(timer)
  }, [pickerOpen, pickerQuery])

  const folderWordIds = new Set(words.map((w) => w.id))

  const handleToggleWordInFolder = async (wordId: number) => {
    if (!selection || selection.kind !== 'folder' || !window.api) return
    if (folderWordIds.has(wordId)) {
      await window.api.removeWordFromFolder(selection.id, wordId)
    } else {
      await window.api.addWordToFolder(selection.id, wordId)
    }
    const updated = await window.api.getFolderWords(selection.id)
    setWords(updated)
    loadAll()
  }

  const isRootsPack = selection?.kind === 'pack' && selection.id.toLowerCase() === 'roots'

  const rootGroups = React.useMemo(() => {
    if (!isRootsPack) return []

    const COMMON_ROOT_MEANINGS: Record<string, string> = {
      ego: 'I, self',
      alter: 'other',
      ambi: 'both',
      anthro: 'human, mankind',
      anthrop: 'human, mankind',
      auto: 'self',
      bene: 'good, well',
      bio: 'life',
      chron: 'time',
      cred: 'believe',
      dic: 'say, speak',
      dict: 'say, speak',
      duc: 'lead',
      duct: 'lead',
      graph: 'write',
      gyn: 'woman',
      hetero: 'different',
      homo: 'same',
      log: 'word, study',
      logy: 'study of',
      mal: 'bad, evil',
      maniac: 'madness, obsession',
      mis: 'hate',
      miso: 'hate',
      morph: 'form, shape',
      mort: 'death',
      omni: 'all',
      path: 'feeling, suffering',
      phil: 'love',
      phob: 'fear',
      phon: 'sound',
      poly: 'many',
      port: 'carry',
      psych: 'mind, soul',
      scrib: 'write',
      script: 'write',
      spect: 'look, see',
      struct: 'build',
      tele: 'far, distant',
      theo: 'god',
      ver: 'truth',
      vid: 'see',
      vis: 'see',
      voc: 'voice, call'
    }

    const map = new Map<string, { key: string; root: string; meaning: string; words: Word[] }>()
    const isValidRootToken = (bare: string) => {
      if (!bare || bare.length < 2) return false
      if (/^[:\d\W]/.test(bare)) return false // skip malformed tokens like ':af' or suffixes like '-ist'
      if (bare.startsWith('-') || bare.endsWith('-')) return false
      return /^[a-zA-Z\u00C0-\u024F\s'-]+$/.test(bare)
    }

    const rootMatchesWord = (bare: string, wordStr: string): boolean => {
      const r = bare.toLowerCase().trim()
      const w = (wordStr || '').toLowerCase()
      if (!r || !w) return false
      if (w.includes(r)) return true
      if (r.endsWith('er') && w.includes(r.slice(0, -2) + 'r')) return true
      if (r.endsWith('e') && r.length >= 4 && w.includes(r.slice(0, -1))) return true
      return false
    }

    const addToGroup = (bare: string, meaning: string, w: Word) => {
      const key = bare.toLowerCase()
      const cleanMeaning = meaning || COMMON_ROOT_MEANINGS[key] || ''
      const existing = map.get(key)
      if (existing) {
        if (!existing.words.some((x) => x.id === w.id)) existing.words.push(w)
        if (!existing.meaning && cleanMeaning) existing.meaning = cleanMeaning
      } else {
        map.set(key, { key, root: bare.toLowerCase(), meaning: cleanMeaning, words: [w] })
      }
    }

    const unrootedWords: Word[] = []

    for (const w of words) {
      const tokens = (w.roots || '')
        .split(/[,;]/)
        .map((t) => t.trim())
        .filter(Boolean)

      let matchedAny = false
      for (const rawToken of tokens) {
        const m = rawToken.match(/^([^(]+?)(?:\s*\(([^)]+)\))?$/)
        const bare = (m?.[1] || rawToken).replace(/^root\s+/i, '').trim()
        const meaning = (m?.[2] || '').trim()
        if (isValidRootToken(bare) && rootMatchesWord(bare, w.word)) {
          addToGroup(bare, meaning, w)
          matchedAny = true
        }
      }
      if (!matchedAny) {
        unrootedWords.push(w)
      }
    }

    // Match words without explicit valid root tags (e.g. 'egotist') to known roots found in the word
    const knownKeys = Array.from(map.keys()).sort((a, b) => b.length - a.length)
    for (const w of unrootedWords) {
      const lowerWord = (w.word || '').toLowerCase()
      const matchedKey = knownKeys.find((k) => k.length >= 3 && lowerWord.includes(k))
      if (matchedKey) {
        addToGroup(matchedKey, '', w)
      } else {
        addToGroup('Other', 'Uncategorized root words', w)
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.key === 'other') return 1
      if (b.key === 'other') return -1
      return b.words.length - a.words.length || a.root.localeCompare(b.root)
    })
  }, [isRootsPack, words])

  const activeWords = React.useMemo(() => {
    if (isRootsPack && selectedRoot) {
      return rootGroups.find((g) => g.key === selectedRoot)?.words || []
    }
    return words
  }, [isRootsPack, selectedRoot, rootGroups, words])

  const handleRateCard = async (quality: number) => {
    const current = activeWords[studyIndex]
    if (current) {
      await submitReview(current.id, quality, 'flashcard')
    }
    if (studyIndex + 1 < activeWords.length) {
      setStudyIndex((i) => i + 1)
    } else {
      setStudying(false)
      setStudyIndex(0)
      loadStats()
      loadAll()
    }
  }

  const handleDeleteLibraryWord = async (id: number) => {
    if (window.confirm('Delete this word from your library?')) {
      await deleteWord(id)
      setWords((prev) => prev.filter((w) => w.id !== id))
      loadAll()
    }
  }

  return (
    <div className="p-7 max-w-6xl mx-auto space-y-8 animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-line">
        <div>
          {selection ? (
            <div className="flex items-center gap-3 mb-2">
              <button
                type="button"
                onClick={() => {
                  if (isRootsPack && selectedRoot) {
                    setSelectedRoot(null)
                    setStudying(false)
                    setCollectionFilter('')
                  } else {
                    setSelection(null)
                    setStudying(false)
                    setPickerOpen(false)
                    setSelectedRoot(null)
                  }
                }}
                className="text-xs font-medium text-ink-muted hover:text-ink flex items-center gap-1.5 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{isRootsPack && selectedRoot ? 'All Roots' : 'All Packs & Folders'}</span>
              </button>
              {isRootsPack && selectedRoot && (
                <button
                  type="button"
                  onClick={() => {
                    setSelection(null)
                    setStudying(false)
                    setPickerOpen(false)
                    setSelectedRoot(null)
                  }}
                  className="text-xs font-mono text-ink-muted hover:text-ink transition-colors"
                >
                  / All Packs &amp; Folders
                </button>
              )}
            </div>
          ) : null}
          <h1 className="hidden md:block font-display text-3xl font-bold text-ink tracking-tight">
            {selection
              ? isRootsPack && selectedRoot
                ? `Root: ${rootGroups.find((g) => g.key === selectedRoot)?.root || selectedRoot}`
                : selection.title
              : 'Word Packs & Folders'}
          </h1>
          <p className="hidden md:block text-sm text-ink-muted mt-1">
            {selection
              ? isRootsPack && !selectedRoot && !showAllRootWords
                ? `${rootGroups.length} roots · ${words.length} words in this pack`
                : `${activeWords.length} words in this ${isRootsPack && selectedRoot ? 'root' : 'collection'}`
              : 'Study curated themed packs or organize custom vocabulary folders'}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {selection ? (
            <>
              {selection.kind === 'folder' && !studying && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setRenameName(selection.title)
                      setRenameDesc(selection.description || '')
                      setRenamingFolder((r) => !r)
                    }}
                    className="px-3 py-2 rounded-lg bg-surface border border-line hover:border-ink/40 text-xs font-medium text-ink flex items-center gap-1.5 transition-colors"
                    title="Rename custom folder"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Rename</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickerOpen((p) => !p)}
                    className="px-3.5 py-2 rounded-lg bg-surface border border-line hover:border-ink/40 text-xs font-medium text-ink flex items-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{pickerOpen ? 'Done Adding' : 'Add Words'}</span>
                  </button>
                </>
              )}
              {words.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleExportCollectionCsv}
                    className="px-3 py-2 rounded-lg bg-surface border border-line hover:border-ink/40 text-xs font-medium text-ink flex items-center gap-1.5 transition-colors"
                    title="Export collection to CSV"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleShuffleStudy}
                    className="px-3 py-2 rounded-lg bg-surface border border-line hover:border-ink/40 text-xs font-medium text-ink flex items-center gap-1.5 transition-colors"
                    title="Shuffle and study flashcards"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>Shuffle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStudying((s) => !s)
                      setStudyIndex(0)
                      setPickerOpen(false)
                    }}
                    className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 transition-opacity flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{studying ? 'Exit Study' : 'Study Collection'}</span>
                  </button>
                </>
              )}
            </>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setTopicOpen((t) => !t)
                  setTopicError(null)
                }}
                className="px-3.5 py-2 rounded-lg bg-surface border border-line hover:border-ink/40 text-xs font-medium text-ink flex items-center gap-1.5 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Generate Topic Pack</span>
              </button>
              <button
                type="button"
                onClick={() => setCreatingFolder((c) => !c)}
                className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 transition-opacity flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Folder</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Rename Folder Inline Form */}
      {selection && selection.kind === 'folder' && renamingFolder && (
        <form onSubmit={handleRenameFolder} className="bento-card rounded-2xl p-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <input
            type="text"
            required
            autoFocus
            value={renameName}
            onChange={(e) => setRenameName(e.target.value)}
            placeholder="New folder name *"
            className="flex-1 bg-bg-alt border border-line rounded-lg px-3 py-2 text-xs text-ink focus:outline-none"
          />
          <input
            type="text"
            value={renameDesc}
            onChange={(e) => setRenameDesc(e.target.value)}
            placeholder="Description"
            className="flex-1 bg-bg-alt border border-line rounded-lg px-3 py-2 text-xs text-ink focus:outline-none"
          />
          <button type="submit" className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold">
            Save Name
          </button>
        </form>
      )}

      {/* Live Topic Pack Generator Form */}
      {!selection && topicOpen && (
        <form onSubmit={handleGenerateTopicPack} className="bento-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-ink flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                <span>Live {activeTargetMeta.name} Topic Pack Generator</span>
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Enter any subject or theme to discover real-time vocabulary, look up definitions &amp; translations, and save it as a pack.
              </p>
            </div>
            <button type="button" onClick={() => setTopicOpen(false)} className="text-ink-muted hover:text-ink">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              required
              autoFocus
              value={topicQuery}
              onChange={(e) => setTopicQuery(e.target.value)}
              placeholder="Topic (e.g. astronomy, psychology, legal)"
              className="sm:col-span-2 bg-bg-alt border border-line rounded-lg px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
            />
            <input
              type="text"
              value={topicPackName}
              onChange={(e) => setTopicPackName(e.target.value)}
              placeholder="Custom pack name (optional)"
              className="bg-bg-alt border border-line rounded-lg px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
            />
            <div className="flex items-center gap-2">
              <select
                value={topicLevel}
                onChange={(e) => setTopicLevel(e.target.value)}
                className="flex-1 bg-bg-alt border border-line rounded-lg px-2.5 py-2 text-xs text-ink focus:outline-none"
              >
                {CEFR_LEVELS.filter((l) => l !== 'ALL').map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
              <input
                type="number"
                min={3}
                max={25}
                value={topicCount}
                onChange={(e) => {
                  const n = parseInt(e.target.value, 10)
                  if (!isNaN(n)) setTopicCount(Math.max(3, Math.min(25, n)))
                }}
                className="w-16 bg-bg-alt border border-line rounded-lg px-2 py-2 text-xs font-mono text-center text-ink"
                title="Target words (3-25)"
              />
            </div>
          </div>
          {topicError && <p className="text-xs text-again">{topicError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTopicOpen(false)} className="px-4 py-2 text-xs text-ink-muted hover:text-ink">
              Cancel
            </button>
            <button
              type="submit"
              disabled={topicLoading || !topicQuery.trim()}
              className="px-5 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 disabled:opacity-50 flex items-center gap-1.5"
            >
              {topicLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>{topicLoading ? 'Fetching live words...' : 'Build Topic Pack'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Create Folder Inline Form */}
      {!selection && creatingFolder && (
        <form onSubmit={handleCreateFolder} className="bento-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-ink">Create Custom Folder</h2>
            <button
              type="button"
              onClick={() => setCreatingFolder(false)}
              className="text-ink-muted hover:text-ink"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Folder name (e.g. Interview Prep, Reading List)"
              className="bg-bg-alt border border-line rounded-lg px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
            />
            <input
              type="text"
              value={newFolderDesc}
              onChange={(e) => setNewFolderDesc(e.target.value)}
              placeholder="Short description (optional)"
              className="bg-bg-alt border border-line rounded-lg px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreatingFolder(false)}
              className="px-4 py-2 rounded-lg text-xs font-medium text-ink-muted hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85"
            >
              Create Folder
            </button>
          </div>
        </form>
      )}

      {/* VIEW 1: Study Mode inside Pack or Folder */}
      {selection && studying && activeWords[studyIndex] ? (
        <div className="space-y-6">
          <div className="max-w-xl mx-auto space-y-2">
            <div className="flex justify-between text-xs text-ink-muted font-mono">
              <span>CARD {studyIndex + 1} OF {activeWords.length}</span>
              <span className="text-ink font-semibold">
                {Math.round(((studyIndex + 1) / activeWords.length) * 100)}%
              </span>
            </div>
            <div className="w-full bg-bg-alt border border-line h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-ink h-full rounded-full transition-all duration-300"
                style={{ width: `${((studyIndex + 1) / activeWords.length) * 100}%` }}
              />
            </div>
          </div>

          <Flashcard
            word={activeWords[studyIndex]}
            onRate={handleRateCard}
            showRatingButtons={true}
          />
        </div>
      ) : selection ? (
        /* VIEW 2: Inside Selected Pack / Folder */
        <div className="space-y-6">
          {/* Picker drawer for Custom Folders */}
          {selection.kind === 'folder' && pickerOpen && (
            <div className="bento-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-3">
                <Search className="w-4 h-4 text-ink-muted" />
                <input
                  type="text"
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  placeholder="Search library words to add or remove..."
                  className="flex-1 bg-bg-alt border border-line rounded-lg px-3 py-1.5 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto">
                {pickerResults.map((w) => {
                  const inside = folderWordIds.has(w.id)
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => handleToggleWordInFolder(w.id)}
                      className={`p-2.5 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors ${
                        inside
                          ? 'bg-accent text-accent-contrast border-ink'
                          : 'bg-bg-alt border-line text-ink hover:border-ink/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-display text-sm font-bold capitalize truncate">{w.word}</p>
                        <p className={`text-[11px] truncate ${inside ? 'text-accent-contrast/70' : 'text-ink-muted'}`}>
                          {w.meaning}
                        </p>
                      </div>
                      {inside ? <Check className="w-4 h-4 flex-shrink-0" /> : <Plus className="w-4 h-4 flex-shrink-0" />}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {words.length === 0 ? (
            <div className="bento-card rounded-2xl p-14 text-center space-y-3">
              <FolderKanban className="w-8 h-8 text-ink-muted mx-auto" />
              <h3 className="font-display text-lg font-bold text-ink">This folder is empty</h3>
              <p className="text-sm text-ink-muted max-w-sm mx-auto">
                Click &ldquo;Add Words&rdquo; above or use the folder icon on any card in the Word Library.
              </p>
            </div>
          ) : isRootsPack && !selectedRoot && !showAllRootWords ? (
            (() => {
              const q = collectionFilter.trim().toLowerCase()
              const filteredRoots = q
                ? rootGroups.filter(
                    (g) =>
                      g.root.toLowerCase().includes(q) ||
                      g.meaning.toLowerCase().includes(q) ||
                      g.words.some((w) => w.word.toLowerCase().includes(q))
                  )
                : rootGroups

              return (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="relative flex-1 min-w-[220px] max-w-md">
                      <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={collectionFilter}
                        onChange={(e) => setCollectionFilter(e.target.value)}
                        placeholder="Search roots, meanings, or words..."
                        className="w-full h-9 bg-surface border border-line rounded-lg pl-8 pr-8 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
                      />
                      {collectionFilter && (
                        <button
                          type="button"
                          onClick={() => setCollectionFilter('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                          title="Clear filter"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-ink-muted">
                        {filteredRoots.length} roots
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAllRootWords(true)}
                        className="px-3 py-1.5 rounded-lg bg-surface border border-line hover:border-ink/40 text-xs font-medium text-ink transition-colors"
                      >
                        View All Words ({words.length})
                      </button>
                    </div>
                  </div>

                  {filteredRoots.length === 0 ? (
                    <div className="bento-card rounded-2xl p-10 text-center space-y-2">
                      <p className="text-sm font-medium text-ink">No roots match &ldquo;{collectionFilter}&rdquo;</p>
                      <button
                        type="button"
                        onClick={() => setCollectionFilter('')}
                        className="text-xs font-mono text-ink-muted hover:text-ink underline underline-offset-2"
                      >
                        Clear filter
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {filteredRoots.map((g) => {
                        const studiedCount = g.words.filter((w) => w.status && w.status !== 'new').length
                        const masteredCount = g.words.filter((w) => w.status === 'mastered').length
                        const studiedPct = g.words.length > 0 ? Math.round((studiedCount / g.words.length) * 100) : 0
                        const masteredPct = g.words.length > 0 ? Math.round((masteredCount / g.words.length) * 100) : 0

                        return (
                          <div
                            key={g.key}
                            className="bento-card bento-card-hover rounded-2xl p-5 flex flex-col justify-between gap-4 transition-all"
                          >
                            <div className="space-y-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-mono font-semibold uppercase tracking-widest px-2 py-0.5 rounded bg-bg-alt border border-line text-ink-muted">
                                  Root
                                </span>
                                <span className="text-xs font-mono text-ink-muted">
                                  {g.words.length} {g.words.length === 1 ? 'word' : 'words'}
                                </span>
                              </div>
                              <div>
                                <h3 className="font-display text-2xl font-bold text-ink capitalize">
                                  {g.root}
                                </h3>
                                {g.meaning && (
                                  <p className="text-xs text-ink-muted mt-0.5 line-clamp-1">{g.meaning}</p>
                                )}
                              </div>
                              <div className="space-y-1.5 pt-1">
                                <div className="flex justify-between text-[11px] font-mono text-ink-muted">
                                  <span>{studiedCount} / {g.words.length} studied</span>
                                  <span>{masteredPct}% mastered</span>
                                </div>
                                <div className="w-full bg-bg-alt h-1.5 rounded-full overflow-hidden border border-line/50">
                                  <div className="h-full bg-ink rounded-full" style={{ width: `${studiedPct}%` }} />
                                </div>
                              </div>
                            </div>

                            <div className="space-y-3 pt-2 border-t border-line/60">
                              <div className="flex flex-wrap gap-1.5">
                                {g.words.slice(0, 4).map((w) => (
                                  <span
                                    key={w.id}
                                    className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-bg-alt border border-line text-ink capitalize"
                                  >
                                    {w.word}
                                  </span>
                                ))}
                                {g.words.length > 4 && (
                                  <span className="text-[11px] font-mono text-ink-muted px-1.5 py-0.5">
                                    +{g.words.length - 4} more
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedRoot(g.key)
                                    setCollectionFilter('')
                                    setStudyIndex(0)
                                  }}
                                  className="flex-1 py-2 px-3 rounded-lg bg-surface border border-line hover:border-ink/40 text-xs font-medium text-ink transition-colors"
                                >
                                  Browse
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedRoot(g.key)
                                    setCollectionFilter('')
                                    setStudyIndex(0)
                                    setStudying(true)
                                  }}
                                  className="flex-1 py-2 px-3 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 flex items-center justify-center gap-1.5 transition-opacity"
                                >
                                  <Play className="w-3 h-3 fill-current" />
                                  <span>Study</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })()
          ) : (() => {
            const q = collectionFilter.trim().toLowerCase()
            const filteredWords = q
              ? activeWords.filter((w) =>
                  [w.word, w.meaning, w.translation, w.part_of_speech, w.phonetic, w.notes]
                    .filter(Boolean)
                    .some((field) => String(field).toLowerCase().includes(q))
                )
              : activeWords

            return (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-[220px] max-w-md">
                    <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={collectionFilter}
                      onChange={(e) => setCollectionFilter(e.target.value)}
                      placeholder="Filter words, meanings, or translations in this collection..."
                      className="w-full h-9 bg-surface border border-line rounded-lg pl-8 pr-8 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
                    />
                    {collectionFilter && (
                      <button
                        type="button"
                        onClick={() => setCollectionFilter('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                        title="Clear filter"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {isRootsPack && showAllRootWords && !selectedRoot && (
                      <button
                        type="button"
                        onClick={() => setShowAllRootWords(false)}
                        className="px-3 py-1.5 rounded-lg bg-surface border border-line hover:border-ink/40 text-xs font-medium text-ink transition-colors"
                      >
                        Group by Root ({rootGroups.length})
                      </button>
                    )}
                    <span className="text-xs font-mono text-ink-muted">
                      Showing {filteredWords.length} of {activeWords.length}
                    </span>
                  </div>
                </div>

                {filteredWords.length === 0 ? (
                  <div className="bento-card rounded-2xl p-10 text-center space-y-2">
                    <p className="text-sm font-medium text-ink">No words match &ldquo;{collectionFilter}&rdquo;</p>
                    <button
                      type="button"
                      onClick={() => setCollectionFilter('')}
                      className="text-xs font-mono text-ink-muted hover:text-ink underline underline-offset-2"
                    >
                      Clear filter
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredWords.map((w) => (
                      <div key={w.id} className="relative">
                        <WordCard
                          word={w}
                          onDelete={selection.kind === 'pack' ? handleDeleteLibraryWord : undefined}
                        />
                        {selection.kind === 'folder' && (
                          <button
                            type="button"
                            onClick={() => handleToggleWordInFolder(w.id)}
                            className="mt-1.5 text-[11px] text-ink-muted hover:text-again transition-colors px-1"
                          >
                            Remove from folder
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })()}
        </div>
      ) : (
        /* VIEW 3: Packs & Custom Folders Grid */
        <div className="space-y-8">
          {/* Custom Folders Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] font-mono font-semibold uppercase tracking-widest text-ink-muted flex items-center gap-1.5">
                <FolderKanban className="w-3.5 h-3.5" />
                <span>Custom Folders ({folders.length})</span>
              </h2>
            </div>

            {folders.length === 0 ? (
              <div className="bento-card rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-ink">Create your first study folder</p>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Group words for job interviews, exams, books, or personal review sets.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCreatingFolder(true)}
                  className="px-4 py-2 rounded-lg bg-bg-alt border border-line hover:border-ink/40 text-xs font-semibold text-ink transition-colors self-start sm:self-auto"
                >
                  + Create Folder
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {folders.map((folder) => (
                  <div
                    key={folder.id}
                    onClick={() => openFolder(folder, false)}
                    className="bento-card bento-card-interactive rounded-xl p-5 flex flex-col justify-between gap-4 cursor-pointer group"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-mono uppercase tracking-widest text-ink-muted">
                          Custom Folder
                        </span>
                        <h3 className="font-display text-lg font-bold text-ink mt-0.5">{folder.name}</h3>
                        {folder.description && (
                          <p className="text-xs text-ink-muted mt-1 line-clamp-2">{folder.description}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteFolder(folder.id, e)}
                        className="p-1.5 rounded-md text-ink-muted hover:text-again hover:bg-again/10 opacity-0 group-hover:opacity-100 transition-all"
                        title="Delete folder"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-line">
                      <span className="text-xs font-mono text-ink-2">{folder.wordCount} words</span>
                      <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => openFolder(folder, false)}
                          className="px-2.5 py-1 rounded-md bg-bg-alt border border-line hover:border-ink/30 text-[11px] font-medium text-ink transition-colors"
                        >
                          Browse
                        </button>
                        {folder.wordCount > 0 && (
                          <button
                            type="button"
                            onClick={() => openFolder(folder, true)}
                            className="px-2.5 py-1 rounded-md bg-accent text-accent-contrast text-[11px] font-semibold hover:opacity-85 transition-opacity"
                          >
                            Study
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* User & Live-Generated Vocabulary Packs Section */}
          <div className="space-y-3">
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-widest text-ink-muted flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              <span>Vocabulary Packs ({packs.length})</span>
            </h2>

            {packs.length === 0 ? (
              <div className="bento-card rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-ink">No vocabulary packs yet</p>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Generate a real-time pack for any topic, assign packs when adding words, or import flashcards.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTopicOpen(true)
                    setTopicError(null)
                  }}
                  className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 transition-opacity flex items-center gap-1.5 self-start sm:self-auto"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Generate Topic Pack</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {packs.map((pack) => {
                  const masteredPct = pack.totalWords
                    ? Math.round((pack.masteredWords / pack.totalWords) * 100)
                    : 0
                  return (
                    <div
                      key={pack.pack}
                      onClick={() => openPack(pack, false)}
                      className="bento-card bento-card-interactive rounded-xl p-5 flex flex-col justify-between gap-4 cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-mono uppercase tracking-widest text-ink-muted">
                            {pack.pack}
                          </span>
                          <h3 className="font-display text-lg font-bold text-ink mt-0.5">{pack.label}</h3>
                        </div>
                        <BookMarked className="w-4 h-4 text-ink-muted flex-shrink-0" />
                      </div>

                      <div className="space-y-2">
                        <div className="flex justify-between text-[11px] font-mono text-ink-muted">
                          <span>{pack.learnedWords} / {pack.totalWords} studied</span>
                          <span>{masteredPct}% mastered</span>
                        </div>
                        <div className="w-full h-1.5 bg-bg-alt rounded-full overflow-hidden">
                          <div
                            className="h-full bg-ink rounded-full transition-all duration-300"
                            style={{ width: `${pack.totalWords ? Math.round((pack.learnedWords / pack.totalWords) * 100) : 0}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-line" onClick={(e) => e.stopPropagation()}>
                        <span className="text-xs font-mono text-ink-2">{pack.totalWords} words</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openPack(pack, false)}
                            className="px-3 py-1.5 rounded-md bg-bg-alt border border-line hover:border-ink/30 text-xs font-medium text-ink transition-colors"
                          >
                            Browse
                          </button>
                          <button
                            type="button"
                            onClick={() => openPack(pack, true)}
                            className="px-3 py-1.5 rounded-md bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 transition-opacity flex items-center gap-1"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Study</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
