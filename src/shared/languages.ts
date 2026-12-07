export interface LanguageOption {
  code: string
  name: string
  nativeName: string
  speechLang: string
  badge: string
  aliases?: string[]
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    speechLang: 'en-US',
    badge: 'EN',
    aliases: ['english', 'eng', 'uk', 'us', 'usa', 'britain']
  },
  {
    code: 'de',
    name: 'German',
    nativeName: 'Deutsch',
    speechLang: 'de-DE',
    badge: 'DE',
    aliases: ['german', 'deutsch', 'germany', 'ger', 'deu']
  },
  {
    code: 'es',
    name: 'Spanish',
    nativeName: 'Español',
    speechLang: 'es-ES',
    badge: 'ES',
    aliases: ['spanish', 'espanol', 'español', 'spain', 'esp', 'spa']
  },
  {
    code: 'fr',
    name: 'French',
    nativeName: 'Français',
    speechLang: 'fr-FR',
    badge: 'FR',
    aliases: ['french', 'francais', 'français', 'france', 'fra', 'fre']
  },
  {
    code: 'it',
    name: 'Italian',
    nativeName: 'Italiano',
    speechLang: 'it-IT',
    badge: 'IT',
    aliases: ['italian', 'italiano', 'italy', 'ita']
  },
  {
    code: 'pt',
    name: 'Portuguese',
    nativeName: 'Português',
    speechLang: 'pt-PT',
    badge: 'PT',
    aliases: ['portuguese', 'portugues', 'português', 'portugal', 'brazil', 'por']
  },
  {
    code: 'nl',
    name: 'Dutch',
    nativeName: 'Nederlands',
    speechLang: 'nl-NL',
    badge: 'NL',
    aliases: ['dutch', 'nederlands', 'netherlands', 'holland', 'nld']
  },
  {
    code: 'ja',
    name: 'Japanese',
    nativeName: '日本語',
    speechLang: 'ja-JP',
    badge: 'JA',
    aliases: ['japanese', 'nihongo', 'japan', 'jpn', 'jp']
  },
  {
    code: 'ko',
    name: 'Korean',
    nativeName: '한국어',
    speechLang: 'ko-KR',
    badge: 'KO',
    aliases: ['korean', 'hangul', 'korea', 'kor', 'kr']
  },
  {
    code: 'zh',
    name: 'Chinese',
    nativeName: '中文',
    speechLang: 'zh-CN',
    badge: 'ZH',
    aliases: ['chinese', 'mandarin', 'china', 'zh-cn', 'zho']
  },
  {
    code: 'hi',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    speechLang: 'hi-IN',
    badge: 'HI',
    aliases: ['hindi', 'hin']
  },
  {
    code: 'te',
    name: 'Telugu',
    nativeName: 'తెలుగు',
    speechLang: 'te-IN',
    badge: 'TE',
    aliases: ['telugu', 'tel']
  },
  {
    code: 'ta',
    name: 'Tamil',
    nativeName: 'தமிழ்',
    speechLang: 'ta-IN',
    badge: 'TA',
    aliases: ['tamil', 'tam']
  },
  {
    code: 'ru',
    name: 'Russian',
    nativeName: 'Русский',
    speechLang: 'ru-RU',
    badge: 'RU',
    aliases: ['russian', 'russia', 'rus']
  },
  {
    code: 'ar',
    name: 'Arabic',
    nativeName: 'العربية',
    speechLang: 'ar-SA',
    badge: 'AR',
    aliases: ['arabic', 'arabia', 'ara']
  },
  {
    code: 'tr',
    name: 'Turkish',
    nativeName: 'Türkçe',
    speechLang: 'tr-TR',
    badge: 'TR',
    aliases: ['turkish', 'turkey', 'tur']
  },
  {
    code: 'sv',
    name: 'Swedish',
    nativeName: 'Svenska',
    speechLang: 'sv-SE',
    badge: 'SV',
    aliases: ['swedish', 'sweden', 'swe']
  },
  {
    code: 'pl',
    name: 'Polish',
    nativeName: 'Polski',
    speechLang: 'pl-PL',
    badge: 'PL',
    aliases: ['polish', 'poland', 'pol']
  }
]

export const NATIVE_LANGUAGE_SUGGESTIONS: string[] = [
  'English',
  'Telugu',
  'Hindi',
  'Tamil',
  'Kannada',
  'Malayalam',
  'Spanish',
  'French',
  'German',
  'Portuguese',
  'Italian',
  'Japanese',
  'Korean',
  'Chinese',
  'Arabic'
]

const AVATAR_SWATCHES = ['#18181b', '#27272a', '#3f3f46', '#52525b', '#71717a', '#a1a1aa', '#d4d4d8', '#f4f4f5']
export { AVATAR_SWATCHES }

let cachedDisplayNames: Intl.DisplayNames | null = null
function getDisplayNames(): Intl.DisplayNames | null {
  if (cachedDisplayNames) return cachedDisplayNames
  try {
    cachedDisplayNames = new Intl.DisplayNames(['en'], { type: 'language' })
    return cachedDisplayNames
  } catch {
    return null
  }
}

export function resolveLanguageOption(input?: string): LanguageOption {
  const raw = (input || '').trim()
  const lower = raw.toLowerCase()
  if (!lower) return SUPPORTED_LANGUAGES[0]

  const baseCode = lower.split(/[-_]/)[0]
  const exact = SUPPORTED_LANGUAGES.find(
    (l) =>
      l.code === lower ||
      l.code === baseCode ||
      l.name.toLowerCase() === lower ||
      l.nativeName.toLowerCase() === lower ||
      Boolean(l.aliases?.includes(lower))
  )
  if (exact) return exact

  // Try resolving arbitrary language names via Intl.DisplayNames
  const dn = getDisplayNames()
  if (dn) {
    if (/^[a-z]{2,3}$/i.test(baseCode)) {
      try {
        const display = dn.of(baseCode)
        if (display && display.toLowerCase() !== baseCode) {
          return {
            code: baseCode,
            name: display,
            nativeName: display,
            speechLang: baseCode,
            badge: baseCode.toUpperCase()
          }
        }
      } catch {
        // Ignore unknown code
      }
    }

    // Reverse scan 2-letter ISO codes by English name
    const a = 'a'.charCodeAt(0)
    const z = 'z'.charCodeAt(0)
    for (let c1 = a; c1 <= z; c1++) {
      for (let c2 = a; c2 <= z; c2++) {
        const code = String.fromCharCode(c1, c2)
        try {
          const name = dn.of(code)
          if (name && name.toLowerCase() === lower) {
            return {
              code,
              name,
              nativeName: name,
              speechLang: code,
              badge: code.toUpperCase()
            }
          }
        } catch {
          // Skip invalid
        }
      }
    }
  }

  // Fallback preserving custom code
  const fallbackCode = /^[a-z]{2,3}$/i.test(baseCode) ? baseCode : 'en'
  const fallbackName = raw.charAt(0).toUpperCase() + raw.slice(1)
  return {
    code: fallbackCode,
    name: fallbackName,
    nativeName: fallbackName,
    speechLang: fallbackCode === 'en' ? 'en-US' : fallbackCode,
    badge: fallbackCode.toUpperCase()
  }
}

export function getDefaultSpeechLangForTarget(targetLanguage?: string): string {
  return resolveLanguageOption(targetLanguage).speechLang
}
