import { getAllSettings } from '../database/repositories/settingsRepo'
import { CEFRLevel } from '../../shared/types'

export interface RootComponent {
  root: string
  origin?: string
  meaning: string
  notes?: string
}

export interface RootDecompositionResult {
  rootsString: string
  components: RootComponent[]
}

// In-memory cache to prevent repetitive network roundtrips for the same word
const etymologyMemoryCache = new Map<string, RootDecompositionResult>()

/**
 * Dynamically queries configured AI provider (NVIDIA NIM, OpenAI, Gemini, Ollama)
 * to analyze the true linguistic roots of any word.
 */
async function fetchAiEtymologyRoots(word: string): Promise<RootDecompositionResult | null> {
  try {
    const settings = getAllSettings()
    const apiKey = (settings.aiApiKey || '').trim()
    const rawBase = (settings.aiBaseUrl || '').trim().replace(/\/+$/, '')
    const model = (settings.aiModel || '').trim() || 'google/gemma-3-12b-it'

    if (!apiKey && !rawBase) return null

    const endpoint = rawBase
      ? rawBase.endsWith('/chat/completions')
        ? rawBase
        : `${rawBase}/chat/completions`
      : 'https://integrate.api.nvidia.com/v1/chat/completions'

    const prompt = `Analyze the etymological roots and morphemes of the English word "${word}".
Respond strictly with valid JSON without markdown fences:
{
  "rootsString": "root1 (meaning); root2 (meaning)",
  "components": [
    { "root": "root morpheme", "origin": "Greek|Latin|French|etc.", "meaning": "English meaning" }
  ]
}`

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 6500)

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.1,
        max_tokens: 300
      }),
      signal: controller.signal
    })
    clearTimeout(timeout)

    if (!res.ok) return null
    const json = await res.json()
    const content = json.choices?.[0]?.message?.content?.trim() || ''
    const clean = content.replace(/^```json/i, '').replace(/^```/, '').replace(/```$/, '').trim()
    const parsed = JSON.parse(clean)

    if (Array.isArray(parsed.components) && parsed.components.length > 0) {
      const components: RootComponent[] = parsed.components.map((c: any) => ({
        root: String(c.root || '').trim(),
        origin: c.origin ? String(c.origin).trim() : undefined,
        meaning: String(c.meaning || '').trim()
      }))
      const rootsString =
        parsed.rootsString || components.map((c) => `${c.root} (${c.meaning})`).join('; ')
      return { rootsString, components }
    }
  } catch {
    // Graceful fallback to live Wiktionary
  }
  return null
}

const etymologyCache = new Map<string, RootComponent[]>()

/**
 * Recursively parses real live etymology from Wiktionary API directly.
 */
async function fetchWiktionaryEtymologyDirect(
  word: string,
  depth = 0
): Promise<RootComponent[]> {
  if (depth > 2) return []
  const clean = word.toLowerCase().trim().replace(/^[^\w-]+|[^\w-]+$/g, '')
  if (!clean) return []

  if (etymologyCache.has(clean)) {
    return etymologyCache.get(clean)!
  }

  const url = `https://en.wiktionary.org/w/api.php?action=parse&page=${encodeURIComponent(clean)}&prop=wikitext&format=json`
  try {
    let res = await fetch(url, {
      headers: {
        'User-Agent': 'LexiLearnDesktop/1.0 (multi-language-dictionary)',
        Accept: 'application/json'
      }
    })
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 600))
      res = await fetch(url, {
        headers: {
          'User-Agent': 'LexiLearnDesktop/1.0 (multi-language-dictionary)',
          Accept: 'application/json'
        }
      })
    }
    if (!res.ok) return []
    const data = await res.json()
    const wt: string = data.parse?.wikitext?.['*'] || ''
    if (!wt) return []

    const etymMatch = /===Etymology(?:\s*\d+)?===\s*([\s\S]*?)(?=\n==|$)/.exec(wt)
    if (!etymMatch) return []
    const raw = etymMatch[1]

    const results: RootComponent[] = []
    const seenRoots = new Set<string>()

    // Derivations: {{der|en|grc|term|t=meaning}} or {{bor|...}} or {{inh|...}}
    const derRegex = /\{\{(?:der|inh|bor|bor\+)\|[a-z-]+\|([a-z-]+)\|([^|{}]+)(?:\|t=([^|{}]+)|\|\|([^|{}]+))?[^}]*\}\}/g
    let m: RegExpExecArray | null
    while ((m = derRegex.exec(raw)) !== null) {
      const code = m[1].toLowerCase()
      const lang =
        code === 'grc'
          ? 'Greek'
          : code === 'la' || code === 'la-med'
            ? 'Latin'
            : code === 'fro'
              ? 'Old French'
              : code === 'fr'
                ? 'French'
                : code === 'de'
                  ? 'German'
                  : code
      const term = cleanWikiText(m[2])
      const meaning = cleanWikiText(m[3] || m[4] || '')
      if (term && !seenRoots.has(term.toLowerCase())) {
        seenRoots.add(term.toLowerCase())
        results.push({ root: term, origin: lang, meaning })
      }
    }

    function cleanWikiText(s: string): string {
  return s
    .replace(/<[^>]+>/g, '')
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, '$1')
    .replace(/^:[a-z]+$/i, '')
    .trim()
}

