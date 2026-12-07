import { app, BrowserWindow } from 'electron'
import { createMainWindow } from './window'
import { initDatabase, closeDatabase } from './database/connection'
import { runMigrations } from './database/migrations'
import { seedIfEmpty } from './database/seed'
import { registerIpcHandlers } from './ipc'
import { createTray } from './tray'
import { scheduleReminders } from './notifications'
import { registerQuickCaptureShortcut, unregisterAllShortcuts } from './shortcuts'
import { setupAutoUpdater, checkUpdate } from './services/updaterService'
import { getSetting } from './database/repositories/settingsRepo'

let mainWindow: BrowserWindow | null = null

if (process.platform === 'win32') {
  app.setAppUserModelId('com.lexilearn.app')
}

// Prevent duplicate heavy Electron + SQLite instances on PC
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    initDatabase()
    runMigrations()
    seedIfEmpty()
    registerIpcHandlers()

    mainWindow = createMainWindow()

    // Defer secondary desktop integrations so the window paints immediately
    setImmediate(() => {
      if (!mainWindow || mainWindow.isDestroyed()) return
      createTray(mainWindow)
      scheduleReminders(mainWindow)
      registerQuickCaptureShortcut()
      setupAutoUpdater(() => mainWindow)
    })

    setTimeout(() => {
      try {
        const autoCheck = getSetting('autoCheckUpdates')
        if (autoCheck !== 'false') {
          checkUpdate(false, mainWindow)
        }
      } catch {
        // Ignore background check failure
      }
    }, 3500)

    // Periodic 4-hour background OTA update check
    setInterval(() => {
      try {
        const autoCheck = getSetting('autoCheckUpdates')
        if (autoCheck !== 'false') {
          checkUpdate(false, mainWindow)
        }
      } catch {
        // Ignore background check failure
      }
    }, 4 * 60 * 60 * 1000)

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow()
      }
    })
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    closeDatabase()
    app.quit()
  }
})

app.on('before-quit', () => {
  unregisterAllShortcuts()
  closeDatabase()
})
