import { getAllSettings } from '../database/repositories/settingsRepo'
import { getActiveScope } from '../database/repositories/accountRepo'
import { resolveLanguageOption } from '../../shared/languages'
import {
  decomposeEtymologyRoots,
  estimateCefrLevel
} from './rootDecomposerService'

export interface DictionaryLookupResult {
  word: string
  phonetic: string
  part_of_speech: string
  meaning: string
  example: string
  translation?: string
  synonyms?: string
  level?: string
  roots?: string
  audioUrl?: string
  source?: string
}

const LANGUAGE_OVERRIDES: Record<string, string> = {
  mandarin: 'zh-CN',
  chinese: 'zh-CN'
}

let cachedLanguageNameToIso: Map<string, string> | null = null

function getDynamicLanguageMap(): Map<string, string> {
  if (cachedLanguageNameToIso) return cachedLanguageNameToIso
  const map = new Map<string, string>(Object.entries(LANGUAGE_OVERRIDES))
  try {
    const display = new Intl.DisplayNames(['en'], { type: 'language' })
    const a = 'a'.charCodeAt(0)
    const z = 'z'.charCodeAt(0)
    for (let c1 = a; c1 <= z; c1++) {
      for (let c2 = a; c2 <= z; c2++) {
        const code = String.fromCharCode(c1, c2)
        const name = display.of(code)
        if (name && name.toLowerCase() !== code) {
          const lowerName = name.toLowerCase()
          if (!map.has(lowerName)) {
            map.set(lowerName, code)
          }
        }
      }
    }
  } catch {
    // Fallback if Intl.DisplayNames is unavailable
  }
  cachedLanguageNameToIso = map
  return map
}

export function resolveLanguageCode(nativeLanguage?: string, allowEnglish = false): string | null {
  const clean = (nativeLanguage || '').trim().toLowerCase()
  if (!clean) return null
  if (!allowEnglish && (clean === 'english' || clean === 'en')) return null
  if (allowEnglish && (clean === 'english' || clean === 'en')) return 'en'
  if (/^[a-z]{2}(-[a-z]{2})?$/i.test(clean)) return clean
  const dynamicMap = getDynamicLanguageMap()
  if (dynamicMap.has(clean)) return dynamicMap.get(clean)!
  const opt = resolveLanguageOption(clean)
  return opt.code || null
}

function stripHtml(html: string): string {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function arpabetToIpa(arpabetStr: string): string {
  const map: Record<string, string> = {
    AA: 'ɑ',
    AE: 'æ',
    AH: 'ʌ',
    AO: 'ɔ',
    AW: 'aʊ',
    AY: 'aɪ',
    B: 'b',
    CH: 'tʃ',
    D: 'd',
    DH: 'ð',
    EH: 'ɛ',
    ER: 'ɜr',
    EY: 'eɪ',
    F: 'f',
    G: 'ɡ',
    HH: 'h',
    IH: 'ɪ',
    IY: 'i',
    JH: 'dʒ',
    K: 'k',
    L: 'l',
    M: 'm',
    N: 'n',
    NG: 'ŋ',
    OW: 'oʊ',
    OY: 'ɔɪ',
    P: 'p',
    R: 'r',
    S: 's',
    SH: 'ʃ',
    T: 't',
    TH: 'θ',
    UH: 'ʊ',
    UW: 'u',
    V: 'v',
    W: 'w',
    Y: 'j',
    Z: 'z',
    ZH: 'ʒ'
  }
  const clean = arpabetStr.replace(/^pron:\s*/i, '').trim()
  if (!clean) return ''
  const tokens = clean.split(/\s+/)
  let ipa = ''
  for (const token of tokens) {
    const stress = token.match(/[012]$/)?.[0]
    const phone = token.replace(/[012]$/, '').toUpperCase()
    if (stress === '1') ipa += 'ˈ'
    else if (stress === '2') ipa += 'ˌ'
    ipa += map[phone] || phone.toLowerCase()
  }
  return ipa ? `/${ipa}/` : ''
}

async function fetchMyMemoryTranslation(
  text: string,
  targetLangCode: string,
  sourceLangCode: string,
  signal: AbortSignal
): Promise<string> {
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(sourceLangCode)}|${encodeURIComponent(targetLangCode)}`
    const res = await fetch(url, { signal })
    if (!res.ok) return ''
    const data = (await res.json()) as any
    const translated = String(data?.responseData?.translatedText || '').trim()
    if (!translated || translated.toLowerCase() === text.toLowerCase()) return ''
    if (/MYMEMORY WARNING|QUERY LENGTH LIMIT|INVALID LANGUAGE/i.test(translated)) return ''
    return translated
  } catch {
    return ''
  }
}

async function fetchGoogleFallbackTranslation(
  text: string,
  targetLangCode: string,
  sourceLangCode: string,
  signal: AbortSignal
): Promise<string> {
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sourceLangCode)}&tl=${encodeURIComponent(targetLangCode)}&dt=t&q=${encodeURIComponent(text)}`
    const res = await fetch(url, { signal })
    if (!res.ok) return ''
    const data = (await res.json()) as any
    const segments = Array.isArray(data?.[0]) ? data[0] : []
    const combined = segments.map((s: any) => String(s?.[0] || '')).join('').trim()
    if (!combined || combined.toLowerCase() === text.toLowerCase()) return ''
    return combined
  } catch {
    return ''
  }
}

