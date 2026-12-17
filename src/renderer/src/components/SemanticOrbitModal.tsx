import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import {
  X,
  Compass,
  Volume2,
  Sparkles,
  Layers,
  ArrowRight,
  Info,
  Sliders,
  RotateCcw
} from 'lucide-react'
import { SemanticOrbitData, SemanticNuanceNode } from '../../../shared/types'
import { useSpeech } from '../hooks/useSpeech'

interface SemanticOrbitModalProps {
  word: string
  meaning?: string
  partOfSpeech?: string
  onClose: () => void
}

export const SemanticOrbitModal: React.FC<SemanticOrbitModalProps> = ({
  word,
  meaning,
  partOfSpeech,
  onClose
}) => {
  const { speak } = useSpeech()
  const [currentWord, setCurrentWord] = useState(word)
  const [orbitData, setOrbitData] = useState<SemanticOrbitData | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedNode, setSelectedNode] = useState<SemanticNuanceNode | null>(null)
  const [activeTab, setActiveTab] = useState<'orbit' | 'ladder'>('orbit')

  useEffect(() => {
    let isMounted = true
    setLoading(true)
    setSelectedNode(null)

    if (window.api?.getSemanticOrbit) {
      window.api.getSemanticOrbit(currentWord, meaning, partOfSpeech).then((data) => {
        if (isMounted) {
          setOrbitData(data)
          setLoading(false)
        }
      }).catch(() => {
        if (isMounted) setLoading(false)
      })
    }

    return () => {
      isMounted = false
    }
  }, [currentWord])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  // Orbital coordinate calculations for SVG
  const orbitRadius = 160
  const antRadius = 220
  const center = { x: 300, y: 260 }

  const synonymPositions = (orbitData?.synonyms || []).map((node, idx, arr) => {
    const total = arr.length || 1
    const angle = (idx / total) * 2 * Math.PI - Math.PI / 2
    return {
      node,
      x: center.x + orbitRadius * Math.cos(angle),
      y: center.y + orbitRadius * Math.sin(angle)
    }
  })

  const antonymPositions = (orbitData?.antonyms || []).map((node, idx, arr) => {
    const total = arr.length || 1
    const angle = (idx / total) * Math.PI + Math.PI / 4
    return {
      node,
      x: center.x + antRadius * Math.cos(angle),
      y: center.y + antRadius * Math.sin(angle)
    }
  })

  const getConnotationColor = (connotation?: string) => {
    if (connotation === 'positive') return 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30'
    if (connotation === 'pejorative') return 'text-rose-400 bg-rose-500/15 border-rose-500/30'
    return 'text-sky-300 bg-sky-500/15 border-sky-500/30'
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[100] no-drag flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-bg border-t sm:border border-line rounded-t-3xl sm:rounded-2xl w-full max-w-4xl max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden animate-in slide-in-from-bottom sm:fade-in duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pt-2.5 pb-0.5 flex justify-center flex-shrink-0 bg-surface/40">
          <div className="w-10 h-1 rounded-full bg-ink/25" />
        </div>
        {/* Header */}
        <div className="border-b border-line px-5 sm:px-6 py-3.5 sm:py-4 flex flex-wrap items-center justify-between gap-3 bg-surface/40 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-accent/15 text-accent flex items-center justify-center">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-xl font-bold tracking-tight capitalize text-ink font-serif">
                  {currentWord}
                </h2>
                <button
                  onClick={() => speak(currentWord)}
                  className="p-1 rounded-md hover:bg-surface text-ink-muted hover:text-ink transition-colors"
                  title="Pronounce"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
                {orbitData && (
                  <span
                    className={`text-[11px] font-mono font-medium px-2 py-0.5 rounded-full border ${getConnotationColor(
                      orbitData.connotation
                    )}`}
                  >
                    {orbitData.connotation.toUpperCase()} CONNOTATION
                  </span>
                )}
              </div>
              <p className="text-xs text-ink-muted mt-0.5">
                Semantic Nuance Galaxy & Intensity Spectrum
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center bg-bg-alt border border-line rounded-lg p-0.5 text-xs">
              <button
                onClick={() => setActiveTab('orbit')}
                className={`px-3 py-1 rounded-md transition-colors ${
                  activeTab === 'orbit' ? 'bg-surface font-semibold text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
                }`}
              >
                Orbit Constellation
              </button>
              <button
                onClick={() => setActiveTab('ladder')}
                className={`px-3 py-1 rounded-md transition-colors ${
                  activeTab === 'ladder' ? 'bg-surface font-semibold text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
                }`}
              >
                Intensity Spectrum
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-surface text-ink-muted hover:text-ink transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col">
          {loading ? (
            <div className="py-32 flex flex-col items-center justify-center gap-3 text-ink-muted text-xs">
              <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
              <span>Calculating semantic orbits, connotation weights, and nuance vectors...</span>
            </div>
          ) : orbitData ? (
            activeTab === 'orbit' ? (
              <div className="flex flex-col lg:flex-row items-center gap-6 flex-1 min-h-[460px]">
                {/* SVG Visual Constellation */}
                <div className="relative w-full max-w-[580px] h-[480px] flex items-center justify-center bg-bg-alt/30 border border-line rounded-2xl overflow-hidden">
                  <svg viewBox="0 0 600 520" className="w-full h-full select-none">
                    <defs>
                      <radialGradient id="centerGlow" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.15" />
                        <stop offset="100%" stop-color="#ffffff" stop-opacity="0" />
                      </radialGradient>
                    </defs>

                    {/* Orbit Circles */}
                    <circle
                      cx={center.x}
                      cy={center.y}
                      r={orbitRadius}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1"
                      strokeDasharray="4 4"
                      className="text-line/60"
                    />
                    <circle
                      cx={center.x}
                      cy={center.y}
                      r={antRadius}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1"
                      strokeDasharray="6 6"
                      className="text-rose-500/20"
                    />

                    {/* Connecting Spokes for Synonyms */}
                    {synonymPositions.map((pos, i) => (
                      <line
                        key={`line-syn-${i}`}
                        x1={center.x}
                        y1={center.y}
                        x2={pos.x}
                        y2={pos.y}
                        stroke="currentColor"
                        strokeWidth="1"
                        className="text-sky-500/30"
                      />
                    ))}

                    {/* Connecting Spokes for Antonyms */}
                    {antonymPositions.map((pos, i) => (
                      <line
                        key={`line-ant-${i}`}
                        x1={center.x}
                        y1={center.y}
                        x2={pos.x}
                        y2={pos.y}
                        stroke="currentColor"
                        strokeWidth="1"
                        strokeDasharray="2 3"
                        className="text-rose-500/30"
                      />
                    ))}

                    {/* Center Word Hub */}
                    <circle
                      cx={center.x}
                      cy={center.y}
                      r="48"
                      fill="url(#centerGlow)"
                      className="animate-pulse"
                    />
                    <circle
                      cx={center.x}
                      cy={center.y}
                      r="38"
                      fill="#121216"
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                    <text
                      x={center.x}
                      y={center.y + 4}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="14"
                      fontWeight="bold"
                      className="font-serif"
                    >
                      {currentWord}
                    </text>

                    {/* Synonym Nodes */}
                    {synonymPositions.map((pos, i) => {
                      const isSel = selectedNode?.word === pos.node.word
                      return (
                        <g
                          key={`node-syn-${i}`}
                          className="cursor-pointer transition-transform hover:scale-110"
                          onClick={() => {
                            setSelectedNode(pos.node)
                            speak(pos.node.word)
                          }}
                        >
                          <circle
                            cx={pos.x}
                            cy={pos.y}
                            r={isSel ? 24 : 18}
                            fill="#161b22"
                            stroke={isSel ? '#38bdf8' : '#0284c7'}
                            strokeWidth={isSel ? 2.5 : 1.5}
                          />
                          <text
                            x={pos.x}
                            y={pos.y + 3}
                            textAnchor="middle"
                            fill="#f0f6fc"
                            fontSize="10"
                            fontWeight="500"
                          >
                            {pos.node.word.length > 9 ? pos.node.word.slice(0, 8) + '…' : pos.node.word}
                          </text>
                        </g>
                      )
                    })}

                    {/* Antonym Nodes */}
                    {antonymPositions.map((pos, i) => {
                      const isSel = selectedNode?.word === pos.node.word
                      return (
                        <g
                          key={`node-ant-${i}`}
                          className="cursor-pointer transition-transform hover:scale-110"
                          onClick={() => {
                            setSelectedNode(pos.node)
                            speak(pos.node.word)
                          }}
                        >
                          <circle
                            cx={pos.x}
                            cy={pos.y}
                            r={isSel ? 24 : 18}
                            fill="#201115"
                            stroke={isSel ? '#fb7185' : '#e11d48'}
                            strokeWidth={isSel ? 2.5 : 1.5}
                          />
                          <text
                            x={pos.x}
                            y={pos.y + 3}
                            textAnchor="middle"
                            fill="#ffe4e6"
                            fontSize="10"
                            fontWeight="500"
                          >
                            {pos.node.word.length > 9 ? pos.node.word.slice(0, 8) + '…' : pos.node.word}
                          </text>
                        </g>
                      )
                    })}
                  </svg>

                  {/* Legend Overlay */}
                  <div className="absolute bottom-3 left-3 bg-bg/80 backdrop-blur border border-line rounded-lg px-2.5 py-1.5 flex items-center gap-3 text-[10px] text-ink-muted">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-sky-400 inline-block" /> Synonyms Orbit
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-rose-400 inline-block" /> Polar Antonyms
                    </span>
                  </div>
                </div>

                {/* Right Details Panel */}
                <div className="w-full lg:w-72 flex flex-col justify-between h-full space-y-4">
                  {selectedNode ? (
                    <div className="p-4 rounded-xl bg-surface border border-line space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-ink-muted">
                          {selectedNode.relation === 'antonym' ? 'Opposite Antonym' : 'Nuanced Synonym'}
                        </span>
                        <span
                          className={`text-[10px] font-mono px-2 py-0.5 rounded border ${getConnotationColor(
                            selectedNode.connotation
                          )}`}
                        >
                          {selectedNode.connotation}
                        </span>
                      </div>

                      <div>
                        <h4 className="text-xl font-bold capitalize font-serif text-ink">
                          {selectedNode.word}
                        </h4>
                        <p className="text-xs text-ink/90 mt-1 leading-relaxed">
                          {selectedNode.meaning}
                        </p>
                      </div>

                      <div className="text-xs pt-2 border-t border-line flex items-center justify-between">
                        <span className="text-ink-muted">Intensity:</span>
                        <span className="font-bold text-accent">
                          Level {selectedNode.intensity} / 5
                        </span>
                      </div>

                      <button
                        onClick={() => setCurrentWord(selectedNode.word)}
                        className="w-full mt-2 py-2 rounded-lg bg-bg-alt hover:bg-surface-hover text-xs font-semibold text-ink border border-line flex items-center justify-center gap-1.5 transition-colors"
                      >
                        Shift Center Focus to {selectedNode.word}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-surface border border-line text-xs text-ink-muted">
                      <Info className="w-4 h-4 mb-2 text-ink-muted" />
                      <p>
                        Click any orbiting node on the galaxy canvas to view precise nuance distinctions, connotation, and intensity grading.
                      </p>
                    </div>
                  )}

                  {/* Nuance Notes */}
                  {orbitData.nuanceNotes && (
                    <div className="p-3.5 rounded-xl bg-bg-alt/60 border border-line text-xs">
                      <span className="font-semibold text-ink block mb-1 flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-accent" /> Nuance Insight
                      </span>
                      <p className="text-ink-muted leading-relaxed">
                        {orbitData.nuanceNotes}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* Intensity Ladder View */
              <div className="space-y-6 max-w-2xl mx-auto w-full py-4">
                <div className="text-center">
                  <h3 className="text-lg font-bold text-ink">Intensity Spectrum Ladder</h3>
                  <p className="text-xs text-ink-muted mt-1">
                    Gradation of meaning from subtle/mild expression to extreme/consummate peak.
                  </p>
                </div>

                <div className="space-y-3">
                  {orbitData.intensityLadder.map((rung) => {
                    const isTarget = rung.word.toLowerCase() === currentWord.toLowerCase()
                    return (
                      <div
                        key={rung.intensity}
                        className={`p-3.5 rounded-xl border flex items-center justify-between transition-all ${
                          isTarget
                            ? 'bg-accent/15 border-accent text-ink ring-1 ring-accent/30'
                            : 'bg-surface border-line text-ink-muted'
                        }`}
                      >
                        <div className="flex items-center gap-4">
                          <span
                            className={`w-7 h-7 rounded-lg font-mono text-xs font-bold flex items-center justify-center ${
                              isTarget ? 'bg-accent text-accent-contrast' : 'bg-bg-alt text-ink-muted'
                            }`}
                          >
                            {rung.intensity}
                          </span>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-base capitalize text-ink">
                                {rung.word}
                              </span>
                              {isTarget && (
                                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-accent/25 text-accent font-semibold">
                                  Current Focus
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-ink-muted block mt-0.5">
                              {rung.label}
                            </span>
                          </div>
                        </div>

                        <button
                          onClick={() => speak(rung.word)}
                          className="p-2 rounded-lg hover:bg-bg-alt text-ink-muted hover:text-ink transition-colors"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          ) : (
            <div className="py-24 text-center text-ink-muted text-xs">
              No semantic orbit data found.
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}
