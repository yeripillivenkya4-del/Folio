import React, { useState, useEffect, useRef, lazy, Suspense } from 'react'
import { Volume2, RotateCcw, Check, Star, Snail, StickyNote, Edit2, Save, X, Mic, Square, Play, Lightbulb, Sparkles, Loader2, Compass } from 'lucide-react'
import { Word, MorphemeSegment } from '../../../shared/types'
import { getWordRetrievability } from '../../../shared/fsrs'
import { useSpeech } from '../hooks/useSpeech'
import { useVoiceRecorder } from '../hooks/useVoiceRecorder'
import { useHotkeys } from '../hooks/useHotkeys'
import { useWordStore } from '../store/useWordStore'
import { triggerHaptic } from '../mobile/haptics'

const SemanticOrbitModal = lazy(() =>
  import('./SemanticOrbitModal').then((m) => ({ default: m.SemanticOrbitModal }))
)

interface FlashcardProps {
  word: Word
  onRate?: (quality: number) => void
  onNext?: () => void
  showRatingButtons?: boolean
  autoPlayAudio?: boolean
}

function previewIntervalLabel(word: Word, quality: number): string {
  if (quality < 3) return '1d'
  const reps = word.repetitions ?? 0
  const ease = word.ease_factor ?? 2.5
  const prevInterval = word.interval_days ?? 0

  if (reps === 0) return '1d'
  if (reps === 1) return '3d'
  const nextDays = Math.max(1, Math.round(prevInterval * ease))
  return nextDays >= 30 ? `${Math.round(nextDays / 30)}mo` : `${nextDays}d`
}

