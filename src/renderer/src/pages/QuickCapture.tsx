import React, { useState, useEffect } from 'react'
import { X, Search, Volume2, BookPlus, Loader2, Check, Sparkles } from 'lucide-react'
import { ChapterSummary } from '../../../shared/types'
import { CEFR_LEVELS } from '../../../shared/constants'
import { useTheme } from '../hooks/useTheme'
import { useSpeech } from '../hooks/useSpeech'
import { useSettingsStore } from '../store/useSettingsStore'

export const QuickCapture: React.FC = () => {
  useTheme()
  const { settings, loadSettings } = useSettingsStore()
  const { speak } = useSpeech()

  const [queryWord, setQueryWord] = useState('')
  const [phonetic, setPhonetic] = useState('')
  const [partOfSpeech, setPartOfSpeech] = useState('noun')
  const [meaning, setMeaning] = useState('')
  const [translation, setTranslation] = useState('')
  const [example, setExample] = useState('')
  const [roots, setRoots] = useState('')
  const [relatedWords, setRelatedWords] = useState('')
  const [level, setLevel] = useState(
    settings.selectedLevel && settings.selectedLevel !== 'ALL' ? settings.selectedLevel : 'B1'
  )
  const [chapter, setChapter] = useState('')
  const [pack, setPack] = useState('Quick Capture')
  const [chaptersList, setChaptersList] = useState<ChapterSummary[]>([])
  const [packsList, setPacksList] = useState<string[]>([])

  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)

  const performLookup = async (rawWord: string) => {
    const clean = rawWord.trim()
    if (!clean || !window.api?.lookupWord) return
    setLoading(true)
    setStatusMsg(null)
    try {
      const res = await window.api.lookupWord(clean)
      if (res) {
        setQueryWord(res.word || clean)
        setPhonetic(res.phonetic || '')
        setPartOfSpeech(res.part_of_speech || 'noun')
        setMeaning(res.meaning || '')
        setExample(res.example || '')
        setTranslation(res.translation || '')
        setRelatedWords(res.synonyms || '')
      } else {
        setStatusMsg(`No live entry found for "${clean}". Enter meaning manually below.`)
      }
    } catch {
      setStatusMsg('Dictionary service offline — enter definition manually.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadSettings().then(() => {
      const current = useSettingsStore.getState().settings
      if (current.selectedLevel && current.selectedLevel !== 'ALL') {
        setLevel(current.selectedLevel)
      }
    })
    if (window.api?.getChapters) {
      window.api.getChapters().then(setChaptersList).catch(() => {})
    }
    if (window.api?.getPacksSummary) {
      window.api
        .getPacksSummary()
        .then((packs) => setPacksList(packs.map((p) => p.pack)))
        .catch(() => {})
    }
    if (window.api?.getCaptureCandidate) {
      window.api.getCaptureCandidate().then((candidate: string) => {
        if (candidate) {
          setQueryWord(candidate)
          performLookup(candidate)
        }
      })
    }

    const unsub = window.api?.onCaptureWordEvent?.((incoming: string) => {
      if (incoming) {
        setQueryWord(incoming)
        performLookup(incoming)
      }
    })

    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        window.api?.closeQuickCapture?.()
      }
    }
    window.addEventListener('keydown', onEsc)

    return () => {
      unsub?.()
      window.removeEventListener('keydown', onEsc)
    }
  }, [])

  const handleSave = async (closeAfter: boolean) => {
    if (!queryWord.trim() || !meaning.trim() || !window.api?.addWord) return
    setSaving(true)
    setStatusMsg(null)
    try {
      await window.api.addWord({
        word: queryWord.trim().toLowerCase(),
        phonetic: phonetic.trim(),
        part_of_speech: partOfSpeech,
        meaning: meaning.trim(),
        translation: translation.trim(),
        example: example.trim(),
        roots: roots.trim(),
        related_words: relatedWords.trim(),
        level,
        chapter: chapter.trim(),
        pack: pack.trim() || 'Quick Capture'
      })
      if (closeAfter) {
        window.api?.closeQuickCapture?.()
      } else {
        setStatusMsg(`Saved "${queryWord.trim()}" to library.`)
        setQueryWord('')
        setPhonetic('')
        setMeaning('')
        setTranslation('')
        setExample('')
        setRoots('')
        setRelatedWords('')
      }
    } catch (err: any) {
      setStatusMsg(
        String(err?.message || '').includes('UNIQUE')
          ? `"${queryWord.trim()}" is already in your library.`
          : 'Could not save word.'
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="h-screen w-screen bg-bg text-ink flex flex-col border border-line select-none overflow-hidden">
      {/* Compact Frameless Header */}
      <div className="h-10 px-4 border-b border-line bg-bg-alt flex items-center justify-between drag-region flex-shrink-0">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Sparkles className="w-3.5 h-3.5 text-ink" />
          <span>Quick Capture</span>
          <span className="text-[10px] font-mono text-ink-muted">
            {settings.quickCaptureShortcut || 'Global Hotkey'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => window.api?.closeQuickCapture?.()}
          className="no-drag p-1 rounded text-ink-muted hover:text-ink hover:bg-surface"
          title="Close (Esc)"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            performLookup(queryWord)
          }}
          className="flex items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={queryWord}
              onChange={(e) => setQueryWord(e.target.value)}
              placeholder="Word to capture & look up..."
              className="w-full h-9 pl-8 pr-3 bg-bg-alt border border-line rounded-lg text-sm font-semibold text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
            />
          </div>
          <button
            type="button"
            onClick={() => queryWord.trim() && speak(queryWord.trim())}
            className="h-9 px-2.5 rounded-lg bg-bg-alt border border-line text-ink-muted hover:text-ink"
            title="Pronounce"
          >
            <Volume2 className="w-4 h-4" />
          </button>
          <button
            type="submit"
            disabled={loading || !queryWord.trim()}
            className="h-9 px-3.5 rounded-lg bg-accent text-accent-contrast font-semibold hover:opacity-85 disabled:opacity-40 flex items-center gap-1.5"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <span>Lookup</span>}
          </button>
        </form>

        {statusMsg && (
          <div className="px-3 py-2 rounded-lg bg-bg-alt border border-line text-[11px] text-ink flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 flex-shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block text-[10px] font-mono uppercase text-ink-muted mb-1">Phonetic</label>
            <input
              type="text"
              value={phonetic}
              onChange={(e) => setPhonetic(e.target.value)}
              placeholder="/.../"
              className="w-full bg-bg-alt border border-line rounded-lg px-2.5 py-1.5 font-mono text-ink focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono uppercase text-ink-muted mb-1">Part of Speech</label>
            <input
              type="text"
              value={partOfSpeech}
              onChange={(e) => setPartOfSpeech(e.target.value)}
              className="w-full bg-bg-alt border border-line rounded-lg px-2.5 py-1.5 text-ink focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono uppercase text-ink-muted mb-1">Level</label>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              className="w-full bg-bg-alt border border-line rounded-lg px-2 py-1.5 text-ink focus:outline-none"
            >
              {CEFR_LEVELS.filter((l) => l !== 'ALL').map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-mono uppercase text-ink-muted mb-1">
            Definition *
          </label>
          <textarea
            rows={2}
            value={meaning}
            onChange={(e) => setMeaning(e.target.value)}
            placeholder="Definition..."
            className="w-full bg-bg-alt border border-line rounded-lg p-2.5 text-ink focus:outline-none focus:border-ink/40 resize-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] font-mono uppercase text-ink-muted mb-1">
              Translation ({settings.nativeLanguage})
            </label>
            <input
              type="text"
              value={translation}
              onChange={(e) => setTranslation(e.target.value)}
              placeholder={settings.nativeLanguage ? `Translation in ${settings.nativeLanguage}...` : 'Translation...'}
              className="w-full bg-bg-alt border border-line rounded-lg px-2.5 py-1.5 text-ink focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono uppercase text-ink-muted mb-1">
              Book Chapter
            </label>
            <input
              type="text"
              value={chapter}
              onChange={(e) => setChapter(e.target.value)}
              list="quick-capture-chapters"
              placeholder="e.g. Session 4"
              className="w-full bg-bg-alt border border-line rounded-lg px-2.5 py-1.5 text-ink focus:outline-none"
            />
            <datalist id="quick-capture-chapters">
              {chaptersList.map((ch) => (
                <option key={ch.id} value={ch.name} />
              ))}
            </datalist>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] font-mono uppercase text-ink-muted mb-1">Roots (Optional)</label>
            <input
              type="text"
              value={roots}
              onChange={(e) => setRoots(e.target.value)}
              placeholder="e.g. misein (hate)"
              className="w-full bg-bg-alt border border-line rounded-lg px-2.5 py-1.5 text-ink focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono uppercase text-ink-muted mb-1">Pack / Deck</label>
            <input
              type="text"
              value={pack}
              onChange={(e) => setPack(e.target.value)}
              list="quick-capture-packs"
              placeholder="Quick Capture"
              className="w-full bg-bg-alt border border-line rounded-lg px-2.5 py-1.5 text-ink focus:outline-none"
            />
            <datalist id="quick-capture-packs">
              {packsList.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-mono uppercase text-ink-muted mb-1">Related Words</label>
          <input
            type="text"
            value={relatedWords}
            onChange={(e) => setRelatedWords(e.target.value)}
            placeholder="Synonyms / forms"
            className="w-full bg-bg-alt border border-line rounded-lg px-2.5 py-1.5 text-ink focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-[10px] font-mono uppercase text-ink-muted mb-1">Example Sentence</label>
          <input
            type="text"
            value={example}
            onChange={(e) => setExample(e.target.value)}
            placeholder="Usage example..."
            className="w-full bg-bg-alt border border-line rounded-lg px-2.5 py-1.5 text-ink focus:outline-none"
          />
        </div>
      </div>

      {/* Footer Actions */}
      <div className="p-3.5 border-t border-line bg-bg-alt flex items-center justify-end gap-2 flex-shrink-0">
        <button
          type="button"
          disabled={saving || !queryWord.trim() || !meaning.trim()}
          onClick={() => handleSave(false)}
          className="px-3.5 py-2 rounded-lg border border-line bg-surface text-xs font-medium text-ink hover:border-ink/40 disabled:opacity-40"
        >
          Save &amp; Another
        </button>
        <button
          type="button"
          disabled={saving || !queryWord.trim() || !meaning.trim()}
          onClick={() => handleSave(true)}
          className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 disabled:opacity-40 flex items-center gap-1.5"
        >
          <BookPlus className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving...' : 'Save & Close'}</span>
        </button>
      </div>
    </div>
  )
}
