import { globalShortcut, clipboard } from 'electron'
import { getAllSettings } from './database/repositories/settingsRepo'
import { openQuickCaptureWindow } from './window'

export function extractClipboardCaptureCandidate(raw: unknown): string {
  const safeStr = typeof raw === 'string' ? raw : ''
  const trimmed = safeStr.trim()
  if (!trimmed) return ''
  // Clean surrounding punctuation
  const cleaned = trimmed.replace(/^[^a-zA-Z]+|[^a-zA-Z-]+$/g, '')
  const parts = cleaned.split(/\s+/).filter(Boolean)
  if (parts.length === 0) return ''
  if (parts.length <= 2) return parts.join(' ').toLowerCase()
  return parts[0].replace(/[^a-zA-Z-]/g, '').toLowerCase()
}

export function registerQuickCaptureShortcut(): { registered: boolean; shortcut: string } {
  try {
    globalShortcut.unregisterAll()
    const settings = getAllSettings()
    const shortcut = (settings.quickCaptureShortcut || '').trim()
    if (!shortcut) {
      return { registered: false, shortcut: '' }
    }

    const ok = globalShortcut.register(shortcut, () => {
      const clipText = clipboard.readText()
      const candidate = extractClipboardCaptureCandidate(clipText)
      openQuickCaptureWindow(candidate)
    })

    return { registered: ok, shortcut }
  } catch {
    return { registered: false, shortcut: '' }
  }
}

export function unregisterAllShortcuts(): void {
  try {
    globalShortcut.unregisterAll()
  } catch {
    // Ignore in test environments
  }
}