export async function translateTextPair(
  text: string,
  sourceLangCode: string,
  targetLangCode: string
): Promise<string> {
  const clean = text.trim()
  if (!clean || !sourceLangCode || !targetLangCode) return ''
  if (sourceLangCode.split('-')[0].toLowerCase() === targetLangCode.split('-')[0].toLowerCase()) {
    return ''
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 5500)

  try {
    const primary = await fetchMyMemoryTranslation(clean, targetLangCode, sourceLangCode, controller.signal)
    if (primary) return primary
    return await fetchGoogleFallbackTranslation(clean, targetLangCode, sourceLangCode, controller.signal)
  } finally {
    clearTimeout(timeout)
  }
}

export async function translateBatch(
  texts: string[],
  sourceLangCode: string,
  targetLangCode: string
): Promise<string[]> {
  if (texts.length === 0) return []
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 7000)

  try {
    const joined = texts.join('\n')
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sourceLangCode)}&tl=${encodeURIComponent(targetLangCode)}&dt=t&q=${encodeURIComponent(joined)}`
    const res = await fetch(url, { signal: controller.signal })
    if (res.ok) {
      const data = (await res.json()) as any
      const segments = Array.isArray(data?.[0]) ? data[0] : []
      const combined = segments.map((s: any) => String(s?.[0] || '')).join('')
      const lines = combined.split(/\r?\n/).map((l: string) => l.trim()).filter(Boolean)
      if (lines.length > 0) return lines
    }
  } catch {
    // Fallback to per-item translation below
  } finally {
    clearTimeout(timeout)
  }

  const results: string[] = []
  for (const t of texts.slice(0, 12)) {
    const tr = await translateTextPair(t, sourceLangCode, targetLangCode).catch(() => '')
    if (tr) results.push(tr)
  }
  return results
}

export async function translateToNativeLanguage(
  text: string,
  overrideLanguage?: string,
  overrideSourceLanguage?: string
): Promise<string> {
  const clean = (text || '').trim()
  if (!clean) return ''

  let nativeName = overrideLanguage
  let sourceCode = overrideSourceLanguage
  try {
    const settings = getAllSettings()
    if (!nativeName) nativeName = settings.nativeLanguage || 'Telugu'
    if (!sourceCode) sourceCode = settings.targetLanguage || getActiveScope().language || 'en'
  } catch {
    nativeName = nativeName || 'Telugu'
    sourceCode = sourceCode || 'en'
  }

  const normalizedSource = resolveLanguageOption(sourceCode).code
  const targetLangCode = resolveLanguageCode(nativeName, normalizedSource !== 'en')
  if (!targetLangCode) return ''

  return translateTextPair(clean, normalizedSource, targetLangCode)
}

interface FreeDictEntry {
  word?: string
  phonetic?: string
  phonetics?: Array<{ text?: string; audio?: string }>
  meanings?: Array<{
    partOfSpeech?: string
    definitions?: Array<{ definition?: string; example?: string }>
    synonyms?: string[]
  }>
}

async function fetchFreeDictEntry(cleanWord: string, signal: AbortSignal): Promise<FreeDictEntry | null> {
  try {
    const dictUrl = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleanWord)}`
    const res = await fetch(dictUrl, { signal })
    if (!res.ok) return null
    const data = await res.json()
    if (Array.isArray(data) && data.length > 0) {
      return data[0] as FreeDictEntry
    }
    return null
  } catch {
    return null
  }
}

