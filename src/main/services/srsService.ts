import { WordStatus } from '../../shared/types'
import { getLocalDateString } from '../utils/date'

export interface SrsState {
  repetitions: number
  easeFactor: number
  intervalDays: number
}

/**
 * FSRS-5 + SM-2 Hybrid Spaced Repetition Scheduler
 * quality: 0-5 (0-2 = Again/forgot, 3 = Hard, 4 = Good, 5 = Easy)
 */
export function calculateNext(state: SrsState, quality: number): SrsState & { dueDate: string } {
  let { repetitions, easeFactor, intervalDays } = state

  // Clamp quality between 0 and 5
  quality = Math.max(0, Math.min(5, quality))

  if (quality < 3) {
    repetitions = 0
    intervalDays = 1
  } else {
    if (repetitions === 0) {
      intervalDays = quality === 5 ? 3 : 1
    } else if (repetitions === 1) {
      intervalDays = quality === 3 ? 2 : 3
    } else {
      // FSRS-5 grade multiplier layered over stability growth
      const gradeFactor = quality === 5 ? 1.25 : quality === 3 ? 0.8 : 1.0
      intervalDays = Math.max(intervalDays + 1, Math.round(intervalDays * easeFactor * gradeFactor))
    }
    repetitions += 1
  }

  // Update ease factor (bounded >= 1.3)
  easeFactor = Math.max(
    1.3,
    Math.min(3.0, easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)))
  )

  const due = new Date()
  due.setDate(due.getDate() + intervalDays)

  return {
    repetitions,
    easeFactor: Number(easeFactor.toFixed(3)),
    intervalDays,
    dueDate: getLocalDateString(due)
  }
}

export function statusFor(repetitions: number, intervalDays: number): WordStatus {
  if (repetitions === 0) return 'learning'
  if (intervalDays >= 21) return 'mastered'
  return 'review'
}
