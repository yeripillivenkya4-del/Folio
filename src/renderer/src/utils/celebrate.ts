import { triggerHaptic } from '../mobile/haptics'

/**
 * Fires a subtle botanical-themed confetti burst and haptic success pulse
 * without loading canvas-confetti until a milestone is reached.
 */
export async function celebrateCompletion(): Promise<void> {
  triggerHaptic('success')
  try {
    const mod = await import('canvas-confetti')
    const confetti = mod.default
    confetti({
      particleCount: 55,
      spread: 62,
      origin: { y: 0.72 },
      colors: ['#4E9F6E', '#2D5A3D', '#E8AC46', '#5EB1D4']
    })
  } catch {
    // Ignore if canvas-confetti fails in restricted environments
  }
}
