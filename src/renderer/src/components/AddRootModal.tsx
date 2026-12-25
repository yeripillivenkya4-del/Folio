import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, Sparkles, Plus, Check, Search, Loader2, ChevronDown } from 'lucide-react'
import { ChapterSummary, Word } from '../../../shared/types'

interface AddRootModalProps {
  isOpen: boolean
  onClose: () => void
  defaultChapter?: string
  initialRoot?: string
  initialMeaning?: string
  chapters: ChapterSummary[]
  chapterWords?: Word[]
  onSaveRoot: (data: {
    chapterName: string
    rootName: string
    rootMeaning: string
    origin?: string
    words: string[]
  }) => Promise<void>
}

export const AddRootModal: React.FC<AddRootModalProps> = ({
  isOpen,
  onClose,
  defaultChapter = '',
  initialRoot = '',
  initialMeaning = '',
  chapters,
  chapterWords = [],
  onSaveRoot
}) => {
  const [rootName, setRootName] = useState(initialRoot)
  const [rootMeaning, setRootMeaning] = useState(initialMeaning)
  const [origin, setOrigin] = useState<'Greek' | 'Latin' | 'French' | 'Other'>('Greek')
  const [chapter, setChapter] = useState(defaultChapter)
  const [availableWords, setAvailableWords] = useState<Word[]>(chapterWords)
  const [selectedWordIds, setSelectedWordIds] = useState<number[]>([])
  const [wordDropdownOpen, setWordDropdownOpen] = useState(false)
  const [wordFilterQuery, setWordFilterQuery] = useState('')
  const [newWordsInput, setNewWordsInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [isLookingUpRoot, setIsLookingUpRoot] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (isOpen) {
      const initialCh = defaultChapter || (chapters.length > 0 ? chapters[0].name : '')
      setRootName(initialRoot || '')
      setRootMeaning(initialMeaning || '')
      setOrigin('Greek')
      setChapter(initialCh)
      setSelectedWordIds([])
      setWordDropdownOpen(false)
      setWordFilterQuery('')
      setNewWordsInput('')
      setErrorMsg(null)
    }
  }, [isOpen, defaultChapter, initialRoot, initialMeaning, chapters])

  // Dynamically load words for the chosen chapter
  useEffect(() => {
    if (!isOpen) return
    const targetCh = (chapter || defaultChapter || '').trim()
    if (targetCh && window.api?.getWordsByChapter) {
      window.api.getWordsByChapter(targetCh).then((words) => {
        setAvailableWords(words)
        const rName = (initialRoot || rootName).trim().toLowerCase()
        if (rName) {
          const matchingIds = words
            .filter((w) => w.roots?.toLowerCase().includes(rName))
            .map((w) => w.id)
          setSelectedWordIds((prev) => Array.from(new Set([...prev, ...matchingIds])))
        }
      }).catch(() => {})
    } else if (chapterWords.length > 0) {
      setAvailableWords(chapterWords)
    }
  }, [isOpen, chapter, defaultChapter, initialRoot])

  if (!isOpen) return null

  const handleLookupRootOnline = async () => {
    const clean = rootName.trim()
    if (!clean) {
      setErrorMsg('Enter a root morpheme to look up.')
      return
    }

    try {
      setIsLookingUpRoot(true)
      setErrorMsg(null)
      let foundMeaning = ''
      // Query live dictionary / Wiktionary for this root
      if (window.api?.lookupWord) {
        const res = await window.api.lookupWord(clean)
        if (res?.meaning) {
          foundMeaning = res.meaning.slice(0, 80)
          setRootMeaning(foundMeaning)
        }
      }
      if (window.api?.decomposeWordRoots) {
        const decomp = await window.api.decomposeWordRoots(clean)
        if (decomp?.components && decomp.components.length > 0) {
          const comp = decomp.components[0]
          if (comp.meaning && !foundMeaning && !rootMeaning.trim()) setRootMeaning(comp.meaning)
          if (comp.origin) {
            const org = comp.origin.toLowerCase()
            if (org.includes('greek')) setOrigin('Greek')
            else if (org.includes('latin')) setOrigin('Latin')
            else if (org.includes('french')) setOrigin('French')
          }
        }
      }
    } catch {
      setErrorMsg('Could not reach online dictionary for this root.')
    } finally {
      setIsLookingUpRoot(false)
    }
  }

  const toggleSelectWord = (id: number) => {
    setSelectedWordIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanRoot = rootName.trim()
    const cleanMeaning = rootMeaning.trim()
    const cleanChapter = (chapter || defaultChapter || (chapters.length > 0 ? chapters[0].name : '') || 'Vocabulary Roots').trim()

    if (!cleanRoot) {
      setErrorMsg('Please provide a root word name.')
      return
    }

    try {
      setSaving(true)
      setErrorMsg(null)

      // Collect word names
      const linkedFromExisting = availableWords
        .filter((w) => selectedWordIds.includes(w.id))
        .map((w) => w.word.trim())
      const typedWords = newWordsInput
        .split(/[,;\n]/)
        .map((w) => w.trim())
        .filter(Boolean)

      const allWords = Array.from(new Set([...linkedFromExisting, ...typedWords]))

      await onSaveRoot({
        chapterName: cleanChapter,
        rootName: cleanRoot,
        rootMeaning: cleanMeaning,
        origin,
        words: allWords
      })

      onClose()
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not save root word.')
    } finally {
      setSaving(false)
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[100] no-drag flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-surface border border-line rounded-2xl w-full max-w-2xl shadow-deep flex flex-col max-h-[88vh] overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-line flex items-center justify-between flex-shrink-0">
          <div>
            <h2 className="text-base font-display font-bold text-ink tracking-tight flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-ink-muted" />
              <span>Add Root Word to Chapter</span>
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Define linguistic etymological roots and group chapter word families
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-bg-alt transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-again/15 border border-again/30 text-again text-xs font-medium">
              {errorMsg}
            </div>
          )}

          {/* Root Definition Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted">
                  Root Morpheme *
                </label>
                <button
                  type="button"
                  onClick={handleLookupRootOnline}
                  disabled={isLookingUpRoot || !rootName.trim()}
                  className="text-[10px] text-ink-muted hover:text-ink flex items-center gap-1 font-mono transition-colors disabled:opacity-40"
                  title="Lookup meaning and origin from live dictionary"
                >
                  {isLookingUpRoot ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Search className="w-2.5 h-2.5" />}
                  <span>Lookup</span>
                </button>
              </div>
              <input
                type="text"
                required
                autoFocus
                value={rootName}
                onChange={(e) => setRootName(e.target.value)}
                placeholder="e.g. gamos, misein, ego"
                className="w-full h-9 bg-bg-alt border border-line rounded-lg px-3 text-xs text-ink font-mono placeholder:text-ink-muted focus:outline-none focus:border-ink/50"
              />
            </div>

            <div className="sm:col-span-1">
              <label className="block text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted mb-1.5">
                Core Meaning *
              </label>
              <input
                type="text"
                required
                value={rootMeaning}
                onChange={(e) => setRootMeaning(e.target.value)}
                placeholder="e.g. marriage, hate, self"
                className="w-full h-9 bg-bg-alt border border-line rounded-lg px-3 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/50"
              />
            </div>

            <div className="sm:col-span-1">
              <label className="block text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted mb-1.5">
                Language / Origin
              </label>
              <div className="flex items-center gap-1">
                {(['Greek', 'Latin', 'French', 'Other'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setOrigin(lang)}
                    className={`flex-1 h-9 rounded-lg text-[10px] font-mono font-medium transition-colors border ${
                      origin === lang
                        ? 'bg-accent text-accent-contrast border-ink font-semibold'
                        : 'bg-bg-alt text-ink-muted border-line hover:border-ink/40'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Target Chapter */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted">
                Target Book Chapter
              </label>
              {chapters.length > 0 && (
                <span className="text-[10px] text-ink-muted font-mono">
                  {chapters.length} chapter{chapters.length === 1 ? '' : 's'} available
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                list="root-modal-chapters-list"
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
                placeholder="e.g. chapter-1, Session 1, Personality Types"
                className="flex-1 h-9 bg-bg-alt border border-line rounded-lg px-3 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/50"
              />
              {chapters.length > 0 && (
                <select
                  value={chapter}
                  onChange={(e) => setChapter(e.target.value)}
                  className="bg-bg-alt border border-line text-ink text-xs rounded-lg px-2.5 h-9 focus:outline-none max-w-[140px] truncate"
                >
                  <option value="">Select Chapter...</option>
                  {chapters.map((c) => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                </select>
              )}
            </div>
            <datalist id="root-modal-chapters-list">
              {chapters.map((c) => (
                <option key={c.id} value={c.name} />
              ))}
            </datalist>
          </div>

          {/* Link Existing Chapter Words (Collapsible Searchable Dropdown) */}
          {availableWords.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted">
                  Attach to Existing Words in {chapter || 'Chapter'} (Optional)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (selectedWordIds.length === availableWords.length) {
                      setSelectedWordIds([])
                    } else {
                      setSelectedWordIds(availableWords.map((w) => w.id))
                    }
                  }}
                  className="text-[10px] text-ink-muted hover:text-ink font-mono transition-colors"
                >
                  {selectedWordIds.length === availableWords.length ? 'Clear All' : 'Select All'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setWordDropdownOpen((o) => !o)}
                className="w-full h-9 px-3 rounded-lg bg-bg-alt border border-line hover:border-ink/40 flex items-center justify-between text-xs text-ink transition-colors"
              >
                <span className="truncate">
                  {selectedWordIds.length === 0
                    ? `Select words from ${chapter || 'chapter'} (${availableWords.length} available)`
                    : `${selectedWordIds.length} word${selectedWordIds.length === 1 ? '' : 's'} selected`}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-ink-muted transition-transform duration-150 flex-shrink-0 ${
                    wordDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {wordDropdownOpen && (
                <div className="rounded-xl bg-bg-alt border border-line p-2.5 space-y-2 shadow-sm">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={wordFilterQuery}
                      onChange={(e) => setWordFilterQuery(e.target.value)}
                      placeholder="Filter words..."
                      className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-surface border border-line text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
                    />
                  </div>
                  <div className="max-h-40 overflow-y-auto divide-y divide-line/50 rounded-lg border border-line bg-surface">
                    {availableWords
                      .filter((w) => !wordFilterQuery.trim() || w.word.toLowerCase().includes(wordFilterQuery.trim().toLowerCase()))
                      .map((w) => {
                        const isChecked = selectedWordIds.includes(w.id)
                        return (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => toggleSelectWord(w.id)}
                            className={`w-full px-3 py-2 text-left text-xs font-mono flex items-center justify-between gap-2 transition-colors ${
                              isChecked ? 'bg-accent/10 text-ink font-semibold' : 'text-ink-2 hover:bg-bg-alt'
                            }`}
                          >
                            <span className="truncate">{w.word}</span>
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 ${
                                isChecked ? 'bg-accent border-accent text-accent-contrast' : 'border-line'
                              }`}
                            >
                              {isChecked && <Check className="w-3 h-3 stroke-[2.5]" />}
                            </span>
                          </button>
                        )
                      })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Add New Derived Words */}
          <div>
            <label className="block text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted mb-1.5">
              Add Words For This Root (Optional — Comma or Line Separated)
            </label>
            <textarea
              rows={2}
              value={newWordsInput}
              onChange={(e) => setNewWordsInput(e.target.value)}
              placeholder="e.g. misogamist, bigamist, monogamist, polygamist"
              className="w-full bg-bg-alt border border-line rounded-lg px-3.5 py-2 text-xs font-mono text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/50 leading-relaxed"
            />
            <p className="text-[10px] text-ink-muted mt-1">
              Words typed here will be created in this chapter and automatically tagged with{' '}
              <code className="text-ink font-mono bg-bg-alt px-1 rounded">
                {rootName ? `${rootName} (${rootMeaning || origin})` : 'root'}
              </code>.
            </p>
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-line flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 rounded-lg text-xs font-medium text-ink-muted hover:text-ink transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !rootName.trim()}
              className="px-5 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 disabled:opacity-50 transition-all flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving Root...' : 'Save Root to Chapter'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  )
}
