import { create } from 'zustand'
import { useStatsStore } from './useStatsStore'
import { useSettingsStore } from './useSettingsStore'

export type TimerMode = 'focus' | 'break'
export type TimerStatus = 'idle' | 'running' | 'paused'

interface TimerState {
  mode: TimerMode
  durationMinutes: number
  secondsLeft: number
  status: TimerStatus
  elapsedInCurrentMinute: number
  wordsStudiedInSprint: number
  completedSprints: number

  setPreset: (mode: TimerMode, minutes: number, persist?: boolean) => void
  syncWithSettings: (focusMins: number, breakMins: number) => void
  start: () => void
  pause: () => void
  reset: () => void
  tick: () => void
  incrementWordsStudied: () => void
}

let timerInterval: ReturnType<typeof setInterval> | null = null

function playCompletionBell(): void {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(660, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15)
    gain.gain.setValueAtTime(0.08, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.75)
    window.setTimeout(() => {
      ctx.close().catch(() => {})
    }, 850)
  } catch {
    // Ignore audio context restrictions
  }
}

export const useTimerStore = create<TimerState>((set, get) => ({
  mode: 'focus',
  durationMinutes: 25,
  secondsLeft: 25 * 60,
  status: 'idle',
  elapsedInCurrentMinute: 0,
  wordsStudiedInSprint: 0,
  completedSprints: 0,

  setPreset: (mode, minutes, persist = true) => {
    const clamped = Math.max(1, Math.min(120, Math.round(minutes) || 25))
    if (timerInterval) {
      clearInterval(timerInterval)
      timerInterval = null
    }
    set({
      mode,
      durationMinutes: clamped,
      secondsLeft: clamped * 60,
      status: 'idle',
      elapsedInCurrentMinute: 0
    })
    if (persist) {
      useSettingsStore
        .getState()
        .updateSetting(mode === 'focus' ? 'focusMinutes' : 'breakMinutes', clamped)
    }
  },

  syncWithSettings: (focusMins, breakMins) => {
    const { status, mode } = get()
    if (status !== 'idle') return
    const targetMins = mode === 'focus' ? focusMins : breakMins
    if (targetMins > 0 && targetMins !== get().durationMinutes) {
      set({
        durationMinutes: targetMins,
        secondsLeft: targetMins * 60
      })
    }
  },

  start: () => {
    const { status } = get()
    if (status === 'running') return
    if (timerInterval) clearInterval(timerInterval)

    set({ status: 'running' })
    timerInterval = setInterval(() => {
      get().tick()
    }, 1000)
  },

  pause: () => {
    if (timerInterval) {
      clearInterval(timerInterval)
      timerInterval = null
    }
    set({ status: 'paused' })
  },

  reset: () => {
    if (timerInterval) {
      clearInterval(timerInterval)
      timerInterval = null
    }
    const { durationMinutes } = get()
    set({
      secondsLeft: durationMinutes * 60,
      status: 'idle',
      elapsedInCurrentMinute: 0
    })
  },

  tick: () => {
    const state = get()
    if (state.status !== 'running') return

    const nextSeconds = state.secondsLeft - 1
    let nextElapsed = state.elapsedInCurrentMinute + 1

    // Persist 1 completed focus minute in SQLite daily_stats
    if (state.mode === 'focus' && nextElapsed >= 60) {
      nextElapsed = 0
      if (window.api?.logStudyMinutes) {
        window.api.logStudyMinutes(1).then(() => {
          useStatsStore.getState().loadStats()
        }).catch(() => {})
      }
    }

    if (nextSeconds <= 0) {
      if (timerInterval) {
        clearInterval(timerInterval)
        timerInterval = null
      }
      playCompletionBell()

      const wasFocus = state.mode === 'focus'
      const saved = useSettingsStore.getState().settings
      const nextMode: TimerMode = wasFocus ? 'break' : 'focus'
      const nextMinutes = wasFocus ? saved.breakMinutes || 5 : saved.focusMinutes || 25

      set({
        mode: nextMode,
        durationMinutes: nextMinutes,
        secondsLeft: nextMinutes * 60,
        status: 'idle',
        elapsedInCurrentMinute: 0,
        completedSprints: wasFocus ? state.completedSprints + 1 : state.completedSprints
      })
      return
    }

    set({
      secondsLeft: nextSeconds,
      elapsedInCurrentMinute: nextElapsed
    })
  },

  incrementWordsStudied: () => {
    const { status, mode } = get()
    if (status === 'running' && mode === 'focus') {
      set((s) => ({ wordsStudiedInSprint: s.wordsStudiedInSprint + 1 }))
    }
  }
}))
