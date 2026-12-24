import { create } from 'zustand'
import { LanguageTrackSummary, UserAccount, UserSettings } from '../../../shared/types'
import { DEFAULT_SETTINGS } from '../../../shared/constants'
import { useWordStore } from './useWordStore'
import { useStatsStore } from './useStatsStore'

interface CreateAccountPayload {
  username?: string
  displayName: string
  avatarColor?: string
  nativeLanguage?: string
  targetLanguage?: string
  dailyNewWordsGoal?: number
  selectedLevel?: string
  reuseDefaultIfFresh?: boolean
}

interface SettingsState {
  settings: UserSettings
  accounts: UserAccount[]
  activeAccount: UserAccount | null
  languageTracks: LanguageTrackSummary[]
  onboardingOpen: boolean
  onboardingMode: 'initial' | 'new-account'
  workspaceVersion: number
  loading: boolean
  switching: boolean

  loadSettings: () => Promise<void>
  loadAccountContext: () => Promise<void>
  refreshWorkspace: () => Promise<void>
  updateSetting: <K extends keyof UserSettings>(key: K, value: UserSettings[K]) => Promise<void>
  switchTargetLanguage: (languageInput: string) => Promise<void>
  switchAccount: (accountId: number) => Promise<void>
  createAccount: (input: CreateAccountPayload) => Promise<UserAccount | null>
  updateAccount: (
    accountId: number,
    patch: Partial<{ displayName: string; avatarColor: string; nativeLanguage: string; targetLanguage: string }>
  ) => Promise<void>
  deleteAccount: (accountId: number) => Promise<void>
  completeOnboarding: () => Promise<void>
  openNewAccountModal: () => void
  closeOnboardingModal: () => void
}

