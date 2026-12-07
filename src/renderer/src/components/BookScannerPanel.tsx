import React, { useState } from 'react'
import {
  FileText,
  Upload,
  Sparkles,
  Loader2,
  CheckCircle2,
  BookPlus,
  Search
} from 'lucide-react'
import { BookScanResult, ChapterSummary } from '../../../shared/types'
import { CEFR_LEVELS } from '../../../shared/constants'
import { useSpeech } from '../hooks/useSpeech'
import { useSettingsStore } from '../store/useSettingsStore'

interface BookScannerPanelProps {
  chapters: ChapterSummary[]
  onImported: () => Promise<void>
}

export const BookScannerPanel: React.FC<BookScannerPanelProps> = ({ chapters, onImported }) => {
  const { speak } = useSpeech()
  const { settings } = useSettingsStore()

  const [minLength, setMinLength] = useState<number>(6)
  const [maxResults, setMaxResults] = useState<number>(60)
  const [pasteText, setPasteText] = useState('')
  const [pasteTitle, setPasteTitle] = useState('Chapter Excerpt')

  const [scanResult, setScanResult] = useState<BookScanResult | null>(null)
  const [selectedWords, setSelectedWords] = useState<Set<string>>(new Set())
  const [targetChapter, setTargetChapter] = useState('')
  const [targetLevel, setTargetLevel] = useState(
    settings.selectedLevel && settings.selectedLevel !== 'ALL' ? settings.selectedLevel : 'B2'
  )

  const [scanning, setScanning] = useState(false)
  const [importing, setImporting] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const handlePickFile = async () => {
    if (!window.api?.pickAndScanBookFile) return
    setScanning(true)
    setStatusMessage(null)
    try {
      const res = await window.api.pickAndScanBookFile({ minLength, maxResults })
      if (res) {
        setScanResult(res)
        setSelectedWords(new Set(res.candidates.slice(0, 15).map((c) => c.word)))
        if (!targetChapter) {
          setTargetChapter(res.title.replace(/\.[^.]+$/, ''))
        }
      }
    } catch (err: any) {
      setStatusMessage(err?.message || 'Could not scan file.')
    } finally {
      setScanning(false)
    }
  }

  const handleScanPasted = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pasteText.trim() || !window.api?.scanBookText) return
    setScanning(true)
    setStatusMessage(null)
    try {
      const res = await window.api.scanBookText(pasteText, pasteTitle.trim() || 'Pasted Excerpt', {
        minLength,
        maxResults
      })
      setScanResult(res)
      setSelectedWords(new Set(res.candidates.slice(0, 15).map((c) => c.word)))
    } catch (err: any) {
      setStatusMessage(err?.message || 'Could not scan pasted text.')
    } finally {
      setScanning(false)
    }
  }

  const toggleWord = (w: string) => {
    setSelectedWords((prev) => {
      const next = new Set(prev)
      if (next.has(w)) next.delete(w)
      else next.add(w)
      return next
    })
  }

  const handleEnrichAndImport = async () => {
    if (!scanResult || selectedWords.size === 0 || !window.api?.bulkAddWordsToChapter) return
    const chapterName = targetChapter.trim() || scanResult.title.replace(/\.[^.]+$/, '') || 'Scanned Book'
    setImporting(true)
    setStatusMessage(`Looking up definitions & translations for ${selectedWords.size} words...`)

    try {
      const picked = scanResult.candidates.filter((c) => selectedWords.has(c.word))
      const lines: string[] = []

      // Process in batches of 5 to stay fast without overwhelming dictionary APIs
      for (let i = 0; i < picked.length; i += 5) {
        const batch = picked.slice(i, i + 5)
        const resolved = await Promise.all(
          batch.map(async (item) => {
            const lookedUp = window.api?.lookupWord
              ? await window.api.lookupWord(item.word).catch(() => null)
              : null

            if (lookedUp && lookedUp.meaning) {
              const safeMeaning = lookedUp.meaning.replace(/\|/g, '/')
              const safeExample = (lookedUp.example || item.sampleSentence || '').replace(/\|/g, '/')
              const safeRelated = (lookedUp.synonyms || '').replace(/\|/g, ',')
              const safeTranslation = (lookedUp.translation || '').replace(/\|/g, '/')
              const pos = lookedUp.part_of_speech || 'noun'
              const phonetic = (lookedUp.phonetic || '').replace(/\|/g, '')
              return `${item.word} |  | ${safeMeaning} | ${safeExample} | ${safeRelated} | ${targetLevel} | ${pos} | ${phonetic} | ${safeTranslation}`
            }
            // Fallback preserving actual sentence context from scanned book
            const cleanCtx = item.sampleSentence.replace(/\|/g, '/')
            return `${item.word} |  | Discovered in "${chapterName}" | ${cleanCtx} |  | ${targetLevel} | noun |  | `
          })
        )
        lines.push(...resolved)
      }

      const res = await window.api.bulkAddWordsToChapter(chapterName, lines.join('\n'), {
        defaultLevel: targetLevel,
        defaultPos: 'noun'
      })

      setStatusMessage(
        `Imported ${res.added} new words (updated ${res.updated}) into chapter "${chapterName}".`
      )
      setSelectedWords(new Set())
      await onImported()
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Scanner Controls & Upload / Paste */}
      <div className="bento-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-ink flex items-center gap-2">
              <FileText className="w-5 h-5" />
              <span>Book, PDF &amp; Text Vocabulary Scanner</span>
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Extract unfamiliar words from any PDF, text, or Markdown book file, fetch live definitions &amp; translations, and save them into Chapters.
            </p>
          </div>

          <button
            type="button"
            onClick={handlePickFile}
            disabled={scanning}
            className="px-4 py-2.5 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 disabled:opacity-50 flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap"
          >
            {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            <span>Open PDF / TXT / MD File</span>
          </button>
        </div>

        {/* User Scanner Thresholds */}
        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-line text-xs">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-ink-muted">
              Min Word Length:
            </span>
            <input
              type="number"
              min={2}
              max={20}
              value={minLength}
              onChange={(e) => {
                const n = parseInt(e.target.value, 10)
                if (!isNaN(n)) setMinLength(Math.max(2, Math.min(20, n)))
              }}
              className="w-16 bg-bg-alt border border-line rounded-md px-2 py-1 text-xs font-mono text-center text-ink focus:outline-none focus:border-ink/40"
              title="Minimum word length (2-20 letters)"
            />
            <span className="text-[11px] font-mono text-ink-muted">letters</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-ink-muted">
              Max Words Shown:
            </span>
            <input
              type="number"
              min={0}
              max={1000}
              value={maxResults}
              onChange={(e) => {
                const n = parseInt(e.target.value, 10)
                if (!isNaN(n)) setMaxResults(Math.max(0, Math.min(1000, n)))
              }}
              className="w-16 bg-bg-alt border border-line rounded-md px-2 py-1 text-xs font-mono text-center text-ink focus:outline-none focus:border-ink/40"
              title="Maximum results (0 = All discovered)"
            />
            <button
              type="button"
              onClick={() => setMaxResults(0)}
              className={`px-2 py-1 rounded-md text-[11px] font-mono border transition-colors ${
                maxResults === 0
                  ? 'bg-accent text-accent-contrast border-ink font-semibold'
                  : 'bg-bg-alt border-line text-ink-muted hover:text-ink'
              }`}
            >
              All
            </button>
          </div>
        </div>

        {/* Optional Paste Text Excerpt */}
        <form onSubmit={handleScanPasted} className="space-y-3 pt-2 border-t border-line">
          <div className="flex items-center justify-between gap-2">
            <input
              type="text"
              value={pasteTitle}
              onChange={(e) => setPasteTitle(e.target.value)}
              placeholder="Source / Chapter title"
              className="bg-bg-alt border border-line rounded-lg px-3 py-1.5 text-xs text-ink w-64 focus:outline-none focus:border-ink/40"
            />
            <button
              type="submit"
              disabled={scanning || !pasteText.trim()}
              className="px-4 py-1.5 rounded-lg border border-line bg-surface text-xs font-semibold text-ink hover:border-ink/40 disabled:opacity-40 flex items-center gap-1.5"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Scan Pasted Text</span>
            </button>
          </div>
          <textarea
            rows={4}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder="Or paste pages / notes from your book here to discover new words not yet in your library..."
            className="w-full bg-bg-alt border border-line rounded-lg p-3 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40 leading-relaxed"
          />
        </form>

        {statusMessage && (
          <div className="p-3 rounded-lg bg-bg-alt border border-line text-xs text-ink flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}
      </div>

      {/* Scan Results */}
      {scanResult && (
        <div className="bento-card rounded-2xl p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-line">
            <div>
              <h3 className="font-display text-lg font-bold text-ink">{scanResult.title}</h3>
              <p className="text-xs font-mono text-ink-muted mt-0.5">
                Scanned {scanResult.totalWordsScanned.toLocaleString()} words · Found{' '}
                <strong className="text-ink">{scanResult.uniqueCandidates}</strong> unfamiliar words not in your library
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedWords(new Set(scanResult.candidates.map((c) => c.word)))}
                className="px-2.5 py-1.5 rounded-md bg-bg-alt border border-line text-[11px] font-medium text-ink"
              >
                Select All ({scanResult.candidates.length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedWords(new Set())}
                className="px-2.5 py-1.5 rounded-md bg-bg-alt border border-line text-[11px] font-medium text-ink-muted hover:text-ink"
              >
                Clear
              </button>
            </div>
          </div>

          {/* Import Target Row */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 p-3.5 rounded-xl bg-bg-alt border border-line">
            <input
              type="text"
              value={targetChapter}
              onChange={(e) => setTargetChapter(e.target.value)}
              list="scanner-chapters-list"
              placeholder="Target Book Chapter name..."
              className="flex-1 bg-surface border border-line rounded-lg px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:outline-none"
            />
            <datalist id="scanner-chapters-list">
              {chapters.map((ch) => (
                <option key={ch.id} value={ch.name} />
              ))}
            </datalist>

            <select
              value={targetLevel}
              onChange={(e) => setTargetLevel(e.target.value)}
              className="bg-surface border border-line rounded-lg px-3 py-2 text-xs text-ink focus:outline-none"
            >
              {CEFR_LEVELS.filter((l) => l !== 'ALL').map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleEnrichAndImport}
              disabled={importing || selectedWords.size === 0}
              className="px-4 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 disabled:opacity-40 flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookPlus className="w-3.5 h-3.5" />}
              <span>
                {importing
                  ? 'Looking up & Importing...'
                  : `Look Up Live & Import (${selectedWords.size})`}
              </span>
            </button>
          </div>

          {scanResult.candidates.length === 0 ? (
            <div className="py-10 text-center text-xs text-ink-muted">
              All qualifying words in this excerpt are already in your vocabulary library!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
              {scanResult.candidates.map((cand) => {
                const checked = selectedWords.has(cand.word)
                return (
                  <div
                    key={cand.word}
                    onClick={() => toggleWord(cand.word)}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-colors space-y-1.5 ${
                      checked
                        ? 'bg-bg-alt border-ink/50'
                        : 'bg-surface border-line hover:border-ink/30 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {}}
                          className="accent-current cursor-pointer"
                        />
                        <span className="font-display text-base font-bold text-ink capitalize">
                          {cand.word}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface border border-line text-ink-muted">
                          {cand.frequency}x
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          speak(cand.word)
                        }}
                        className="text-[11px] font-mono text-ink-muted hover:text-ink px-2 py-0.5 rounded hover:bg-surface"
                      >
                        Listen
                      </button>
                    </div>
                    <p className="text-[11px] italic text-ink-muted line-clamp-2 pl-6 leading-relaxed">
                      &ldquo;{cand.sampleSentence}&rdquo;
                    </p>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
