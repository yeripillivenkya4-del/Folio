import React, { useState, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import {
  X,
  Volume2,
  Loader2,
  BookPlus,
  GitFork,
  ArrowUpRight,
  CheckCircle2
} from 'lucide-react'
import {
  WordConstellationData,
  WordConstellationNode,
  ChapterSummary
} from '../../../shared/types'
import { useSpeech } from '../hooks/useSpeech'
import { useWordStore } from '../store/useWordStore'
import { useSettingsStore } from '../store/useSettingsStore'

interface WordConstellationModalProps {
  initialWord: string | null
  onClose: () => void
}

type RelationFilter = 'all' | WordConstellationNode['relation']

const RELATION_LABELS: Record<RelationFilter, string> = {
  all: 'All Links',
  root: 'Shared Roots',
  synonym: 'Synonyms',
  antonym: 'Antonyms',
  association: 'Associations',
  sound: 'Sound-Alikes'
}

export const WordConstellationModal: React.FC<WordConstellationModalProps> = ({
  initialWord,
  onClose
}) => {
  const { speak } = useSpeech()
  const { addWord } = useWordStore()
  const { settings } = useSettingsStore()

  const [centerWord, setCenterWord] = useState<string>(initialWord || '')
  const [searchDraft, setSearchDraft] = useState<string>(initialWord || '')
  const [nodeLimit, setNodeLimit] = useState<number>(18)
  const [graph, setGraph] = useState<WordConstellationData | null>(null)
  const [loading, setLoading] = useState(false)
  const [filter, setFilter] = useState<RelationFilter>('all')
  const [selectedNode, setSelectedNode] = useState<WordConstellationNode | null>(null)
  const [nodePositions, setNodePositions] = useState<Record<string, { x: number; y: number }>>({})
  const [draggingWord, setDraggingWord] = useState<string | null>(null)
  const [zoom, setZoom] = useState<number>(1)
  const [chapters, setChapters] = useState<ChapterSummary[]>([])
  const [targetChapter, setTargetChapter] = useState('')

  // Live dictionary state for non-library selected node
  const [lookupLoading, setLookupLoading] = useState(false)
  const [lookupResult, setLookupResult] = useState<{
    word: string
    phonetic: string
    part_of_speech: string
    meaning: string
    example: string
    translation?: string
    synonyms?: string
  } | null>(null)
  const [savingNode, setSavingNode] = useState(false)

  useEffect(() => {
    if (!initialWord) return
    setCenterWord(initialWord)
    setSearchDraft(initialWord)
    if (window.api?.getChapters) {
      window.api.getChapters().then(setChapters).catch(() => {})
    }
  }, [initialWord])

  useEffect(() => {
    if (!initialWord || !centerWord.trim() || !window.api?.getWordConstellation) return
    let cancelled = false
    setLoading(true)
    setSelectedNode(null)
    setLookupResult(null)

    window.api
      .getWordConstellation(centerWord.trim())
      .then((data) => {
        if (!cancelled) {
          setGraph(data)
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [centerWord, initialWord])

  const filteredNodes = useMemo(() => {
    if (!graph) return []
    const base = filter === 'all' ? graph.nodes : graph.nodes.filter((n) => n.relation === filter)
    return nodeLimit <= 0 ? base : base.slice(0, nodeLimit)
  }, [graph, filter, nodeLimit])

  const layoutPoints = useMemo(() => {
    const cx = 240
    const cy = 200
    const total = filteredNodes.length
    return filteredNodes.map((node, i) => {
      const custom = nodePositions[node.word]
      if (custom) {
        return { node, x: custom.x, y: custom.y, cx, cy }
      }
      const angle = (i / Math.max(1, total)) * Math.PI * 2 - Math.PI / 2
      const ringRadius = i % 3 === 0 ? 150 : i % 3 === 1 ? 122 : 98
      const x = cx + Math.cos(angle) * ringRadius
      const y = cy + Math.sin(angle) * ringRadius
      return { node, x, y, cx, cy }
    })
  }, [filteredNodes, nodePositions])

  useEffect(() => {
    setNodePositions({})
    setZoom(1)
  }, [centerWord, filter])

  const handleSelectNode = async (node: WordConstellationNode) => {
    setSelectedNode(node)
    setLookupResult(null)
    speak(node.word)

    if (!node.inLibrary && window.api?.lookupWord) {
      setLookupLoading(true)
      try {
        const res = await window.api.lookupWord(node.word)
        setLookupResult(
          res
            ? {
                word: res.word || node.word,
                phonetic: res.phonetic || '',
                part_of_speech: res.part_of_speech || 'noun',
                meaning: res.meaning || '',
                example: res.example || '',
                translation: res.translation || '',
                synonyms: res.synonyms || ''
              }
            : null
        )
      } finally {
        setLookupLoading(false)
      }
    }
  }

  const handleAddNodeToLibrary = async () => {
    if (!selectedNode) return
    setSavingNode(true)
    try {
      const created = await addWord({
        word: (lookupResult?.word || selectedNode.word).toLowerCase(),
        phonetic: lookupResult?.phonetic || '',
        part_of_speech: lookupResult?.part_of_speech || 'noun',
        meaning: lookupResult?.meaning || `Related to ${centerWord}`,
        example: lookupResult?.example || '',
        translation: lookupResult?.translation || '',
        related_words: lookupResult?.synonyms || centerWord,
        roots: graph?.libraryEntry?.roots || '',
        chapter: targetChapter.trim(),
        level: 'B1',
        pack: 'Constellation'
      })
      if (created && graph) {
        setGraph({
          ...graph,
          nodes: graph.nodes.map((n) =>
            n.word === selectedNode.word
              ? { ...n, inLibrary: true, wordId: created.id, meaning: created.meaning, roots: created.roots }
              : n
          )
        })
        setSelectedNode((prev) =>
          prev ? { ...prev, inLibrary: true, wordId: created.id, meaning: created.meaning } : prev
        )
      }
    } finally {
      setSavingNode(false)
    }
  }

  if (!initialWord) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[100] no-drag bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bento-card rounded-t-3xl sm:rounded-2xl shadow-deep overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[90vh] animate-in slide-in-from-bottom sm:fade-in duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pt-2.5 pb-0.5 flex justify-center flex-shrink-0 bg-bg-alt/50">
          <div className="w-10 h-1 rounded-full bg-ink/25" />
        </div>
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-3.5 sm:py-4 border-b border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-bg-alt/50">
          <div className="flex items-center gap-2.5">
            <GitFork className="w-4 h-4 text-ink flex-shrink-0" />
            <div>
              <h2 className="font-display text-lg font-bold text-ink leading-tight">
                Word Constellation — <span className="capitalize">{centerWord}</span>
              </h2>
              <p className="text-[11px] text-ink-muted">
                Live synonyms, antonyms, contextual links, and shared Greek/Latin roots
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const clean = searchDraft.trim().toLowerCase()
                if (clean) setCenterWord(clean)
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                placeholder="Jump to any word..."
                className="h-8 bg-surface border border-line rounded-lg px-2.5 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40 w-36"
              />
              <button
                type="submit"
                className="h-8 px-2.5 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85"
              >
                Explore
              </button>
            </form>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-bg-alt transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Relation Filter Chips + Node Count */}
        <div className="px-6 py-2.5 border-b border-line flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(Object.keys(RELATION_LABELS) as RelationFilter[]).map((rel) => {
              const count =
                rel === 'all'
                  ? graph?.nodes.length || 0
                  : graph?.nodes.filter((n) => n.relation === rel).length || 0
              return (
                <button
                  key={rel}
                  type="button"
                  onClick={() => setFilter(rel)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                    filter === rel
                      ? 'bg-accent text-accent-contrast border-ink font-semibold'
                      : 'bg-surface border-line text-ink-muted hover:text-ink'
                  }`}
                >
                  {RELATION_LABELS[rel]} ({count})
                </button>
              )
            })}
          </div>

          <select
            value={nodeLimit}
            onChange={(e) => setNodeLimit(Number(e.target.value))}
            className="h-7 bg-bg-alt border border-line text-ink text-[11px] font-mono rounded-md px-2 focus:outline-none cursor-pointer"
            title="Maximum visible spoke nodes"
          >
            <option value={12}>12 nodes</option>
            <option value={18}>18 nodes</option>
            <option value={25}>25 nodes</option>
            <option value={0}>All nodes</option>
          </select>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 overflow-y-auto">
          {/* SVG Interactive Constellation (7 cols) */}
          <div className="lg:col-span-7 p-4 bg-dot-grid border-b lg:border-b-0 lg:border-r border-line flex flex-col items-center justify-center min-h-[380px] relative">
            {loading ? (
              <div className="flex items-center gap-2 text-xs text-ink-muted">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Mapping live word constellation...</span>
              </div>
            ) : filteredNodes.length === 0 ? (
              <div className="text-center text-xs text-ink-muted px-6">
                No matching links found in this category. Try &ldquo;All Links&rdquo; or connect online to query live word associations.
              </div>
            ) : (
              <div className="w-full relative">
                <div className="absolute top-1 right-1 z-10 flex items-center gap-1 bg-surface/90 border border-line rounded-lg p-1 text-[11px] font-mono">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
                    className="px-1.5 py-0.5 rounded hover:bg-bg-alt text-ink"
                    title="Zoom Out"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setZoom(1)
                      setNodePositions({})
                    }}
                    className="px-1.5 py-0.5 rounded hover:bg-bg-alt text-ink-muted hover:text-ink"
                    title="Reset Universe Layout"
                  >
                    {Math.round(zoom * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
                    className="px-1.5 py-0.5 rounded hover:bg-bg-alt text-ink"
                    title="Zoom In"
                  >
                    +
                  </button>
                </div>
                <svg
                  viewBox="0 0 480 400"
                  className="w-full h-auto max-h-[390px] select-none touch-none"
                  onPointerMove={(e) => {
                    if (!draggingWord) return
                    const rect = e.currentTarget.getBoundingClientRect()
                    const rawX = ((e.clientX - rect.left) / rect.width) * 480
                    const rawY = ((e.clientY - rect.top) / rect.height) * 400
                    const x = Math.max(48, Math.min(432, 240 + (rawX - 240) / zoom))
                    const y = Math.max(24, Math.min(376, 200 + (rawY - 200) / zoom))
                    setNodePositions((prev) => ({ ...prev, [draggingWord]: { x, y } }))
                  }}
                  onPointerUp={() => setDraggingWord(null)}
                  onPointerLeave={() => setDraggingWord(null)}
                >
                  <g transform={`translate(240, 200) scale(${zoom}) translate(-240, -200)`}>
                    {/* Connection lines */}
                    {layoutPoints.map(({ node, x, y, cx, cy }) => {
                      const isActive = selectedNode?.word === node.word
                      return (
                        <line
                          key={`line-${node.word}`}
                          x1={cx}
                          y1={cy}
                          x2={x}
                          y2={y}
                          stroke="currentColor"
                          className={isActive ? 'text-ink' : 'text-line'}
                          strokeWidth={isActive ? 1.8 : 1}
                          strokeDasharray={node.relation === 'antonym' ? '4 3' : undefined}
                        />
                      )
                    })}

                    {/* Outer Spoke Nodes (draggable) */}
                    {layoutPoints.map(({ node, x, y }) => {
                      const isActive = selectedNode?.word === node.word
                      return (
                        <g
                          key={node.word}
                          transform={`translate(${x}, ${y})`}
                          onPointerDown={(e) => {
                            e.stopPropagation()
                            setDraggingWord(node.word)
                          }}
                          onClick={() => handleSelectNode(node)}
                          onDoubleClick={() => setCenterWord(node.word)}
                          className="cursor-grab active:cursor-grabbing group"
                        >
                          <rect
                            x={-44}
                            y={-15}
                            width={88}
                            height={30}
                            rx={8}
                            fill={isActive ? 'var(--text)' : 'var(--surface)'}
                            stroke={node.inLibrary || isActive ? 'var(--text)' : 'var(--border)'}
                            strokeWidth={node.relation === 'root' ? 2 : 1.2}
                            strokeDasharray={node.relation === 'antonym' ? '4 2' : undefined}
                          />
                          <text
                            textAnchor="middle"
                            dy="4"
                            fontSize="11"
                            fontWeight={node.inLibrary || isActive ? '700' : '500'}
                            fill={isActive ? 'var(--accent-contrast)' : 'var(--text)'}
                          >
                            {node.word.length > 12 ? `${node.word.slice(0, 11)}…` : node.word}
                          </text>
                          {node.inLibrary && !isActive && (
                            <circle cx={36} cy={-9} r={3} fill="var(--text)" />
                          )}
                        </g>
                      )
                    })}

                    {/* Center Focal Node */}
                    <g
                      transform="translate(240, 200)"
                      onClick={() => speak(centerWord)}
                      className="cursor-pointer"
                    >
                      <circle r={42} fill="var(--text)" />
                      <circle r={46} fill="none" stroke="var(--text)" strokeOpacity={0.25} strokeWidth={1.5} />
                      <text
                        textAnchor="middle"
                        dy="4"
                        fontSize="13"
                        fontWeight="700"
                        fill="var(--accent-contrast)"
                      >
                        {centerWord.length > 11 ? `${centerWord.slice(0, 10)}…` : centerWord}
                      </text>
                    </g>
                  </g>
                </svg>
              </div>
            )}

            <div className="w-full flex items-center justify-between text-[10px] font-mono text-ink-muted pt-2 px-2">
              <span>Click node to inspect · Double-click to pivot</span>
              <span>Solid dot = in library · Dashed = antonym</span>
            </div>
          </div>

          {/* Node Inspector (5 cols) */}
          <div className="lg:col-span-5 p-6 space-y-4">
            {selectedNode ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded bg-bg-alt border border-line text-[10px] font-mono uppercase text-ink">
                      {selectedNode.relation}
                    </span>
                    {selectedNode.inLibrary && (
                      <span className="px-2 py-0.5 rounded bg-accent text-accent-contrast text-[10px] font-mono font-semibold flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>In Library</span>
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setCenterWord(selectedNode.word)}
                    className="px-2.5 py-1 rounded-md bg-bg-alt border border-line text-[11px] font-medium text-ink hover:border-ink/40 flex items-center gap-1"
                    title="Re-center constellation on this word"
                  >
                    <span>Pivot Here</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <h3 className="font-display text-2xl font-bold text-ink capitalize">
                      {selectedNode.word}
                    </h3>
                    {lookupResult?.phonetic && (
                      <p className="font-mono text-xs text-ink-muted mt-0.5">{lookupResult.phonetic}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => speak(selectedNode.word)}
                    className="p-2 rounded-lg bg-bg-alt border border-line text-ink-2 hover:text-ink"
                    title="Pronounce"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>

                {selectedNode.inLibrary ? (
                  <div className="space-y-3 pt-2 border-t border-line">
                    <div>
                      <p className="text-[10px] font-mono uppercase tracking-wider text-ink-muted mb-1">
                        Library Definition
                      </p>
                      <p className="text-sm text-ink leading-relaxed">{selectedNode.meaning}</p>
                    </div>
                    {selectedNode.roots && (
                      <div>
                        <p className="text-[10px] font-mono uppercase tracking-wider text-ink-muted mb-1">
                          Roots
                        </p>
                        <p className="text-xs font-mono text-ink-2">{selectedNode.roots}</p>
                      </div>
                    )}
                  </div>
                ) : lookupLoading ? (
                  <div className="py-6 flex items-center justify-center gap-2 text-xs text-ink-muted border-t border-line">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Fetching live definition...</span>
                  </div>
                ) : (
                  <div className="space-y-3.5 pt-2 border-t border-line">
                    {lookupResult ? (
                      <>
                        <div>
                          <p className="text-[10px] font-mono uppercase tracking-wider text-ink-muted mb-1">
                            Definition ({lookupResult.part_of_speech})
                          </p>
                          <p className="text-sm text-ink leading-relaxed">{lookupResult.meaning}</p>
                        </div>
                        {lookupResult.translation && (
                          <div>
                            <p className="text-[10px] font-mono uppercase tracking-wider text-ink-muted mb-1">
                              Translation ({settings.nativeLanguage})
                            </p>
                            <p className="text-sm font-semibold text-ink">{lookupResult.translation}</p>
                          </div>
                        )}
                        {lookupResult.example && (
                          <p className="text-xs italic text-ink-2 bg-bg-alt p-2.5 rounded-lg border border-line">
                            &ldquo;{lookupResult.example}&rdquo;
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-xs text-ink-muted">
                        Related association for &ldquo;{centerWord}&rdquo;. You can still add it to your library.
                      </p>
                    )}

                    <div className="space-y-2 pt-2">
                      <input
                        type="text"
                        value={targetChapter}
                        onChange={(e) => setTargetChapter(e.target.value)}
                        list="constellation-chapters"
                        placeholder="Optional chapter (e.g. Session 4)"
                        className="w-full bg-bg-alt border border-line rounded-lg px-3 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
                      />
                      <datalist id="constellation-chapters">
                        {chapters.map((ch) => (
                          <option key={ch.id} value={ch.name} />
                        ))}
                      </datalist>

                      <button
                        type="button"
                        onClick={handleAddNodeToLibrary}
                        disabled={savingNode}
                        className="w-full py-2.5 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 transition-opacity flex items-center justify-center gap-1.5"
                      >
                        {savingNode ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <BookPlus className="w-4 h-4" />
                        )}
                        <span>{savingNode ? 'Saving...' : 'Add Word to Library'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : graph?.libraryEntry ? (
              <div className="space-y-3">
                <p className="text-[10px] font-mono uppercase tracking-widest text-ink-muted">
                  Center Word Info
                </p>
                <h3 className="font-display text-2xl font-bold text-ink capitalize">
                  {graph.libraryEntry.word}
                </h3>
                <p className="text-sm text-ink-2 leading-relaxed">{graph.libraryEntry.meaning}</p>
                {graph.libraryEntry.roots && (
                  <p className="text-xs font-mono text-ink-muted bg-bg-alt p-2 rounded border border-line">
                    Roots: {graph.libraryEntry.roots}
                  </p>
                )}
                <p className="text-xs text-ink-muted pt-2 border-t border-line">
                  Click any node on the constellation map to look up synonyms, antonyms, and shared roots.
                </p>
              </div>
            ) : (
              <div className="py-10 text-center text-xs text-ink-muted">
                Click any connected word on the graph to explore definitions and save words into your deck.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
