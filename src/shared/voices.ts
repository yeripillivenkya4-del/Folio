export interface NeuralVoiceOption {
  id: string
  label: string
  locale: string
  gender: 'Female' | 'Male'
}

export const NEURAL_VOICES: NeuralVoiceOption[] = [
  // English (US)
  { id: 'en-US-AvaNeural', label: 'Ava (US · Warm & Natural)', locale: 'en-US', gender: 'Female' },
  { id: 'en-US-AndrewNeural', label: 'Andrew (US · Natural Male)', locale: 'en-US', gender: 'Male' },
  { id: 'en-US-AriaNeural', label: 'Aria (US · Expressive)', locale: 'en-US', gender: 'Female' },
  { id: 'en-US-GuyNeural', label: 'Guy (US · Clear Male)', locale: 'en-US', gender: 'Male' },
  { id: 'en-US-JennyNeural', label: 'Jenny (US · Friendly)', locale: 'en-US', gender: 'Female' },
  // English (UK / AU / IN)
  { id: 'en-GB-SoniaNeural', label: 'Sonia (UK · British)', locale: 'en-GB', gender: 'Female' },
  { id: 'en-GB-RyanNeural', label: 'Ryan (UK · British Male)', locale: 'en-GB', gender: 'Male' },
  { id: 'en-AU-NatashaNeural', label: 'Natasha (AU · Australian)', locale: 'en-AU', gender: 'Female' },
  { id: 'en-AU-WilliamNeural', label: 'William (AU · Australian Male)', locale: 'en-AU', gender: 'Male' },
  { id: 'en-IN-NeerjaNeural', label: 'Neerja (IN · Indian English)', locale: 'en-IN', gender: 'Female' },
  { id: 'en-IN-PrabhatNeural', label: 'Prabhat (IN · Indian English Male)', locale: 'en-IN', gender: 'Male' },
  // German
  { id: 'de-DE-KatjaNeural', label: 'Katja (DE · Natural)', locale: 'de-DE', gender: 'Female' },
  { id: 'de-DE-ConradNeural', label: 'Conrad (DE · Natural Male)', locale: 'de-DE', gender: 'Male' },
  // Spanish
  { id: 'es-ES-ElviraNeural', label: 'Elvira (ES · Castilian)', locale: 'es-ES', gender: 'Female' },
  { id: 'es-ES-AlvaroNeural', label: 'Alvaro (ES · Castilian Male)', locale: 'es-ES', gender: 'Male' },
  { id: 'es-MX-DaliaNeural', label: 'Dalia (MX · Latin American)', locale: 'es-MX', gender: 'Female' },
  // French
  { id: 'fr-FR-DeniseNeural', label: 'Denise (FR · Natural)', locale: 'fr-FR', gender: 'Female' },
  { id: 'fr-FR-HenriNeural', label: 'Henri (FR · Natural Male)', locale: 'fr-FR', gender: 'Male' },
  // Italian
  { id: 'it-IT-ElsaNeural', label: 'Elsa (IT · Natural)', locale: 'it-IT', gender: 'Female' },
  { id: 'it-IT-DiegoNeural', label: 'Diego (IT · Natural Male)', locale: 'it-IT', gender: 'Male' },
  // Portuguese
  { id: 'pt-PT-RaquelNeural', label: 'Raquel (PT · European)', locale: 'pt-PT', gender: 'Female' },
  { id: 'pt-BR-FranciscaNeural', label: 'Francisca (BR · Brazilian)', locale: 'pt-BR', gender: 'Female' },
  // Dutch
  { id: 'nl-NL-ColetteNeural', label: 'Colette (NL · Natural)', locale: 'nl-NL', gender: 'Female' },
  // Japanese
  { id: 'ja-JP-NanamiNeural', label: 'Nanami (JP · Natural)', locale: 'ja-JP', gender: 'Female' },
  { id: 'ja-JP-KeitaNeural', label: 'Keita (JP · Natural Male)', locale: 'ja-JP', gender: 'Male' },
  // Korean
  { id: 'ko-KR-SunHiNeural', label: 'Sun-Hi (KR · Natural)', locale: 'ko-KR', gender: 'Female' },
  { id: 'ko-KR-InJoonNeural', label: 'In-Joon (KR · Natural Male)', locale: 'ko-KR', gender: 'Male' },
  // Chinese
  { id: 'zh-CN-XiaoxiaoNeural', label: 'Xiaoxiao (CN · Natural)', locale: 'zh-CN', gender: 'Female' },
  { id: 'zh-CN-YunxiNeural', label: 'Yunxi (CN · Natural Male)', locale: 'zh-CN', gender: 'Male' },
  // Hindi / Telugu / Tamil
  { id: 'hi-IN-SwaraNeural', label: 'Swara (IN · Hindi)', locale: 'hi-IN', gender: 'Female' },
  { id: 'hi-IN-MadhurNeural', label: 'Madhur (IN · Hindi Male)', locale: 'hi-IN', gender: 'Male' },
  { id: 'te-IN-ShrutiNeural', label: 'Shruti (IN · Telugu)', locale: 'te-IN', gender: 'Female' },
  { id: 'te-IN-MohanNeural', label: 'Mohan (IN · Telugu Male)', locale: 'te-IN', gender: 'Male' },
  { id: 'ta-IN-PallaviNeural', label: 'Pallavi (IN · Tamil)', locale: 'ta-IN', gender: 'Female' },
  { id: 'ta-IN-ValluvarNeural', label: 'Valluvar (IN · Tamil Male)', locale: 'ta-IN', gender: 'Male' },
  // Russian / Arabic / Turkish / Swedish / Polish
  { id: 'ru-RU-SvetlanaNeural', label: 'Svetlana (RU · Natural)', locale: 'ru-RU', gender: 'Female' },
  { id: 'ar-SA-ZariyahNeural', label: 'Zariyah (SA · Arabic)', locale: 'ar-SA', gender: 'Female' },
  { id: 'tr-TR-EmelNeural', label: 'Emel (TR · Turkish)', locale: 'tr-TR', gender: 'Female' },
  { id: 'sv-SE-SofieNeural', label: 'Sofie (SE · Swedish)', locale: 'sv-SE', gender: 'Female' },
  { id: 'pl-PL-ZofiaNeural', label: 'Zofia (PL · Polish)', locale: 'pl-PL', gender: 'Female' }
]

export function getNeuralVoicesForLang(speechLang: string): NeuralVoiceOption[] {
  const clean = (speechLang || 'en-US').toLowerCase()
  const base = clean.split(/[-_]/)[0]
  const exact = NEURAL_VOICES.filter((v) => v.locale.toLowerCase() === clean)
  const family = NEURAL_VOICES.filter((v) => v.locale.toLowerCase().startsWith(base))
  return family.length > 0 ? [...exact, ...family.filter((v) => !exact.includes(v))] : NEURAL_VOICES
}

export function resolveNeuralVoice(speechLang: string, preferredVoiceId?: string): NeuralVoiceOption {
  if (preferredVoiceId && preferredVoiceId !== 'auto' && preferredVoiceId !== 'system') {
    const found = NEURAL_VOICES.find((v) => v.id === preferredVoiceId)
    if (found) return found
  }
  const clean = (speechLang || 'en-US').toLowerCase()
  const base = clean.split(/[-_]/)[0]
  return (
    NEURAL_VOICES.find((v) => v.locale.toLowerCase() === clean) ||
    NEURAL_VOICES.find((v) => v.locale.toLowerCase().startsWith(base)) ||
    NEURAL_VOICES[0]
  )
}
