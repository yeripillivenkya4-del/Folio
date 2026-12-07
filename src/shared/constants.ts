import { UserSettings } from './types'

export const DEFAULT_SETTINGS: UserSettings = {
  dailyNewWordsGoal: 10,
  selectedLevel: 'ALL',
  theme: 'dark',
  nativeLanguage: 'Telugu',
  targetLanguage: 'en',
  onboardingCompleted: false,
  reminderTime: '09:00',
  enableAudioAutoplay: false,
  autoLaunch: false,
  speechLang: 'en-US',
  speechRate: 0.9,
  speechVoice: 'auto',
  focusMinutes: 25,
  breakMinutes: 5,
  aiBaseUrl: '',
  aiApiKey: '',
  aiModel: '',
  quickCaptureShortcut: 'CommandOrControl+Shift+L',
  srsStartingEase: 2.5,
  customStopwords: '',
  autoCheckUpdates: true
}

export const CEFR_LEVELS = ['ALL', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const

export const QUALITY_RATINGS = [
  { value: 1, label: 'Again', desc: 'Complete blackout (<1 day)', color: 'bg-rose-500 hover:bg-rose-600' },
  { value: 3, label: 'Hard', desc: 'Remembered with effort', color: 'bg-amber-500 hover:bg-amber-600' },
  { value: 4, label: 'Good', desc: 'Normal recall delay', color: 'bg-emerald-500 hover:bg-emerald-600' },
  { value: 5, label: 'Easy', desc: 'Instant & effortless recall', color: 'bg-indigo-500 hover:bg-indigo-600' }
] as const
