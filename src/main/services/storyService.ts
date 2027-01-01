import { getDb } from '../database/connection'
import { getActiveScope } from '../database/repositories/accountRepo'
import { getAllSettings } from '../database/repositories/settingsRepo'
import { resolveAiProviderConfig } from '../../shared/aiProvider'
import { resolveLanguageOption } from '../../shared/languages'
import { ContextStory, Word } from '../../shared/types'

function ensureSentencePunctuation(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) return ''
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`
}

function buildSentenceFromWord(w: Word): string {
  if (w.example && w.example.trim().length > 6) {
    return ensureSentencePunctuation(w.example)
  }

  const pos = (w.part_of_speech || 'noun').toLowerCase()
  const meaningShort = w.meaning.replace(/\.$/, '').trim()
  if (pos === 'verb') {
    return `${w.word}: to ${meaningShort.toLowerCase()}.`
  }
  if (pos === 'adjective') {
    return `${w.word} — ${meaningShort}.`
  }
  return `${w.word}: ${meaningShort}.`
}

function selectTargetWords(options?: {
  level?: string
  count?: number
  source?: 'learning' | 'starred' | 'random'
  chapter?: string
}): Word[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const level = options?.level && options.level !== 'ALL' ? options.level : null
  const chapter = options?.chapter && options.chapter !== 'ALL' ? options.chapter.trim() : null
  const count = Math.min(30, Math.max(2, options?.count || 6))
  const source = options?.source || 'learning'

  let query = `
    SELECT w.*, p.status, p.repetitions, p.ease_factor, p.interval_days, p.due_date
    FROM words w
    LEFT JOIN progress p ON p.word_id = w.id
    WHERE w.account_id = ? AND w.language = ?
  `
  const params: any[] = [accountId, language]
  if (level) {
    query += ` AND w.level = ? `
    params.push(level)
  }
  if (chapter) {
    query += ` AND TRIM(w.chapter) = ? `
    params.push(chapter)
  }
  if (source === 'starred') {
    query += ` AND w.is_favorite = 1 `
  }

  if (source === 'learning') {
    query += `
      ORDER BY
        CASE COALESCE(p.status, 'new')
          WHEN 'learning' THEN 0
          WHEN 'review' THEN 1
          WHEN 'new' THEN 2
          ELSE 3
        END,
        RANDOM()
      LIMIT ?
    `
  } else {
    query += ` ORDER BY RANDOM() LIMIT ? `
  }
  params.push(count)

  let selectedWords = db.prepare(query).all(...params) as Word[]

  // Only broaden outside filters when no explicit chapter filter was requested and fewer than 2 words matched
  if (!chapter && selectedWords.length < 2) {
    selectedWords = db.prepare(`
      SELECT w.*, p.status, p.repetitions, p.ease_factor, p.interval_days, p.due_date
      FROM words w
      LEFT JOIN progress p ON p.word_id = w.id
      WHERE w.account_id = ? AND w.language = ?
      ORDER BY RANDOM()
      LIMIT ?
    `).all(accountId, language, count) as Word[]
  }

  return selectedWords
}

function buildExamplesPassage(
  selectedWords: Word[],
  level?: string,
  chapter?: string,
  errorNote?: string
): ContextStory {
  const sentences = selectedWords.map(buildSentenceFromWord).filter(Boolean)
  const paragraphs =
    sentences.length > 0
      ? sentences
      : ['No matching vocabulary words found for the selected filter yet. Add words or pick another filter.']

  return {
    id: `deck_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: chapter && chapter !== 'ALL' ? `${chapter} — Vocabulary Context` : 'Vocabulary Examples Reader',
    theme: chapter && chapter !== 'ALL' ? 'Chapter Sentences' : 'Your Word Examples',
    level: level && level !== 'ALL' ? level : 'Mixed',
    paragraphs,
    targetWords: selectedWords,
    isCustom: false,
    sourceType: 'examples',
    errorNote
  }
}

