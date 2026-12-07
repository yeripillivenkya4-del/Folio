import { Capacitor } from '@capacitor/core'

export function isCapacitorNative(): boolean {
  try {
    return Capacitor.isNativePlatform()
  } catch {
    return false
  }
}

export function isDesktopElectron(): boolean {
  if (typeof window === 'undefined') return false
  return Boolean((window as any).__LEXILEARN_ELECTRON__) || (Boolean(window.api) && !isCapacitorNative() && !navigator.userAgent.includes('Android'))
}
