import { useState, useCallback, useEffect } from 'react'
import { useSettingsStore } from '../store/useSettingsStore'

declare global {
  interface Window {
    AndroidTTS?: {
      isAvailable: () => boolean
      speak: (text: string, langTag: string, rate: number) => void
      stop: () => void
    }
  }
}

let activeAudio: HTMLAudioElement | null = null
let activeSeq = 0
const clientAudioCache = new Map<string, string>()

function stopActiveAudio(): void {
  if (activeAudio) {
    try {
      activeAudio.pause()
      activeAudio.src = ''
    } catch {
      // Ignore cleanup errors
    }
    activeAudio = null
  }
  if (typeof window !== 'undefined') {
    try {
      window.AndroidTTS?.stop?.()
    } catch {
      // Ignore
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  }
}

function scoreSystemVoice(v: SpeechSynthesisVoice, langLower: string, baseLang: string): number {
  const vLang = (v.lang || '').toLowerCase()
  let score = 0
  if (vLang === langLower) score += 100
  else if (vLang.startsWith(baseLang)) score += 50
  else return -1

  const name = v.name || ''
  if (/natural|neural|online/i.test(name)) score += 60
  if (/aria|ava|andrew|jenny|guy|sonia|ryan|katja|elvira|denise|nanami|samantha|daniel|karen|moira/i.test(name)) {
    score += 35
  }
  if (/google/i.test(name)) score += 30
  if (/enhanced|premium/i.test(name)) score += 25
  if (/zira|david|mark/i.test(name)) score -= 20
  return score
}

async function fetchDictionaryWordAudio(word: string): Promise<string | null> {
  try {
    const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`)
    if (!res.ok) return null
    const data = await res.json()
    if (!Array.isArray(data)) return null
    for (const entry of data) {
      if (!Array.isArray(entry?.phonetics)) continue
      const match = entry.phonetics.find(
        (p: { audio?: string }) => typeof p?.audio === 'string' && p.audio.startsWith('http')
      )
      if (match?.audio) return match.audio
    }
    return null
  } catch {
    return null
  }
}

let sharedVoices: SpeechSynthesisVoice[] = []
const voiceSubscribers = new Set<(v: SpeechSynthesisVoice[]) => void>()
let voicesListenerInstalled = false

function ensureVoicesListener(): void {
  if (voicesListenerInstalled || typeof window === 'undefined' || !('speechSynthesis' in window)) return
  voicesListenerInstalled = true
  const refresh = () => {
    sharedVoices = window.speechSynthesis.getVoices()
    for (const cb of voiceSubscribers) cb(sharedVoices)
  }
  refresh()
  if (typeof window.speechSynthesis.addEventListener === 'function') {
    window.speechSynthesis.addEventListener('voiceschanged', refresh)
  } else {
    window.speechSynthesis.onvoiceschanged = refresh
  }
}

export function useSpeech() {
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => sharedVoices)
  const { settings } = useSettingsStore()

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    ensureVoicesListener()
    const onUpdate = (v: SpeechSynthesisVoice[]) => setVoices(v)
    voiceSubscribers.add(onUpdate)
    if (sharedVoices.length > 0) setVoices(sharedVoices)

    return () => {
      voiceSubscribers.delete(onUpdate)
    }
  }, [])

  const speakWithSystemFallback = useCallback(
    (text: string, rate: number, lang: string, seq: number) => {
      if (seq !== activeSeq) return

      // Native Android TextToSpeech bridge (works 100% offline in Capacitor WebView)
      if (typeof window !== 'undefined' && window.AndroidTTS?.isAvailable?.()) {
        try {
          setIsSpeaking(true)
          window.AndroidTTS.speak(text, lang, rate)
          const estMs = Math.max(900, Math.min(8000, Math.round((text.length * 65) / Math.max(0.5, rate))))
          setTimeout(() => {
            if (seq === activeSeq) setIsSpeaking(false)
          }, estMs)
          return
        } catch {
          // Fall through to Web Speech API
        }
      }

      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setIsSpeaking(false)
        return
      }

      window.speechSynthesis.cancel()
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = lang
      utterance.rate = rate

      if (voices.length > 0) {
        const langLower = lang.toLowerCase()
        const baseLang = langLower.split(/[-_]/)[0]
        const ranked = voices
          .map((v) => ({ v, score: scoreSystemVoice(v, langLower, baseLang) }))
          .filter((x) => x.score >= 0)
          .sort((a, b) => b.score - a.score)
        if (ranked[0]) {
          utterance.voice = ranked[0].v
        }
      }

      utterance.onstart = () => {
        if (seq === activeSeq) setIsSpeaking(true)
      }
      utterance.onend = () => {
        if (seq === activeSeq) setIsSpeaking(false)
      }
      utterance.onerror = () => {
        if (seq === activeSeq) setIsSpeaking(false)
      }

      window.speechSynthesis.speak(utterance)
    },
    [voices]
  )

  const playAudioUrl = useCallback(
    (src: string, playbackRate: number, seq: number): Promise<boolean> => {
      return new Promise((resolve) => {
        if (seq !== activeSeq) {
          resolve(true)
          return
        }
        const audio = new Audio(src)
        audio.playbackRate = Math.max(0.5, Math.min(2, playbackRate))
        activeAudio = audio
        audio.onplay = () => {
          if (seq === activeSeq) setIsSpeaking(true)
        }
        audio.onended = () => {
          if (seq === activeSeq) setIsSpeaking(false)
          if (activeAudio === audio) activeAudio = null
          resolve(true)
        }
        audio.onerror = () => {
          if (activeAudio === audio) activeAudio = null
          resolve(false)
        }
        audio.play().catch(() => {
          if (activeAudio === audio) activeAudio = null
          resolve(false)
        })
      })
    },
    []
  )

  const speak = useCallback(
    async (text: string, customRate?: number, customLang?: string, customVoice?: string) => {
      const clean = (text || '').trim()
      if (!clean) return

      const seq = ++activeSeq
      stopActiveAudio()

      const lang = customLang || settings.speechLang || 'en-US'
      const rate = customRate ?? settings.speechRate ?? 0.9
      const voiceId = customVoice ?? settings.speechVoice ?? 'auto'

      if (voiceId === 'system') {
        speakWithSystemFallback(clean, rate, lang, seq)
        return
      }

      setIsSpeaking(true)
      const cacheKey = `${voiceId}|${lang}|${rate.toFixed(2)}|${clean}`
      const cached = clientAudioCache.get(cacheKey)
      if (cached) {
        const ok = await playAudioUrl(cached, 1, seq)
        if (ok || seq !== activeSeq) return
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        speakWithSystemFallback(clean, rate, lang, seq)
        return
      }

      // 1. Desktop Electron Neural Human TTS (Edge Neural Voices + Google Cloud fallback)
      if (typeof window !== 'undefined' && window.api?.synthesizeSpeech) {
        try {
          const res = await window.api.synthesizeSpeech(clean, lang, rate, voiceId)
          if (seq !== activeSeq) return
          if (res?.dataUrl) {
            if (clientAudioCache.size > 60) {
              const firstKey = clientAudioCache.keys().next().value
              if (firstKey) clientAudioCache.delete(firstKey)
            }
            clientAudioCache.set(cacheKey, res.dataUrl)
            const ok = await playAudioUrl(res.dataUrl, 1, seq)
            if (ok || seq !== activeSeq) return
          }
        } catch {
          // Fall through to mobile/system fallback
        }
      }

      // 2. Mobile / Web fallback: real human dictionary recording for single English words, or Google TTS audio
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        const isSingleEnglishWord =
          lang.toLowerCase().startsWith('en') && /^[a-zA-Z'-]{2,32}$/.test(clean)
        if (isSingleEnglishWord) {
          const dictAudio = await fetchDictionaryWordAudio(clean.toLowerCase())
          if (seq !== activeSeq) return
          if (dictAudio) {
            const ok = await playAudioUrl(dictAudio, rate, seq)
            if (ok || seq !== activeSeq) return
          }
        }

        // Prefer native Android TTS over Google Translate TTS on Capacitor Android
        if (typeof window !== 'undefined' && window.AndroidTTS?.isAvailable?.()) {
          speakWithSystemFallback(clean, rate, lang, seq)
          return
        }

        if (clean.length <= 200) {
          const tl = (lang || 'en-US').split(/[-_]/)[0] || 'en'
          const gUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(clean)}`
          const ok = await playAudioUrl(gUrl, rate, seq)
          if (ok || seq !== activeSeq) return
        }
      }

      // 3. Offline OS speechSynthesis fallback
      speakWithSystemFallback(clean, rate, lang, seq)
    },
    [settings.speechLang, settings.speechRate, settings.speechVoice, playAudioUrl, speakWithSystemFallback]
  )

  const stop = useCallback(() => {
    activeSeq++
    stopActiveAudio()
    setIsSpeaking(false)
  }, [])

  const speakSlow = useCallback(
    (text: string) => {
      const slowRate = Math.max(0.5, Number(((settings.speechRate || 0.9) * 0.72).toFixed(2)))
      speak(text, slowRate)
    },
    [speak, settings.speechRate]
  )

  return { speak, speakSlow, stop, isSpeaking, voices }
}
