import { autoUpdater } from 'electron-updater'
import { Notification, dialog, app, BrowserWindow } from 'electron'
import path from 'path'
import fs from 'fs'
import { CH } from '../../shared/channels'
import { UpdateStatus } from '../../shared/types'

let lastStatus: UpdateStatus = {
  status: 'idle',
  version: typeof app !== 'undefined' && app?.getVersion ? app.getVersion() : '1.0.0'
}

function sanitizeUpdaterError(rawMsg: string): { friendly: string; isNoRelease: boolean } {
  if (rawMsg.includes('404') || rawMsg.includes('Cannot find latest')) {
    return {
      friendly: 'No published GitHub Releases found yet (or repository is private).',
      isNoRelease: true
    }
  }
  if (rawMsg.includes('net::ERR_') || rawMsg.includes('ENOTFOUND') || rawMsg.includes('ETIMEDOUT')) {
    return { friendly: 'Network connection unavailable.', isNoRelease: false }
  }
  const firstLine = rawMsg.split('\n')[0]?.trim() || 'Could not check for updates.'
  return { friendly: firstLine.slice(0, 140), isNoRelease: false }
}

let isSilentBackgroundCheck = false

export function setupAutoUpdater(getMainWindow: () => BrowserWindow | null): void {
  // Configure electron-updater defaults
  try {
    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true
    autoUpdater.logger = console
  } catch (err) {
    console.warn('[AutoUpdater] Failed to configure autoUpdater options:', err)
  }

  autoUpdater.on('checking-for-update', () => {
    lastStatus = {
      status: 'checking',
      version: typeof app !== 'undefined' && app?.getVersion ? app.getVersion() : '1.0.0'
    }
    if (!isSilentBackgroundCheck) {
      const win = getMainWindow()
      if (win && !win.isDestroyed()) {
        win.webContents.send(CH.UPDATER_STATUS_EVENT, lastStatus)
      }
    }
  })

  autoUpdater.on('update-available', (info) => {
    lastStatus = {
      status: 'available',
      version: info.version,
      releaseDate: info.releaseDate,
      releaseNotes: info.releaseNotes as string | undefined
    }
    const win = getMainWindow()
    if (win && !win.isDestroyed()) {
      win.webContents.send(CH.UPDATER_STATUS_EVENT, lastStatus)
    }

    try {
      if (typeof Notification !== 'undefined' && Notification.isSupported()) {
        const iconPath = path.join(__dirname, '../../resources/icon.png')
        new Notification({
          title: 'Folio Update Available',
          body: `Version ${info.version} is downloading in the background.`,
          icon: fs.existsSync(iconPath) ? iconPath : undefined
        }).show()
      }
    } catch {
      // Ignore notification failures on headless / restricted environments
    }
  })

  autoUpdater.on('download-progress', (progressObj) => {
    lastStatus = {
      status: 'downloading',
      percent: Math.round(progressObj.percent || 0),
      bytesPerSecond: progressObj.bytesPerSecond || 0,
      transferred: progressObj.transferred || 0,
      total: progressObj.total || 0,
      version: lastStatus.version
    }
    const win = getMainWindow()
    if (win && !win.isDestroyed()) {
      win.webContents.send(CH.UPDATER_STATUS_EVENT, lastStatus)
    }
  })

  autoUpdater.on('update-not-available', (info) => {
    lastStatus = {
      status: 'not-available',
      version: info?.version || (typeof app !== 'undefined' && app?.getVersion ? app.getVersion() : '1.0.0')
    }
    if (!isSilentBackgroundCheck) {
      const win = getMainWindow()
      if (win && !win.isDestroyed()) {
        win.webContents.send(CH.UPDATER_STATUS_EVENT, lastStatus)
      }
    }
  })

  autoUpdater.on('error', (err) => {
    const { friendly } = sanitizeUpdaterError(err?.message || '')

    lastStatus = {
      status: 'error',
      error: friendly
    }

    // In silent background checks, never harass the user with connection errors
    if (!isSilentBackgroundCheck) {
      const win = getMainWindow()
      if (win && !win.isDestroyed()) {
        win.webContents.send(CH.UPDATER_STATUS_EVENT, lastStatus)
      }
    }
  })

  autoUpdater.on('update-downloaded', (info) => {
    lastStatus = {
      status: 'downloaded',
      version: info.version,
      releaseNotes: info.releaseNotes as string | undefined
    }
    const win = getMainWindow()
    if (win && !win.isDestroyed()) {
      win.webContents.send(CH.UPDATER_STATUS_EVENT, lastStatus)
    }

    try {
      if (dialog && typeof dialog.showMessageBox === 'function') {
        dialog.showMessageBox(win || undefined as any, {
          type: 'info',
          buttons: ['Restart and Install', 'Later'],
          defaultId: 0,
          cancelId: 1,
          title: 'Update Ready',
          message: `A new version of LexiLearn (${info.version}) has been downloaded.`,
          detail: 'Restart the application now to apply updates.'
        }).then((result) => {
          if (result.response === 0) {
            autoUpdater.quitAndInstall(true, true)
          }
        }).catch(() => {})
      }
    } catch {
      // Ignore dialog errors
    }
  })
}

