import { getDb } from '../database/connection'
import { getActiveScope } from '../database/repositories/accountRepo'
import { getAllSettings } from '../database/repositories/settingsRepo'
import { resolveAiProviderConfig } from '../../shared/aiProvider'
import {
  VisualImageResult,
  VisualImageSourceType,
  VisualThoughtCritique,
  VisualThoughtEntry
} from '../../shared/types'

interface RawVisualRow {
  id: number
  account_id: number
  language: string
  title: string
  prompt: string
  source_type: VisualImageSourceType
  image_url: string
  image_style: string
  thoughts: string
  used_words_json: string
  ai_feedback_json: string
  word_count: number
  created_at: string
  updated_at: string
}

const STYLE_MODIFIERS: Record<string, string> = {
  cinematic: 'cinematic lighting, 35mm film still, atmospheric depth, rich shadows, ultra detailed',
  photorealistic: 'photorealistic editorial photography, natural light, sharp focus, 8k',
  editorial: 'New Yorker magazine editorial illustration, expressive brushwork, conceptual',
  watercolor: 'delicate watercolor painting on textured paper, soft washes, artistic',
  'concept-art': 'imaginative concept art, dramatic composition, painterly digital illustration',
  minimalist: 'minimalist fine art composition, clean geometry, negative space, museum quality'
}

const OFFLINE_UPGRADE_MAP: Array<{ match: RegExp; original: string; upgrade: string; meaning: string }> = [
  { match: /\bvery good\b|\bgood\b/i, original: 'good', upgrade: 'evocative', meaning: 'bringing strong images, memories, or feelings to mind' },
  { match: /\bbig\b|\blarge\b/i, original: 'big', upgrade: 'monumental', meaning: 'great in importance, extent, or size' },
  { match: /\bsad\b/i, original: 'sad', upgrade: 'melancholic', meaning: 'feeling or expressing pensive sadness' },
  { match: /\bhappy\b/i, original: 'happy', upgrade: 'radiant', meaning: 'sending out light; shining or glowing brightly with joy' },
  { match: /\bbright\b/i, original: 'bright', upgrade: 'luminous', meaning: 'full of or shedding steady, gentle light' },
  { match: /\bdark\b/i, original: 'dark', upgrade: 'somber', meaning: 'dark or dull in color or tone; gloomy' },
  { match: /\bnice\b|\bpretty\b/i, original: 'nice', upgrade: 'exquisite', meaning: 'extremely beautiful and delicate' },
  { match: /\bquiet\b/i, original: 'quiet', upgrade: 'serene', meaning: 'calm, peaceful, and untroubled' },
  { match: /\bold\b/i, original: 'old', upgrade: 'weathered', meaning: 'worn by long exposure to the atmosphere and time' },
  { match: /\blook\b|\bsee\b/i, original: 'look', upgrade: 'contemplate', meaning: 'look thoughtfully for a long time at something' }
]

