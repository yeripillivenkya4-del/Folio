import { useState, useRef, useEffect, useCallback } from 'react'

export function useVoiceRecorder() {
  const [isRecording, setIsRecording] = useState(false)
  const [isPlayingBack, setIsPlayingBack] = useState(false)
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null)
  const [levels, setLevels] = useState<number[]>(new Array(10).fill(15))
  const [micError, setMicError] = useState<string | null>(null)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const rafRef = useRef<number | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)

  const cleanupStream = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
  }, [])

  const clearRecording = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current = null
    }
    setIsPlayingBack(false)
    setRecordingUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
    setMicError(null)
  }, [])

  useEffect(() => {
    return () => {
      cleanupStream()
      if (audioRef.current) audioRef.current.pause()
      setRecordingUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev)
        return null
      })
    }
  }, [cleanupStream])

  const startRecording = async () => {
    try {
      setMicError(null)
      clearRecording()

      if (!navigator.mediaDevices?.getUserMedia) {
        setMicError('Microphone not available on this device.')
        return
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      chunksRef.current = []

      const recorder = new MediaRecorder(stream)
      mediaRecorderRef.current = recorder

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data)
        }
      }

      recorder.onstop = () => {
        cleanupStream()
        setIsRecording(false)
        setLevels(new Array(10).fill(15))
        if (chunksRef.current.length > 0) {
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' })
          const url = URL.createObjectURL(blob)
          setRecordingUrl(url)
        }
      }

      // Live visualizer sampling
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
      if (AudioCtx) {
        const ctx = new AudioCtx()
        audioCtxRef.current = ctx
        const source = ctx.createMediaStreamSource(stream)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 32
        source.connect(analyser)
        const dataArray = new Uint8Array(analyser.frequencyBinCount)

        const sample = () => {
          analyser.getByteFrequencyData(dataArray)
          const bars: number[] = []
          for (let i = 0; i < 10; i++) {
            const val = dataArray[i % dataArray.length] || 0
            bars.push(Math.max(15, Math.min(100, Math.round((val / 255) * 100))))
          }
          setLevels(bars)
          rafRef.current = requestAnimationFrame(sample)
        }
        sample()
      }

      recorder.start()
      setIsRecording(true)
    } catch {
      cleanupStream()
      setIsRecording(false)
      setMicError('Microphone permission denied or no mic connected.')
    }
  }

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop()
    } else {
      cleanupStream()
      setIsRecording(false)
    }
  }

  const playRecording = () => {
    if (!recordingUrl) return
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.currentTime = 0
    }
    const audio = new Audio(recordingUrl)
    audioRef.current = audio
    audio.onplay = () => setIsPlayingBack(true)
    audio.onended = () => setIsPlayingBack(false)
    audio.onerror = () => setIsPlayingBack(false)
    audio.play().catch(() => setIsPlayingBack(false))
  }

  return {
    isRecording,
    isPlayingBack,
    hasRecording: Boolean(recordingUrl),
    levels,
    micError,
    startRecording,
    stopRecording,
    playRecording,
    clearRecording
  }
}