export async function checkUpdate(manual = false, win: BrowserWindow | null = null): Promise<UpdateStatus> {
  isSilentBackgroundCheck = !manual

  // Development mode safety check
  if (typeof app !== 'undefined' && !app.isPackaged) {
    const devStatus: UpdateStatus = {
      status: 'dev-mode',
      version: app.getVersion ? app.getVersion() : '1.0.0',
      message: 'Running in development mode. Auto-updates connect to GitHub Releases in production builds.'
    }
    lastStatus = devStatus
    if (win && !win.isDestroyed()) {
      win.webContents.send(CH.UPDATER_STATUS_EVENT, devStatus)
    }
    if (manual && win && !win.isDestroyed() && dialog && typeof dialog.showMessageBox === 'function') {
      try {
        dialog.showMessageBox(win, {
          type: 'info',
          title: 'Check for Updates',
          message: 'LexiLearn is running in local development mode.',
          detail: `Version: ${app.getVersion()}\nAutomated releases and differential updates are managed via GitHub Actions.`
        }).catch(() => {})
      } catch {
        // Ignore
      }
    }
    return devStatus
  }

  try {
    const updateYmlPath = path.join(process.resourcesPath || '', 'app-update.yml')
    if (fs.existsSync(updateYmlPath)) {
      await autoUpdater.checkForUpdates()
      return lastStatus
    }
    return { status: 'idle', version: app?.getVersion ? app.getVersion() : '1.0.0' }
  } catch (err: any) {
    const { friendly, isNoRelease } = sanitizeUpdaterError(err?.message || '')
    lastStatus = { status: 'error', error: friendly }
    if (win && !win.isDestroyed()) {
      win.webContents.send(CH.UPDATER_STATUS_EVENT, lastStatus)
    }
    if (manual && win && !win.isDestroyed() && dialog && typeof dialog.showMessageBox === 'function') {
      try {
        dialog.showMessageBox(win, {
          type: isNoRelease ? 'info' : 'error',
          title: isNoRelease ? 'No Updates Found' : 'Update Check Failed',
          message: isNoRelease ? 'No published releases found yet.' : 'Could not connect to the update server.',
          detail: friendly
        }).catch(() => {})
      } catch {
        // Ignore
      }
    }
    return lastStatus
  }
}

export function getLastStatus(): UpdateStatus {
  return lastStatus
}

export function quitAndInstall(): void {
  try {
    autoUpdater.quitAndInstall(true, true)
  } catch (err) {
    console.warn('[AutoUpdater] quitAndInstall failed:', err)
  }
}