interface DatamuseInfo {
  defs: string[]
  partOfSpeech: string
  phonetic: string
  frequency?: number
  synonyms: string[]
}

async function fetchDatamuseInfo(cleanWord: string, signal: AbortSignal): Promise<DatamuseInfo | null> {
  try {
    const [wordRes, synRes] = await Promise.all([
      fetch(`https://api.datamuse.com/words?sp=${encodeURIComponent(cleanWord)}&md=dprf`, { signal }),
      fetch(`https://api.datamuse.com/words?rel_syn=${encodeURIComponent(cleanWord)}&max=6`, { signal }).catch(() => null)
    ])

    let primary: any = null
    if (wordRes.ok) {
      const data = await wordRes.json()
      if (Array.isArray(data) && data.length > 0) {
        primary = data[0]
      }
    }

    const synonyms: string[] = []
    if (synRes && synRes.ok) {
      const synData = await synRes.json()
      if (Array.isArray(synData)) {
        for (const item of synData) {
          if (item?.word && item.word.toLowerCase() !== cleanWord) {
            synonyms.push(item.word)
          }
        }
      }
    }

    if (!primary && synonyms.length === 0) return null

    const tags: string[] = Array.isArray(primary?.tags) ? primary.tags : []
    let pos = ''
    let phonetic = ''
    let freq: number | undefined

    for (const t of tags) {
      if (t === 'n' && !pos) pos = 'noun'
      else if (t === 'v' && !pos) pos = 'verb'
      else if (t === 'adj' && !pos) pos = 'adjective'
      else if (t === 'adv' && !pos) pos = 'adverb'
      else if (t.startsWith('pron:')) {
        phonetic = arpabetToIpa(t)
      } else if (t.startsWith('f:')) {
        const val = parseFloat(t.slice(2))
        if (!isNaN(val)) freq = val
      }
    }

    const rawDefs: string[] = Array.isArray(primary?.defs) ? primary.defs : []
    const defs: string[] = []
    for (const d of rawDefs) {
      const cleanDef = d.replace(/^[a-z]+\t/, '').trim()
      if (cleanDef) defs.push(cleanDef)
    }

    return {
      defs,
      partOfSpeech: pos || 'noun',
      phonetic,
      frequency: freq,
      synonyms: synonyms.slice(0, 4)
    }
  } catch {
    return null
  }
}

async function fetchLiveExampleSentence(cleanWord: string, signal: AbortSignal): Promise<string> {
  try {
    const res = await fetch(
      `https://api.tatoeba.org/unstable/sentences?lang=eng&q=${encodeURIComponent(cleanWord)}&sort=relevance`,
      { headers: { Accept: 'application/json', 'User-Agent': 'FolioDesktop/1.0' }, signal }
    )
    if (res.ok) {
      const data = (await res.json()) as { data?: Array<{ text?: string }> }
      const texts = (data?.data || [])
        .map((r) => String(r?.text || '').trim())
        .filter((t) => t.length >= 12 && t.length <= 160)
      if (texts.length > 0) {
        return texts.find((t) => t.length >= 25 && t.length <= 130) || texts[0]
      }
    }
  } catch {
    // Fallback to v0 endpoint
  }
  try {
    const res = await fetch(
      `https://tatoeba.org/en/api_v0/search?from=eng&query=${encodeURIComponent(cleanWord)}&orphans=no&unapproved=no`,
      { headers: { Accept: 'application/json', 'User-Agent': 'FolioDesktop/1.0' }, signal }
    )
    if (!res.ok) return ''
    const data = (await res.json()) as { results?: Array<{ text?: string }> }
    const texts = (data?.results || [])
      .map((r) => String(r?.text || '').trim())
      .filter((t) => t.length >= 12 && t.length <= 160)
    if (texts.length === 0) return ''
    return texts.find((t) => t.length >= 25 && t.length <= 130) || texts[0]
  } catch {
    return ''
  }
}

