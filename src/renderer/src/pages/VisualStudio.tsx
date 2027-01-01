import React, { useEffect, useMemo, useState } from 'react'
import {
  Sparkles,
  Globe,
  ImagePlus,
  Wand2,
  Save,
  Trash2,
  RefreshCw,
  CheckCircle2,
  Lightbulb,
  BookOpen,
  ArrowUpRight,
  Search,
  Upload,
  Link2,
  Clock
} from 'lucide-react'
import {
  VisualImageResult,
  VisualImageSourceType,
  VisualThoughtCritique,
  VisualThoughtEntry,
  Word
} from '../../../shared/types'
import { useSettingsStore } from '../store/useSettingsStore'

const IMAGE_STYLES = [
  { id: 'cinematic', label: 'Cinematic' },
  { id: 'photorealistic', label: 'Photo' },
  { id: 'editorial', label: 'Editorial' },
  { id: 'watercolor', label: 'Watercolor' },
  { id: 'concept-art', label: 'Concept Art' },
  { id: 'minimalist', label: 'Minimalist' }
]

const AI_PROMPT_IDEAS = [
  'A quiet library overlooking misty mountains at golden hour',
  'Rain-soaked cobblestone street reflecting warm lantern light',
  'Ancient astronomical observatory under a swirling twilight sky',
  'Solitary wooden boat drifting across a mirror-still alpine lake'
]

const WEB_TOPICS = ['Architecture', 'Misty Mountains', 'Classical Painting', 'Street Photography', 'Astronomy', 'Ocean Waves']

const GUIDED_PROMPTS = [
  'Describe the lighting, textures, and the unspoken emotion in this scene.',
  'What happened five minutes before this moment, and what happens next?',
  'Write a vivid 4-sentence micro-story from the perspective of someone standing here.',
  'Contrast two opposing elements in the image (light vs. shadow, stillness vs. motion).',
  'Connect this scene to a personal memory or philosophical reflection.'
]

