import { getAllSettings } from '../database/repositories/settingsRepo'
import { resolveAiProviderConfig } from '../../shared/aiProvider'
import { getActiveScope } from '../database/repositories/accountRepo'
import { resolveLanguageOption } from '../../shared/languages'
import type { TopicClozeItem, TopicPracticeSession, TopicSentenceEvaluation } from '../../shared/types'
import { lookupWord } from './dictionaryService'
import {
  GrammarAnalysisResult,
  GrammarDrillQuestion,
  GrammarPrincipalPart,
  GrammarTable,
  GrammarTableCell
} from '../../shared/types'

const WIKI_HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'LexiLearnDesktop/1.0 (grammar-inflection-explorer)'
}

function decodeHtml(raw: string): string {
  return String(raw || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/\s+/g, ' ')
    .trim()
}

function stripCellHtml(cellHtml: string): string {
  const withoutSup = String(cellHtml || '')
    .replace(/<sup\b[^>]*>[\s\S]*?<\/sup>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<span[^>]*class="[^"]*mw-editsection[^"]*"[^>]*>[\s\S]*?<\/span>/gi, '')
  return decodeHtml(withoutSup.replace(/<[^>]+>/g, ' '))
}

function extractArticleOrGender(sectionHtml: string, langCode: string): string | undefined {
  const genderMatches = Array.from(
    sectionHtml.matchAll(/<span[^>]*class="[^"]*\bgender\b[^"]*"[^>]*>([\s\S]*?)<\/span>/gi)
  )
    .map((m) => stripCellHtml(m[1]).toLowerCase())
    .filter(Boolean)

  const rawGender = genderMatches[0] || ''
  if (!rawGender) return undefined

  if (langCode === 'de') {
    if (/\bn\b/.test(rawGender)) return 'das (Neuter)'
    if (/\bm\b/.test(rawGender)) return 'der (Masculine)'
    if (/\bf\b/.test(rawGender)) return 'die (Feminine)'
    if (/\bp\b/.test(rawGender)) return 'die (Plural)'
  } else if (langCode === 'es') {
    if (/\bm\b/.test(rawGender)) return 'el (Masculine)'
    if (/\bf\b/.test(rawGender)) return 'la (Feminine)'
  } else if (langCode === 'fr') {
    if (/\bm\b/.test(rawGender)) return 'le (Masculine)'
    if (/\bf\b/.test(rawGender)) return 'la (Feminine)'
  } else if (langCode === 'it') {
    if (/\bm\b/.test(rawGender)) return 'il (Masculine)'
    if (/\bf\b/.test(rawGender)) return 'la (Feminine)'
  } else if (langCode === 'pt') {
    if (/\bm\b/.test(rawGender)) return 'o (Masculine)'
    if (/\bf\b/.test(rawGender)) return 'a (Feminine)'
  }

  return rawGender
}

function extractHeadwordAndParts(sectionHtml: string): {
  headwordSummary: string
  principalParts: GrammarPrincipalPart[]
  inlineDefinition: string
} {
  const headLineMatch =
    /<span[^>]*class="[^"]*headword-line[^"]*"[^>]*>([\s\S]*?)<\/span>\s*<\/p>/i.exec(sectionHtml) ||
    /<p[^>]*>((?:(?!<\/p>)[\s\S])*?<strong[^>]*headword(?:(?!<\/p>)[\s\S])*?)<\/p>/i.exec(sectionHtml)
  const rawSummary = headLineMatch
    ? stripCellHtml(headLineMatch[1]).replace(/\[edit\]/gi, '').trim()
    : ''
  const parts: GrammarPrincipalPart[] = []

  const defMatch = /<ol[^>]*>[\s\S]*?<li[^>]*>([\s\S]*?)(?:<\/li>|<ul|<ol)/i.exec(sectionHtml)
  const inlineDefinition = defMatch
    ? stripCellHtml(defMatch[1]).replace(/\s+/g, ' ').trim()
    : ''

  const parenMatch = /\(([^()]{4,600})\)/.exec(rawSummary)
  if (parenMatch) {
    const inner = parenMatch[1]
    const segments = inner.split(',').map((s) => s.trim()).filter(Boolean)
    const knownPrefixes = [
      'third-person singular simple present',
      'third-person singular present',
      'first-person singular present',
      'first-person singular preterite',
      'simple past and past participle',
      'present participle',
      'past participle',
      'past subjunctive',
      'past tense',
      'simple past',
      'plural',
      'genitive',
      'comparative',
      'superlative',
      'auxiliary',
      'feminine',
      'masculine'
    ]
    const seen = new Set<string>()
    for (const seg of segments) {
      if (seg.includes('rare)') || seg.includes('diminutive') || parts.length >= 6) continue
      const lower = seg.toLowerCase()
      const prefix = knownPrefixes.find((p) => lower.startsWith(`${p} `))
      if (prefix) {
        const val = seg.slice(prefix.length).trim()
        if (val && !seen.has(prefix)) {
          seen.add(prefix)
          parts.push({
            label: prefix.replace(/\b\w/g, (c) => c.toUpperCase()),
            value: val
          })
        }
      }
    }
  }

  return {
    headwordSummary: rawSummary.slice(0, 260),
    principalParts: parts,
    inlineDefinition
  }
}

