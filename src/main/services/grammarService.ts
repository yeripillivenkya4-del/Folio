import { getAllSettings } from '../database/repositories/settingsRepo'
import { resolveAiProviderConfig } from '../../shared/aiProvider'
import { getActiveScope } from '../database/repositories/accountRepo'
import { resolveLanguageOption } from '../../shared/languages'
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
