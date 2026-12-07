import { ipcMain, BrowserWindow } from 'electron'
import { CH } from '../../shared/channels'
import { checkUpdate, getLastStatus, quitAndInstall } from '../services/updaterService'

export function registerUpdaterHandlers(): void {
  ipcMain.handle(CH.UPDATER_CHECK, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    return checkUpdate(true, win)
  })

  ipcMain.handle(CH.UPDATER_GET_STATUS, () => {
    return getLastStatus()
  })

  ipcMain.handle(CH.UPDATER_QUIT_AND_INSTALL, () => {
    quitAndInstall()
    return true
  })
}