function buildFallbackInflectionTable(
  word: string,
  pos: string,
  principalParts: GrammarPrincipalPart[]
): GrammarTable[] {
  const rows: GrammarTableCell[][] = [
    [
      { text: 'Grammatical Form', isHeader: true },
      { text: 'Inflection', isHeader: true }
    ]
  ]

  const lowerPos = (pos || '').toLowerCase()
  const pluralPart = principalParts.find((p) => p.label.toLowerCase() === 'plural')

  if (lowerPos.includes('noun') || pluralPart) {
    const pluralVal = pluralPart?.value || (word.endsWith('s') ? `${word}es` : `${word}s`)
    rows.push([{ text: 'Singular', isHeader: true }, { text: word, isHeader: false }])
    rows.push([{ text: 'Plural', isHeader: true }, { text: pluralVal, isHeader: false }])
    rows.push([{ text: 'Possessive Singular', isHeader: true }, { text: `${word}'s`, isHeader: false }])
    rows.push([
      { text: 'Possessive Plural', isHeader: true },
      { text: pluralVal.endsWith('s') ? `${pluralVal}'` : `${pluralVal}'s`, isHeader: false }
    ])
  } else if (principalParts.length > 0) {
    rows.push([{ text: 'Base Form', isHeader: true }, { text: word, isHeader: false }])
    for (const p of principalParts) {
      rows.push([{ text: p.label, isHeader: true }, { text: p.value, isHeader: false }])
    }
  } else if (lowerPos.includes('adj')) {
    rows.push([{ text: 'Positive', isHeader: true }, { text: word, isHeader: false }])
    rows.push([{ text: 'Comparative', isHeader: true }, { text: `more ${word}`, isHeader: false }])
    rows.push([{ text: 'Superlative', isHeader: true }, { text: `most ${word}`, isHeader: false }])
  }

  if (rows.length <= 1) return []
  return [
    {
      title: `${lowerPos ? lowerPos.charAt(0).toUpperCase() + lowerPos.slice(1) : 'Word'} Inflection Forms`,
      rows
    }
  ]
}

function extractInflectionTables(sectionHtml: string): GrammarTable[] {
  const tables: GrammarTable[] = []
  const tableRegex = /<table[^>]*class="[^"]*inflection-table[^"]*"[^>]*>([\s\S]*?)<\/table>/gi
  let match: RegExpExecArray | null

  while ((match = tableRegex.exec(sectionHtml)) !== null && tables.length < 4) {
    const tableBody = match[1]
    const preceding = sectionHtml.slice(Math.max(0, match.index - 500), match.index)
    const headingMatch = /<h[3-5][^>]*>([\s\S]*?)<\/h[3-5]>(?![\s\S]*<h[3-5])/i.exec(preceding)
    const captionMatch = /<caption[^>]*>([\s\S]*?)<\/caption>/i.exec(tableBody)
    const titleRaw = stripCellHtml(captionMatch?.[1] || headingMatch?.[1] || '')
      .replace(/\[edit\]/gi, '')
      .trim()

    const rows: GrammarTableCell[][] = []
    const trRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi
    let trMatch: RegExpExecArray | null

    while ((trMatch = trRegex.exec(tableBody)) !== null && rows.length < 32) {
      const trHtml = trMatch[1]
      const cells: GrammarTableCell[] = []
      const cellRegex = /<(th|td)([^>]*)>([\s\S]*?)<\/\1>/gi
      let cellMatch: RegExpExecArray | null

      while ((cellMatch = cellRegex.exec(trHtml)) !== null) {
        const tag = cellMatch[1].toLowerCase()
        const text = stripCellHtml(cellMatch[3])
        if (/^(hide\s*▲|show\s*▼|more\s*▼)$/i.test(text)) continue
        cells.push({
          text,
          isHeader: tag === 'th'
        })
      }

      if (cells.some((c) => c.text.length > 0)) {
        // Trim repetitive empty spacer columns at row start only when all rows don't need them
        rows.push(cells)
      }
    }

    if (rows.length >= 2) {
      tables.push({
        title: titleRaw || `Inflection Table ${tables.length + 1}`,
        rows
      })
    }
  }

  return tables
}

