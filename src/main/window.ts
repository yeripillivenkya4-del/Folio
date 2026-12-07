import { app, BrowserWindow, nativeImage, shell, nativeTheme } from 'electron'
import { join } from 'path'
import fs from 'fs'
import { getSetting } from './database/repositories/settingsRepo'
import { CH } from '../shared/channels'

let floatingWidgetWindow: BrowserWindow | null = null
let quickCaptureWindow: BrowserWindow | null = null
let pendingCaptureWord = ''

function getAppIconPath(): string {
  const iconFile = process.platform === 'win32' ? 'icon.ico' : 'icon.png'
  const candidates = [
    join(process.resourcesPath || '', 'resources', iconFile),
    join(app.getAppPath(), 'resources', iconFile),
    join(__dirname, '../../resources', iconFile),
    join(process.cwd(), 'resources', iconFile),
    join(__dirname, '../../resources/icon.png'),
    join(process.cwd(), 'resources/icon.png')
  ]
  return candidates.find((p) => p && fs.existsSync(p)) || candidates[2]
}

function resolveStartupBg(): string {
  try {
    const savedTheme = getSetting('theme')
    const isLight =
      savedTheme === 'light' ||
      (savedTheme === 'system' && !nativeTheme.shouldUseDarkColors)
    return isLight ? '#FAF8F5' : '#0C0E0D'
  } catch {
    return '#0C0E0D'
  }
}

export function createMainWindow(): BrowserWindow {
  const iconPath = getAppIconPath()
  const hasIcon = Boolean(iconPath && fs.existsSync(iconPath))
  const win = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 940,
    minHeight: 640,
    icon: hasIcon ? iconPath : undefined,
    show: false,
    frame: false, // Custom sleek titlebar
    titleBarStyle: 'hidden',
    autoHideMenuBar: true,
    backgroundColor: resolveStartupBg(),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  if (hasIcon && process.platform === 'win32') {
    try {
      win.setIcon(iconPath)
      win.setAppDetails({
        appId: 'com.lexilearn.app',
        appIconPath: iconPath,
        appIconIndex: 0,
        relaunchDisplayName: 'LexiLearn'
      })
    } catch {
      // Ignore if unsupported
    }
  }

  win.on('ready-to-show', () => {
    if (hasIcon) {
      try {
        win.setIcon(iconPath)
      } catch {
        // Ignore
      }
    }
    win.show()
  })

  win.on('closed', () => {
    if (floatingWidgetWindow && !floatingWidgetWindow.isDestroyed()) {
      floatingWidgetWindow.close()
      floatingWidgetWindow = null
    }
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return win
}

export function toggleFloatingWidget(): { isOpen: boolean } {
  if (floatingWidgetWindow && !floatingWidgetWindow.isDestroyed()) {
    floatingWidgetWindow.close()
    floatingWidgetWindow = null
    return { isOpen: false }
  }

  floatingWidgetWindow = new BrowserWindow({
    width: 350,
    height: 270,
    minWidth: 320,
    minHeight: 240,
    icon: getAppIconPath(),
    resizable: true,
    alwaysOnTop: true,
    frame: false,
    titleBarStyle: 'hidden',
    autoHideMenuBar: true,
    backgroundColor: resolveStartupBg(),
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  floatingWidgetWindow.once('ready-to-show', () => {
    floatingWidgetWindow?.show()
  })

  floatingWidgetWindow.on('closed', () => {
    floatingWidgetWindow = null
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    floatingWidgetWindow.loadURL(`${process.env.ELECTRON_RENDERER_URL}#/widget`)
  } else {
    floatingWidgetWindow.loadFile(join(__dirname, '../renderer/index.html'), {
      hash: 'widget'
    })
  }

  return { isOpen: true }
}

export function closeFloatingWidget(): void {
  if (floatingWidgetWindow && !floatingWidgetWindow.isDestroyed()) {
    floatingWidgetWindow.close()
    floatingWidgetWindow = null
  }
}

export function getPendingCaptureWord(): string {
  return pendingCaptureWord
}

export function openQuickCaptureWindow(initialWord = ''): void {
  pendingCaptureWord = (initialWord || '').trim()

  if (quickCaptureWindow && !quickCaptureWindow.isDestroyed()) {
    quickCaptureWindow.show()
    quickCaptureWindow.focus()
    quickCaptureWindow.webContents.send(CH.CAPTURE_EVENT_WORD, pendingCaptureWord)
    return
  }

  quickCaptureWindow = new BrowserWindow({
    width: 460,
    height: 510,
    minWidth: 400,
    minHeight: 420,
    icon: getAppIconPath(),
    resizable: true,
    alwaysOnTop: true,
    frame: false,
    titleBarStyle: 'hidden',
    autoHideMenuBar: true,
    backgroundColor: resolveStartupBg(),
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  quickCaptureWindow.once('ready-to-show', () => {
    quickCaptureWindow?.show()
    quickCaptureWindow?.focus()
  })

  quickCaptureWindow.on('closed', () => {
    quickCaptureWindow = null
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    quickCaptureWindow.loadURL(`${process.env.ELECTRON_RENDERER_URL}#/capture`)
  } else {
    quickCaptureWindow.loadFile(join(__dirname, '../renderer/index.html'), {
      hash: 'capture'
    })
  }
}

export function closeQuickCaptureWindow(): void {
  if (quickCaptureWindow && !quickCaptureWindow.isDestroyed()) {
    quickCaptureWindow.close()
    quickCaptureWindow = null
  }
}
