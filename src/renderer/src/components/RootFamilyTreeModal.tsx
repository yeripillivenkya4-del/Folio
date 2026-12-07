import React, { useState, useEffect, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import {
  X,
  Volume2,
  GitBranch,
  Sparkles,
  Plus,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  BookOpen,
  Info,
  Maximize2
} from 'lucide-react'
import { RootFamilyTreeData, RootTreeNode, Word } from '../../../shared/types'
import { useSpeech } from '../hooks/useSpeech'

interface RootFamilyTreeModalProps {
  rootName: string
  rootMeaning: string
  words: Word[]
  isOpen: boolean
  onClose: () => void
  onAddWord: () => void
}

export const RootFamilyTreeModal: React.FC<RootFamilyTreeModalProps> = ({
  rootName,
  rootMeaning,
  words,
  isOpen,
  onClose,
  onAddWord
}) => {
  const { speak } = useSpeech()
  const [treeData, setTreeData] = useState<RootFamilyTreeData | null>(null)
  const [selectedNode, setSelectedNode] = useState<RootTreeNode | null>(null)
  const [zoomLevel, setZoomLevel] = useState(1.0)
  const [filterQuery, setFilterQuery] = useState('')
  const svgRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    if (!isOpen || !rootName) return
    if (window.api?.getRootFamilyTree) {
      window.api.getRootFamilyTree(rootName, rootMeaning, words).then((data) => {
        setTreeData(data)
        if (data.nodes.length > 1) {
          setSelectedNode(data.nodes[1])
        } else {
          setSelectedNode(data.nodes[0] || null)
        }
      })
    }
  }, [isOpen, rootName, rootMeaning, words])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen || !rootName) return null

  const handleZoom = (delta: number) => {
    setZoomLevel((prev) => Math.max(0.6, Math.min(1.8, Number((prev + delta).toFixed(2)))))
  }

  const handleResetZoom = () => {
    setZoomLevel(1.0)
  }

  const filteredNodes = useMemo(() => {
    if (!treeData) return []
    if (!filterQuery.trim()) return treeData.nodes
    const q = filterQuery.toLowerCase()
    return treeData.nodes.filter(
      (n) =>
        n.label.toLowerCase().includes(q) ||
        (n.meaning && n.meaning.toLowerCase().includes(q)) ||
        (n.subLabel && n.subLabel.toLowerCase().includes(q))
    )
  }, [treeData, filterQuery])

  const centerNode = treeData?.nodes.find((n) => n.type === 'root')
  const wordNodes = treeData?.nodes.filter((n) => n.type === 'word') || []

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-5xl h-[88vh] max-h-[850px] bg-bg border border-line rounded-2xl flex flex-col shadow-2xl overflow-hidden">
        
        {/* Top Control Bar */}
        <div className="p-4 sm:p-5 border-b border-line flex flex-wrap items-center justify-between gap-3 bg-surface/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-accent text-accent-contrast flex items-center justify-center font-mono font-bold shadow-xs">
              <GitBranch className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight capitalize">
                  {rootName}
                </h2>
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-bg-alt border border-line text-ink-muted">
                  {words.length} {words.length === 1 ? 'word' : 'words'} in family
                </span>
              </div>
              <p className="text-xs text-ink-2 mt-0.5">
                Core Meaning: <strong className="text-ink font-semibold">{rootMeaning || 'Root Morpheme'}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Quick Filter */}
            <input
              type="text"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Highlight word..."
              className="h-8 bg-bg border border-line rounded-lg px-2.5 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/50 w-32 sm:w-44 transition-colors"
            />

            {/* Zoom Controls */}
            <div className="flex items-center bg-bg border border-line rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => handleZoom(-0.15)}
                className="p-1.5 text-ink-muted hover:text-ink transition-colors rounded hover:bg-surface"
                title="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10px] font-mono px-1.5 text-ink-2 font-medium">
                {Math.round(zoomLevel * 100)}%
              </span>
              <button
                type="button"
                onClick={() => handleZoom(0.15)}
                className="p-1.5 text-ink-muted hover:text-ink transition-colors rounded hover:bg-surface"
                title="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleResetZoom}
                className="p-1.5 text-ink-muted hover:text-ink transition-colors rounded hover:bg-surface border-l border-line"
                title="Reset View"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Add Word to Root Action */}
            <button
              type="button"
              onClick={onAddWord}
              className="h-8 px-3 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-85 transition-opacity flex items-center gap-1.5 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Add Word to Family</span>
            </button>

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-bg transition-colors"
              title="Close (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* SVG Interactive Canvas */}
        <div className="flex-1 relative bg-dot-grid overflow-hidden flex items-center justify-center select-none">
          <svg
            ref={svgRef}
            viewBox="0 0 840 560"
            className="w-full h-full cursor-grab active:cursor-grabbing transition-transform duration-200 ease-out"
            style={{ transform: `scale(${zoomLevel})` }}
          >
            <defs>
              {/* Radial gradient for Center Root Hub */}
              <radialGradient id="rootHubGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#27272a" stopOpacity="0.9" />
                <stop offset="70%" stopColor="#18181b" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#09090b" stopOpacity="1" />
              </radialGradient>

              {/* Linear gradient for curved branch paths */}
              <linearGradient id="branchLineGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="var(--border)" stopOpacity="0.8" />
                <stop offset="100%" stopColor="var(--text)" stopOpacity="0.4" />
              </linearGradient>

              {/* Active selection glow filter */}
              <filter id="nodeGlow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="2" stdDeviation="6" floodColor="#ffffff" floodOpacity="0.25" />
              </filter>
            </defs>

            {/* Connecting Curved Branch Bezier Curves */}
            {centerNode &&
              wordNodes.map((wNode) => {
                const isSelected = selectedNode?.id === wNode.id
                // Calculate smooth quadratic or cubic bezier curve between center and leaf
                const midX = (centerNode.x + wNode.x) / 2
                const midY = (centerNode.y + wNode.y) / 2
                const curveOffset = (wNode.x - centerNode.x) * 0.15

                const pathD = `M ${centerNode.x} ${centerNode.y} Q ${midX + curveOffset} ${midY - curveOffset} ${wNode.x} ${wNode.y}`

                return (
                  <g key={`edge_${wNode.id}`}>
                    <path
                      d={pathD}
                      fill="none"
                      stroke={isSelected ? 'var(--text)' : 'var(--border)'}
                      strokeWidth={isSelected ? 2.5 : 1.5}
                      strokeDasharray={isSelected ? 'none' : '4 3'}
                      className="transition-all duration-300"
                    />
                    {/* Floating affix token on branch */}
                    {wNode.morphemes && wNode.morphemes.length > 0 && (
                      <g transform={`translate(${midX}, ${midY})`}>
                        <rect
                          x="-28"
                          y="-10"
                          width="56"
                          height="20"
                          rx="5"
                          className="fill-bg stroke-line"
                          strokeWidth="1"
                        />
                        <text
                          textAnchor="middle"
                          dy="4"
                          className="font-mono text-[9px] fill-ink-muted select-none"
                        >
                          {wNode.morphemes[0].text}
                        </text>
                      </g>
                    )}
                  </g>
                )
              })}

            {/* Center Root Hub Node */}
            {centerNode && (
              <g
                transform={`translate(${centerNode.x}, ${centerNode.y})`}
                onClick={() => setSelectedNode(centerNode)}
                className="cursor-pointer group"
              >
                {/* Outer pulsing ring */}
                <circle
                  r="56"
                  className="fill-transparent stroke-ink/20 animate-pulse"
                  strokeWidth="1.5"
                />
                {/* Main circle */}
                <circle
                  r="48"
                  fill="url(#rootHubGlow)"
                  className="stroke-line group-hover:stroke-ink/60 transition-colors shadow-lg"
                  strokeWidth="2"
                />
                {/* Icon & Label */}
                <text
                  textAnchor="middle"
                  dy="-12"
                  className="font-mono text-[10px] uppercase font-bold tracking-widest fill-ink-muted"
                >
                  Root Morpheme
                </text>
                <text
                  textAnchor="middle"
                  dy="8"
                  className="font-display text-lg font-bold fill-ink"
                >
                  {centerNode.label}
                </text>
                <text
                  textAnchor="middle"
                  dy="24"
                  className="font-sans text-[11px] fill-ink-2"
                >
                  {centerNode.meaning || 'origin'}
                </text>
              </g>
            )}

            {/* Derived Word Leaf Nodes */}
            {wordNodes.map((node) => {
              const isSelected = selectedNode?.id === node.id
              const cardW = 140
              const cardH = 64
              const isMatch = !filterQuery || node.label.toLowerCase().includes(filterQuery.toLowerCase())

              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x - cardW / 2}, ${node.y - cardH / 2})`}
                  onClick={() => setSelectedNode(node)}
                  className="cursor-pointer group"
                  filter={isSelected ? 'url(#nodeGlow)' : undefined}
                  opacity={isMatch ? 1 : 0.25}
                >
                  {/* Card Rectangle */}
                  <rect
                    width={cardW}
                    height={cardH}
                    rx="12"
                    className={`transition-all duration-200 ${
                      isSelected
                        ? 'fill-surface stroke-ink'
                        : 'fill-bg-alt/90 stroke-line group-hover:stroke-ink/50 group-hover:fill-surface'
                    }`}
                    strokeWidth={isSelected ? 2 : 1}
                  />

                  {/* Word Title */}
                  <text
                    x="12"
                    y="22"
                    className="font-display text-sm font-bold fill-ink capitalize"
                  >
                    {node.label}
                  </text>

                  {/* Phonetic or Morpheme hint */}
                  <text
                    x="12"
                    y="37"
                    className="font-mono text-[10px] fill-ink-muted"
                  >
                    {node.phonetic || node.partOfSpeech || 'derived'}
                  </text>

                  {/* Morpheme badge capsules */}
                  {node.morphemes && node.morphemes.length > 0 && (
                    <g transform="translate(12, 44)">
                      {node.morphemes.slice(0, 2).map((m, mIdx) => (
                        <text
                          key={mIdx}
                          x={mIdx * 56}
                          y="10"
                          className="font-mono text-[9px] fill-ink-2 font-semibold"
                        >
                          {m.text}
                        </text>
                      ))}
                    </g>
                  )}

                  {/* Audio pronounce button in card */}
                  <g
                    transform={`translate(${cardW - 24}, 8)`}
                    onClick={(e) => {
                      e.stopPropagation()
                      speak(node.label)
                    }}
                    className="cursor-pointer hover:opacity-80"
                  >
                    <circle r="9" cx="9" cy="9" className="fill-bg stroke-line" strokeWidth="1" />
                    <text x="5" y="13" className="fill-ink text-[10px]">🔊</text>
                  </g>
                </g>
              )
            })}
          </svg>

          {/* Empty state hint */}
          {wordNodes.length === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center space-y-2 pointer-events-none">
              <p className="text-sm text-ink-muted">No words connected to root &ldquo;{rootName}&rdquo; yet.</p>
              <p className="text-xs text-ink-muted">Click &ldquo;Add Word to Family&rdquo; above to attach your first word.</p>
            </div>
          )}
        </div>

        {/* Selected Node Details Dock */}
        {selectedNode && (
          <div className="p-4 border-t border-line bg-surface/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-display text-lg font-bold text-ink capitalize">{selectedNode.label}</h3>
                {selectedNode.phonetic && (
                  <span className="text-xs font-mono text-ink-muted">{selectedNode.phonetic}</span>
                )}
                {selectedNode.partOfSpeech && (
                  <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-bg-alt border border-line text-ink-muted">
                    {selectedNode.partOfSpeech}
                  </span>
                )}
              </div>
              <p className="text-xs text-ink-2 leading-relaxed">
                {selectedNode.meaning || selectedNode.subLabel || 'Root origin'}
              </p>

              {/* Morpheme Segments Pill Breakdown */}
              {selectedNode.morphemes && selectedNode.morphemes.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[10px] font-mono text-ink-muted uppercase">Morphemes:</span>
                  {selectedNode.morphemes.map((m, idx) => (
                    <span
                      key={idx}
                      className={`text-[11px] font-mono px-2.5 py-0.5 rounded-lg border ${
                        m.type === 'prefix'
                          ? 'morpheme-prefix'
                          : m.type === 'suffix'
                          ? 'morpheme-suffix'
                          : 'morpheme-root'
                      }`}
                    >
                      <strong>{m.text}</strong> ({m.meaning})
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => speak(selectedNode.label)}
                className="px-3 py-1.5 rounded-lg bg-bg-alt border border-line hover:border-ink/40 text-xs font-medium text-ink flex items-center gap-1.5 transition-colors"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Pronounce</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}