async function fetchAiLookup(
  cleanWord: string,
  nativeLangCode: string | null
): Promise<DictionaryLookupResult | null> {
  try {
    const settings = getAllSettings()
    const apiKey = (settings.aiApiKey || '').trim()
    const rawBase = (settings.aiBaseUrl || '').trim().replace(/\/+$/, '')
    const model = (settings.aiModel || '').trim() || 'google/gemma-3-12b-it'

    if (!apiKey && !rawBase) return null

    const endpoint = rawBase
      ? (rawBase.endsWith('/chat/completions') ? rawBase : `${rawBase}/chat/completions`)
      : 'https://integrate.api.nvidia.com/v1/chat/completions'

    const prompt = `Define the English word "${cleanWord}" for a language learner.
Respond strictly with valid JSON with these keys:
{
  "word": "${cleanWord}",
  "phonetic": "IPA phonetic notation with slashes",
  "part_of_speech": "noun/verb/adjective/adverb",
  "meaning": "Clear, concise definition (1 sentence)",
  "example": "Natural, modern example sentence demonstrating the word",
  "synonyms": "comma-separated synonyms",
  "roots": "etymological Greek/Latin root breakdown in format 'root (meaning); root (meaning)'",
  "level": "A1|A2|B1|B2|C1|C2",
  "translation": "${nativeLangCode ? 'accurate translation into ' + nativeLangCode : ''}"
}
Do not use markdown codeblocks.`

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 6000)

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2,
        max_tokens: 350
      }),
      signal: controller.signal
    })
    clearTimeout(timeout)

    if (!res.ok) return null
    const json = await res.json()
    const raw = json.choices?.[0]?.message?.content?.trim() || ''
    const cleanJson = raw.replace(/^```json/i, '').replace(/^```/, '').replace(/```$/, '').trim()
    const parsed = JSON.parse(cleanJson)

    if (parsed.meaning) {
      return {
        word: parsed.word || cleanWord,
        phonetic: parsed.phonetic || '',
        part_of_speech: parsed.part_of_speech || 'noun',
        meaning: parsed.meaning,
        example: parsed.example || '',
        translation: parsed.translation || undefined,
        synonyms: parsed.synonyms || undefined,
        roots: parsed.roots || undefined,
        level: parsed.level || undefined,
        source: 'ai'
      }
    }
  } catch {
    // Ignore AI errors
  }
  return null
}

async function lookupEnglishDictionary(
  cleanWord: string,
  targetLangCode: string | null
): Promise<DictionaryLookupResult | null> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 7500)

  try {
    // 1. Kick off translation, root morpheme decomposition, and primary lookups in parallel
    const nativePromise = targetLangCode ? translateTextPair(cleanWord, 'en', targetLangCode) : Promise.resolve('')
    const rootsPromise = decomposeEtymologyRoots(cleanWord)

    const [freeDictEntry, wiktionaryEn, datamuseInfo, translation, rootsData, liveExample] = await Promise.all([
      fetchFreeDictEntry(cleanWord, controller.signal),
      fetchWiktionarySection(cleanWord, 'en', controller.signal),
      fetchDatamuseInfo(cleanWord, controller.signal),
      nativePromise,
      rootsPromise,
      fetchLiveExampleSentence(cleanWord, controller.signal)
    ])

    let phonetic = ''
    let audioUrl: string | undefined
    let partOfSpeech = 'noun'
    let meaning = ''
    let example = ''
    let synonymsList: string[] = []
    let frequency: number | undefined
    let source = 'fallback'

    // Free Dictionary API Result
    if (freeDictEntry) {
      source = 'free-dict'
      if (Array.isArray(freeDictEntry.phonetics)) {
        const audioObj = freeDictEntry.phonetics.find((p) => p.audio && p.audio.length > 0)
        if (audioObj?.audio) audioUrl = audioObj.audio
        const textObj = freeDictEntry.phonetics.find((p) => p.text && p.text.length > 0)
        if (textObj?.text) phonetic = textObj.text
      }
      if (!phonetic && freeDictEntry.phonetic) {
        phonetic = freeDictEntry.phonetic
      }

      const m = freeDictEntry.meanings?.[0]
      if (m?.partOfSpeech) partOfSpeech = m.partOfSpeech.toLowerCase()
      const d = m?.definitions?.[0]
      if (d?.definition) meaning = stripHtml(d.definition)
      for (const meaningGroup of freeDictEntry.meanings || []) {
        if (example) break
        for (const defItem of meaningGroup?.definitions || []) {
          if (defItem?.example) {
            example = stripHtml(defItem.example)
            break
          }
        }
      }
      if (Array.isArray(m?.synonyms)) {
        synonymsList.push(...m.synonyms.filter(Boolean))
      }
    }

    // Wiktionary REST Fallback (for definitions and/or missing example sentences)
    if (Array.isArray(wiktionaryEn) && wiktionaryEn.length > 0) {
      if (!meaning) source = 'wiktionary'
      for (const section of wiktionaryEn) {
        if (!meaning && (!partOfSpeech || partOfSpeech === 'noun')) {
          partOfSpeech = String(section?.partOfSpeech || 'noun').toLowerCase()
        }
        const defs = Array.isArray(section?.definitions) ? section.definitions : []
        for (const d of defs) {
          const cleanDef = stripHtml(d?.definition || '')
          if (cleanDef && !meaning) {
            meaning = cleanDef
          }
          if (!example) {
            const rawEx =
              (Array.isArray(d?.examples) ? d.examples[0] : '') ||
              (Array.isArray(d?.parsedExamples) ? d.parsedExamples[0]?.example : '')
            if (rawEx) example = stripHtml(rawEx)
          }
          if (meaning && example) break
        }
        if (meaning && example) break
      }
    }

    // Datamuse Fallback / Enrichment
    if (datamuseInfo) {
      if (!meaning && datamuseInfo.defs.length > 0) {
        meaning = datamuseInfo.defs[0]
        source = 'datamuse'
      }
      if (!phonetic && datamuseInfo.phonetic) {
        phonetic = datamuseInfo.phonetic
      }
      if ((!partOfSpeech || partOfSpeech === 'noun') && datamuseInfo.partOfSpeech) {
        partOfSpeech = datamuseInfo.partOfSpeech
      }
      if (datamuseInfo.synonyms.length > 0) {
        synonymsList.push(...datamuseInfo.synonyms)
      }
      if (datamuseInfo.frequency !== undefined) {
        frequency = datamuseInfo.frequency
      }
    }

    // If still no definition, try configured AI provider
    if (!meaning) {
      const aiResult = await fetchAiLookup(cleanWord, targetLangCode)
      if (aiResult) {
        return {
          ...aiResult,
          roots: aiResult.roots || rootsData.rootsString || undefined,
          translation: translation || aiResult.translation || undefined
        }
      }
    }

    // Wikipedia fallback
    if (!meaning) {
      try {
        const wikiRes = await fetch(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanWord)}`,
          { headers: { Accept: 'application/json', 'User-Agent': 'LexiLearnDesktop/1.0' }, signal: controller.signal }
        )
        if (wikiRes.ok) {
          const wikiData = (await wikiRes.json()) as any
          const extract = String(wikiData?.extract || '').trim()
          if (extract) {
            meaning = extract.split(/[.!?]\s+/)[0] || extract.slice(0, 160)
            example = extract.split(/[.!?]\s+/)[1] || ''
            source = 'wikipedia'
          }
        }
      } catch {
        // Ignore Wikipedia error
      }
    }

    // If word is completely unknown across all online sources
    if (!meaning) {
      if (translation) {
        meaning = `English term corresponding to "${translation}"`
      } else {
        return null
      }
    }

    // Use live Tatoeba corpus example if dictionary sources didn't provide one
    if (!example && liveExample) {
      example = liveExample
    }

    // Estimate CEFR level
    const estimatedLevel = estimateCefrLevel(cleanWord, frequency)

    // Deduplicate synonyms
    const uniqueSyns = Array.from(new Set(synonymsList.map((s) => s.toLowerCase()))).slice(0, 5)

    return {
      word: cleanWord,
      phonetic: phonetic || undefined as any,
      part_of_speech: partOfSpeech,
      meaning,
      example,
      translation: translation || undefined,
      synonyms: uniqueSyns.length > 0 ? uniqueSyns.join(', ') : undefined,
      roots: rootsData.rootsString || undefined,
      level: estimatedLevel,
      audioUrl,
      source
    }
  } catch (error) {
    console.error('Dictionary lookup error:', error)
    return null
  } finally {
    clearTimeout(timeout)
  }
}

