import { ipcMain } from 'electron'
import { CH } from '../../shared/channels'
import {
  analyzeVisualThoughts,
  deleteVisualEntry,
  generateVisualImage,
  listVisualEntries,
  saveVisualEntry,
  searchWebImages
} from '../services/visualStudioService'

export function registerVisualHandlers(): void {
  ipcMain.handle(CH.VISUAL_GENERATE_IMAGE, async (_event, payload: { prompt: string; style?: string }) => {
    return generateVisualImage(payload)
  })

  ipcMain.handle(CH.VISUAL_SEARCH_IMAGES, async (_event, query: string) => {
    return searchWebImages(query)
  })

  ipcMain.handle(
    CH.VISUAL_ANALYZE_THOUGHTS,
    async (
      _event,
      payload: { imageTitle: string; prompt?: string; thoughts: string; targetWords?: string[] }
    ) => {
      return analyzeVisualThoughts(payload)
    }
  )

  ipcMain.handle(CH.VISUAL_LIST_ENTRIES, () => {
    return listVisualEntries()
  })

  ipcMain.handle(CH.VISUAL_SAVE_ENTRY, (_event, payload) => {
    return saveVisualEntry(payload)
  })

  ipcMain.handle(CH.VISUAL_DELETE_ENTRY, (_event, id: number) => {
    return deleteVisualEntry(id)
  })
}