function mapRow(row: RawVisualRow): VisualThoughtEntry {
  let usedWords: string[] = []
  let aiFeedback: VisualThoughtCritique | null = null
  try {
    const parsed = JSON.parse(row.used_words_json || '[]')
    if (Array.isArray(parsed)) usedWords = parsed
  } catch {
    usedWords = []
  }
  try {
    if (row.ai_feedback_json) {
      aiFeedback = JSON.parse(row.ai_feedback_json) as VisualThoughtCritique
    }
  } catch {
    aiFeedback = null
  }
  return {
    id: row.id,
    accountId: row.account_id,
    language: row.language,
    title: row.title,
    prompt: row.prompt,
    sourceType: row.source_type,
    imageUrl: row.image_url,
    imageStyle: row.image_style,
    thoughts: row.thoughts,
    usedWords,
    aiFeedback,
    wordCount: row.word_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function buildOfflineArtDataUri(prompt: string, style: string): string {
  const cleanPrompt = prompt.trim() || 'Visual Reflection'
  let hash = 0
  for (let i = 0; i < cleanPrompt.length; i++) {
    hash = (hash * 31 + cleanPrompt.charCodeAt(i)) >>> 0
  }
  const hue1 = hash % 360
  const hue2 = (hue1 + 48) % 360
  const hue3 = (hue1 + 190) % 360
  const safeLabel = cleanPrompt
    .slice(0, 42)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="hsl(${hue1}, 42%, 14%)"/>
        <stop offset="55%" stop-color="hsl(${hue2}, 38%, 24%)"/>
        <stop offset="100%" stop-color="hsl(${hue3}, 34%, 18%)"/>
      </linearGradient>
      <radialGradient id="orb" cx="65%" cy="35%" r="42%">
        <stop offset="0%" stop-color="hsl(${hue2}, 78%, 72%)" stop-opacity="0.72"/>
        <stop offset="100%" stop-color="hsl(${hue2}, 70%, 40%)" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="960" height="540" fill="url(#bg)"/>
    <circle cx="620" cy="190" r="210" fill="url(#orb)"/>
    <path d="M0 390 Q240 310 480 370 T960 340 L960 540 L0 540 Z" fill="hsl(${hue1}, 35%, 10%)" opacity="0.68"/>
    <path d="M0 440 Q320 390 640 435 T960 410 L960 540 L0 540 Z" fill="hsl(${hue3}, 30%, 8%)" opacity="0.82"/>
    <text x="48" y="476" fill="rgba(255,255,255,0.88)" font-family="Georgia, serif" font-size="24" font-style="italic">${safeLabel}</text>
    <text x="48" y="504" fill="rgba(255,255,255,0.52)" font-family="sans-serif" font-size="13" letter-spacing="2">OFFLINE STUDIO · ${style.toUpperCase()}</text>
  </svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export async function generateVisualImage(payload: {
  prompt: string
  style?: string
}): Promise<VisualImageResult> {
  const prompt = (payload.prompt || '').trim() || 'A quiet library overlooking misty mountains at golden hour'
  const style = (payload.style || 'cinematic').trim().toLowerCase()
  const modifier = STYLE_MODIFIERS[style] || STYLE_MODIFIERS.cinematic
  const fullPrompt = `${prompt}, ${modifier}`

  const settings = getAllSettings()
  const aiCfg = resolveAiProviderConfig(settings.aiApiKey, settings.aiBaseUrl, settings.aiModel)

  // 1. Try OpenAI Images API if user configured OpenAI key
  if ((settings.aiProvider === 'openai' || aiCfg.baseUrl.includes('openai.com')) && aiCfg.apiKey) {
    try {
      const res = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${aiCfg.apiKey}`
        },
        body: JSON.stringify({
          model: 'dall-e-3',
          prompt: fullPrompt,
          n: 1,
          size: '1024x1024',
          response_format: 'b64_json'
        }),
        signal: AbortSignal.timeout(25000)
      })
      if (res.ok) {
        const data = (await res.json()) as { data?: Array<{ b64_json?: string; url?: string }> }
        const first = data.data?.[0]
        if (first?.b64_json) {
          return {
            id: `ai-${Date.now()}`,
            url: `data:image/png;base64,${first.b64_json}`,
            title: prompt,
            sourceType: 'ai',
            attribution: 'Generated via OpenAI DALL·E 3',
            prompt,
            style
          }
        }
        if (first?.url) {
          return {
            id: `ai-${Date.now()}`,
            url: first.url,
            title: prompt,
            sourceType: 'ai',
            attribution: 'Generated via OpenAI DALL·E 3',
            prompt,
            style
          }
        }
      }
    } catch {
      // Fall through
    }
  }

  // 2. Try NVIDIA NIM Image Generation if user configured NVIDIA nvapi- key
  if (aiCfg.isNvidia && aiCfg.apiKey) {
    try {
      const res = await fetch('https://ai.api.nvidia.com/v1/genai/stabilityai/stable-diffusion-3-medium', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${aiCfg.apiKey}`
        },
        body: JSON.stringify({
          prompt: fullPrompt,
          cfg_scale: 5,
          aspect_ratio: '16:9',
          seed: 0,
          steps: 30
        }),
        signal: AbortSignal.timeout(25000)
      })
      if (res.ok) {
        const data = (await res.json()) as { image?: string; artifacts?: Array<{ base64?: string }> }
        const b64 = data.image || data.artifacts?.[0]?.base64
        if (b64) {
          return {
            id: `ai-nv-${Date.now()}`,
            url: `data:image/png;base64,${b64}`,
            title: prompt,
            sourceType: 'ai',
            attribution: `NVIDIA NIM (${style})`,
            prompt,
            style
          }
        }
      }
    } catch {
      // Fall through
    }
  }

  // 3. Zero-key AI image generation via Pollinations.ai (cached as base64 data URI)
  try {
    const seed = Math.floor(Math.random() * 1_000_000)
    const pollinationsUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(fullPrompt)}?width=960&height=540&nologo=true&seed=${seed}`
    const res = await fetch(pollinationsUrl, {
      headers: { 'User-Agent': 'FolioApp/1.1' },
      signal: AbortSignal.timeout(15000)
    })
    if (res.ok) {
      const contentType = res.headers.get('content-type') || 'image/jpeg'
      if (contentType.startsWith('image/')) {
        const buf = Buffer.from(await res.arrayBuffer())
        if (buf.byteLength > 1024) {
          return {
            id: `ai-${seed}`,
            url: `data:${contentType};base64,${buf.toString('base64')}`,
            title: prompt,
            sourceType: 'ai',
            attribution: `AI Generated (${style})`,
            prompt,
            style
          }
        }
      }
    }
  } catch {
    // Fall through
  }

  // 4. Zero-key Openverse Visual Scene Discovery fallback when Pollinations is busy
  try {
    const ovRes = await fetch(
      `https://api.openverse.org/v1/images/?q=${encodeURIComponent(prompt)}&page_size=6`,
      { headers: { 'User-Agent': 'FolioApp/1.1' }, signal: AbortSignal.timeout(9000) }
    )
    if (ovRes.ok) {
      const ovJson = (await ovRes.json()) as {
        results?: Array<{ id?: string; url?: string; thumbnail?: string; title?: string; creator?: string }>
      }
      const candidates = (ovJson.results || []).filter((r) => r.thumbnail || r.url)
      if (candidates.length > 0) {
        const pick = candidates[Math.floor(Math.random() * Math.min(4, candidates.length))]
        const targetUrl = pick.thumbnail || pick.url || ''
        if (targetUrl) {
          const imgRes = await fetch(targetUrl, {
            headers: { 'User-Agent': 'FolioApp/1.1' },
            signal: AbortSignal.timeout(6000)
          })
          if (imgRes.ok) {
            const ct = imgRes.headers.get('content-type') || 'image/jpeg'
            if (ct.startsWith('image/')) {
              const buf = Buffer.from(await imgRes.arrayBuffer())
              if (buf.byteLength > 512) {
                return {
                  id: `ov-${pick.id || Date.now()}`,
                  url: `data:${ct};base64,${buf.toString('base64')}`,
                  title: prompt,
                  sourceType: 'ai',
                  attribution: pick.creator ? `Curated Scene · ${pick.creator}` : 'Curated Scene (Openverse)',
                  prompt,
                  style
                }
              }
            }
          }
        }
      }
    }
  } catch {
    // Fall through to offline procedural canvas
  }

  return {
    id: `offline-${Date.now()}`,
    url: buildOfflineArtDataUri(prompt, style),
    title: prompt,
    sourceType: 'ai',
    attribution: 'Offline Procedural Art (no internet connection)',
    prompt,
    style
  }
}

