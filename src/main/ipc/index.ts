import { registerWordHandlers } from './wordHandlers'
import { registerReviewHandlers } from './reviewHandlers'
import { registerStatsHandlers } from './statsHandlers'
import { registerSettingsHandlers } from './settingsHandlers'
import { registerUpdaterHandlers } from './updaterHandlers'
import { registerVisualHandlers } from './visualHandlers'
import { registerPodcastHandlers } from './podcastHandlers'

export function registerIpcHandlers(): void {
  registerWordHandlers()
  registerReviewHandlers()
  registerStatsHandlers()
  registerSettingsHandlers()
  registerUpdaterHandlers()
  registerVisualHandlers()
  registerPodcastHandlers()
}
