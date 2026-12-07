import { Tray, Menu, BrowserWindow, app, nativeImage } from 'electron'
import { join } from 'path'
import { existsSync } from 'fs'
import { openQuickCaptureWindow } from './window'

let tray: Tray | null = null

export function createTray(win: BrowserWindow): Tray | null {
  try {
    const possiblePaths = [
      join(__dirname, '../../resources/tray.png'),
      join(app.getAppPath(), 'resources/tray.png'),
      join(process.cwd(), 'resources/tray.png')
    ]
    const iconPath = possiblePaths.find(p => existsSync(p))
    if (!iconPath) return null

    const icon = nativeImage.createFromPath(iconPath)
    tray = new Tray(icon)
    tray.setToolTip('Folio — Vocabulary & Language Studio')

    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'Open Folio',
        click: () => {
          win.show()
          win.focus()
        }
      },
      {
        label: 'Quick Capture Word',
        click: () => {
          openQuickCaptureWindow()
        }
      },
      { type: 'separator' },
      {
        label: 'Quit Folio',
        click: () => {
          app.quit()
        }
      }
    ])

    tray.setContextMenu(contextMenu)
    tray.on('click', () => {
      if (win.isVisible()) {
        win.focus()
      } else {
        win.show()
      }
    })

    return tray
  } catch (err) {
    console.error('Failed to create tray:', err)
    return null
  }
}