function buildDynamicDrills(
  word: string,
  langCode: string,
  articleOrGender: string | undefined,
  principalParts: GrammarPrincipalPart[],
  tables: GrammarTable[]
): GrammarDrillQuestion[] {
  const drills: GrammarDrillQuestion[] = []
  const usedPrompts = new Set<string>()

  // 1. Definite article / gender drill when detected dynamically from Wiktionary
  if (articleOrGender && langCode === 'de') {
    const options = ['der (Masculine)', 'die (Feminine)', 'das (Neuter)']
    if (options.includes(articleOrGender)) {
      drills.push({
        id: `drill_gender_${word}`,
        prompt: `Which grammatical gender & definite article belongs to "${word}"?`,
        correctAnswer: articleOrGender,
        options,
        explanation: `Wiktionary lists "${word}" with ${articleOrGender}.`
      })
    }
  } else if (articleOrGender && ['es', 'fr', 'it', 'pt'].includes(langCode)) {
    const isMasc = articleOrGender.toLowerCase().includes('masculine')
    const pair =
      langCode === 'es'
        ? ['el (Masculine)', 'la (Feminine)']
        : langCode === 'fr'
          ? ['le (Masculine)', 'la (Feminine)']
          : langCode === 'it'
            ? ['il (Masculine)', 'la (Feminine)']
            : ['o (Masculine)', 'a (Feminine)']
    drills.push({
      id: `drill_gender_${word}`,
      prompt: `Select the grammatical gender for "${word}"`,
      correctAnswer: isMasc ? pair[0] : pair[1],
      options: pair,
      explanation: `Listed as ${articleOrGender}.`
    })
  }

  // Collect all unique inflected cell strings across tables + principalParts for realistic distractors
  const formPool = new Set<string>()
  for (const p of principalParts) {
    if (p.value && p.value.length <= 45) formPool.add(p.value)
  }
  for (const t of tables) {
    for (const row of t.rows) {
      for (const cell of row) {
        if (!cell.isHeader && cell.text && cell.text.length >= 2 && cell.text.length <= 45 && cell.text !== '—') {
          formPool.add(cell.text)
        }
      }
    }
  }
  const allForms = Array.from(formPool)

  const pickDistractors = (correct: string, count = 3): string[] => {
    const fromPool = allForms.filter((f) => f.toLowerCase() !== correct.toLowerCase())
    const synthetic = [
      word,
      `${word}s`,
      `${word}es`,
      `${word}ing`,
      `${word}ed`,
      `more ${word}`,
      `most ${word}`,
      `${word}'s`
    ].filter(
      (f) =>
        f.toLowerCase() !== correct.toLowerCase() &&
        !fromPool.some((x) => x.toLowerCase() === f.toLowerCase())
    )
    return [...fromPool, ...synthetic].sort(() => Math.random() - 0.5).slice(0, count)
  }

  // 2. Principal parts drills (past tense, participle, genitive, plural, etc.)
  for (const part of principalParts) {
    if (drills.length >= 5) break
    const prompt = `Identify the ${part.label} form for "${word}"`
    if (usedPrompts.has(prompt)) continue
    const distractors = pickDistractors(part.value, 3)
    if (distractors.length < 2) continue
    usedPrompts.add(prompt)
    drills.push({
      id: `drill_part_${drills.length}`,
      prompt,
      correctAnswer: part.value,
      options: [part.value, ...distractors].sort(() => Math.random() - 0.5),
      explanation: `${part.label}: ${part.value}`
    })
  }

  // 3. Inflection table cell drills (case / tense / person)
  for (const table of tables) {
    if (drills.length >= 5) break
    for (const row of table.rows) {
      if (drills.length >= 5) break
      const headerCell = row.find((c) => c.isHeader && c.text.length >= 2)
      const dataCells = row.filter((c) => !c.isHeader && c.text.length >= 2 && c.text !== '—' && c.text.length <= 40)
      if (!headerCell || dataCells.length === 0) continue

      const rowLabel = headerCell.text
      if (/^(infinitive|singular|plural|person|indicative|subjunctive)$/i.test(rowLabel)) continue

      const targetVal = dataCells[0].text
      const prompt = `Which form corresponds to "${rowLabel}" (${table.title}) for "${word}"?`
      if (usedPrompts.has(prompt)) continue
      const distractors = pickDistractors(targetVal, 3)
      if (distractors.length < 2) continue

      usedPrompts.add(prompt)
      drills.push({
        id: `drill_cell_${drills.length}`,
        prompt,
        correctAnswer: targetVal,
        options: [targetVal, ...distractors].sort(() => Math.random() - 0.5),
        explanation: `In "${table.title}", ${rowLabel} is "${targetVal}".`
      })
    }
  }

  return drills.slice(0, 5)
}

async function fetchOptionalAiGrammarExplanation(
  word: string,
  langName: string,
  nativeLanguage: string,
  headwordSummary: string
): Promise<string | undefined> {
  try {
    const settings = getAllSettings()
    const cfg = resolveAiProviderConfig(settings.aiApiKey, settings.aiBaseUrl, settings.aiModel)
    const apiKey = cfg.apiKey
    const baseUrl = cfg.baseUrl
    const model = cfg.model
    if (!apiKey && !(settings.aiBaseUrl || '').trim()) return undefined

    const prompt = `In 3 concise bullet points (explained in ${nativeLanguage || 'English'}), summarize the practical grammar rules for the ${langName} word "${word}" (${headwordSummary || 'standard form'}): article/gender or conjugation class, any common case/preposition trigger, and one natural example sentence.`
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 12000)

    try {
      if (cfg.isGeminiNative) {
        const res = await fetch(`${baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.4 }
          })
        })
        if (!res.ok) return undefined
        const json = (await res.json()) as any
        return String(json?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim() || undefined
      }

      const apiBase = baseUrl || 'https://api.openai.com/v1'
      const endpoint = apiBase.endsWith('/chat/completions') ? apiBase : `${apiBase}/chat/completions`
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`
      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0.4,
          messages: [{ role: 'user', content: prompt }]
        })
      })
      if (!res.ok) return undefined
      const json = (await res.json()) as any
      return String(json?.choices?.[0]?.message?.content || '').trim() || undefined
    } finally {
      clearTimeout(timer)
    }
  } catch {
    return undefined
  }
}

const GRAMMAR_CACHE_TTL_MS = 15 * 60 * 1000
const GRAMMAR_CACHE_MAX = 150
const grammarCache = new Map<string, { value: GrammarAnalysisResult; expiresAt: number }>()
const inFlightGrammar = new Map<string, Promise<GrammarAnalysisResult>>()