let inFlightSettingsPromise: Promise<void> | null = null

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  accounts: [],
  activeAccount: null,
  languageTracks: [],
  onboardingOpen: false,
  onboardingMode: 'initial',
  workspaceVersion: 0,
  loading: false,
  switching: false,

  loadAccountContext: async () => {
    if (!window.api?.listAccounts) return
    try {
      const [accounts, activeAccount, languageTracks] = await Promise.all([
        window.api.listAccounts(),
        window.api.getActiveAccount(),
        window.api.getLanguageTracks()
      ])
      set({
        accounts: Array.isArray(accounts) ? accounts : [],
        activeAccount: activeAccount || null,
        languageTracks: Array.isArray(languageTracks) ? languageTracks : []
      })
    } catch (err) {
      console.error('Failed to load account context:', err)
    }
  },

  loadSettings: async () => {
    if (inFlightSettingsPromise) return inFlightSettingsPromise
    inFlightSettingsPromise = (async () => {
      try {
        set({ loading: true })
        if (window.api) {
          const [loaded, accounts, activeAccount, languageTracks] = await Promise.all([
            window.api.getAllSettings(),
            window.api.listAccounts?.().catch(() => []) ?? Promise.resolve([]),
            window.api.getActiveAccount?.().catch(() => null) ?? Promise.resolve(null),
            window.api.getLanguageTracks?.().catch(() => []) ?? Promise.resolve([])
          ])
          const merged = { ...DEFAULT_SETTINGS, ...loaded }
          const needsOnboarding = merged.onboardingCompleted === false
          set({
            settings: merged,
            accounts: Array.isArray(accounts) ? accounts : [],
            activeAccount: activeAccount || null,
            languageTracks: Array.isArray(languageTracks) ? languageTracks : [],
            onboardingOpen: needsOnboarding,
            onboardingMode: needsOnboarding ? 'initial' : 'new-account'
          })
        }
      } catch (err) {
        console.error('Failed to load settings:', err)
      } finally {
        set({ loading: false })
        inFlightSettingsPromise = null
      }
    })()
    return inFlightSettingsPromise
  },

  refreshWorkspace: async () => {
    if (!window.api) return
    try {
      const [loaded, accounts, activeAccount, languageTracks] = await Promise.all([
        window.api.getAllSettings(),
        window.api.listAccounts?.().catch(() => []) ?? Promise.resolve([]),
        window.api.getActiveAccount?.().catch(() => null) ?? Promise.resolve(null),
        window.api.getLanguageTracks?.().catch(() => []) ?? Promise.resolve([])
      ])
      const merged = { ...DEFAULT_SETTINGS, ...loaded }
      set((state) => ({
        settings: merged,
        accounts: Array.isArray(accounts) ? accounts : [],
        activeAccount: activeAccount || null,
        languageTracks: Array.isArray(languageTracks) ? languageTracks : [],
        workspaceVersion: state.workspaceVersion + 1
      }))

      // Reactively reset and reload word/stats stores for the new scope
      const wordStore = useWordStore.getState()
      const statsStore = useStatsStore.getState()
      await Promise.all([
        wordStore.loadTodayWords(merged.dailyNewWordsGoal, merged.selectedLevel),
        wordStore.loadDueReviews(),
        wordStore.searchLibrary('', 'ALL', 'ALL', 'ALL', 'ALL'),
        statsStore.loadStats()
      ])
    } catch (err) {
      console.error('Failed to refresh workspace:', err)
    }
  },

  updateSetting: async (key, value) => {
    try {
      set((state) => ({
        settings: { ...state.settings, [key]: value }
      }))
      if (window.api) {
        await window.api.setSetting(key, String(value))
      }
      if (key === 'targetLanguage') {
        await get().refreshWorkspace()
        return
      }
      if (key === 'nativeLanguage') {
        await get().loadAccountContext()
      }
      if (key === 'dailyNewWordsGoal' || key === 'selectedLevel') {
        const { dailyNewWordsGoal, selectedLevel } = get().settings
        useWordStore.getState().loadTodayWords(dailyNewWordsGoal, selectedLevel)
      }
    } catch (err) {
      console.error('Failed to update setting:', err)
    }
  },

  switchTargetLanguage: async (languageInput) => {
    if (!window.api?.switchTargetLanguage) return
    try {
      set({ switching: true })
      await window.api.switchTargetLanguage(languageInput)
      await get().refreshWorkspace()
    } catch (err) {
      console.error('Failed to switch target language:', err)
    } finally {
      set({ switching: false })
    }
  },

  switchAccount: async (accountId) => {
    if (!window.api?.switchAccount) return
    try {
      set({ switching: true })
      await window.api.switchAccount(accountId)
      await get().refreshWorkspace()
      set({ onboardingOpen: false })
    } catch (err) {
      console.error('Failed to switch account:', err)
    } finally {
      set({ switching: false })
    }
  },

  createAccount: async (input) => {
    if (!window.api?.createAccount) return null
    try {
      set({ switching: true })
      const created = await window.api.createAccount(input)
      await get().refreshWorkspace()
      set({ onboardingOpen: false })
      return created
    } catch (err) {
      console.error('Failed to create account:', err)
      return null
    } finally {
      set({ switching: false })
    }
  },

  updateAccount: async (accountId, patch) => {
    if (!window.api?.updateAccount) return
    try {
      await window.api.updateAccount(accountId, patch)
      await get().refreshWorkspace()
    } catch (err) {
      console.error('Failed to update account:', err)
    }
  },

  deleteAccount: async (accountId) => {
    if (!window.api?.deleteAccount) return
    await window.api.deleteAccount(accountId)
    await get().refreshWorkspace()
  },

  completeOnboarding: async () => {
    if (window.api?.completeOnboarding) {
      await window.api.completeOnboarding()
    }
    set((state) => ({
      onboardingOpen: false,
      settings: { ...state.settings, onboardingCompleted: true }
    }))
    await get().refreshWorkspace()
  },

  openNewAccountModal: () => set({ onboardingOpen: true, onboardingMode: 'new-account' }),
  closeOnboardingModal: () => set({ onboardingOpen: false })
}))
