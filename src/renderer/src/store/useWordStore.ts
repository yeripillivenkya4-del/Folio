import { create } from 'zustand'
import { Word } from '../../../shared/types'
import { useStatsStore } from './useStatsStore'
import { useTimerStore } from './useTimerStore'

interface WordState {
  todayWords: Word[]
  dueReviews: Word[]
  libraryWords: Word[]
  searchQuery: string
  selectedLevel: string
  selectedStatus: string
  selectedPack: string
  selectedChapter: string
  loadingToday: boolean
  loadingDue: boolean
  loadingLibrary: boolean

  loadTodayWords: (limit?: number, level?: string, chapter?: string, pack?: string) => Promise<void>
  loadDueReviews: () => Promise<void>
  searchLibrary: (query?: string, level?: string, status?: string, pack?: string, chapter?: string) => Promise<void>
  addWord: (wordData: Partial<Word>) => Promise<Word | null>
  updateWord: (wordData: Partial<Word> & { id: number }) => Promise<Word | null>
  deleteWord: (id: number) => Promise<boolean>
  toggleFavorite: (id: number) => Promise<boolean>
  submitReview: (wordId: number, quality: number, mode?: string) => Promise<any>
}

let inFlightDuePromise: Promise<void> | null = null
let searchSeq = 0

export const useWordStore = create<WordState>((set, get) => ({
  todayWords: [],
  dueReviews: [],
  libraryWords: [],
  searchQuery: '',
  selectedLevel: 'ALL',
  selectedStatus: 'ALL',
  selectedPack: 'ALL',
  selectedChapter: 'ALL',
  loadingToday: false,
  loadingDue: false,
  loadingLibrary: false,

  loadTodayWords: async (limit = 10, level, chapter, pack) => {
    try {
      set({ loadingToday: true })
      if (window.api) {
        const words = await window.api.getTodayWords(limit, level, chapter, pack)
        set({ todayWords: words })
      }
    } catch (err) {
      console.error('Failed to load today words:', err)
    } finally {
      set({ loadingToday: false })
    }
  },

  loadDueReviews: async () => {
    if (inFlightDuePromise) return inFlightDuePromise
    inFlightDuePromise = (async () => {
      try {
        set({ loadingDue: true })
        if (window.api) {
          const words = await window.api.getDueReviews()
          set({ dueReviews: words })
        }
      } catch (err) {
        console.error('Failed to load due reviews:', err)
      } finally {
        set({ loadingDue: false })
        inFlightDuePromise = null
      }
    })()
    return inFlightDuePromise
  },

  searchLibrary: async (query, level, status, pack, chapter) => {
    const reqSeq = ++searchSeq
    try {
      const q = query !== undefined ? query : get().searchQuery
      const l = level !== undefined ? level : get().selectedLevel
      const s = status !== undefined ? status : get().selectedStatus
      const p = pack !== undefined ? pack : get().selectedPack
      const c = chapter !== undefined ? chapter : get().selectedChapter

      set({
        loadingLibrary: true,
        searchQuery: q,
        selectedLevel: l,
        selectedStatus: s,
        selectedPack: p,
        selectedChapter: c
      })

      if (window.api) {
        const words = await window.api.searchWords(q, l, s, p, c)
        if (reqSeq === searchSeq) {
          set({ libraryWords: words })
        }
      }
    } catch (err) {
      console.error('Failed to search words library:', err)
    } finally {
      set({ loadingLibrary: false })
    }
  },

  addWord: async (wordData) => {
    try {
      if (window.api) {
        const created = await window.api.addWord(wordData)
        // Refresh library
        get().searchLibrary()
        return created
      }
      return null
    } catch (err) {
      console.error('Failed to add word:', err)
      return null
    }
  },

  updateWord: async (wordData) => {
    try {
      if (window.api) {
        const updated = await window.api.updateWord(wordData)
        get().searchLibrary()
        return updated
      }
      return null
    } catch (err) {
      console.error('Failed to update word:', err)
      return null
    }
  },

  deleteWord: async (id) => {
    try {
      if (window.api) {
        const success = await window.api.deleteWord(id)
        if (success) {
          set((state) => ({
            libraryWords: state.libraryWords.filter(w => w.id !== id),
            dueReviews: state.dueReviews.filter(w => w.id !== id),
            todayWords: state.todayWords.filter(w => w.id !== id)
          }))
        }
        return success
      }
      return false
    } catch (err) {
      console.error('Failed to delete word:', err)
      return false
    }
  },

  toggleFavorite: async (id) => {
    try {
      if (window.api) {
        const isFav = await window.api.toggleFavorite(id)
        const updateFav = (w: Word) => (w.id === id ? { ...w, is_favorite: isFav ? 1 : 0 } : w)
        set((state) => ({
          libraryWords: state.libraryWords.map(updateFav),
          todayWords: state.todayWords.map(updateFav),
          dueReviews: state.dueReviews.map(updateFav)
        }))
        useStatsStore.getState().loadStats()
        return isFav
      }
      return false
    } catch (err) {
      console.error('Failed to toggle favorite:', err)
      return false
    }
  },

  submitReview: async (wordId, quality, mode = 'flashcard') => {
    try {
      if (window.api) {
        const result = await window.api.submitReview(wordId, quality, mode)
        // Reactive real-time local state update across all active lists
        set((state) => ({
          dueReviews: state.dueReviews.filter(w => w.id !== wordId),
          todayWords: state.todayWords.map(w => (w.id === wordId ? { ...w, ...result } : w)),
          libraryWords: state.libraryWords.map(w => (w.id === wordId ? { ...w, ...result } : w))
        }))

        // Refresh stats across all screens in real-time
        useStatsStore.getState().loadStats()
        useTimerStore.getState().incrementWordsStudied()

        return result
      }
      return null
    } catch (err) {
      console.error('Failed to submit review:', err)
      return null
    }
  }
}))