async function fetchWiktionarySection(wordForm: string, langCode: string, signal: AbortSignal): Promise<any[] | null> {
  try {
    const url = `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(wordForm)}`
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'LexiLearnDesktop/1.0 (multi-language-dictionary)'
      },
      signal
    })
    if (!res.ok) return null
    const data = (await res.json()) as Record<string, any[]>
    if (!data || typeof data !== 'object') return null

    const exact = data[langCode]
    if (Array.isArray(exact) && exact.length > 0) return exact

    const base = langCode.split('-')[0].toLowerCase()
    const matchingKey = Object.keys(data).find((k) => k.toLowerCase() === base || k.toLowerCase().startsWith(`${base}-`))
    return matchingKey && Array.isArray(data[matchingKey]) ? data[matchingKey] : null
  } catch {
    return null
  }
}

async function lookupMultilingualWiktionary(
  rawWord: string,
  sourceLangCode: string,
  nativeLangCode: string | null
): Promise<DictionaryLookupResult | null> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 7000)

  try {
    const variants = Array.from(
      new Set([
        rawWord.trim(),
        rawWord.trim().toLowerCase(),
        rawWord.trim().charAt(0).toUpperCase() + rawWord.trim().slice(1).toLowerCase()
      ])
    )

    const nativePromise = nativeLangCode
      ? translateTextPair(rawWord.trim(), sourceLangCode, nativeLangCode)
      : Promise.resolve('')
    const englishMeaningPromise =
      sourceLangCode !== 'en' && nativeLangCode !== 'en'
        ? translateTextPair(rawWord.trim(), sourceLangCode, 'en')
        : Promise.resolve('')

    let wiktEntries: any[] | null = null
    let matchedForm = rawWord.trim()
    for (const variant of variants) {
      wiktEntries = await fetchWiktionarySection(variant, sourceLangCode, controller.signal)
      if (wiktEntries && wiktEntries.length > 0) {
        matchedForm = variant
        break
      }
    }

    const [nativeTranslation, englishTranslation] = await Promise.all([nativePromise, englishMeaningPromise])

    if (wiktEntries && wiktEntries.length > 0) {
      const firstSection = wiktEntries[0]
      const partOfSpeech = String(firstSection?.partOfSpeech || 'noun').toLowerCase()
      const defs = Array.isArray(firstSection?.definitions) ? firstSection.definitions : []
      let meaning = ''
      let example = ''

      for (const d of defs) {
        const cleanDef = stripHtml(d?.definition || '')
        if (cleanDef) {
          meaning = cleanDef
          const rawEx = Array.isArray(d?.examples) ? d.examples[0] : ''
          if (rawEx) example = stripHtml(rawEx)
          break
        }
      }

      if (!meaning && englishTranslation) meaning = englishTranslation
      if (!meaning && nativeTranslation) meaning = nativeTranslation

      if (meaning) {
        return {
          word: matchedForm,
          phonetic: '',
          part_of_speech: partOfSpeech,
          meaning,
          example,
          translation: nativeTranslation || englishTranslation || undefined,
          level: estimateCefrLevel(matchedForm)
        }
      }
    }

    // Wikipedia summary fallback in target language for proper nouns/terms
    try {
      const wikiRes = await fetch(
        `https://${encodeURIComponent(sourceLangCode)}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(rawWord.trim())}`,
        { headers: { Accept: 'application/json', 'User-Agent': 'LexiLearnDesktop/1.0' }, signal: controller.signal }
      )
      if (wikiRes.ok) {
        const wikiData = (await wikiRes.json()) as any
        const extract = String(wikiData?.extract || '').trim()
        const resolvedMeaning = englishTranslation || nativeTranslation || extract.slice(0, 180)
        if (resolvedMeaning) {
          return {
            word: wikiData?.title || rawWord.trim(),
            phonetic: '',
            part_of_speech: 'noun',
            meaning: resolvedMeaning,
            example: extract ? extract.split(/[.!?]\s+/)[0] : '',
            translation: nativeTranslation || undefined
          }
        }
      }
    } catch {
      // Ignore Wikipedia failure
    }

    const fallbackMeaning = englishTranslation || nativeTranslation
    if (!fallbackMeaning) return null

    return {
      word: rawWord.trim(),
      phonetic: '',
      part_of_speech: 'noun',
      meaning: fallbackMeaning,
      example: '',
      translation: nativeTranslation || undefined
    }
  } finally {
    clearTimeout(timeout)
  }
}

