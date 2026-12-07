export interface AiProviderPreset {
  id: 'nvidia' | 'openai' | 'gemini' | 'ollama'
  label: string
  baseUrl: string
  model: string
  hint: string
}

export const AI_PROVIDER_PRESETS: AiProviderPreset[] = [
  {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    model: 'google/gemma-3-12b-it',
    hint: 'nvapi-...'
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    hint: 'sk-...'
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash',
    hint: 'AIza...'
  },
  {
    id: 'ollama',
    label: 'Ollama (Local)',
    baseUrl: 'http://localhost:11434/v1',
    model: 'llama3.2',
    hint: 'No key needed'
  }
]

export function resolveAiProviderConfig(
  aiApiKey?: string,
  aiBaseUrl?: string,
  aiModel?: string
): {
  apiKey: string
  baseUrl: string
  model: string
  isNvidia: boolean
  isGeminiNative: boolean
} {
  const apiKey = (aiApiKey || '').trim()
  const rawBase = (aiBaseUrl || '').trim().replace(/\/+$/, '')
  const rawModel = (aiModel || '').trim()

  const isNvidia = apiKey.startsWith('nvapi-') || rawBase.includes('nvidia.com')
  const isGeminiNative =
    !isNvidia &&
    ((!rawBase && rawModel.toLowerCase().startsWith('gemini')) ||
      (rawBase.includes('generativelanguage.googleapis.com') && !rawBase.includes('/openai')))

  if (isNvidia) {
    const baseUrl = rawBase || 'https://integrate.api.nvidia.com/v1'
    const isDeprecatedOrDefault =
      !rawModel ||
      rawModel === 'gpt-4o-mini' ||
      rawModel === 'meta/llama-3.1-8b-instruct' ||
      rawModel === 'meta/llama-3.1-70b-instruct'
    const model = isDeprecatedOrDefault ? 'google/gemma-3-12b-it' : rawModel
    return { apiKey, baseUrl, model, isNvidia: true, isGeminiNative: false }
  }

  if (isGeminiNative) {
    return {
      apiKey,
      baseUrl: rawBase || 'https://generativelanguage.googleapis.com/v1beta',
      model: rawModel || 'gemini-2.5-flash',
      isNvidia: false,
      isGeminiNative: true
    }
  }

  return {
    apiKey,
    baseUrl: rawBase || 'https://api.openai.com/v1',
    model: rawModel || 'gpt-4o-mini',
    isNvidia: false,
    isGeminiNative: false
  }
}
