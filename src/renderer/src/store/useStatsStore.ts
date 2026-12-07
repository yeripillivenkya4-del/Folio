import { create } from 'zustand'
import { StatsOverview, DailyStat, Achievement, ReviewForecastData } from '../../../shared/types'

interface StatsState {
  overview: StatsOverview | null
  dailyActivity: DailyStat[]
  statusDistribution: { status: string; count: number }[]
  achievements: Achievement[]
  reviewForecast: ReviewForecastData | null
  loading: boolean
  loadStats: () => Promise<void>
}

let inFlightStatsPromise: Promise<void> | null = null

export const useStatsStore = create<StatsState>((set) => ({
  overview: null,
  dailyActivity: [],
  statusDistribution: [],
  achievements: [],
  reviewForecast: null,
  loading: false,

  loadStats: async () => {
    if (inFlightStatsPromise) return inFlightStatsPromise

    inFlightStatsPromise = (async () => {
      try {
        set({ loading: true })
        if (window.api) {
          const [overview, dailyActivity, statusDistribution, achievements, reviewForecast] = await Promise.all([
            window.api.getStats(),
            window.api.getDailyActivity(28),
            window.api.getStatusDistribution(),
            window.api.getAchievements(),
            window.api.getReviewForecast ? window.api.getReviewForecast() : Promise.resolve(null)
          ])
          set({ overview, dailyActivity, statusDistribution, achievements, reviewForecast })
        }
      } catch (err) {
        console.error('Failed to load stats:', err)
      } finally {
        set({ loading: false })
        inFlightStatsPromise = null
      }
    })()

    return inFlightStatsPromise
  }
}))