export async function analyzeWordGrammar(
  rawWord: string,
  options?: { language?: string; includeAi?: boolean }
): Promise<GrammarAnalysisResult> {
  const cleanInput = (rawWord || '').trim()
  if (!cleanInput) {
    throw new Error('Please enter a word to analyze its grammar and inflections.')
  }

  const scope = getActiveScope()
  const langMeta = resolveLanguageOption(options?.language || scope.language)
  const cacheKey = `${langMeta.code}:${Boolean(options?.includeAi)}:${cleanInput.toLowerCase()}`

  const cached = grammarCache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value
  }
  if (cached) {
    grammarCache.delete(cacheKey)
  }

  const existing = inFlightGrammar.get(cacheKey)
  if (existing) {
    return existing
  }

  const promise = analyzeWordGrammarUncached(cleanInput, langMeta, options)
    .then((result) => {
      if (grammarCache.size >= GRAMMAR_CACHE_MAX) {
        const oldestKey = grammarCache.keys().next().value
        if (oldestKey !== undefined) grammarCache.delete(oldestKey)
      }
      grammarCache.set(cacheKey, { value: result, expiresAt: Date.now() + GRAMMAR_CACHE_TTL_MS })
      return result
    })
    .finally(() => {
      inFlightGrammar.delete(cacheKey)
    })

  inFlightGrammar.set(cacheKey, promise)
  return promise
}

async function analyzeWordGrammarUncached(
  cleanInput: string,
  langMeta: ReturnType<typeof resolveLanguageOption>,
  options?: { language?: string; includeAi?: boolean }
): Promise<GrammarAnalysisResult> {
  const settings = getAllSettings()

  const variants = Array.from(
    new Set([
      cleanInput,
      cleanInput.toLowerCase(),
      cleanInput.charAt(0).toUpperCase() + cleanInput.slice(1).toLowerCase()
    ])
  )

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 14000)

  try {
    const dictPromise = lookupWord(cleanInput, langMeta.code).catch(() => null)

    let matchedPage = cleanInput
    let sectionHtml = ''

    for (const variant of variants) {
      const secUrl = `https://en.wiktionary.org/w/api.php?action=parse&page=${encodeURIComponent(variant)}&prop=sections&format=json`
      const secRes = await fetch(secUrl, { headers: WIKI_HEADERS, signal: controller.signal }).catch(() => null)
      if (!secRes || !secRes.ok) continue

      const secJson = (await secRes.json()) as any
      const sections: Array<{ level: string; line: string; index: string }> = secJson?.parse?.sections || []
      const langSec = sections.find(
        (s) => s.level === '2' && s.line.replace(/<[^>]+>/g, '').trim().toLowerCase() === langMeta.name.toLowerCase()
      )
      if (!langSec) continue

      const htmlUrl = `https://en.wiktionary.org/w/api.php?action=parse&page=${encodeURIComponent(variant)}&prop=text&section=${encodeURIComponent(langSec.index)}&format=json`
      const htmlRes = await fetch(htmlUrl, { headers: WIKI_HEADERS, signal: controller.signal }).catch(() => null)
      if (!htmlRes || !htmlRes.ok) continue

      const htmlJson = (await htmlRes.json()) as any
      const rawHtml = String(htmlJson?.parse?.text?.['*'] || '')
      if (rawHtml) {
        matchedPage = htmlJson?.parse?.title || variant
        sectionHtml = rawHtml
        break
      }
    }

    const dictResult = await dictPromise
    const articleOrGender = sectionHtml ? extractArticleOrGender(sectionHtml, langMeta.code) : undefined
    const { headwordSummary, principalParts, inlineDefinition } = sectionHtml
      ? extractHeadwordAndParts(sectionHtml)
      : { headwordSummary: '', principalParts: [], inlineDefinition: '' }
    const resolvedPos = dictResult?.part_of_speech || (principalParts.some((p) => p.label === 'Plural') ? 'noun' : 'word')
    const rawTables = sectionHtml ? extractInflectionTables(sectionHtml) : []
    const tables = rawTables.length > 0 ? rawTables : buildFallbackInflectionTable(matchedPage, resolvedPos, principalParts)

    const drills = buildDynamicDrills(matchedPage, langMeta.code, articleOrGender, principalParts, tables)

    const aiExplanation = options?.includeAi
      ? await fetchOptionalAiGrammarExplanation(matchedPage, langMeta.name, settings.nativeLanguage || 'English', headwordSummary)
      : undefined

    return {
      word: dictResult?.word || matchedPage,
      language: langMeta.code,
      languageName: langMeta.name,
      partOfSpeech: resolvedPos,
      articleOrGender,
      headwordSummary,
      meaning: dictResult?.meaning || inlineDefinition || 'No definition found on Wiktionary for this form.',
      translation: dictResult?.translation,
      principalParts,
      tables,
      drills,
      aiExplanation,
      sourceUrl: sectionHtml
        ? `https://en.wiktionary.org/wiki/${encodeURIComponent(matchedPage.replace(/ /g, '_'))}#${encodeURIComponent(langMeta.name)}`
        : undefined
    }
  } finally {
    clearTimeout(timeout)
  }
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
  }
  return trimmed
}