function parseAiStoryPayload(
  rawText: string,
  fallbackTitle: string,
  level: string
): { title: string; theme: string; paragraphs: string[] } {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()

  try {
    const parsed = JSON.parse(cleaned)
    if (parsed && Array.isArray(parsed.paragraphs) && parsed.paragraphs.length > 0) {
      return {
        title: String(parsed.title || fallbackTitle).trim(),
        theme: String(parsed.theme || 'AI Narrative').trim(),
        paragraphs: parsed.paragraphs.map((p: unknown) => String(p).trim()).filter(Boolean)
      }
    }
  } catch {
    // Fall back to plain paragraph splitting if the model returned prose
  }

  const lines = cleaned
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean)

  return {
    title: fallbackTitle,
    theme: 'AI Narrative',
    paragraphs: lines.length > 0 ? lines : [cleaned]
  }
}

async function generateAiStory(
  selectedWords: Word[],
  options: {
    level?: string
    chapter?: string
    topicHint?: string
    apiKey: string
    baseUrl: string
    model: string
  }
): Promise<ContextStory> {
  const wordListPrompt = selectedWords
    .map((w) => `- "${w.word}" (${w.part_of_speech || 'word'}): ${w.meaning}`)
    .join('\n')

  const levelDesc = options.level && options.level !== 'ALL' ? `CEFR ${options.level}` : 'clear intermediate-to-advanced'
  const topicLine = options.topicHint?.trim()
    ? `Topic or setting: ${options.topicHint.trim()}.`
    : options.chapter && options.chapter !== 'ALL'
      ? `Theme inspired by book chapter "${options.chapter}".`
      : 'Choose an engaging, realistic scenario.'

  const { language } = getActiveScope()
  const langName = resolveLanguageOption(language).name
  const systemPrompt =
    `You are a literary ${langName} language curriculum writer. Write cohesive, natural ${langName} passages that weave every requested vocabulary word in its natural spelling so learners grasp nuance from context.`

  const userPrompt = [
    `Write a cohesive 3-paragraph story in ${levelDesc} ${langName}.`,
    topicLine,
    `You MUST naturally include ALL of these exact words verbatim (exact spelling):`,
    wordListPrompt,
    '',
    'Respond strictly as JSON with keys: "title" (string), "theme" (2-3 words string), "paragraphs" (array of 3 strings). Do not include markdown fences.'
  ].join('\n')

  const model = (options.model || '').trim() || 'gpt-4o-mini'
  const rawBaseUrl = (options.baseUrl || '').trim().replace(/\/+$/, '')
  const isGeminiNative =
    (!rawBaseUrl && model.toLowerCase().startsWith('gemini')) ||
    rawBaseUrl.includes('generativelanguage.googleapis.com')

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 25000)

  try {
    let contentText = ''

    if (isGeminiNative && !rawBaseUrl.includes('/openai')) {
      const apiBase = rawBaseUrl || 'https://generativelanguage.googleapis.com/v1beta'
      const endpoint = `${apiBase}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(options.apiKey)}`
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.75,
            responseMimeType: 'application/json'
          }
        })
      })

      if (!res.ok) {
        const errBody = await res.text().catch(() => '')
        throw new Error(`AI provider returned ${res.status}${errBody ? `: ${errBody.slice(0, 140)}` : ''}`)
      }

      const data = (await res.json()) as any
      contentText = data?.candidates?.[0]?.content?.parts?.[0]?.text || ''
    } else {
      const apiBase = rawBaseUrl || 'https://api.openai.com/v1'
      const endpoint = apiBase.endsWith('/chat/completions') ? apiBase : `${apiBase}/chat/completions`
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${options.apiKey}`
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0.75,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ]
        })
      })

      if (!res.ok) {
        const errBody = await res.text().catch(() => '')
        throw new Error(`AI provider returned ${res.status}${errBody ? `: ${errBody.slice(0, 140)}` : ''}`)
      }

      const data = (await res.json()) as any
      contentText = data?.choices?.[0]?.message?.content || ''
    }

    if (!contentText.trim()) {
      throw new Error('AI provider returned an empty response')
    }

    const parsed = parseAiStoryPayload(contentText, 'AI Context Story', levelDesc)
    const fullText = parsed.paragraphs.join('\n\n')
    const matchedFromDeck = extractMatchedDeckWords(fullText)
    const byId = new Map<number, Word>()
    for (const w of selectedWords) byId.set(w.id, w)
    for (const w of matchedFromDeck) byId.set(w.id, w)

    return {
      id: `ai_story_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: parsed.title,
      theme: parsed.theme,
      level: options.level && options.level !== 'ALL' ? options.level : 'Mixed',
      paragraphs: parsed.paragraphs,
      targetWords: Array.from(byId.values()),
      isCustom: false,
      sourceType: 'ai'
    }
  } finally {
    clearTimeout(timeout)
  }
}