export async function searchWebImages(query: string): Promise<VisualImageResult[]> {
  const cleanQuery = (query || '').trim() || 'architecture light shadow'
  try {
    const apiUrl =
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6` +
      `&gsrsearch=${encodeURIComponent(cleanQuery)}&gsrlimit=9&prop=imageinfo` +
      `&iiprop=url|extmetadata|mime&iiurlwidth=960&format=json&origin=*`

    const res = await fetch(apiUrl, {
      headers: { 'User-Agent': 'FolioApp/1.1 (Vocabulary Visual Studio)' },
      signal: AbortSignal.timeout(10000)
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)

    const json = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            pageid: number
            title: string
            imageinfo?: Array<{
              url?: string
              thumburl?: string
              mime?: string
              extmetadata?: {
                Artist?: { value?: string }
                ImageDescription?: { value?: string }
              }
            }>
          }
        >
      }
    }

    const pages = Object.values(json.query?.pages || {})
    const results: VisualImageResult[] = []
    for (const p of pages) {
      const info = p.imageinfo?.[0]
      if (!info) continue
      const mime = (info.mime || '').toLowerCase()
      if (!mime.startsWith('image/') || mime.includes('svg') || mime.includes('tiff')) continue
      const displayUrl = info.thumburl || info.url
      if (!displayUrl) continue

      const rawTitle = (p.title || '').replace(/^File:/i, '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')
      const rawArtist = (info.extmetadata?.Artist?.value || '').replace(/<[^>]+>/g, '').trim()

      results.push({
        id: `wiki-${p.pageid}`,
        url: displayUrl,
        thumbnailUrl: info.thumburl || displayUrl,
        title: rawTitle.slice(0, 72) || cleanQuery,
        sourceType: 'web',
        attribution: rawArtist ? `Wikimedia · ${rawArtist.slice(0, 36)}` : 'Wikimedia Commons',
        prompt: cleanQuery
      })
    }

    if (results.length > 0) {
      const top = results.slice(0, 8)
      await Promise.all(
        top.map(async (item) => {
          try {
            const imgRes = await fetch(item.url, {
              headers: { 'User-Agent': 'FolioApp/1.1 (Vocabulary Visual Studio)' },
              signal: AbortSignal.timeout(5000)
            })
            if (imgRes.ok) {
              const ct = imgRes.headers.get('content-type') || 'image/jpeg'
              if (ct.startsWith('image/')) {
                const buf = Buffer.from(await imgRes.arrayBuffer())
                if (buf.byteLength > 512) {
                  const dataUri = `data:${ct};base64,${buf.toString('base64')}`
                  item.url = dataUri
                  item.thumbnailUrl = dataUri
                }
              }
            }
          } catch {
            // Keep original URL if individual proxy fetch fails
          }
        })
      )
      return top
    }
  } catch {
    // Offline or network error
  }

  return [
    {
      id: `offline-web-${Date.now()}`,
      url: buildOfflineArtDataUri(cleanQuery, 'editorial'),
      title: cleanQuery,
      sourceType: 'web',
      attribution: 'Offline Visual Prompt Card',
      prompt: cleanQuery
    }
  ]
}

function buildOfflineCritique(thoughts: string, targetWords: string[]): VisualThoughtCritique {
  const words = thoughts.trim().split(/\s+/).filter(Boolean)
  const wordCount = words.length
  const uniqueRatio = wordCount > 0 ? new Set(words.map((w) => w.toLowerCase().replace(/[^a-z]/g, ''))).size / wordCount : 0
  const sentences = thoughts.split(/[.!?]+/).filter((s) => s.trim().length > 2).length
  const usedTargetCount = targetWords.filter((tw) =>
    new RegExp(`\\b${tw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(thoughts)
  ).length

  const upgrades: Array<{ original: string; upgrade: string; meaning: string }> = []
  for (const item of OFFLINE_UPGRADE_MAP) {
    if (item.match.test(thoughts) && upgrades.length < 3) {
      upgrades.push({ original: item.original, upgrade: item.upgrade, meaning: item.meaning })
    }
  }

  const rawScore = Math.min(
    96,
    Math.max(48, Math.round(45 + Math.min(25, wordCount * 0.45) + uniqueRatio * 20 + usedTargetCount * 6))
  )
  const cefrEstimate = rawScore >= 85 ? 'C1' : rawScore >= 72 ? 'B2' : rawScore >= 58 ? 'B1' : 'A2'

  const strengths: string[] = []
  if (wordCount >= 35) strengths.push(`Strong depth (${wordCount} words across ${Math.max(1, sentences)} sentences).`)
  else strengths.push(`Clear concise observation (${wordCount} words).`)
  if (usedTargetCount > 0) strengths.push(`Successfully integrated ${usedTargetCount} deck vocabulary word(s).`)
  if (uniqueRatio >= 0.65) strengths.push('High lexical variety with minimal repetition.')

  const suggestions: string[] = []
  if (wordCount < 40) suggestions.push('Expand with sensory details (light, texture, mood, or implied motion).')
  if (sentences <= 2) suggestions.push('Try contrasting two clauses or adding a reflective closing sentence.')
  if (usedTargetCount === 0 && targetWords.length > 0) {
    suggestions.push(`Weave in 1–2 target words from your deck (e.g., "${targetWords.slice(0, 2).join('", "')}").`)
  }
  if (suggestions.length === 0) suggestions.push('Experiment with a metaphor or figurative comparison to elevate tone.')

  return {
    score: rawScore,
    cefrEstimate,
    strengths,
    suggestions,
    upgradedVocabulary: upgrades,
    aiGenerated: false
  }
}

export async function analyzeVisualThoughts(payload: {
  imageTitle: string
  prompt?: string
  thoughts: string
  targetWords?: string[]
}): Promise<VisualThoughtCritique> {
  const thoughts = (payload.thoughts || '').trim()
  const targetWords = payload.targetWords || []
  if (!thoughts) {
    return {
      score: 0,
      cefrEstimate: 'A1',
      strengths: [],
      suggestions: ['Write at least a few sentences describing what you see, feel, or imagine in the image.'],
      upgradedVocabulary: [],
      aiGenerated: false
    }
  }

  const settings = getAllSettings()
  const aiCfg = resolveAiProviderConfig(settings.aiApiKey, settings.aiBaseUrl, settings.aiModel)
  if (aiCfg.apiKey && aiCfg.baseUrl) {
    try {
      const systemPrompt = `You are a literary & language writing coach. Evaluate the user's written reflection inspired by an image.
Return ONLY valid JSON with this exact schema:
{
  "score": number (0-100),
  "cefrEstimate": "A2" | "B1" | "B2" | "C1" | "C2",
  "strengths": string[] (2 concise items),
  "suggestions": string[] (2 concise actionable items),
  "upgradedVocabulary": [{ "original": string, "upgrade": string, "meaning": string }] (up to 3 C1/C2 word upgrades),
  "revisedExcerpt": string (polished 1-2 sentence literary rewrite of their best line)
}`

      const userPrompt = `Image theme: ${payload.imageTitle || payload.prompt || 'Visual scene'}
Target language: ${settings.targetLanguage || 'en'}
Target deck words: ${targetWords.slice(0, 10).join(', ') || 'none'}
User's writing:
"""
${thoughts}
"""`

      const res = await fetch(`${aiCfg.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${aiCfg.apiKey}`
        },
        body: JSON.stringify({
          model: aiCfg.model,
          temperature: 0.4,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ]
        }),
        signal: AbortSignal.timeout(20000)
      })

      if (res.ok) {
        const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> }
        const raw = data.choices?.[0]?.message?.content || ''
        const jsonMatch = raw.match(/\{[\s\S]*\}/)
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]) as Partial<VisualThoughtCritique>
          return {
            score: Math.max(0, Math.min(100, Number(parsed.score) || 78)),
            cefrEstimate: parsed.cefrEstimate || 'B2',
            strengths: Array.isArray(parsed.strengths) ? parsed.strengths.slice(0, 3) : [],
            suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions.slice(0, 3) : [],
            upgradedVocabulary: Array.isArray(parsed.upgradedVocabulary) ? parsed.upgradedVocabulary.slice(0, 3) : [],
            revisedExcerpt: parsed.revisedExcerpt || undefined,
            aiGenerated: true
          }
        }
      }
    } catch {
      // Fall back to local offline analyzer
    }
  }

  return buildOfflineCritique(thoughts, targetWords)
}

