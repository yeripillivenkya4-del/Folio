import { Capacitor } from '@capacitor/core'

export type HapticStyle = 'light' | 'medium' | 'success' | 'warning'

/**
 * Triggers subtle native vibration feedback on Android devices
 * without requiring extra native plugins.
 */
export function triggerHaptic(style: HapticStyle = 'light'): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
  if (!Capacitor.isNativePlatform() && !('ontouchstart' in window)) return

  try {
    switch (style) {
      case 'light':
        navigator.vibrate(10)
        break
      case 'medium':
        navigator.vibrate(20)
        break
      case 'success':
        navigator.vibrate([12, 30, 18])
        break
      case 'warning':
        navigator.vibrate([24, 24, 24])
        break
    }
  } catch {
    // Ignore vibration errors on restricted WebViews
  }
}
