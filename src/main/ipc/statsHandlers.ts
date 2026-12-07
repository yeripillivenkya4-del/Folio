import { ipcMain } from 'electron'
import { CH } from '../../shared/channels'
import * as statsRepo from '../database/repositories/statsRepo'

import { MilestoneMetricType } from '../../shared/types'

export function registerStatsHandlers(): void {
  ipcMain.handle(CH.STATS_OVERVIEW, () => {
    return statsRepo.getOverview()
  })

  ipcMain.handle(CH.STATS_STREAK, () => {
    return statsRepo.getStreak()
  })

  ipcMain.handle(CH.STATS_ACTIVITY, (_event, days?: number) => {
    return statsRepo.getDailyActivity(days || 14)
  })

  ipcMain.handle(CH.STATS_DISTRIBUTION, () => {
    return statsRepo.getStatusDistribution()
  })

  ipcMain.handle(CH.STATS_LOG_MINUTES, (_event, minutes: number) => {
    return statsRepo.logStudyMinutes(minutes)
  })

  ipcMain.handle(CH.STATS_FORECAST, () => {
    return statsRepo.getReviewForecast()
  })

  ipcMain.handle(CH.STATS_MODE_BREAKDOWN, () => {
    return statsRepo.getModeStats()
  })

  ipcMain.handle(CH.STATS_DIMENSIONS, () => {
    return statsRepo.getDimensionStats()
  })

  ipcMain.handle(CH.ACHIEVEMENTS_GET, () => {
    return statsRepo.getAchievements()
  })

  ipcMain.handle(CH.PLANS_LIST, () => {
    return statsRepo.getStudyPlans()
  })

  ipcMain.handle(
    CH.PLAN_CREATE,
    (_event, title: string, targetDate: string, targetWords: number, bookName?: string) => {
      return statsRepo.createStudyPlan(title, targetDate, targetWords, bookName || '')
    }
  )

  ipcMain.handle(CH.PLAN_DELETE, (_event, id: number) => {
    return statsRepo.deleteStudyPlan(id)
  })

  ipcMain.handle(CH.MILESTONES_LIST, () => {
    return statsRepo.getCustomMilestones()
  })

  ipcMain.handle(
    CH.MILESTONE_CREATE,
    (_event, title: string, metricType: MilestoneMetricType, targetValue: number) => {
      return statsRepo.createCustomMilestone(title, metricType, targetValue)
    }
  )

  ipcMain.handle(CH.MILESTONE_DELETE, (_event, id: number) => {
    return statsRepo.deleteCustomMilestone(id)
  })
}