export async function generateContextStory(options?: {
  level?: string
  count?: number
  source?: 'learning' | 'starred' | 'random'
  chapter?: string
  mode?: 'auto' | 'ai' | 'examples'
  topicHint?: string
}): Promise<ContextStory> {
  const selectedWords = selectTargetWords(options)
  const settings = getAllSettings()
  const hasAiKey = Boolean(settings.aiApiKey && settings.aiApiKey.trim().length > 0)
  const wantAi = options?.mode === 'ai' || (options?.mode !== 'examples' && hasAiKey)

  if (wantAi && hasAiKey && selectedWords.length > 0) {
    try {
      const cfg = resolveAiProviderConfig(settings.aiApiKey, settings.aiBaseUrl, settings.aiModel)
      return await generateAiStory(selectedWords, {
        level: options?.level,
        chapter: options?.chapter,
        topicHint: options?.topicHint,
        apiKey: cfg.apiKey,
        baseUrl: cfg.baseUrl,
        model: cfg.model
      })
    } catch (err: any) {
      const message = err?.message ? String(err.message) : 'AI story request failed'
      return buildExamplesPassage(
        selectedWords,
        options?.level,
        options?.chapter,
        `Could not reach AI story provider (${message}). Showing your deck examples instead.`
      )
    }
  }

  return buildExamplesPassage(selectedWords, options?.level, options?.chapter)
}

const WIKI_HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'LexiLearnDesktop/1.0 (https://github.com/lexilearn; educational-reader)',
  'Api-User-Agent': 'LexiLearnDesktop/1.0 (educational-reader)'
}

function splitWikiExtractToParagraphs(extract: string): string[] {
  return extract
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 40 && !/^==.*==$/.test(line))
    .slice(0, 6)
}

const inFlightArticleRequests = new Map<string, Promise<ContextStory>>()

async function tryWikipediaHost(
  host: string,
  cleanTopic: string,
  signal: AbortSignal
): Promise<ContextStory> {
  let pageTitle = ''
  let canonicalUrl = ''

  if (cleanTopic) {
    const searchUrl =
      `https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanTopic)}&utf8=&format=json&srlimit=3`
    const searchRes = await fetch(searchUrl, { headers: WIKI_HEADERS, signal })
    if (!searchRes.ok) {
      throw new Error(`Search service returned ${searchRes.status}`)
    }
    const searchData = (await searchRes.json()) as any
    const hits: Array<{ title: string }> = searchData?.query?.search || []
    if (hits.length === 0) {
      throw new Error(`No articles found for "${cleanTopic}"`)
    }
    pageTitle = hits[0].title
    canonicalUrl = `https://${host}/wiki/${encodeURIComponent(pageTitle.replace(/ /g, '_'))}`
  } else {
    const randRes = await fetch(`https://${host}/api/rest_v1/page/random/summary`, {
      headers: WIKI_HEADERS,
      signal
    })
    if (!randRes.ok) {
      throw new Error(`Article service returned ${randRes.status}`)
    }
    const randData = (await randRes.json()) as any
    pageTitle = randData?.title || ''
    canonicalUrl = randData?.content_urls?.desktop?.page || ''
    const summaryExtract = String(randData?.extract || '').trim()

    // Use the single-call REST summary directly when it already contains rich text
    if (pageTitle && summaryExtract.length >= 120) {
      const paragraphs = splitWikiExtractToParagraphs(summaryExtract)
      if (paragraphs.length > 0) {
        const matchedWords = extractMatchedDeckWords(paragraphs.join('\n\n'))
        return {
          id: `wiki_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title: pageTitle,
          theme: 'Live Discovery',
          level: 'Authentic',
          paragraphs,
          targetWords: matchedWords,
          isCustom: false,
          sourceType: 'wikipedia',
          sourceUrl: canonicalUrl || `https://${host}/wiki/${encodeURIComponent(pageTitle.replace(/ /g, '_'))}`
        }
      }
    }

    if (!pageTitle) {
      throw new Error('Could not resolve an article title')
    }
  }

  const extractUrl =
    `https://${host}/w/api.php?action=query&prop=extracts&exsentences=12&explaintext=true&titles=${encodeURIComponent(pageTitle)}&format=json&redirects=1`
  const extractRes = await fetch(extractUrl, { headers: WIKI_HEADERS, signal })
  if (!extractRes.ok) {
    throw new Error(`Article fetch returned ${extractRes.status}`)
  }

  const extractData = (await extractRes.json()) as any
  const pages = extractData?.query?.pages || {}
  const firstPage = Object.values(pages)[0] as any
  const rawExtract: string = firstPage?.extract || ''
  const paragraphs = splitWikiExtractToParagraphs(rawExtract)

  if (paragraphs.length === 0) {
    throw new Error(`"${pageTitle}" returned too little readable text. Try another topic.`)
  }

  const combinedText = paragraphs.join('\n\n')
  const matchedWords = extractMatchedDeckWords(combinedText)

  return {
    id: `wiki_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: firstPage?.title || pageTitle,
    theme: cleanTopic ? `Topic: ${cleanTopic}` : 'Live Discovery',
    level: 'Authentic',
    paragraphs,
    targetWords: matchedWords,
    isCustom: false,
    sourceType: 'wikipedia',
    sourceUrl: canonicalUrl || `https://${host}/wiki/${encodeURIComponent(pageTitle.replace(/ /g, '_'))}`
  }
}