export function listVisualEntries(): VisualThoughtEntry[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const rows = db
    .prepare(
      `SELECT * FROM visual_thoughts
       WHERE account_id = ? AND language = ?
       ORDER BY updated_at DESC, id DESC
       LIMIT 60`
    )
    .all(accountId, language) as RawVisualRow[]
  return rows.map(mapRow)
}

export function saveVisualEntry(payload: {
  id?: number
  title: string
  prompt: string
  sourceType: VisualImageSourceType
  imageUrl: string
  imageStyle?: string
  thoughts: string
  usedWords?: string[]
  aiFeedback?: VisualThoughtCritique | null
}): VisualThoughtEntry {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const thoughts = (payload.thoughts || '').trim()
  const wordCount = thoughts ? thoughts.split(/\s+/).filter(Boolean).length : 0
  const usedWordsJson = JSON.stringify(payload.usedWords || [])
  const feedbackJson = payload.aiFeedback ? JSON.stringify(payload.aiFeedback) : ''

  if (payload.id) {
    db.prepare(
      `UPDATE visual_thoughts
       SET title = ?, prompt = ?, source_type = ?, image_url = ?, image_style = ?,
           thoughts = ?, used_words_json = ?, ai_feedback_json = ?, word_count = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND account_id = ? AND language = ?`
    ).run(
      payload.title || 'Visual Reflection',
      payload.prompt || '',
      payload.sourceType || 'ai',
      payload.imageUrl,
      payload.imageStyle || 'cinematic',
      thoughts,
      usedWordsJson,
      feedbackJson,
      wordCount,
      payload.id,
      accountId,
      language
    )
    const row = db.prepare(`SELECT * FROM visual_thoughts WHERE id = ?`).get(payload.id) as RawVisualRow
    return mapRow(row)
  }

  const info = db
    .prepare(
      `INSERT INTO visual_thoughts (
         account_id, language, title, prompt, source_type, image_url, image_style,
         thoughts, used_words_json, ai_feedback_json, word_count
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      accountId,
      language,
      payload.title || 'Visual Reflection',
      payload.prompt || '',
      payload.sourceType || 'ai',
      payload.imageUrl,
      payload.imageStyle || 'cinematic',
      thoughts,
      usedWordsJson,
      feedbackJson,
      wordCount
    )

  const row = db.prepare(`SELECT * FROM visual_thoughts WHERE id = ?`).get(Number(info.lastInsertRowid)) as RawVisualRow
  return mapRow(row)
}

export function deleteVisualEntry(id: number): boolean {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const res = db
    .prepare(`DELETE FROM visual_thoughts WHERE id = ? AND account_id = ? AND language = ?`)
    .run(id, accountId, language)
  return res.changes > 0
}