const LOOKUP_CACHE_TTL_MS = 15 * 60 * 1000
const LOOKUP_CACHE_MAX = 250
const lookupCache = new Map<string, { value: DictionaryLookupResult | null; expiresAt: number }>()
const inFlightLookups = new Map<string, Promise<DictionaryLookupResult | null>>()

export async function lookupWord(word: string, overrideTargetLanguage?: string): Promise<DictionaryLookupResult | null> {
  if (!word || !word.trim()) return null

  let sourceLangCode = 'en'
  let nativeLanguage = 'Telugu'
  try {
    const settings = getAllSettings()
    sourceLangCode = resolveLanguageOption(overrideTargetLanguage || settings.targetLanguage || getActiveScope().language).code
    nativeLanguage = settings.nativeLanguage || 'Telugu'
  } catch {
    sourceLangCode = resolveLanguageOption(overrideTargetLanguage || 'en').code
  }

  const nativeLangCode = resolveLanguageCode(nativeLanguage, sourceLangCode !== 'en')
  const trimmed = word.trim()
  const cacheKey = `${sourceLangCode}:${nativeLangCode}:${trimmed.toLowerCase()}`

  const cached = lookupCache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value
  }
  if (cached) {
    lookupCache.delete(cacheKey)
  }

  const existingPromise = inFlightLookups.get(cacheKey)
  if (existingPromise) {
    return existingPromise
  }

  const promise = (
    sourceLangCode === 'en'
      ? lookupEnglishDictionary(trimmed.toLowerCase(), nativeLangCode)
      : lookupMultilingualWiktionary(trimmed, sourceLangCode, nativeLangCode)
  )
    .then((result) => {
      if (result) {
        if (lookupCache.size >= LOOKUP_CACHE_MAX) {
          const oldestKey = lookupCache.keys().next().value
          if (oldestKey !== undefined) lookupCache.delete(oldestKey)
        }
        lookupCache.set(cacheKey, { value: result, expiresAt: Date.now() + LOOKUP_CACHE_TTL_MS })
      }
      return result
    })
    .finally(() => {
      inFlightLookups.delete(cacheKey)
    })

  inFlightLookups.set(cacheKey, promise)
  return promise
}