// Mention templates: {{m|grc|term|t=meaning}}
    const mRegex = /\{\{m(?:-self)?\|[a-z-]+\|([^|{}]+)(?:\|t=([^|{}]+)|\|\|([^|{}]+))?[^}]*\}\}/g
    while ((m = mRegex.exec(raw)) !== null) {
      const term = cleanWikiText(m[1])
      const meaning = cleanWikiText(m[2] || m[3] || '')
      if (term && meaning && !seenRoots.has(term.toLowerCase())) {
        seenRoots.add(term.toLowerCase())
        results.push({ root: term, meaning })
      }
    }

    // Affixes: {{ety|en|:af|part1|part2}} or {{surf|en|part1|part2}} or {{af|...}} or {{confix|...}}
    const afRegex = /\{\{(?:ety|surf|af|confix|prefix|compound)\|[a-z-]+\|(?:[a-z-]+:)?(?:af(?:<[^>]*>)?)?\|?([^|}]+)\|([^|}]+)[^}]*\}\}/g
    while ((m = afRegex.exec(raw)) !== null) {
      const p1 = cleanWikiText(m[1])
      const p2 = cleanWikiText(m[2])
      if (p1 && depth < 1) {
        try {
          const sub = await fetchWiktionaryEtymologyDirect(p1, depth + 1)
          if (sub.length > 0) {
            for (const s of sub) {
              if (!seenRoots.has(s.root.toLowerCase())) {
                seenRoots.add(s.root.toLowerCase())
                results.push(s)
              }
            }
          } else if (!seenRoots.has(p1.toLowerCase())) {
            seenRoots.add(p1.toLowerCase())
            results.push({ root: p1, meaning: '' })
          }
        } catch {
          if (!seenRoots.has(p1.toLowerCase())) {
            seenRoots.add(p1.toLowerCase())
            results.push({ root: p1, meaning: '' })
          }
        }
      }
      if (p2 && depth < 1) {
        try {
          const sub = await fetchWiktionaryEtymologyDirect(p2, depth + 1)
          if (sub.length > 0) {
            for (const s of sub) {
              if (!seenRoots.has(s.root.toLowerCase())) {
                seenRoots.add(s.root.toLowerCase())
                results.push(s)
              }
            }
          } else if (!seenRoots.has(p2.toLowerCase())) {
            seenRoots.add(p2.toLowerCase())
            results.push({ root: p2, meaning: '' })
          }
        } catch {
          if (!seenRoots.has(p2.toLowerCase())) {
            seenRoots.add(p2.toLowerCase())
            results.push({ root: p2, meaning: '' })
          }
        }
      }
    }

    if (results.length > 0) {
      etymologyCache.set(clean, results)
    }
    return results
  } catch {
    return []
  }
}

/**
 * Dynamic Linguistic Etymology Analyzer.
 * Zero hardcoded lists: queries live AI provider or live Wiktionary API directly.
 */
export async function decomposeEtymologyRoots(word: string): Promise<RootDecompositionResult> {
  const clean = (word || '').trim().toLowerCase()
  if (!clean || clean.length < 2) {
    return { rootsString: '', components: [] }
  }

  if (etymologyMemoryCache.has(clean)) {
    return etymologyMemoryCache.get(clean)!
  }

  // 1. Try configured live AI first for dynamic, contextual decomposition
  const aiResult = await fetchAiEtymologyRoots(clean)
  if (aiResult && aiResult.components.length > 0) {
    etymologyMemoryCache.set(clean, aiResult)
    return aiResult
  }

  // 2. Query live Wiktionary directly for authentic etymological tree
  const liveComponents = await fetchWiktionaryEtymologyDirect(clean)
  if (liveComponents.length > 0) {
    const formatted = liveComponents
      .map((c) => {
        let label = c.root
        if (c.meaning) label += ` (${c.meaning})`
        return label
      })
      .join('; ')

    const result: RootDecompositionResult = {
      rootsString: formatted,
      components: liveComponents
    }
    etymologyMemoryCache.set(clean, result)
    return result
  }

  // 3. If word is a standard derivative without an explicit etymology section,
  // check base form (e.g., stripping plural or common suffix to find root form)
  const baseVariants = [
    clean.replace(/ist$/i, 'y'),
    clean.replace(/ist$/i, ''),
    clean.replace(/ism$/i, ''),
    clean.replace(/ic$/i, ''),
    clean.replace(/ical$/i, '')
  ].filter((v) => v && v !== clean && v.length >= 3)

  for (const variant of baseVariants) {
    const sub = await fetchWiktionaryEtymologyDirect(variant, 1)
    if (sub.length > 0) {
      if (clean.endsWith('ist')) {
        sub.push({ root: '-ist', meaning: 'one who practices or believes', origin: 'Greek' })
      } else if (clean.endsWith('ism')) {
        sub.push({ root: '-ism', meaning: 'doctrine or belief', origin: 'Greek' })
      }
      const formatted = sub
        .map((c) => `${c.root}${c.meaning ? ` (${c.meaning})` : ''}`)
        .join('; ')
      const result: RootDecompositionResult = { rootsString: formatted, components: sub }
      etymologyMemoryCache.set(clean, result)
      return result
    }
  }

  return { rootsString: '', components: [] }
}

/**
 * Dynamic CEFR Level estimation based strictly on live Datamuse corpus frequency
 * (real Google Books / Corpus of Contemporary American English frequency tag `f:`).
 */
export function estimateCefrLevel(word: string, frequency?: number): CEFRLevel {
  const clean = (word || '').trim().toLowerCase()
  if (!clean) return 'A1'

  // Frequency metric from live Datamuse / corpus (per million words)
  if (frequency !== undefined && frequency !== null && !isNaN(frequency)) {
    if (frequency > 60) return 'A1'
    if (frequency > 20) return 'A2'
    if (frequency > 5) return 'B1'
    if (frequency > 1.2) return 'B2'
    if (frequency > 0.15) return 'C1'
    return 'C2'
  }

  return 'B1'
}