function buildOfflineTopicPractice(
  topic: string,
  mode: 'write' | 'cloze',
  languageName: string
): TopicPracticeSession {
  const t = topic.toLowerCase()

  if (/pronoun|subject|object/.test(t)) {
    return {
      topic,
      mode,
      quickTip:
        'Use subject pronouns (I, he, she, we, they) for the doer of the action, and object pronouns (me, him, her, us, them) after verbs or prepositions.',
      writePrompt:
        'Write a sentence that includes at least one subject pronoun and one object pronoun (e.g., describing someone helping or giving something to someone else).',
      writeExample: 'She invited us to the gallery, and we thanked her warmly.',
      clozeItems: [
        {
          sentence: '____ handed the notebook to him after class.',
          answer: 'She',
          options: ['She', 'Her', 'Hers', 'Herself'],
          hint: 'Subject position before the verb "handed".',
          explanation: '"She" is a subject pronoun because it performs the action of handing.'
        },
        {
          sentence: 'The coach praised ____ for their teamwork.',
          answer: 'them',
          options: ['they', 'them', 'their', 'theirs'],
          hint: 'Object position receiving the verb "praised".',
          explanation: '"Them" is the object pronoun receiving the action of the verb.'
        },
        {
          sentence: 'Between you and ____, this design looks much cleaner.',
          answer: 'me',
          options: ['I', 'me', 'my', 'mine'],
          hint: 'Prepositions like "between" take object pronouns.',
          explanation: 'After a preposition ("between"), always use the object pronoun "me", not "I".'
        },
        {
          sentence: '____ decided to meet us near the library.',
          answer: 'They',
          options: ['They', 'Them', 'Their', 'Themselves'],
          hint: 'Subject performing the action "decided".',
          explanation: '"They" is the subject pronoun doing the action.'
        }
      ],
      aiGenerated: false
    }
  }

  if (/tense|past|present|future|perfect|continuous/.test(t)) {
    return {
      topic,
      mode,
      quickTip:
        'Match the verb form to the time marker: simple past for finished events, present perfect for past actions connected to now, and continuous for ongoing actions.',
      writePrompt: `Write a clear ${languageName} sentence demonstrating "${topic}" with a time expression (such as yesterday, already, right now, or tomorrow).`,
      writeExample: 'I have already finished my notes, so I am reviewing them now.',
      clozeItems: [
        {
          sentence: 'She ____ in this city since 2022.',
          answer: 'has lived',
          options: ['lives', 'lived', 'has lived', 'is living'],
          hint: '"Since 2022" connects the past to the present.',
          explanation: 'Present perfect ("has lived") is used for states starting in the past and continuing now.'
        },
        {
          sentence: 'They ____ the museum yesterday afternoon.',
          answer: 'visited',
          options: ['visit', 'visited', 'have visited', 'will visit'],
          hint: '"Yesterday afternoon" is a finished past time.',
          explanation: 'Simple past ("visited") is required with finished time markers like "yesterday".'
        },
        {
          sentence: 'Right now, we ____ for the train.',
          answer: 'are waiting',
          options: ['wait', 'waited', 'are waiting', 'have waited'],
          hint: '"Right now" signals an action in progress.',
          explanation: 'Present continuous ("are waiting") describes an action happening at this moment.'
        },
        {
          sentence: 'By next week, he ____ the entire book.',
          answer: 'will have read',
          options: ['reads', 'read', 'is reading', 'will have read'],
          hint: '"By next week" points to completion before a future time.',
          explanation: 'Future perfect ("will have read") shows an action completed before a future deadline.'
        }
      ],
      aiGenerated: false
    }
  }

  if (/preposition/.test(t)) {
    return {
      topic,
      mode,
      quickTip:
        'Use "at" for exact times/points, "on" for days/surfaces, and "in" for months, years, and enclosed spaces.',
      writePrompt: `Write a sentence about your daily routine or a place you visited using at least two prepositions accurately.`,
      writeExample: 'We met at 9 a.m. in the cafe on Fifth Street.',
      clozeItems: [
        {
          sentence: 'The workshop starts ____ 10:30 a.m. sharp.',
          answer: 'at',
          options: ['at', 'on', 'in', 'by'],
          hint: 'Exact clock time.',
          explanation: 'Use "at" for specific clock times.'
        },
        {
          sentence: 'Her birthday is ____ July.',
          answer: 'in',
          options: ['at', 'on', 'in', 'to'],
          hint: 'Months use this preposition.',
          explanation: 'Use "in" for months, seasons, and years.'
        },
        {
          sentence: 'Please leave the keys ____ the kitchen table.',
          answer: 'on',
          options: ['in', 'on', 'at', 'into'],
          hint: 'Resting on a flat surface.',
          explanation: 'Use "on" when something rests on a surface.'
        },
        {
          sentence: 'We have a team call ____ Monday morning.',
          answer: 'on',
          options: ['at', 'in', 'on', 'for'],
          hint: 'Specific day of the week.',
          explanation: 'Use "on" for days and dates.'
        }
      ],
      aiGenerated: false
    }
  }

  if (/article|a\/an|definite|indefinite/.test(t)) {
    return {
      topic,
      mode,
      quickTip:
        'Use "a" before consonant sounds, "an" before vowel sounds, and "the" when both speaker and listener know the specific noun.',
      writePrompt: 'Write a sentence introducing a new item with "a/an" and then referring to it with "the".',
      writeExample: 'I bought an umbrella yesterday, and the umbrella already saved me from rain.',
      clozeItems: [
        {
          sentence: 'She is reading ____ interesting article about space.',
          answer: 'an',
          options: ['a', 'an', 'the', 'no article'],
          hint: '"Interesting" starts with a vowel sound.',
          explanation: 'Use "an" before words beginning with a vowel sound.'
        },
        {
          sentence: 'He waited for ____ hour before the bus arrived.',
          answer: 'an',
          options: ['a', 'an', 'the', 'no article'],
          hint: 'The "h" in "hour" is silent.',
          explanation: '"Hour" starts with a vowel sound (/aʊər/), so it takes "an".'
        },
        {
          sentence: 'Please close ____ door when you leave.',
          answer: 'the',
          options: ['a', 'an', 'the', 'no article'],
          hint: 'Both people know which specific door is meant.',
          explanation: 'Use "the" for a specific, identifiable noun.'
        },
        {
          sentence: 'She wants to adopt ____ dog from the shelter.',
          answer: 'a',
          options: ['a', 'an', 'the', 'no article'],
          hint: 'Non-specific singular countable noun starting with /d/.',
          explanation: 'Use "a" for a non-specific singular noun starting with a consonant sound.'
        }
      ],
      aiGenerated: false
    }
  }

  if (/conditional|if clause/.test(t)) {
    return {
      topic,
      mode,
      quickTip:
        'Zero/First conditional uses present simple in the "if" clause; Second conditional uses past simple + "would" for hypothetical situations.',
      writePrompt: 'Write a conditional "if" sentence describing what happens or what you would do in a specific situation.',
      writeExample: 'If I had more free time, I would learn to play the cello.',
      clozeItems: [
        {
          sentence: 'If it rains tomorrow, we ____ the picnic indoors.',
          answer: 'will move',
          options: ['move', 'will move', 'would move', 'moved'],
          hint: 'Real future possibility (First Conditional).',
          explanation: 'First conditional pairs "if + present simple" with "will + base verb".'
        },
        {
          sentence: 'If I ____ you, I would double-check the numbers.',
          answer: 'were',
          options: ['am', 'was', 'were', 'would be'],
          hint: 'Hypothetical advice (Second Conditional).',
          explanation: 'In formal second conditional, "were" is used for all subjects.'
        },
        {
          sentence: 'If you heat ice, it ____.',
          answer: 'melts',
          options: ['melts', 'will melt', 'would melt', 'melted'],
          hint: 'General scientific truth (Zero Conditional).',
          explanation: 'Zero conditional uses present simple in both clauses for general facts.'
        },
        {
          sentence: 'She would have arrived earlier if she ____ the earlier train.',
          answer: 'had caught',
          options: ['caught', 'catches', 'had caught', 'would catch'],
          hint: 'Unreal past (Third Conditional).',
          explanation: 'Third conditional uses "if + past perfect" with "would have + past participle".'
        }
      ],
      aiGenerated: false
    }
  }

  if (/modal/.test(t)) {
    return {
      topic,
      mode,
      quickTip:
        'Modal verbs (can, could, must, should, might) are followed directly by the base verb without "to" and do not take "-s" in third person.',
      writePrompt: 'Write a sentence giving polite advice or expressing obligation using a modal verb.',
      writeExample: 'You should back up your notes before updating the app.',
      clozeItems: [
        {
          sentence: 'You ____ wear a seatbelt while driving; it is the law.',
          answer: 'must',
          options: ['must', 'might', 'could', 'would'],
          hint: 'Strong legal obligation.',
          explanation: '"Must" expresses strong obligation or necessity.'
        },
        {
          sentence: '____ you pass me the salt, please?',
          answer: 'Could',
          options: ['Must', 'Should', 'Could', 'Might'],
          hint: 'Polite request.',
          explanation: '"Could" is commonly used to make polite requests.'
        },
        {
          sentence: 'He ____ speak three languages fluently.',
          answer: 'can',
          options: ['can', 'must', 'should', 'would'],
          hint: 'Present ability.',
          explanation: '"Can" expresses ability.'
        },
        {
          sentence: 'Take an umbrella—it ____ rain later.',
          answer: 'might',
          options: ['must', 'might', 'shall', 'ought'],
          hint: 'Uncertain possibility.',
          explanation: '"Might" expresses possibility.'
        }
      ],
      aiGenerated: false
    }
  }

  return {
    topic,
    mode,
    quickTip: `Focus on clear sentence structure, accurate word order, and natural usage of "${topic}" in ${languageName}.`,
    writePrompt: `Write an original ${languageName} sentence that clearly demonstrates "${topic}".`,
    writeExample: `Practice using "${topic}" in a natural, complete sentence with clear context.`,
    clozeItems: [
      {
        sentence: 'Although she was tired, she ____ her presentation carefully.',
        answer: 'reviewed',
        options: ['review', 'reviewed', 'reviewing', 'reviews'],
        hint: 'Matches the past tense in the first clause ("was").',
        explanation: 'Past tense "reviewed" keeps the verb tense consistent with "was tired".'
      },
      {
        sentence: 'Neither the manager nor the assistants ____ available right now.',
        answer: 'are',
        options: ['is', 'are', 'was', 'be'],
        hint: 'With "neither...nor", the verb agrees with the closer noun ("assistants").',
        explanation: 'The closer subject "assistants" is plural, so "are" is correct.'
      },
      {
        sentence: 'He spoke ____ so everyone in the back row could hear.',
        answer: 'clearly',
        options: ['clear', 'clearly', 'clearness', 'clearing'],
        hint: 'Modifies the verb "spoke".',
        explanation: 'An adverb ("clearly") is needed to modify the verb "spoke".'
      },
      {
        sentence: 'The book ____ you lent me yesterday was fascinating.',
        answer: 'that',
        options: ['who', 'that', 'whom', 'where'],
        hint: 'Relative pronoun referring to a thing ("book").',
        explanation: '"That" (or "which") introduces a relative clause for things.'
      }
    ],
    aiGenerated: false
  }
}