export const VisualStudio: React.FC = () => {
  const [sourceTab, setSourceTab] = useState<VisualImageSourceType>('ai')
  const [aiPrompt, setAiPrompt] = useState(AI_PROMPT_IDEAS[0])
  const [aiStyle, setAiStyle] = useState('cinematic')
  const [webQuery, setWebQuery] = useState('Architecture')
  const [customUrl, setCustomUrl] = useState('')

  const [isGenerating, setIsGenerating] = useState(false)
  const [isSearching, setIsSearching] = useState(false)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  const [webResults, setWebResults] = useState<VisualImageResult[]>([])
  const [activeImage, setActiveImage] = useState<VisualImageResult | null>(null)

  const [editingId, setEditingId] = useState<number | undefined>(undefined)
  const [title, setTitle] = useState('')
  const [thoughts, setThoughts] = useState('')
  const [critique, setCritique] = useState<VisualThoughtCritique | null>(null)
  const [promptIndex, setPromptIndex] = useState(0)

  const [deckWords, setDeckWords] = useState<Word[]>([])
  const [entries, setEntries] = useState<VisualThoughtEntry[]>([])
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const workspaceVersion = useSettingsStore((s) => s.workspaceVersion)

  useEffect(() => {
    let active = true
    const loadInitial = async () => {
      try {
        const [saved, allWords] = await Promise.all([
          window.api?.listVisualEntries ? window.api.listVisualEntries() : Promise.resolve([]),
          window.api?.searchWords ? window.api.searchWords('') : Promise.resolve([])
        ])
        if (!active) return
        setEntries(saved || [])
        const candidates = (allWords || [])
          .filter((w) => w.word && w.word.length >= 4)
          .sort((a, b) => (a.repetitions || 0) - (b.repetitions || 0))
          .slice(0, 12)
        setDeckWords(candidates)
      } catch {
        // Ignore initial load error
      }
    }
    loadInitial()
    return () => {
      active = false
    }
  }, [workspaceVersion])

  const usedDeckWords = useMemo(() => {
    if (!thoughts.trim()) return []
    return deckWords
      .map((w) => w.word)
      .filter((word) => new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(thoughts))
  }, [thoughts, deckWords])

  const wordCount = useMemo(() => {
    const trimmed = thoughts.trim()
    return trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0
  }, [thoughts])

  const sentenceCount = useMemo(() => {
    return thoughts.split(/[.!?]+/).filter((s) => s.trim().length > 2).length
  }, [thoughts])

  const notify = (msg: string) => {
    setStatusMsg(msg)
    setTimeout(() => setStatusMsg(null), 3200)
  }

  const handleGenerateAiImage = async () => {
    if (!window.api?.generateVisualImage) return
    setIsGenerating(true)
    try {
      const res = await window.api.generateVisualImage({ prompt: aiPrompt, style: aiStyle })
      setActiveImage(res)
      if (!title.trim()) setTitle(res.title.slice(0, 60))
      setCritique(null)
    } catch {
      notify('Could not generate image. Check connection or try another prompt.')
    } finally {
      setIsGenerating(false)
    }
  }

  const handleSearchWebImages = async (overrideQuery?: string) => {
    if (!window.api?.searchWebImages) return
    const q = (overrideQuery ?? webQuery).trim()
    if (!q) return
    setIsSearching(true)
    try {
      const results = await window.api.searchWebImages(q)
      setWebResults(results || [])
      if (results?.length) {
        setActiveImage(results[0])
        if (!title.trim()) setTitle(results[0].title)
      }
    } catch {
      notify('Web image search failed.')
    } finally {
      setIsSearching(false)
    }
  }

  const handleLoadCustomUrl = () => {
    const clean = customUrl.trim()
    if (!clean) return
    setActiveImage({
      id: `url-${Date.now()}`,
      url: clean,
      title: 'Web Image Reflection',
      sourceType: 'url',
      attribution: 'Custom Web URL',
      prompt: clean
    })
    if (!title.trim()) setTitle('Web Image Reflection')
    setCritique(null)
  }

  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = String(reader.result || '')
      if (!dataUrl) return
      const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')
      setActiveImage({
        id: `upload-${Date.now()}`,
        url: dataUrl,
        title: cleanName || 'Uploaded Image',
        sourceType: 'upload',
        attribution: 'Local Upload'
      })
      if (!title.trim()) setTitle(cleanName || 'Uploaded Image')
      setCritique(null)
    }
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  const handleAnalyze = async () => {
    if (!window.api?.analyzeVisualThoughts || !thoughts.trim()) return
    setIsAnalyzing(true)
    try {
      const result = await window.api.analyzeVisualThoughts({
        imageTitle: activeImage?.title || title || 'Visual scene',
        prompt: activeImage?.prompt || aiPrompt,
        thoughts,
        targetWords: deckWords.map((w) => w.word)
      })
      setCritique(result)
    } catch {
      notify('Analysis failed.')
    } finally {
      setIsAnalyzing(false)
    }
  }

  const handleSaveEntry = async () => {
    if (!window.api?.saveVisualEntry || !activeImage?.url || !thoughts.trim()) {
      notify('Select or generate an image and write your thoughts first.')
      return
    }
    setIsSaving(true)
    try {
      const saved = await window.api.saveVisualEntry({
        id: editingId,
        title: title.trim() || activeImage.title || 'Visual Reflection',
        prompt: activeImage.prompt || aiPrompt,
        sourceType: activeImage.sourceType,
        imageUrl: activeImage.url,
        imageStyle: activeImage.style || aiStyle,
        thoughts,
        usedWords: usedDeckWords,
        aiFeedback: critique
      })
      setEditingId(saved.id)
      setEntries((prev) => [saved, ...prev.filter((e) => e.id !== saved.id)])
      notify('Saved to Visual Journal')
    } catch {
      notify('Could not save visual reflection.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleLoadEntry = (entry: VisualThoughtEntry) => {
    setEditingId(entry.id)
    setTitle(entry.title)
    setThoughts(entry.thoughts)
    setCritique(entry.aiFeedback || null)
    setActiveImage({
      id: `entry-${entry.id}`,
      url: entry.imageUrl,
      title: entry.title,
      sourceType: entry.sourceType,
      prompt: entry.prompt,
      style: entry.imageStyle,
      attribution: entry.sourceType === 'ai' ? `AI (${entry.imageStyle})` : 'Saved Image'
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleDeleteEntry = async (id: number) => {
    if (!window.api?.deleteVisualEntry) return
    await window.api.deleteVisualEntry(id)
    setEntries((prev) => prev.filter((e) => e.id !== id))
    if (editingId === id) {
      setEditingId(undefined)
    }
  }

  const handleStartFresh = () => {
    setEditingId(undefined)
    setTitle('')
    setThoughts('')
    setCritique(null)
  }

  const insertWord = (word: string) => {
    setThoughts((prev) => {
      const spacer = prev && !/\s$/.test(prev) ? ' ' : ''
      return `${prev}${spacer}${word} `
    })
  }

  const applyUpgrade = (original: string, upgrade: string) => {
    const regex = new RegExp(`\\b${original.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')
    setThoughts((prev) => prev.replace(regex, upgrade))
    notify(`Upgraded "${original}" → "${upgrade}"`)
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-6 pb-24 md:pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight">
              Visual Thought Studio
            </h1>
            <span className="px-2 py-0.5 rounded-full bg-accent/15 text-accent text-[11px] font-semibold">
              AI + Web
            </span>
          </div>
          <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
            Generate AI scenes or discover web photography, then craft expressive reflections using your vocabulary.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {statusMsg && (
            <span className="text-xs font-medium text-emerald-500 bg-emerald-500/10 px-2.5 py-1 rounded-lg">
              {statusMsg}
            </span>
          )}
          {editingId && (
            <button
              type="button"
              onClick={handleStartFresh}
              className="px-3 py-1.5 rounded-lg border border-line text-xs font-medium text-ink hover:bg-bg-alt transition-colors"
            >
              + New Entry
            </button>
          )}
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Image Studio & Selector */}
        <div className="lg:col-span-6 space-y-4">
          <div className="bg-surface border border-line rounded-xl p-4 space-y-4">
            {/* Source Tabs */}
            <div className="flex items-center gap-1.5 bg-bg-alt p-1 rounded-lg border border-line">
              <button
                type="button"
                onClick={() => setSourceTab('ai')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition-colors ${
                  sourceTab === 'ai' ? 'bg-surface text-ink shadow-sm border border-line' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                AI Generate
              </button>
              <button
                type="button"
                onClick={() => setSourceTab('web')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition-colors ${
                  sourceTab === 'web' ? 'bg-surface text-ink shadow-sm border border-line' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                Web Images
              </button>
              <button
                type="button"
                onClick={() => setSourceTab('url')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition-colors ${
                  sourceTab === 'url' ? 'bg-surface text-ink shadow-sm border border-line' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <ImagePlus className="w-3.5 h-3.5" />
                URL / Upload
              </button>
            </div>

            {/* Source Controls */}
            {sourceTab === 'ai' && (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleGenerateAiImage()}
                    placeholder="Describe any scene, mood, or concept..."
                    className="flex-1 bg-bg-alt border border-line rounded-lg px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
                  />
                  <button
                    type="button"
                    onClick={handleGenerateAiImage}
                    disabled={isGenerating}
                    className="px-3.5 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-90 disabled:opacity-50 flex items-center gap-1.5 shrink-0"
                  >
                    <Wand2 className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
                    {isGenerating ? 'Creating...' : 'Generate'}
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {IMAGE_STYLES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setAiStyle(s.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                        aiStyle === s.id
                          ? 'bg-ink text-bg border-ink'
                          : 'bg-bg-alt text-ink-muted border-line hover:text-ink'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {AI_PROMPT_IDEAS.map((idea, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setAiPrompt(idea)}
                      className="text-[11px] text-ink-muted hover:text-ink bg-bg-alt/70 border border-line/70 rounded-full px-2.5 py-0.5 truncate max-w-[230px]"
                      title={idea}
                    >
                      {idea}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {sourceTab === 'web' && (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={webQuery}
                    onChange={(e) => setWebQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearchWebImages()}
                    placeholder="Search Wikimedia Commons photography & art..."
                    className="flex-1 bg-bg-alt border border-line rounded-lg px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
                  />
                  <button
                    type="button"
                    onClick={() => handleSearchWebImages()}
                    disabled={isSearching}
                    className="px-3.5 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-90 disabled:opacity-50 flex items-center gap-1.5 shrink-0"
                  >
                    <Search className={`w-3.5 h-3.5 ${isSearching ? 'animate-spin' : ''}`} />
                    {isSearching ? 'Searching...' : 'Search'}
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {WEB_TOPICS.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => {
                        setWebQuery(topic)
                        handleSearchWebImages(topic)
                      }}
                      className="px-2.5 py-1 rounded-full bg-bg-alt border border-line text-[11px] text-ink-muted hover:text-ink"
                    >
                      {topic}
                    </button>
                  ))}
                </div>

                {webResults.length > 0 && (
                  <div className="grid grid-cols-4 gap-2 pt-1 max-h-40 overflow-y-auto">
                    {webResults.map((img) => (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => {
                          setActiveImage(img)
                          if (!title.trim()) setTitle(img.title)
                          setCritique(null)
                        }}
                        className={`relative aspect-video rounded-lg overflow-hidden border-2 transition-all ${
                          activeImage?.id === img.id ? 'border-accent ring-2 ring-accent/30' : 'border-line hover:border-ink/40'
                        }`}
                      >
                        <img
                          src={img.thumbnailUrl || img.url}
                          alt={img.title}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {sourceTab === 'url' && (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={customUrl}
                    onChange={(e) => setCustomUrl(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleLoadCustomUrl()}
                    placeholder="Paste any https:// image URL from the web..."
                    className="flex-1 bg-bg-alt border border-line rounded-lg px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
                  />
                  <button
                    type="button"
                    onClick={handleLoadCustomUrl}
                    className="px-3.5 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-90 flex items-center gap-1.5"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    Load
                  </button>
                </div>

                <label className="flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-lg border border-dashed border-line hover:border-ink/40 bg-bg-alt/60 text-xs text-ink-muted hover:text-ink cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Or upload an image from your device</span>
                  <input type="file" accept="image/*" onChange={handleUploadFile} className="hidden" />
                </label>
              </div>
            )}

            {/* Image Stage */}
            <div className="relative aspect-video rounded-xl overflow-hidden bg-bg-alt border border-line flex items-center justify-center">
              {activeImage?.url ? (
                <>
                  <img
                    src={activeImage.url}
                    alt={activeImage.title}
                    className="w-full h-full object-cover"
                  />
                  {activeImage.attribution && (
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] backdrop-blur-sm">
                      {activeImage.attribution}
                    </span>
                  )}
                </>
              ) : (
                <div className="text-center px-6 space-y-2">
                  <Sparkles className="w-7 h-7 text-ink-muted/60 mx-auto" />
                  <p className="text-xs text-ink-muted">
                    Generate an AI scene or search web photography to begin your visual reflection.
                  </p>
                </div>
              )}
            </div>

            {/* Guided Reflection Prompt */}
            <div className="flex items-start justify-between gap-2 bg-bg-alt border border-line rounded-lg p-3">
              <div className="flex items-start gap-2">
                <Lightbulb className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <div className="text-[10px] uppercase tracking-wider font-semibold text-ink-muted">
                    Guided Prompt
                  </div>
                  <p className="text-xs text-ink mt-0.5">{GUIDED_PROMPTS[promptIndex]}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPromptIndex((i) => (i + 1) % GUIDED_PROMPTS.length)}
                className="p-1.5 rounded-md text-ink-muted hover:text-ink hover:bg-surface transition-colors shrink-0"
                title="Next prompt"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Thought Editor & AI Critique */}
        <div className="lg:col-span-6 space-y-4">
          <div className="bg-surface border border-line rounded-xl p-4 space-y-4">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title your reflection..."
              className="w-full bg-transparent border-b border-line pb-2 font-display text-base font-semibold text-ink placeholder:text-ink-muted focus:outline-none focus:border-ink/40"
            />

            {/* Target Deck Words */}
            {deckWords.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-ink-muted">
                  <span className="flex items-center gap-1 font-medium">
                    <BookOpen className="w-3 h-3" />
                    Weave in your deck words (click to insert):
                  </span>
                  <span className="font-mono">
                    {usedDeckWords.length}/{deckWords.length} used
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {deckWords.map((w) => {
                    const isUsed = usedDeckWords.includes(w.word)
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => insertWord(w.word)}
                        title={w.meaning}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors flex items-center gap-1 ${
                          isUsed
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500'
                            : 'bg-bg-alt border-line text-ink-muted hover:text-ink'
                        }`}
                      >
                        {isUsed && <CheckCircle2 className="w-2.5 h-2.5" />}
                        {w.word}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Thought Writing Area */}
            <textarea
              value={thoughts}
              onChange={(e) => setThoughts(e.target.value)}
              rows={9}
              placeholder="Write your thoughts, observations, emotions, or a short story inspired by this image..."
              className="w-full bg-bg-alt border border-line rounded-xl p-3.5 text-sm text-ink leading-relaxed placeholder:text-ink-muted focus:outline-none focus:border-ink/40 resize-y min-h-[190px]"
            />

            {/* Footer Metrics & Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-3 text-[11px] font-mono text-ink-muted">
                <span>{wordCount} words</span>
                <span>•</span>
                <span>{sentenceCount} sentences</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAnalyze}
                  disabled={isAnalyzing || !thoughts.trim()}
                  className="px-3 py-1.5 rounded-lg border border-line bg-bg-alt text-xs font-medium text-ink hover:bg-surface disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Sparkles className={`w-3.5 h-3.5 text-accent ${isAnalyzing ? 'animate-spin' : ''}`} />
                  {isAnalyzing ? 'Analyzing...' : 'Analyze & Elevate'}
                </button>
                <button
                  type="button"
                  onClick={handleSaveEntry}
                  disabled={isSaving || !activeImage?.url || !thoughts.trim()}
                  className="px-3.5 py-1.5 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:opacity-90 disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  {isSaving ? 'Saving...' : editingId ? 'Update Journal' : 'Save Reflection'}
                </button>
              </div>
            </div>
          </div>

          {/* AI Coach Critique Card */}
          {critique && (
            <div className="bg-surface border border-line rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-ink">Writing Coach Critique</span>
                  <span className="px-2 py-0.5 rounded bg-bg-alt border border-line text-[10px] font-mono text-ink-muted">
                    {critique.aiGenerated ? 'AI Coach' : 'Offline Analyzer'}
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono text-xs">
                  <span className="px-2 py-0.5 rounded bg-accent/15 text-accent font-semibold">
                    CEFR {critique.cefrEstimate}
                  </span>
                  <span className="font-bold text-ink">{critique.score}/100</span>
                </div>
              </div>

              {critique.strengths.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-emerald-500">Strengths</div>
                  <ul className="text-xs text-ink-muted space-y-0.5 list-disc list-inside">
                    {critique.strengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}

              {critique.suggestions.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-amber-500">Refinements</div>
                  <ul className="text-xs text-ink-muted space-y-0.5 list-disc list-inside">
                    {critique.suggestions.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}

              {critique.upgradedVocabulary.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-ink">C1/C2 Vocabulary Upgrades (click to apply)</div>
                  <div className="flex flex-wrap gap-2">
                    {critique.upgradedVocabulary.map((u, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => applyUpgrade(u.original, u.upgrade)}
                        title={u.meaning}
                        className="px-2.5 py-1 rounded-lg bg-bg-alt border border-line text-xs hover:border-accent transition-colors flex items-center gap-1.5"
                      >
                        <span className="text-ink-muted line-through">{u.original}</span>
                        <ArrowUpRight className="w-3 h-3 text-accent" />
                        <span className="font-semibold text-ink">{u.upgrade}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {critique.revisedExcerpt && (
                <div className="bg-bg-alt border border-line rounded-lg p-3">
                  <div className="text-[10px] uppercase tracking-wider font-semibold text-ink-muted mb-1">
                    Elevated Excerpt
                  </div>
                  <p className="text-xs text-ink italic leading-relaxed">“{critique.revisedExcerpt}”</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Saved Visual Journal Archive */}
      <div className="space-y-3 pt-2">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-ink flex items-center gap-2">
            <Clock className="w-4 h-4 text-ink-muted" />
            Saved Visual Journal ({entries.length})
          </h2>
        </div>

        {entries.length === 0 ? (
          <div className="bg-surface border border-line rounded-xl p-6 text-center text-xs text-ink-muted">
            Your saved image reflections will appear here so you can revisit and refine them anytime.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {entries.map((entry) => (
              <div
                key={entry.id}
                className="bg-surface border border-line rounded-xl overflow-hidden flex flex-col hover:border-ink/30 transition-colors"
              >
                <div
                  onClick={() => handleLoadEntry(entry)}
                  className="aspect-video bg-bg-alt cursor-pointer overflow-hidden relative"
                >
                  <img src={entry.imageUrl} alt={entry.title} loading="lazy" className="w-full h-full object-cover" />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/60 text-white text-[10px] uppercase">
                    {entry.sourceType}
                  </span>
                </div>
                <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                  <div onClick={() => handleLoadEntry(entry)} className="cursor-pointer space-y-1">
                    <h3 className="text-sm font-semibold text-ink truncate">{entry.title}</h3>
                    <p className="text-xs text-ink-muted line-clamp-2">{entry.thoughts}</p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-line/60 text-[11px] text-ink-muted">
                    <span className="font-mono">{entry.wordCount} words</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteEntry(entry.id)}
                      className="p-1 text-ink-muted hover:text-red-500 transition-colors"
                      title="Delete entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
