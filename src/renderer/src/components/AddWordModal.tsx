import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, Search, Loader2, Save, Sparkles, Check } from 'lucide-react'
import { Word, ChapterSummary, RootEntry } from '../../../shared/types'
import { CEFR_LEVELS } from '../../../shared/constants'
import { estimateCefrLevel } from '../../../shared/cefr'
import { splitRootTokens } from '../../../shared/roots'
import { resolveLanguageOption } from '../../../shared/languages'
import { useSettingsStore } from '../store/useSettingsStore'

interface AddWordModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: (word: Partial<Word>) => Promise<void>
  initialData?: Word | null
  defaultChapter?: string
  defaultRoots?: string
}

export const AddWordModal: React.FC<AddWordModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialData,
  defaultChapter = '',
  defaultRoots = ''
}) => {
  const nativeLanguage = useSettingsStore((s) => s.settings.nativeLanguage)
  const targetLanguage = useSettingsStore((s) => s.settings.targetLanguage)
  const targetLangMeta = resolveLanguageOption(targetLanguage)
  const [word, setWord] = useState('')
  const [phonetic, setPhonetic] = useState('')
  const [partOfSpeech, setPartOfSpeech] = useState('noun')
  const [meaning, setMeaning] = useState('')
  const [translation, setTranslation] = useState('')
  const [example, setExample] = useState('')
  const [level, setLevel] = useState('A1')
  const [levelManual, setLevelManual] = useState(false)
  const [chapter, setChapter] = useState('')
  const [pack, setPack] = useState('')
  const [roots, setRoots] = useState('')
  const [relatedWords, setRelatedWords] = useState('')
  const [chaptersList, setChaptersList] = useState<ChapterSummary[]>([])
  const [packsList, setPacksList] = useState<string[]>([])
  const [existingRootsList, setExistingRootsList] = useState<RootEntry[]>([])
  const [detectedRootChips, setDetectedRootChips] = useState<Array<{ root: string; meaning: string }>>([])
  const [isLookingUp, setIsLookingUp] = useState(false)
  const [translationManual, setTranslationManual] = useState(false)
  const [packManual, setPackManual] = useState(false)
  const [lookupMessage, setLookupMessage] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (isOpen && window.api?.getChapters) {
      window.api.getChapters().then(setChaptersList).catch(() => {})
    }
    if (isOpen && window.api?.getPacksSummary) {
      window.api
        .getPacksSummary()
        .then((packs) => setPacksList(packs.map((p) => p.pack)))
        .catch(() => {})
    }
    if (isOpen && window.api?.getEtymologyRoots) {
      window.api.getEtymologyRoots().then(setExistingRootsList).catch(() => {})
    }
    if (initialData) {
      setWord(initialData.word || '')
      setPhonetic(initialData.phonetic || '')
      setPartOfSpeech(initialData.part_of_speech || 'noun')
      setMeaning(initialData.meaning || '')
      setTranslation(initialData.translation || '')
      setTranslationManual(Boolean(initialData.translation?.trim()))
      setExample(initialData.example || '')
      setLevel(initialData.level || 'A1')
      setLevelManual(true)
      setChapter(initialData.chapter || '')
      setPack(initialData.pack || '')
      setPackManual(Boolean(initialData.pack?.trim() && initialData.pack !== 'Custom' && initialData.pack !== 'General'))
      setRoots(initialData.roots || '')
      setRelatedWords(initialData.related_words || '')
    } else {
      setWord('')
      setPhonetic('')
      setPartOfSpeech('noun')
      setMeaning('')
      setTranslation('')
      setTranslationManual(false)
      setExample('')
      setLevel('A1')
      setLevelManual(false)
      setChapter(defaultChapter || '')
      setPack('')
      setPackManual(false)
      setRoots(defaultRoots || '')
      setRelatedWords('')
    }
    setLookupMessage(null)
    setDetectedRootChips([])
  }, [initialData, defaultChapter, defaultRoots, isOpen])

  // Real-time CEFR level preview as user types a new word
  useEffect(() => {
    if (!isOpen || initialData || levelManual) return
    const trimmed = word.trim()
    if (trimmed.length >= 2) {
      setLevel(estimateCefrLevel(trimmed))
    } else {
      setLevel('A1')
    }
  }, [word, isOpen, initialData, levelManual])

  // Clear auto-filled pack if user clears chapter or leave pack empty so backend resolves chapter's dominant pack
  useEffect(() => {
    if (!isOpen || packManual) return
    if (initialData) return
    setPack('')
  }, [chapter, isOpen, packManual, initialData])

  // Auto-translate English word into configured native language (e.g. Telugu) in real time
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  useEffect(() => {
    if (!isOpen || translationManual || !word.trim() || word.trim().length < 2 || !window.api?.translateWord) {
      return
    }
    let cancelled = false
    const timer = setTimeout(async () => {
      let tr = ''
      try {
        tr = await window.api.translateWord(word.trim())
      } catch {
        const res = await window.api.lookupWord?.(word.trim()).catch(() => null)
        tr = res?.translation || ''
      }
      if (!cancelled && tr) {
        setTranslation(tr)
      }
    }, 450)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [word, isOpen, translationManual])

  const handleDetectRoots = async (customWord?: string) => {
    const target = (customWord || word).trim()
    if (!target || !window.api?.decomposeWordRoots) return
    try {
      const res = await window.api.decomposeWordRoots(target)
      if (res?.components && res.components.length > 0) {
        const chips = res.components.map((c) => ({ root: c.root, meaning: c.meaning }))
        setDetectedRootChips(chips)
        if (!roots.trim() && res.rootsString) {
          setRoots(res.rootsString)
        }
      } else {
        setDetectedRootChips([])
      }
    } catch {
      // Ignore root decomposition error
    }
  }

  const handleLookup = async () => {
    if (!word.trim()) {
      setLookupMessage('Please enter a word to look up.')
      return
    }

    try {
      setIsLookingUp(true)
      setLookupMessage(null)
      if (window.api) {
        const result = await window.api.lookupWord(word.trim())
        if (result) {
          if (result.phonetic) setPhonetic(result.phonetic)
          if (result.part_of_speech) setPartOfSpeech(result.part_of_speech)
          if (result.meaning) setMeaning(result.meaning)
          if (result.example) {
            setExample(result.example)
          } else {
            try {
              const exRes = await fetch(
                `https://api.tatoeba.org/unstable/sentences?lang=eng&q=${encodeURIComponent(word.trim().toLowerCase())}&sort=relevance`
              )
              if (exRes.ok) {
                const exData = await exRes.json()
                const texts = (exData?.data || [])
                  .map((item: any) => String(item?.text || '').trim())
                  .filter((t: string) => t.length >= 12 && t.length <= 160)
                if (texts.length > 0) {
                  setExample(texts.find((t: string) => t.length >= 25 && t.length <= 130) || texts[0])
                }
              }
            } catch {
              // Ignore
            }
          }
          if (result.translation && (!translationManual || !translation.trim())) {
            setTranslation(result.translation)
          }
          if (result.synonyms && !relatedWords.trim()) setRelatedWords(result.synonyms)
          if (result.level) {
            setLevel(result.level)
            setLevelManual(true)
          }
          if (result.roots) {
            if (!roots.trim() && !defaultRoots.trim()) {
              setRoots(result.roots)
            }
            // Parse tokens for optional clickable chips (split only outside parentheses)
            const tokens = result.roots.split(/[;,](?![^(]*\))/).map((t) => t.trim()).filter(Boolean)
            const chips = tokens.map((token) => {
              const m = /^([^(]+)\(([^)]+)\)$/.exec(token)
              return m ? { root: m[1].trim(), meaning: m[2].trim() } : { root: token, meaning: '' }
            })
            setDetectedRootChips(chips)
          } else {
            handleDetectRoots(word.trim())
          }
          setLookupMessage(
            result.source === 'ai'
              ? 'Complete vocabulary & roots generated via AI.'
              : 'All fields (definition, phonetics, level & roots) auto-filled.'
          )
        } else {
          // If online lookup returned null, try local root decomposition
          await handleDetectRoots(word.trim())
          setLookupMessage('Word not found in live online dictionaries.')
        }
      }
    } catch {
      setLookupMessage('Could not reach online dictionary.')
    } finally {
      setIsLookingUp(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!word.trim() || !meaning.trim()) {
      alert('Word and Meaning are required.')
      return
    }

    try {
      setSaving(true)
      await onSave({
        id: initialData?.id,
        word: word.trim(),
        phonetic: phonetic.trim(),
        part_of_speech: partOfSpeech.trim(),
        meaning: meaning.trim(),
        translation: translation.trim(),
        example: example.trim(),
        level: levelManual ? level : '',
        chapter: chapter.trim(),
        pack: pack.trim() || undefined,
        roots: roots.trim(),
        related_words: relatedWords.trim()
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  if (!isOpen) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[100] no-drag flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-surface border-t sm:border border-line rounded-t-3xl sm:rounded-2xl w-full max-w-2xl shadow-deep flex flex-col max-h-[92dvh] sm:max-h-[86vh] overflow-hidden animate-in slide-in-from-bottom sm:fade-in duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pt-2.5 pb-0.5 flex justify-center flex-shrink-0">
          <div className="w-10 h-1 rounded-full bg-ink/25" />
        </div>
        {/* Header */}
        <div className="px-5 sm:px-6 py-3.5 sm:py-4 border-b border-line flex items-center justify-between flex-shrink-0">
          <div>
            <h2 className="text-base font-display font-bold text-ink tracking-tight">
              {initialData ? 'Edit Vocabulary Word' : 'Add Vocabulary Word'}
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Save custom {targetLangMeta.name} words with automatic live dictionary &amp; {nativeLanguage || 'native'} translation
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-bg-alt transition-colors"
            title="Close (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body + Sticky Footer */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-6 space-y-4 overflow-y-auto flex-1">
            {/* Word & Auto-fill */}
            <div>
              <label className="block text-[10px] font-mono font-semibold text-ink-muted uppercase tracking-widest mb-1.5">
                Word *
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  autoFocus
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={word}
                  onChange={(e) => setWord(e.target.value)}
                  placeholder={`Enter any ${targetLangMeta.name} word...`}
                  className="flex-1 h-10 bg-bg-alt border border-line rounded-lg px-3.5 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/50 font-medium transition-colors"
                />
                <button
                  type="button"
                  onClick={handleLookup}
                  disabled={isLookingUp || !word.trim()}
                  className="h-10 px-4 bg-accent disabled:opacity-40 text-accent-contrast text-xs font-semibold rounded-lg hover:opacity-85 flex items-center gap-1.5 transition-opacity whitespace-nowrap"
                >
                  {isLookingUp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                  <span>Auto-fill</span>
                </button>
              </div>
              {lookupMessage && (
                <p className="text-[11px] mt-1.5 text-ink-2">
                  {lookupMessage}
                </p>
              )}
            </div>

            {/* Compact Metadata Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-3">
                <label className="block text-[10px] font-mono font-semibold text-ink-muted uppercase tracking-widest mb-1.5">
                  Phonetic IPA
                </label>
                <input
                  type="text"
                  value={phonetic}
                  onChange={(e) => setPhonetic(e.target.value)}
                  placeholder="/.../"
                  className="w-full h-9 bg-bg-alt border border-line rounded-lg px-3 text-xs text-ink font-mono placeholder:text-ink-muted focus:outline-none focus:border-ink/50 transition-colors"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[10px] font-mono font-semibold text-ink-muted uppercase tracking-widest mb-1.5">
                  Part of Speech
                </label>
                <input
                  type="text"
                  list="addword-pos-list"
                  value={partOfSpeech}
                  onChange={(e) => setPartOfSpeech(e.target.value)}
                  placeholder="noun, verb..."
                  className="w-full h-9 bg-bg-alt border border-line rounded-lg px-3 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/50 transition-colors"
                />
                <datalist id="addword-pos-list">
                  {['noun', 'verb', 'adjective', 'adverb', 'idiom', 'phrase', 'phrasal verb', 'preposition', 'conjunction'].map((pos) => (
                    <option key={pos} value={pos} />
                  ))}
                </datalist>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[10px] font-mono font-semibold text-ink-muted uppercase tracking-widest mb-1.5">
                  Level {!levelManual && !initialData && <span className="text-accent normal-case">(auto)</span>}
                </label>
                <select
                  value={level}
                  onChange={(e) => {
                    setLevel(e.target.value)
                    setLevelManual(true)
                  }}
                  className="w-full h-9 bg-bg-alt border border-line rounded-lg px-2.5 text-xs font-mono text-ink focus:outline-none focus:border-ink/50 transition-colors cursor-pointer"
                >
                  {CEFR_LEVELS.filter(l => l !== 'ALL').map((lvl) => (
                    <option key={lvl} value={lvl}>{lvl}</option>
                  ))}
                </select>
              </div>

              <div className="col-span-2 sm:col-span-4">
                <label className="block text-[10px] font-mono font-semibold text-ink-muted uppercase tracking-widest mb-1.5">
                  {nativeLanguage ? `${nativeLanguage} Translation` : 'Translation'}
                </label>
                <input
                  type="text"
                  value={translation}
                  onChange={(e) => {
                    setTranslation(e.target.value)
                    setTranslationManual(e.target.value.trim().length > 0)
                  }}
                  placeholder={nativeLanguage ? `Auto or type in ${nativeLanguage}...` : 'Translation...'}
                  className="w-full h-9 bg-bg-alt border border-line rounded-lg px-3 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/50 transition-colors"
                />
              </div>
            </div>

            {/* Meaning & Example Side-by-Side */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[10px] font-mono font-semibold text-ink-muted uppercase tracking-widest mb-1.5">
                  Meaning (Definition) *
                </label>
                <textarea
                  required
                  rows={3}
                  value={meaning}
                  onChange={(e) => setMeaning(e.target.value)}
                  placeholder="English explanation..."
                  className="w-full bg-bg-alt border border-line rounded-lg px-3.5 py-2.5 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/50 leading-relaxed resize-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-[10px] font-mono font-semibold text-ink-muted uppercase tracking-widest mb-1.5">
                  Example Sentence
                </label>
                <textarea
                  rows={3}
                  value={example}
                  onChange={(e) => setExample(e.target.value)}
                  placeholder="Sentence usage..."
                  className="w-full bg-bg-alt border border-line rounded-lg px-3.5 py-2.5 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/50 italic leading-relaxed resize-none transition-colors"
                />
              </div>
            </div>

            {/* Organization & Etymology Sub-card */}
            <div className="p-3.5 rounded-xl bg-bg-alt/60 border border-line space-y-3">
              <p className="text-[10px] font-mono font-semibold uppercase tracking-widest text-ink-muted">
                Chapter, Pack &amp; Etymology (Optional)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-ink-muted mb-1">Chapter / Session</label>
                  <input
                    type="text"
                    list="wpme-chapters-datalist"
                    value={chapter}
                    onChange={(e) => setChapter(e.target.value)}
                    placeholder="Select or type chapter..."
                    className="w-full h-8 bg-surface border border-line rounded-lg px-2.5 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40 transition-colors"
                  />
                  <datalist id="wpme-chapters-datalist">
                    {chaptersList.map((ch) => (
                      <option key={ch.id} value={ch.name} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-[10px] text-ink-muted mb-1">Pack / Deck</label>
                  <input
                    type="text"
                    list="addword-packs-datalist"
                    value={pack}
                    onChange={(e) => {
                      const val = e.target.value
                      setPack(val)
                      setPackManual(Boolean(val.trim()))
                    }}
                    placeholder={chapter.trim() ? 'Auto from chapter (or type pack)...' : 'Select or type pack...'}
                    className="w-full h-8 bg-surface border border-line rounded-lg px-2.5 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40 transition-colors"
                  />
                  <datalist id="addword-packs-datalist">
                    {packsList.map((pk) => (
                      <option key={pk} value={pk} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[10px] text-ink-muted">Etymology Roots</label>
                    <button
                      type="button"
                      onClick={() => handleDetectRoots()}
                      className="text-[10px] text-ink-muted hover:text-ink flex items-center gap-1 font-mono transition-colors"
                      title="Auto-detect Greek & Latin roots"
                    >
                      <Sparkles className="w-2.5 h-2.5" />
                      <span>Detect Roots</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    list="addword-roots-datalist"
                    value={roots}
                    onChange={(e) => setRoots(e.target.value)}
                    placeholder="e.g. misein (hate); gamos (marriage)"
                    className="w-full h-8 bg-surface border border-line rounded-lg px-2.5 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40 transition-colors"
                  />
                  <datalist id="addword-roots-datalist">
                    {existingRootsList.map((r) => (
                      <option key={r.root} value={`${r.root}${r.meaning ? ` (${r.meaning})` : ''}`} />
                    ))}
                  </datalist>

                  {/* Quick-select chips from existing library roots */}
                  {existingRootsList.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 mt-1.5">
                      <span className="text-[10px] text-ink-muted font-mono">Roots:</span>
                      {existingRootsList.slice(0, 10).map((r) => {
                        const token = `${r.root}${r.meaning ? ` (${r.meaning})` : ''}`
                        const isAttached = roots.toLowerCase().includes(r.root.toLowerCase())
                        return (
                          <button
                            key={r.root}
                            type="button"
                            onClick={() => {
                              if (isAttached) {
                                const remaining = splitRootTokens(roots)
                                  .filter((t) => !t.toLowerCase().includes(r.root.toLowerCase()))
                                  .join('; ')
                                setRoots(remaining)
                              } else {
                                setRoots(roots.trim() ? `${roots.trim()}; ${token}` : token)
                              }
                            }}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors flex items-center gap-1 border ${
                              isAttached
                                ? 'bg-accent text-accent-contrast border-ink font-semibold'
                                : 'bg-bg-alt text-ink-muted border-line hover:border-ink/50 hover:text-ink'
                            }`}
                            title={isAttached ? 'Click to detach this root' : 'Click to attach this root'}
                          >
                            <span>{r.root}</span>
                            {r.meaning && <span className={isAttached ? 'text-accent-contrast/75' : 'text-ink-muted'}>({r.meaning})</span>}
                            {isAttached && <Check className="w-2.5 h-2.5 stroke-[2.5]" />}
                          </button>
                        )
                      })}
                    </div>
                  )}

                  {detectedRootChips.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 mt-1.5">
                      <span className="text-[10px] text-ink-muted font-mono">Found:</span>
                      {detectedRootChips.map((c, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            const token = `${c.root}${c.meaning ? ` (${c.meaning})` : ''}`
                            if (!roots.includes(c.root)) {
                              setRoots(roots ? `${roots}; ${token}` : token)
                            }
                          }}
                          className="px-1.5 py-0.5 rounded bg-bg-alt border border-line hover:border-ink/50 text-[10px] font-mono text-ink transition-colors flex items-center gap-0.5"
                          title="Click to add root"
                        >
                          <span className="font-semibold">{c.root}</span>
                          {c.meaning && <span className="text-ink-muted">({c.meaning})</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[10px] text-ink-muted mb-1">Related Words / Synonyms</label>
                  <input
                    type="text"
                    value={relatedWords}
                    onChange={(e) => setRelatedWords(e.target.value)}
                    placeholder="Synonyms or related forms..."
                    className="w-full h-8 bg-surface border border-line rounded-lg px-2.5 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40 transition-colors"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Sticky Footer buttons (always visible) */}
          <div className="px-6 py-3.5 border-t border-line bg-bg-alt flex items-center justify-between gap-2.5 flex-shrink-0">
            <span className="text-[10px] font-mono text-ink-muted">
              * Required fields
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-ink-muted hover:text-ink hover:bg-surface border border-transparent hover:border-line transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 disabled:opacity-50 flex items-center gap-1.5 transition-opacity"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Word'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  )
}