function evaluateTopicSentenceOffline(topic: string, userSentence: string): TopicSentenceEvaluation {
  const raw = userSentence.trim()
  if (!raw) {
    return {
      isCorrect: false,
      score: 0,
      feedback: 'Please write a sentence before submitting.',
      correctedSentence: '',
      topicNotes: `Enter a sentence practicing "${topic}".`,
      aiGenerated: false
    }
  }

  const issues: string[] = []
  let fixed = raw

  if (/^[a-z]/.test(fixed)) {
    issues.push('Start the sentence with a capital letter.')
    fixed = fixed.charAt(0).toUpperCase() + fixed.slice(1)
  }
  if (!/[.!?]$/.test(fixed)) {
    issues.push('End the sentence with punctuation (., !, or ?).')
    fixed = `${fixed}.`
  }

  const t = topic.toLowerCase()
  const lower = raw.toLowerCase()

  // Common pronoun checks
  if (/pronoun|subject|object/.test(t)) {
    if (/\b(me and \w+|him and me|her and me)\b/i.test(lower) && /\b(went|are|were|like|love|have|did)\b/i.test(lower)) {
      issues.push('Use subject pronouns (e.g., "he and I") in subject position instead of "me" or "him".')
    }
    if (/\bbetween you and i\b/i.test(lower)) {
      issues.push('After the preposition "between", use the object pronoun "me" ("between you and me").')
      fixed = fixed.replace(/\bbetween you and i\b/gi, 'between you and me')
    }
    if (/\b(she|he|they|we) (gave|told|saw|helped|called) i\b/i.test(lower)) {
      issues.push('Use the object pronoun "me" after a verb instead of "I".')
      fixed = fixed.replace(/\b(gave|told|saw|helped|called) i\b/gi, '$1 me')
    }
    const hasPronoun = /\b(i|you|he|she|it|we|they|me|him|her|us|them)\b/i.test(lower)
    if (!hasPronoun) {
      issues.push(`Your sentence does not appear to use a subject or object pronoun for "${topic}".`)
    }
  }

  // Common general grammar checks
  if (/\ba [aeiou]/i.test(lower) && !/\ba (university|user|uniform|unit|european|one)\b/i.test(lower)) {
    issues.push('Consider using "an" before a word starting with a vowel sound.')
  }
  if (/\bdidn't\s+(went|came|saw|ate|took|made)\b/i.test(lower)) {
    issues.push('After "didn\'t", use the base form of the verb (e.g., "didn\'t go").')
  }
  if (/\bmore\s+better\b/i.test(lower)) {
    issues.push('Avoid double comparatives like "more better"; use "better".')
    fixed = fixed.replace(/\bmore\s+better\b/gi, 'better')
  }

  const wordCount = raw.split(/\s+/).filter(Boolean).length
  if (wordCount < 3) {
    issues.push('Try writing a fuller sentence (at least 3-4 words) to practice the grammar pattern clearly.')
  }

  const score = Math.max(35, 100 - issues.length * 18)
  const isCorrect = issues.length === 0

  return {
    isCorrect,
    score,
    feedback: isCorrect
      ? 'Great job! Your sentence is grammatically sound and demonstrates the topic clearly. (Checked with offline rules — configure an AI key in Settings for deeper semantic feedback.)'
      : issues.join(' '),
    correctedSentence: fixed,
    topicNotes: `Topic: ${topic}. Tip: Double-check word order, agreement, and punctuation.`,
    aiGenerated: false
  }
}

