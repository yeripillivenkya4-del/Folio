import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts'
import { resolveNeuralVoice } from '../../shared/voices'

export interface TtsSynthesisResult {
  dataUrl: string
  source: 'neural' | 'cloud'
  voiceId: string
}

const MAX_CACHE_ENTRIES = 80
const audioCache = new Map<string, TtsSynthesisResult>()

function setCache(key: string, value: TtsSynthesisResult): void {
  if (audioCache.has(key)) {
    audioCache.delete(key)
  } else if (audioCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = audioCache.keys().next().value
    if (oldestKey) audioCache.delete(oldestKey)
  }
  audioCache.set(key, value)
}

function toEdgeRateString(rate?: number): string {
  const safeRate = typeof rate === 'number' && Number.isFinite(rate) ? rate : 0.9
  const pct = Math.max(-50, Math.min(100, Math.round((safeRate - 1) * 100)))
  return `${pct >= 0 ? '+' : ''}${pct}%`
}

async function synthesizeWithEdgeNeural(
  text: string,
  voiceId: string,
  rate?: number
): Promise<Buffer> {
  const tts = new MsEdgeTTS()
  try {
    await tts.setMetadata(voiceId, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3)
    const { audioStream } = tts.toStream(text, {
      rate: toEdgeRateString(rate)
    })
    const chunks: Buffer[] = []
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Edge TTS timeout')), 4500)
      audioStream.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)))
      audioStream.on('end', () => {
        clearTimeout(timer)
        resolve()
      })
      audioStream.on('error', (err: Error) => {
        clearTimeout(timer)
        reject(err)
      })
    })
    const buffer = Buffer.concat(chunks)
    if (buffer.length === 0) {
      throw new Error('Empty audio stream')
    }
    return buffer
  } finally {
    try {
      tts.close()
    } catch {
      // Ignore socket close error
    }
  }
}

async function synthesizeWithGoogleFallback(text: string, lang: string): Promise<Buffer | null> {
  const clean = text.trim()
  if (!clean || clean.length > 200) return null
  const tl = (lang || 'en-US').split(/[-_]/)[0] || 'en'
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(clean)}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 2500)
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: controller.signal
    })
    if (!res.ok) return null
    const arrayBuf = await res.arrayBuffer()
    if (arrayBuf.byteLength === 0) return null
    return Buffer.from(arrayBuf)
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export async function synthesizeHumanSpeech(
  text: string,
  lang = 'en-US',
  rate = 0.9,
  preferredVoiceId?: string
): Promise<TtsSynthesisResult | null> {
  const clean = (text || '').replace(/\s+/g, ' ').trim().slice(0, 2000)
  if (!clean) return null

  const voice = resolveNeuralVoice(lang, preferredVoiceId)
  const rateKey = Number((rate || 0.9).toFixed(2))
  const cacheKey = `${voice.id}|${rateKey}|${clean}`

  const cached = audioCache.get(cacheKey)
  if (cached) {
    setCache(cacheKey, cached)
    return cached
  }

  try {
    const { net } = await import('electron')
    if (net && typeof net.isOnline === 'function' && !net.isOnline()) {
      return null
    }
  } catch {
    // Ignore outside Electron main
  }

  try {
    const buf = await synthesizeWithEdgeNeural(clean, voice.id, rateKey)
    const result: TtsSynthesisResult = {
      dataUrl: `data:audio/mpeg;base64,${buf.toString('base64')}`,
      source: 'neural',
      voiceId: voice.id
    }
    setCache(cacheKey, result)
    return result
  } catch {
    const fallbackBuf = await synthesizeWithGoogleFallback(clean, lang)
    if (!fallbackBuf) return null
    const result: TtsSynthesisResult = {
      dataUrl: `data:audio/mpeg;base64,${fallbackBuf.toString('base64')}`,
      source: 'cloud',
      voiceId: 'google-tts'
    }
    setCache(cacheKey, result)
    return result
  }
}
