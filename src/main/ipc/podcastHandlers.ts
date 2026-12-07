import { ipcMain } from 'electron'
import { CH } from '../../shared/channels'
import {
  deletePodcastEpisode,
  generatePodcastEpisode,
  listPodcastEpisodes
} from '../services/podcastService'

export function registerPodcastHandlers(): void {
  ipcMain.handle(
    CH.PODCAST_GENERATE,
    async (_event, payload: { topic?: string; level?: string; useDueWords?: boolean }) => {
      return generatePodcastEpisode(payload || {})
    }
  )

  ipcMain.handle(CH.PODCAST_LIST, () => {
    return listPodcastEpisodes()
  })

  ipcMain.handle(CH.PODCAST_DELETE, (_event, id: number) => {
    return deletePodcastEpisode(id)
  })
}