export async function generateTopicPractice(options: {
  topic: string
  mode: 'write' | 'cloze'
  language?: string
}): Promise<TopicPracticeSession> {
  const topic = (options.topic || '').trim() || 'Subject and Object Pronouns'
  const mode: 'write' | 'cloze' = options.mode === 'cloze' ? 'cloze' : 'write'
  const lang = resolveLanguageOption(options.language)

  const settings = getAllSettings()
  const aiCfg = resolveAiProviderConfig(settings.aiApiKey, settings.aiBaseUrl, settings.aiModel)

  if (!aiCfg.apiKey) {
    return buildOfflineTopicPractice(topic, mode, lang.name)
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 14000)

  try {
    const prompt =
      mode === 'write'
        ? `Create a "${topic}" writing practice exercise in ${lang.name}.
Return ONLY valid JSON (no markdown):
{
  "quickTip": "1-2 concise sentences explaining the core rule of ${topic}",
  "writePrompt": "A clear prompt asking the learner to write 1 sentence using ${topic}",
  "writeExample": "One natural example sentence demonstrating ${topic}"
}`
        : `Create 4 fill-in-the-blank (cloze) questions for "${topic}" in ${lang.name}.
Each sentence must contain "____" for the single missing word/phrase, and 4 distinct options where one is the exact answer.
Return ONLY valid JSON (no markdown):
{
  "quickTip": "1-2 concise sentences explaining the core rule of ${topic}",
  "clozeItems": [
    {
      "sentence": "Sentence with ____ blank",
      "answer": "exact option",
      "options": ["opt1", "opt2", "opt3", "opt4"],
      "hint": "short clue",
      "explanation": "why this answer fits ${topic}"
    }
  ]
}`

    const response = await fetch(`${aiCfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${aiCfg.apiKey}`
      },
      body: JSON.stringify({
        model: aiCfg.model,
        temperature: 0.35,
        max_tokens: 750,
        messages: [
          { role: 'system', content: `You are an expert ${lang.name} grammar tutor. Respond strictly with valid JSON.` },
          { role: 'user', content: prompt }
        ]
      }),
      signal: controller.signal
    })

    if (!response.ok) {
      return buildOfflineTopicPractice(topic, mode, lang.name)
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const raw = payload.choices?.[0]?.message?.content
    if (!raw) {
      return buildOfflineTopicPractice(topic, mode, lang.name)
    }

    const parsed = JSON.parse(stripJsonFences(raw)) as {
      quickTip?: string
      writePrompt?: string
      writeExample?: string
      clozeItems?: TopicClozeItem[]
    }

    if (mode === 'write' && parsed.writePrompt) {
      return {
        topic,
        mode,
        quickTip: parsed.quickTip || `Practice applying ${topic} naturally.`,
        writePrompt: parsed.writePrompt,
        writeExample: parsed.writeExample || '',
        aiGenerated: true
      }
    }

    if (mode === 'cloze' && Array.isArray(parsed.clozeItems) && parsed.clozeItems.length > 0) {
      const validItems = parsed.clozeItems
        .filter((item) => item && item.sentence && item.answer && Array.isArray(item.options) && item.options.length >= 2)
        .slice(0, 5)
      if (validItems.length > 0) {
        return {
          topic,
          mode,
          quickTip: parsed.quickTip || `Choose the option that best fits ${topic}.`,
          clozeItems: validItems,
          aiGenerated: true
        }
      }
    }

    return buildOfflineTopicPractice(topic, mode, lang.name)
  } catch {
    return buildOfflineTopicPractice(topic, mode, lang.name)
  } finally {
    clearTimeout(timeout)
  }
}