async function tryDevToFallback(cleanTopic: string, signal: AbortSignal): Promise<ContextStory> {
  const tag = cleanTopic ? cleanTopic.toLowerCase().replace(/[^a-z0-9]/g, '') : ''
  const listUrl = tag
    ? `https://dev.to/api/articles?tag=${encodeURIComponent(tag)}&per_page=3`
    : 'https://dev.to/api/articles?top=7&per_page=6'
  const listRes = await fetch(listUrl, { headers: { Accept: 'application/json' }, signal })
  if (!listRes.ok) {
    throw new Error(`Dev.to returned ${listRes.status}`)
  }
  const items = (await listRes.json()) as Array<{ id: number; title: string; url: string }>
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('No fallback articles available')
  }
  const picked = cleanTopic ? items[0] : items[Math.floor(Math.random() * items.length)]
  const detailRes = await fetch(`https://dev.to/api/articles/${picked.id}`, {
    headers: { Accept: 'application/json' },
    signal
  })
  if (!detailRes.ok) {
    throw new Error(`Dev.to article returned ${detailRes.status}`)
  }
  const detail = (await detailRes.json()) as { title?: string; body_markdown?: string; url?: string }
  const cleaned = String(detail?.body_markdown || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^[#>*\-\s]+/gm, '')

  const paragraphs = splitWikiExtractToParagraphs(cleaned)
  if (paragraphs.length === 0) {
    throw new Error('Fallback article was empty')
  }

  return {
    id: `web_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: detail.title || picked.title,
    theme: cleanTopic ? `Topic: ${cleanTopic}` : 'Live Essay',
    level: 'Authentic',
    paragraphs,
    targetWords: extractMatchedDeckWords(paragraphs.join('\n\n')),
    isCustom: false,
    sourceType: 'web',
    sourceUrl: detail.url || picked.url
  }
}

export async function fetchOnlineArticle(topic?: string): Promise<ContextStory> {
  const { language } = getActiveScope()
  const cleanTopic = topic?.trim() || ''
  const cacheKey = `${language}:${cleanTopic ? `topic:${cleanTopic.toLowerCase()}` : 'random'}`

  const existingPromise = inFlightArticleRequests.get(cacheKey)
  if (existingPromise) {
    return existingPromise
  }

  const run = (async (): Promise<ContextStory> => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 14000)

    try {
      const hosts =
        language === 'en'
          ? ['en.wikipedia.org', 'simple.wikipedia.org']
          : [`${language}.wikipedia.org`, 'en.wikipedia.org']
      let lastError: any = null

      for (const host of hosts) {
        try {
          return await tryWikipediaHost(host, cleanTopic, controller.signal)
        } catch (err: any) {
          lastError = err
        }
      }

      // Secondary public real-time reading fallback when Wikimedia throttles (429)
      try {
        return await tryDevToFallback(cleanTopic, controller.signal)
      } catch {
        // Ignore if offline
      }

      // Return clean Deck Examples instead of throwing unhandled IPC exceptions on 429/offline
      let dynamicCount = 6
      try {
        dynamicCount = Math.max(3, Math.min(20, getAllSettings().dailyNewWordsGoal || 6))
      } catch {
        dynamicCount = 6
      }
      const fallbackWords = selectTargetWords({ count: dynamicCount, source: 'learning' })
      const reason = lastError?.message ? String(lastError.message) : 'Online service rate-limited'
      return buildExamplesPassage(
        fallbackWords,
        'ALL',
        undefined,
        `Could not load live article (${reason}). Showing your library examples instead — you can also paste any https:// article URL above.`
      )
    } finally {
      clearTimeout(timeout)
      inFlightArticleRequests.delete(cacheKey)
    }
  })()

  inFlightArticleRequests.set(cacheKey, run)
  return run
}

