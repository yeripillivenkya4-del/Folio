import React, { useState, Suspense, lazy } from 'react'
import { useNavigate } from 'react-router-dom'
import { Volume2, Trash2, Edit3, Calendar, RotateCcw, Star, FolderPlus, Check, GitFork, TableProperties, Sparkles, Lightbulb, Loader2, Compass } from 'lucide-react'
import { Word, CustomFolder, MorphemeSegment } from '../../../shared/types'
import { getWordRetrievability } from '../../../shared/fsrs'
import { useSpeech } from '../hooks/useSpeech'
import { useWordStore } from '../store/useWordStore'

const WordConstellationModal = lazy(() =>
  import('./WordConstellationModal').then((m) => ({ default: m.WordConstellationModal }))
)
const SemanticOrbitModal = lazy(() =>
  import('./SemanticOrbitModal').then((m) => ({ default: m.SemanticOrbitModal }))
)

const MAX_MORPHEME_CACHE = 500
const rendererMorphemeCache = new Map<string, MorphemeSegment[]>()

interface WordCardProps {
  word: Word
  onEdit?: (word: Word) => void
  onDelete?: (id: number) => void
}

const WordCardInner: React.FC<WordCardProps> = ({ word, onEdit, onDelete }) => {
  const navigate = useNavigate()
  const { speak, isSpeaking } = useSpeech()
  const toggleFavorite = useWordStore((s) => s.toggleFavorite)
  const [folderMenuOpen, setFolderMenuOpen] = useState(false)
  const [graphOpen, setGraphOpen] = useState(false)
  const [orbitOpen, setOrbitOpen] = useState(false)
  const [folders, setFolders] = useState<CustomFolder[]>([])
  const [assignedIds, setAssignedIds] = useState<number[]>([])
  const cacheKey = `${word.word.toLowerCase()}|${word.roots || ''}|${word.meaning || ''}`
  const [morphemes, setMorphemes] = useState<MorphemeSegment[]>(() => rendererMorphemeCache.get(cacheKey) || [])
  const [showMnemonic, setShowMnemonic] = useState(false)
  const [mnemonic, setMnemonic] = useState(word.mnemonic || '')
  const [loadingMnemonic, setLoadingMnemonic] = useState(false)

  React.useEffect(() => {
    let cancelled = false
    const cached = rendererMorphemeCache.get(cacheKey)
    if (cached) {
      setMorphemes(cached)
    } else if (window.api?.dissectMorphemes) {
      window.api
        .dissectMorphemes(word.word, word.roots, word.meaning)
        .then((segs) => {
          if (rendererMorphemeCache.size >= MAX_MORPHEME_CACHE) {
            const firstKey = rendererMorphemeCache.keys().next().value
            if (firstKey !== undefined) rendererMorphemeCache.delete(firstKey)
          }
          rendererMorphemeCache.set(cacheKey, segs)
          if (!cancelled) setMorphemes(segs)
        })
        .catch(() => {})
    }
    setMnemonic(word.mnemonic || '')
    return () => {
      cancelled = true
    }
  }, [word.id, cacheKey, word.mnemonic])

  const handleFetchMnemonic = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!window.api?.generateMnemonic) return
    setLoadingMnemonic(true)
    setShowMnemonic(true)
    try {
      const generated = await window.api.generateMnemonic(word.word, word.meaning, word.roots, word.notes)
      if (generated) {
        setMnemonic(generated)
        word.mnemonic = generated
        if (window.api?.updateWord) {
          await window.api.updateWord({ id: word.id, mnemonic: generated })
        }
      }
    } catch {
      // ignore
    } finally {
      setLoadingMnemonic(false)
    }
  }

  const openFolderMenu = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (folderMenuOpen) {
      setFolderMenuOpen(false)
      return
    }
    if (window.api?.getFolders && window.api?.getWordFolders) {
      const [allFolders, memberIds] = await Promise.all([
        window.api.getFolders(),
        window.api.getWordFolders(word.id)
      ])
      setFolders(allFolders)
      setAssignedIds(memberIds)
      setFolderMenuOpen(true)
    }
  }

  const handleToggleFolder = async (folderId: number, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!window.api) return
    if (assignedIds.includes(folderId)) {
      await window.api.removeWordFromFolder(folderId, word.id)
      setAssignedIds((prev) => prev.filter((id) => id !== folderId))
    } else {
      await window.api.addWordToFolder(folderId, word.id)
      setAssignedIds((prev) => [...prev, folderId])
    }
  }

  const statusBadge = (status?: string) => {
    switch (status) {
      case 'mastered':
        return 'text-accent-contrast bg-accent border-accent'
      case 'review':
        return 'text-ink bg-bg-alt border-ink/40'
      case 'learning':
        return 'text-ink-2 bg-bg-alt border-line'
      default:
        return 'text-ink-muted bg-bg-alt border-line'
    }
  }

  return (
    <div className="rounded-xl bento-card bento-card-interactive p-5 flex flex-col justify-between group">
      <div>
        {/* Top Badges & Actions */}
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-bg-alt border border-line text-ink-2">
              {word.level || 'A1'}
            </span>
            <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded bg-bg-alt text-ink-muted border border-line uppercase">
              {word.part_of_speech || 'noun'}
            </span>
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border capitalize ${statusBadge(word.status)}`}>
              {word.status || 'new'}
            </span>
            {(word.repetitions || 0) > 0 && (
              <span
                className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-bg-alt border border-line text-ink-muted"
                title="Live FSRS-5 Memory Retrievability"
              >
                R:{getWordRetrievability(word)}%
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 relative">
            <button
              onClick={openFolderMenu}
              className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-bg-alt transition-colors opacity-0 group-hover:opacity-100"
              title="Add to custom folder"
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>

            {folderMenuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-7 w-48 bento-card rounded-xl p-2 shadow-deep z-30 space-y-1"
              >
                <p className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-ink-muted">
                  Folders
                </p>
                {folders.length === 0 ? (
                  <p className="px-2 py-1.5 text-[11px] text-ink-muted">
                    No folders yet. Create one in Word Packs.
                  </p>
                ) : (
                  folders.map((f) => {
                    const active = assignedIds.includes(f.id)
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={(e) => handleToggleFolder(f.id, e)}
                        className="w-full px-2 py-1.5 rounded-md text-left text-xs flex items-center justify-between hover:bg-bg-alt text-ink transition-colors"
                      >
                        <span className="truncate">{f.name}</span>
                        {active && <Check className="w-3.5 h-3.5 flex-shrink-0" />}
                      </button>
                    )
                  })
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => navigate(`/grammar?word=${encodeURIComponent(word.word)}`)}
              className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-bg-alt transition-colors opacity-0 group-hover:opacity-100"
              title="Inspect Grammar & Inflections"
            >
              <TableProperties className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setGraphOpen(true)}
              className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-bg-alt transition-colors opacity-0 group-hover:opacity-100"
              title="Explore Word Constellation & Synonyms"
            >
              <GitFork className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setOrbitOpen(true)}
              className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-bg-alt transition-colors opacity-0 group-hover:opacity-100"
              title="Explore Semantic Nuance Orbit & Intensity Spectrum"
            >
              <Compass className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => toggleFavorite(word.id)}
              className={`p-1 rounded-md transition-colors ${
                word.is_favorite ? 'text-ink' : 'text-ink-muted hover:text-ink opacity-0 group-hover:opacity-100'
              }`}
              title={word.is_favorite ? 'Remove from favorites' : 'Star word as favorite'}
            >
              <Star className={`w-3.5 h-3.5 ${word.is_favorite ? 'fill-ink' : ''}`} />
            </button>
            {onEdit && (
              <button
                onClick={() => onEdit(word)}
                className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-bg-alt transition-colors opacity-0 group-hover:opacity-100"
                title="Edit word"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            )}
            {onDelete && (
              <button
                onClick={() => onDelete(word.id)}
                className="p-1 rounded-md text-ink-muted hover:text-again hover:bg-again/10 transition-colors opacity-0 group-hover:opacity-100"
                title="Delete word"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Word Title & Phonetic */}
        <div className="flex items-baseline gap-2 mb-2">
          <h3 className="font-display text-xl font-bold text-ink capitalize tracking-tight">{word.word}</h3>
          {word.phonetic && (
            <span className="text-xs font-mono text-ink-muted">{word.phonetic}</span>
          )}
          <button
            onClick={() => speak(word.word)}
            className={`ml-auto p-1 rounded-md text-ink-muted hover:text-ink hover:bg-bg-alt transition-colors ${
              isSpeaking ? 'text-ink bg-bg-alt' : ''
            }`}
            title="Pronounce"
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Meaning */}
        <p className="text-sm text-ink-2 leading-relaxed mb-2.5">{word.meaning}</p>

        {/* Translation */}
        {word.translation && (
          <p className="text-xs font-semibold text-ink mb-2.5">
            {word.translation}
          </p>
        )}

        {/* Example */}
        {word.example && (
          <p className="text-xs italic text-ink-muted bg-bg-alt p-2.5 rounded-lg border border-line leading-relaxed mb-2">
            “{word.example}”
          </p>
        )}

        {/* Morpheme Dissection (Prefix + Root + Suffix) */}
        {morphemes.length > 0 && (
          <div className="flex flex-wrap items-start gap-1.5 mb-2.5">
            {morphemes.map((m, idx) => (
              <span
                key={idx}
                className={`text-[11px] font-mono px-2.5 py-1 rounded-lg border inline-flex items-baseline gap-1.5 leading-snug max-w-full ${
                  m.type === 'prefix'
                    ? 'morpheme-prefix'
                    : m.type === 'suffix'
                    ? 'morpheme-suffix'
                    : 'morpheme-root'
                }`}
                title={`${m.type.toUpperCase()}: ${m.meaning} (${m.origin || 'Greek/Latin'})`}
              >
                <span className="font-bold whitespace-nowrap flex-shrink-0">{m.text}</span>
                <span className="text-[10px] opacity-85 break-words">({m.meaning})</span>
              </span>
            ))}
          </div>
        )}

        {/* Chapter & Etymology Roots */}
        {(word.chapter || word.roots) && (
          <div className="flex flex-wrap gap-1.5 mb-2">
            {word.chapter && (
              <span className="text-[10px] font-mono text-ink-2 bg-bg-alt px-2 py-0.5 rounded border border-line truncate max-w-full">
                {word.chapter}
              </span>
            )}
            {word.roots && (
              <div className="flex flex-wrap gap-1">
                {word.roots
                  .split(/[;,](?![^(]*\))/)
                  .map((t) => t.trim())
                  .filter(Boolean)
                  .map((rootToken, i) => (
                    <span
                      key={i}
                      className="text-[10px] font-mono text-ink bg-bg-alt px-2 py-0.5 rounded border border-line flex items-center gap-1"
                    >
                      <span className="text-[9px] text-ink-muted">root</span>
                      <span>{rootToken}</span>
                    </span>
                  ))}
              </div>
            )}
          </div>
        )}

        {/* Smart Mnemonic Peg */}
        {mnemonic && showMnemonic ? (
          <div className="text-[11px] text-ink-2 bg-bg-alt p-2.5 rounded-lg border border-line leading-relaxed mb-2 flex items-start gap-2">
            <Lightbulb className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            <p className="flex-1 min-w-0">{mnemonic}</p>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setShowMnemonic(false)
              }}
              className="text-[10px] font-mono text-ink-muted hover:text-ink px-1.5 py-0.5 rounded bg-surface border border-line shrink-0 transition-colors"
              title="Hide Smart Mnemonic"
            >
              Hide
            </button>
          </div>
        ) : (
          <div className="mb-2">
            <button
              type="button"
              onClick={(e) => {
                if (mnemonic) {
                  e.stopPropagation()
                  setShowMnemonic(true)
                } else {
                  handleFetchMnemonic(e)
                }
              }}
              disabled={loadingMnemonic}
              className="text-[10px] font-mono text-ink-muted hover:text-ink flex items-center gap-1 transition-colors disabled:opacity-50"
            >
              {loadingMnemonic ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Lightbulb className="w-3 h-3 text-amber-400" />
              )}
              <span>
                {loadingMnemonic
                  ? 'Generating peg...'
                  : mnemonic
                  ? 'Show Smart Mnemonic'
                  : '+ Smart Mnemonic'}
              </span>
            </button>
          </div>
        )}

        {/* Personal Mnemonic Notes */}
        {word.notes && (
          <p className="text-[11px] text-ink-muted bg-bg-alt px-2.5 py-1.5 rounded-lg border border-line leading-relaxed flex items-center gap-1.5">
            <span className="text-ink font-semibold text-[10px] uppercase font-mono">Note:</span>
            <span className="text-ink-2 truncate">{word.notes}</span>
          </p>
        )}
      </div>

      {/* Footer SRS Meta */}
      <div className="mt-4 pt-3 border-t border-line flex items-center justify-between text-[11px] font-mono text-ink-muted">
        <span className="flex items-center gap-1.5">
          <RotateCcw className="w-3 h-3" />
          <span>{word.repetitions || 0} reviews</span>
        </span>
        {word.due_date && (
          <span className="flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            <span>Due: {word.due_date}</span>
          </span>
        )}
      </div>

      {graphOpen && (
        <Suspense fallback={null}>
          <WordConstellationModal
            initialWord={word.word}
            onClose={() => setGraphOpen(false)}
          />
        </Suspense>
      )}

      {orbitOpen && (
        <Suspense fallback={null}>
          <SemanticOrbitModal
            word={word.word}
            meaning={word.meaning}
            partOfSpeech={word.part_of_speech}
            onClose={() => setOrbitOpen(false)}
          />
        </Suspense>
      )}
    </div>
  )
}

export const WordCard = React.memo(WordCardInner)