export async function checkTopicSentence(options: {
  topic: string
  prompt?: string
  userSentence: string
  language?: string
}): Promise<TopicSentenceEvaluation> {
  const topic = (options.topic || '').trim() || 'Grammar'
  const userSentence = (options.userSentence || '').trim()
  const lang = resolveLanguageOption(options.language)

  if (!userSentence) {
    return evaluateTopicSentenceOffline(topic, userSentence)
  }

  const settings = getAllSettings()
  const aiCfg = resolveAiProviderConfig(settings.aiApiKey, settings.aiBaseUrl, settings.aiModel)

  if (!aiCfg.apiKey) {
    return evaluateTopicSentenceOffline(topic, userSentence)
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 14000)

  try {
    const prompt = `Evaluate this ${lang.name} learner sentence for the grammar topic "${topic}".
${options.prompt ? `Exercise prompt: "${options.prompt}"\n` : ''}Learner sentence: "${userSentence}"

Return ONLY valid JSON (no markdown):
{
  "isCorrect": boolean,
  "score": number (0 to 100),
  "feedback": "clear, encouraging 1-3 sentence critique explaining what is right or wrong",
  "correctedSentence": "the corrected or polished version of the learner's sentence",
  "topicNotes": "specific note on how well ${topic} was used"
}`

    const response = await fetch(`${aiCfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${aiCfg.apiKey}`
      },
      body: JSON.stringify({
        model: aiCfg.model,
        temperature: 0.2,
        max_tokens: 450,
        messages: [
          { role: 'system', content: `You are an encouraging, precise ${lang.name} grammar coach. Respond strictly with valid JSON.` },
          { role: 'user', content: prompt }
        ]
      }),
      signal: controller.signal
    })

    if (!response.ok) {
      return evaluateTopicSentenceOffline(topic, userSentence)
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const raw = payload.choices?.[0]?.message?.content
    if (!raw) {
      return evaluateTopicSentenceOffline(topic, userSentence)
    }

    const parsed = JSON.parse(stripJsonFences(raw)) as Partial<TopicSentenceEvaluation>
    if (typeof parsed.feedback !== 'string') {
      return evaluateTopicSentenceOffline(topic, userSentence)
    }

    const score = typeof parsed.score === 'number' ? Math.max(0, Math.min(100, Math.round(parsed.score))) : parsed.isCorrect ? 95 : 65

    return {
      isCorrect: Boolean(parsed.isCorrect),
      score,
      feedback: parsed.feedback,
      correctedSentence: parsed.correctedSentence || userSentence,
      topicNotes: parsed.topicNotes || `Topic: ${topic}`,
      aiGenerated: true
    }
  } catch {
    return evaluateTopicSentenceOffline(topic, userSentence)
  } finally {
    clearTimeout(timeout)
  }
}