function loadScopedWords(): Word[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  return db.prepare(`
    SELECT w.*, p.status, p.repetitions, p.ease_factor, p.interval_days, p.due_date
    FROM words w
    LEFT JOIN progress p ON p.word_id = w.id
    WHERE w.account_id = ? AND w.language = ?
    ORDER BY LENGTH(w.word) DESC
  `).all(accountId, language) as Word[]
}

export function extractMatchedDeckWords(content: string, preloadedWords?: Word[]): Word[] {
  const allWords = preloadedWords ?? loadScopedWords()
  if (allWords.length === 0 || !content) return []

  const lowerText = content.toLowerCase()
  const tokenSet = new Set(lowerText.match(/\p{L}+/gu) || [])
  const matched: Word[] = []

  for (const w of allWords) {
    const lowerWord = w.word.toLowerCase()
    if (/^\p{L}+$/u.test(lowerWord)) {
      if (tokenSet.has(lowerWord)) matched.push(w)
    } else {
      const escaped = lowerWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const re = new RegExp(`(?<!\\p{L})${escaped}(?!\\p{L})`, 'iu')
      if (re.test(lowerText)) matched.push(w)
    }
  }

  return matched
}

function rowToContextStory(
  row: {
    id: number
    title: string
    theme: string
    level: string
    content: string
  },
  preloadedWords?: Word[]
): ContextStory {
  const paragraphs = row.content
    .split(/\n\s*\n|\n/)
    .map((p) => p.trim())
    .filter(Boolean)

  return {
    id: `user_story_${row.id}`,
    dbId: row.id,
    title: row.title,
    theme: row.theme || 'Custom',
    level: row.level || 'Mixed',
    paragraphs: paragraphs.length > 0 ? paragraphs : [row.content.trim()],
    targetWords: extractMatchedDeckWords(row.content, preloadedWords),
    isCustom: true,
    sourceType: 'custom'
  }
}

export function getUserStories(): ContextStory[] {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const rows = db.prepare(`
    SELECT id, title, theme, level, content
    FROM user_stories
    WHERE account_id = ? AND language = ?
    ORDER BY id DESC
  `).all(accountId, language) as Array<{ id: number; title: string; theme: string; level: string; content: string }>

  if (rows.length === 0) return []
  const preloadedWords = loadScopedWords()
  return rows.map((row) => rowToContextStory(row, preloadedWords))
}

export function saveUserStory(
  title: string,
  theme: string,
  level: string,
  content: string
): ContextStory {
  const db = getDb()
  const { accountId, language } = getActiveScope()
  const res = db.prepare(`
    INSERT INTO user_stories (account_id, language, title, theme, level, content)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(accountId, language, title.trim(), theme.trim() || 'Custom', level || 'Mixed', content.trim())

  const row = db.prepare(`
    SELECT id, title, theme, level, content FROM user_stories WHERE id = ?
  `).get(Number(res.lastInsertRowid)) as {
    id: number
    title: string
    theme: string
    level: string
    content: string
  }

  return rowToContextStory(row)
}

export function deleteUserStory(id: number): boolean {
  const db = getDb()
  const res = db.prepare('DELETE FROM user_stories WHERE id = ?').run(id)
  return res.changes > 0
}
