import { describe, it, expect } from 'vitest'
import { calculateNext, statusFor } from '../../src/main/services/srsService'

describe('SM-2 Spaced Repetition Algorithm', () => {
  it('resets repetitions and sets interval to 1 day on recall failure', () => {
    const nextState = calculateNext(
      { repetitions: 4, easeFactor: 2.5, intervalDays: 20 },
      1 // Failed recall
    )
    expect(nextState.repetitions).toBe(0)
    expect(nextState.intervalDays).toBe(1)
  })

  it('grows interval on successful recall', () => {
    const nextState = calculateNext(
      { repetitions: 2, easeFactor: 2.5, intervalDays: 3 },
      4 // Good recall
    )
    expect(nextState.repetitions).toBe(3)
    expect(nextState.intervalDays).toBeGreaterThan(3)
  })

  it('decreases ease factor on difficult recall (quality = 3) but keeps min ease factor 1.3', () => {
    const nextState = calculateNext(
      { repetitions: 1, easeFactor: 1.4, intervalDays: 1 },
      3
    )
    expect(nextState.easeFactor).toBeGreaterThanOrEqual(1.3)
  })

  it('correctly maps status based on repetitions and intervalDays', () => {
    expect(statusFor(0, 1)).toBe('learning')
    expect(statusFor(2, 6)).toBe('review')
    expect(statusFor(5, 22)).toBe('mastered')
  })
})