export const Flashcard: React.FC<FlashcardProps> = ({
  word,
  onRate,
  onNext,
  showRatingButtons = true,
  autoPlayAudio = false
}) => {
  const [isFlipped, setIsFlipped] = useState(false)
  const [swipeX, setSwipeX] = useState(0)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null)
  const didSwipeRef = useRef(false)
  const [isEditingNotes, setIsEditingNotes] = useState(false)
  const [notesVal, setNotesVal] = useState(word.notes || '')
  const { speak, speakSlow, isSpeaking } = useSpeech()
  const {
    isRecording,
    isPlayingBack,
    hasRecording,
    levels,
    micError,
    startRecording,
    stopRecording,
    playRecording,
    clearRecording
  } = useVoiceRecorder()
  const { toggleFavorite } = useWordStore()
  const [morphemesList, setMorphemesList] = useState<MorphemeSegment[]>([])
  const [mnemonicText, setMnemonicText] = useState(word.mnemonic || '')
  const [generatingMnemonic, setGeneratingMnemonic] = useState(false)
  const [orbitOpen, setOrbitOpen] = useState(false)

  // Reset flip, notes, and voice clip when word changes
  useEffect(() => {
    setIsFlipped(false)
    setIsEditingNotes(false)
    setNotesVal(word.notes || '')
    setMnemonicText(word.mnemonic || '')
    clearRecording()
    if (autoPlayAudio && word.word) {
      speak(word.word)
    }
    if (window.api?.dissectMorphemes) {
      window.api.dissectMorphemes(word.word, word.roots, word.meaning).then(setMorphemesList).catch(() => {})
    }
  }, [word.id, autoPlayAudio])

  const handleGenerateMnemonic = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!window.api?.generateMnemonic) return
    setGeneratingMnemonic(true)
    try {
      const generated = await window.api.generateMnemonic(word.word, word.meaning, word.roots, word.notes)
      if (generated) {
        setMnemonicText(generated)
        word.mnemonic = generated
        if (window.api?.updateWord) {
          await window.api.updateWord({ id: word.id, mnemonic: generated })
        }
      }
    } catch {
      // ignore
    } finally {
      setGeneratingMnemonic(false)
    }
  }

  const handleSaveNotes = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (window.api) {
      await window.api.saveWordNotes(word.id, notesVal.trim())
      word.notes = notesVal.trim()
    }
    setIsEditingNotes(false)
  }

  const handleFlip = () => {
    if (didSwipeRef.current) {
      didSwipeRef.current = false
      return
    }
    setIsFlipped(prev => !prev)
  }

  const handleRate = (quality: number) => {
    if (onRate) {
      triggerHaptic(quality < 3 ? 'warning' : 'success')
      setIsFlipped(false)
      onRate(quality)
    }
  }

  // Hotkeys
  useHotkeys({
    space: handleFlip,
    '1': () => { if (isFlipped && onRate) handleRate(1) },
    '2': () => { if (isFlipped && onRate) handleRate(3) },
    '3': () => { if (isFlipped && onRate) handleRate(4) },
    '4': () => { if (isFlipped && onRate) handleRate(5) }
  })

  return (
    <div className="w-full max-w-xl mx-auto flex flex-col items-center">
      {/* 3D Flip Container (auto-sizing grid — zero inner scrollbar + mobile swipe-to-grade) */}
      <div
        onClick={handleFlip}
        onTouchStart={(e) => {
          if (!onRate) return
          const t = e.touches[0]
          touchStartRef.current = { x: t.clientX, y: t.clientY }
          didSwipeRef.current = false
        }}
        onTouchMove={(e) => {
          if (!onRate || !touchStartRef.current) return
          const t = e.touches[0]
          const dx = t.clientX - touchStartRef.current.x
          const dy = t.clientY - touchStartRef.current.y
          if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.15) {
            didSwipeRef.current = true
            setSwipeX(Math.max(-160, Math.min(160, dx)))
          }
        }}
        onTouchEnd={() => {
          if (!onRate || !touchStartRef.current) {
            setSwipeX(0)
            return
          }
          if (swipeX <= -100) {
            handleRate(1)
          } else if (swipeX >= 100) {
            handleRate(4)
          }
          touchStartRef.current = null
          setSwipeX(0)
        }}
        style={{
          transform: swipeX !== 0 ? `translateX(${swipeX}px) rotate(${swipeX * 0.04}deg)` : undefined,
          transition: touchStartRef.current ? 'none' : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className="relative w-full cursor-pointer perspective-1000 select-none group"
      >
        {swipeX < -35 && (
          <div className="sm:hidden absolute top-3 right-3 z-30 px-2.5 py-1 rounded-lg bg-rose-500/90 text-white text-[11px] font-mono font-bold tracking-wider shadow-md pointer-events-none">
            AGAIN
          </div>
        )}
        {swipeX > 35 && (
          <div className="sm:hidden absolute top-3 left-3 z-30 px-2.5 py-1 rounded-lg bg-emerald-500/90 text-white text-[11px] font-mono font-bold tracking-wider shadow-md pointer-events-none">
            GOOD
          </div>
        )}
        <div 
          className={`grid w-full duration-500 preserve-3d transition-transform ${
            isFlipped ? 'rotate-y-180' : ''
          }`}
        >
          {/* FRONT */}
          <div className="[grid-area:1/1] w-full min-h-[210px] sm:min-h-[235px] rounded-2xl bento-card bg-dot-grid p-4 sm:p-5 flex flex-col justify-between items-center backface-hidden transition-all overflow-hidden group-hover:border-ink/30">
            {/* no glow — clean monochrome */}

            {/* Header tags */}
            <div className="w-full flex justify-between items-center z-10">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="px-2.5 py-0.5 text-[11px] font-mono font-semibold rounded-md bg-bg-alt border border-line text-ink-muted">
                  {word.level || 'A1'}
                </span>
                {word.chapter && (
                  <span className="px-2 py-0.5 text-[10px] font-mono rounded-md bg-bg-alt border border-line text-ink-muted truncate max-w-[180px]">
                    {word.chapter}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {(word.repetitions || 0) > 0 && (
                  <span
                    className="px-2 py-0.5 text-[10px] font-mono rounded-md bg-bg-alt border border-line text-ink-2"
                    title="Live FSRS-5 Memory Retrievability"
                  >
                    R {getWordRetrievability(word)}%
                  </span>
                )}
                <span className="text-[11px] font-medium text-ink-muted capitalize">
                  {word.status ? word.status : 'New'}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleFavorite(word.id)
                  }}
                  className={`p-1 rounded-md transition-colors ${
                    word.is_favorite ? 'text-ink' : 'text-ink-muted hover:text-ink'
                  }`}
                  title={word.is_favorite ? 'Remove favorite' : 'Add to favorites'}
                >
                  <Star className={`w-4 h-4 ${word.is_favorite ? 'fill-ink' : ''}`} />
                </button>
              </div>
            </div>

            {/* Main Word */}
            <div className="flex flex-col items-center text-center z-10">
              <h1 className="font-display text-4xl sm:text-5xl font-bold text-ink tracking-tight capitalize mb-1">
                {word.word}
              </h1>
              {word.phonetic && (
                <p className="font-mono text-xs sm:text-sm text-ink-muted mt-1 font-medium">
                  {word.phonetic}
                </p>
              )}
              
              <div className="flex flex-wrap items-center justify-center gap-2 mt-3.5" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => speak(word.word)}
                  className={`px-3.5 py-2 rounded-lg bg-bg-alt hover:bg-raised border transition-colors flex items-center gap-2 text-xs font-medium ${
                    isSpeaking ? 'text-ink border-ink' : 'text-ink-2 border-line hover:text-ink'
                  }`}
                  title="Normal pronunciation"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>Pronounce</span>
                </button>

                <button
                  type="button"
                  onClick={() => speakSlow(word.word)}
                  className="px-3 py-2 rounded-lg bg-bg-alt hover:bg-raised border border-line text-ink-muted hover:text-ink transition-colors flex items-center gap-1.5 text-xs font-medium"
                  title="Slow pronunciation for clear comprehension"
                >
                  <Snail className="w-3.5 h-3.5" />
                  <span>Slow</span>
                </button>

                {/* Voice Pronunciation Recorder */}
                {isRecording ? (
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="px-3.5 py-2 rounded-lg bg-accent text-accent-contrast border border-ink transition-colors flex items-center gap-2 text-xs font-semibold"
                    title="Stop recording"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <div className="flex items-center gap-0.5 h-3.5">
                      {levels.slice(0, 6).map((lv, i) => (
                        <span
                          key={i}
                          className="w-0.5 bg-accent-contrast rounded-full transition-all duration-75"
                          style={{ height: `${Math.max(25, lv)}%` }}
                        />
                      ))}
                    </div>
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startRecording}
                    className="px-3 py-2 rounded-lg bg-bg-alt hover:bg-raised border border-line text-ink-muted hover:text-ink transition-colors flex items-center gap-1.5 text-xs font-medium"
                    title="Record your voice to compare pronunciation"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>{hasRecording ? 'Re-record' : 'Practice'}</span>
                  </button>
                )}

                {hasRecording && !isRecording && (
                  <button
                    type="button"
                    onClick={playRecording}
                    className={`px-3 py-2 rounded-lg border transition-colors flex items-center gap-1.5 text-xs font-semibold ${
                      isPlayingBack
                        ? 'bg-accent text-accent-contrast border-ink'
                        : 'bg-surface border-ink/40 text-ink hover:bg-bg-alt'
                    }`}
                    title="Play back your voice recording"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>My Voice</span>
                  </button>
                )}
              </div>

              {micError && (
                <p className="text-[11px] text-again mt-2">{micError}</p>
              )}
            </div>

            {/* Bottom flip hint */}
            <div className="text-xs text-ink-muted flex items-center gap-2 z-10">
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Press <kbd className="kbd-cap px-1.5 py-0.5 rounded text-ink text-[10px]">Space</kbd> or click to flip</span>
              <span className="sm:hidden">Tap to flip{onRate ? ' · Swipe ← Again / Good →' : ''}</span>
            </div>
          </div>

          {/* BACK */}
          <div className="[grid-area:1/1] w-full min-h-[210px] sm:min-h-[235px] rounded-2xl bento-card p-4 sm:p-5 flex flex-col justify-between gap-2 backface-hidden rotate-y-180 transition-all">

            {/* Header */}
            <div className="flex justify-between items-center z-10">
              <span className="text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-md bg-bg-alt border border-line text-ink-2 uppercase tracking-wider">
                {word.part_of_speech || 'noun'}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleFavorite(word.id)
                  }}
                  className={`p-1.5 rounded-md transition-colors ${
                    word.is_favorite ? 'text-ink' : 'text-ink-muted hover:text-ink'
                  }`}
                  title={word.is_favorite ? 'Remove favorite' : 'Add to favorites'}
                >
                  <Star className={`w-4 h-4 ${word.is_favorite ? 'fill-ink' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    speak(word.word)
                  }}
                  className="p-1.5 rounded-md text-ink-muted hover:text-ink hover:bg-bg-alt transition-colors"
                  title="Pronounce again"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Meaning & Details (Compact 2-Column) */}
            <div className="my-auto space-y-2 text-left z-10 py-0.5">
              <div className={`grid gap-2.5 ${word.translation ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted mb-0.5">Definition</p>
                  <p className="text-sm sm:text-base font-medium text-ink leading-snug">
                    {word.meaning}
                  </p>
                </div>

                {word.translation && (
                  <div className="sm:border-l sm:border-line sm:pl-3">
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted mb-0.5">Translation</p>
                    <p className="text-sm sm:text-base font-semibold text-ink leading-snug">
                      {word.translation}
                    </p>
                  </div>
                )}
              </div>

              {word.example && (
                <p className="text-xs italic text-ink-2 bg-bg-alt px-2.5 py-1.5 rounded-lg border border-line leading-snug">
                  “{word.example}”
                </p>
              )}

              {/* Morpheme Dissection (Prefix + Root + Suffix) */}
              {morphemesList.length > 0 && (
                <div className="pt-1 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-mono text-ink-muted uppercase">Morphemes:</span>
                  {morphemesList.map((m, idx) => (
                    <span
                      key={idx}
                      className={`text-[11px] font-mono px-2.5 py-0.5 rounded-lg border ${
                        m.type === 'prefix'
                          ? 'morpheme-prefix'
                          : m.type === 'suffix'
                          ? 'morpheme-suffix'
                          : 'morpheme-root'
                      }`}
                      title={`${m.type.toUpperCase()}: ${m.meaning} (${m.origin || 'Greek/Latin'})`}
                    >
                      <strong>{m.text}</strong> ({m.meaning})
                    </span>
                  ))}
                </div>
              )}

              {(word.roots || word.related_words) && (
                <div className="pt-1 flex flex-wrap gap-2">
                  {word.roots && (
                    <div className="text-[11px] bg-bg-alt px-2.5 py-1 rounded-md border border-line text-ink-2">
                      <span className="font-mono font-semibold text-ink mr-1">Roots:</span>
                      <span>{word.roots}</span>
                    </div>
                  )}
                  {word.related_words && (
                    <div className="text-[11px] bg-bg-alt px-2.5 py-1 rounded-md border border-line text-ink-muted">
                      <span className="font-mono font-semibold text-ink-2 mr-1">Forms:</span>
                      <span>{word.related_words}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Expanded Smart Mnemonic Peg (only when generated) */}
              {mnemonicText && (
                <div 
                  className="p-2 rounded-lg bg-bg-alt border border-line text-[11px] text-ink-2 flex items-start gap-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Lightbulb className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <p className="flex-1 leading-snug">{mnemonicText}</p>
                </div>
              )}

              {/* Expanded Personal Note Editor */}
              {isEditingNotes && (
                <div className="space-y-1.5 bg-bg-alt p-2.5 rounded-lg border border-line" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-ink-2 flex items-center gap-1.5">
                      <StickyNote className="w-3 h-3" />
                      <span>Mnemonic / Memory Hook</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsEditingNotes(false)}
                      className="text-ink-muted hover:text-ink"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <textarea
                    value={notesVal}
                    onChange={(e) => setNotesVal(e.target.value)}
                    placeholder="e.g. Sounds like..., link to a story or visual cue..."
                    className="w-full bg-surface border border-line rounded-md p-2 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40 resize-none h-12"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleSaveNotes}
                      className="px-2.5 py-1 bg-accent text-accent-contrast rounded-md text-[11px] font-semibold flex items-center gap-1 hover:opacity-85 transition-opacity"
                    >
                      <Save className="w-3 h-3" />
                      <span>Save Note</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Single-Row Compact Action Strip (Mnemonic · Orbit · Note) */}
              <div
                className="pt-1.5 border-t border-line/60 flex flex-wrap items-center gap-1.5"
                onClick={(e) => e.stopPropagation()}
              >
                {!mnemonicText && (
                  <button
                    type="button"
                    onClick={handleGenerateMnemonic}
                    disabled={generatingMnemonic}
                    className="px-2 py-1 rounded-md bg-bg-alt border border-line hover:border-ink/30 text-[10px] font-mono text-ink-muted hover:text-ink flex items-center gap-1 transition-colors disabled:opacity-50"
                  >
                    {generatingMnemonic ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Lightbulb className="w-3 h-3 text-amber-400" />
                    )}
                    <span>{generatingMnemonic ? 'Generating...' : 'Smart Mnemonic'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setOrbitOpen(true)}
                  className="px-2 py-1 rounded-md bg-bg-alt border border-line hover:border-ink/30 text-[10px] font-mono text-ink-muted hover:text-ink flex items-center gap-1 transition-colors"
                >
                  <Compass className="w-3 h-3 text-accent" />
                  <span>Semantic Orbit</span>
                </button>

                {!isEditingNotes && (
                  <button
                    type="button"
                    onClick={() => setIsEditingNotes(true)}
                    className="px-2 py-1 rounded-md bg-bg-alt border border-line hover:border-ink/30 text-[10px] font-mono text-ink-muted hover:text-ink flex items-center gap-1 transition-colors max-w-[200px]"
                  >
                    <StickyNote className="w-3 h-3 shrink-0" />
                    <span className="truncate">{word.notes ? word.notes : '+ Note'}</span>
                  </button>
                )}
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* Memory Rating Buttons with real-time dynamic interval previews */}
      {isFlipped && showRatingButtons && onRate && (
        <div className="w-full mt-2.5 grid grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => handleRate(1)}
            className="py-2 rounded-xl bg-surface border border-line hover:border-again text-again hover:bg-again/10 font-semibold text-xs transition-all flex flex-col items-center justify-center gap-0.5"
          >
            <div className="flex items-center gap-1.5">
              <span>Again</span>
              <span className="text-[10px] opacity-60 font-mono">[1]</span>
            </div>
            <span className="text-[10px] opacity-70 font-mono">{previewIntervalLabel(word, 1)}</span>
          </button>

          <button
            type="button"
            onClick={() => handleRate(3)}
            className="py-2 rounded-xl bg-surface border border-line hover:border-ink/40 text-ink-2 hover:text-ink hover:bg-bg-alt font-semibold text-xs transition-all flex flex-col items-center justify-center gap-0.5"
          >
            <div className="flex items-center gap-1.5">
              <span>Hard</span>
              <span className="text-[10px] opacity-60 font-mono">[2]</span>
            </div>
            <span className="text-[10px] opacity-70 font-mono">{previewIntervalLabel(word, 3)}</span>
          </button>

          <button
            type="button"
            onClick={() => handleRate(4)}
            className="py-2 rounded-xl bg-surface border border-line hover:border-ink/40 text-ink hover:bg-bg-alt font-semibold text-xs transition-all flex flex-col items-center justify-center gap-0.5"
          >
            <div className="flex items-center gap-1.5">
              <span>Good</span>
              <span className="text-[10px] opacity-60 font-mono">[3]</span>
            </div>
            <span className="text-[10px] opacity-70 font-mono">{previewIntervalLabel(word, 4)}</span>
          </button>

          <button
            type="button"
            onClick={() => handleRate(5)}
            className="py-2 rounded-xl bg-accent text-accent-contrast hover:opacity-90 font-semibold text-xs transition-all flex flex-col items-center justify-center gap-0.5"
          >
            <div className="flex items-center gap-1.5">
              <span>Easy</span>
              <span className="text-[10px] opacity-70 font-mono">[4]</span>
            </div>
            <span className="text-[10px] opacity-75 font-mono">{previewIntervalLabel(word, 5)}</span>
          </button>
        </div>
      )}

      {/* Action button for standard learn mode without rating */}
      {!showRatingButtons && onNext && (
        <div className="w-full mt-5 flex justify-end">
          <button
            type="button"
            onClick={onNext}
            className="px-6 py-2.5 rounded-lg bg-accent text-accent-contrast text-sm font-semibold hover:opacity-85 transition flex items-center gap-2"
          >
            <span>Next Word</span>
            <Check className="w-4 h-4" />
          </button>
        </div>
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
