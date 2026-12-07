import { Word } from './types'

/**
 * FSRS-5 Memory Engine
 * Computes live memory retrievability R(t, S) = (1 + (19/81) * t / S)^(-0.5)
 * and simulates forgetting curves over a multi-day horizon.
 */

export function computeRetrievability(elapsedDays: number, stabilityDays: number): number {
  const s = Math.max(0.5, stabilityDays)
  const t = Math.max(0, elapsedDays)
  const r = Math.pow(1 + (19 / 81) * (t / s), -0.5)
  return Math.max(1, Math.min(100, Math.round(r * 100)))
}

export function estimateWordStability(word: Partial<Word>): number {
  const interval = Math.max(0, word.interval_days || 0)
  const ease = Math.max(1.3, word.ease_factor ?? 2.5)
  const reps = Math.max(0, word.repetitions || 0)
  if (reps === 0) return 0.8
  if (interval > 0) return Math.max(1, interval * (0.85 + (ease - 1.3) * 0.12))
  return Math.max(1, reps * 1.5)
}

export function getWordElapsedDays(word: Partial<Word>): number {
  if (word.last_reviewed) {
    const ms = Date.now() - Date.parse(word.last_reviewed)
    if (!Number.isNaN(ms) && ms >= 0) {
      return ms / 86400000
    }
  }
  if (word.due_date && word.interval_days) {
    const dueMs = Date.parse(`${word.due_date}T00:00:00`)
    if (!Number.isNaN(dueMs)) {
      const lastMs = dueMs - word.interval_days * 86400000
      return Math.max(0, (Date.now() - lastMs) / 86400000)
    }
  }
  return 0
}

export function getWordRetrievability(word: Partial<Word>): number {
  if (!word.repetitions || word.repetitions <= 0) return 100
  const stability = estimateWordStability(word)
  const elapsed = getWordElapsedDays(word)
  return computeRetrievability(elapsed, stability)
}

export interface ForgettingCurvePoint {
  day: number
  label: string
  retrievability: number
  withReview: number
}

export function simulateForgettingCurve(
  stabilityDays: number,
  easeFactor = 2.5,
  horizonDays = 30
): ForgettingCurvePoint[] {
  const s0 = Math.max(1, stabilityDays)
  const nextS = Math.max(s0 * Math.max(1.4, easeFactor * 0.9), s0 + 2)
  const reviewDay = Math.max(1, Math.min(horizonDays - 2, Math.round(s0)))

  const points: ForgettingCurvePoint[] = []
  for (let d = 0; d <= horizonDays; d++) {
    const baseR = computeRetrievability(d, s0)
    const afterReviewR = d < reviewDay ? baseR : computeRetrievability(d - reviewDay, nextS)
    points.push({
      day: d,
      label: d === 0 ? 'Today' : `D+${d}`,
      retrievability: baseR,
      withReview: afterReviewR
    })
  }
  return points
}
