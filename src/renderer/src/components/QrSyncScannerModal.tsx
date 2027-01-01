import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, QrCode, Upload, Camera } from 'lucide-react'
import jsQR from 'jsqr'
import { triggerHaptic } from '../mobile/haptics'

interface QrSyncScannerModalProps {
  isOpen: boolean
  onClose: () => void
  onDetected: (payload: { url: string; urls: string[]; pin: string }) => void
}

function parseSyncQrPayload(raw: string): { url: string; urls: string[]; pin: string } | null {
  const clean = (raw || '').trim()
  if (!clean) return null

  try {
    const parsed = JSON.parse(clean) as { type?: string; url?: string; urls?: string[]; pin?: string }
    if (parsed?.type === 'folio-sync' && (parsed.url || parsed.urls?.length) && parsed.pin) {
      const urls = Array.isArray(parsed.urls) && parsed.urls.length > 0 ? parsed.urls : [parsed.url!]
      return { url: parsed.url || urls[0], urls, pin: String(parsed.pin).trim() }
    }
  } catch {
    // Try URL format
  }

  try {
    if (clean.startsWith('folio-sync://')) {
      const u = new URL(clean)
      const target = u.searchParams.get('url') || ''
      const pin = u.searchParams.get('pin') || ''
      if (target && pin) return { url: target, urls: [target], pin }
    }
  } catch {
    // Ignore
  }

  return null
}

export const QrSyncScannerModal: React.FC<QrSyncScannerModalProps> = ({
  isOpen,
  onClose,
  onDetected
}) => {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const rafRef = useRef<number | null>(null)
  const [cameraError, setCameraError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    let cancelled = false
    setCameraError(null)

    const stopCamera = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop())
        streamRef.current = null
      }
    }

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera access is unavailable here. Upload a QR screenshot instead.')
        return
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false
        })
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        const video = videoRef.current
        if (video) {
          video.srcObject = stream
          await video.play().catch(() => {})
        }

        const scanFrame = () => {
          if (cancelled) return
          const v = videoRef.current
          const c = canvasRef.current
          if (v && c && v.readyState >= 2 && v.videoWidth > 0) {
            c.width = v.videoWidth
            c.height = v.videoHeight
            const ctx = c.getContext('2d', { willReadFrequently: true })
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height)
              const imgData = ctx.getImageData(0, 0, c.width, c.height)
              const code = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: 'dontInvert'
              })
              if (code?.data) {
                const payload = parseSyncQrPayload(code.data)
                if (payload) {
                  triggerHaptic('success')
                  stopCamera()
                  onDetected(payload)
                  onClose()
                  return
                }
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame)
        }
        rafRef.current = requestAnimationFrame(scanFrame)
      } catch {
        if (!cancelled) {
          setCameraError('Camera permission denied or unavailable. You can still upload a QR photo below.')
        }
      }
    }

    startCamera()
    return () => {
      cancelled = true
      stopCamera()
    }
  }, [isOpen, onClose, onDetected])

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const c = document.createElement('canvas')
        c.width = img.width
        c.height = img.height
        const ctx = c.getContext('2d')
        if (!ctx) return
        ctx.drawImage(img, 0, 0)
        const data = ctx.getImageData(0, 0, c.width, c.height)
        const code = jsQR(data.data, data.width, data.height)
        const payload = code?.data ? parseSyncQrPayload(code.data) : null
        if (payload) {
          triggerHaptic('success')
          onDetected(payload)
          onClose()
        } else {
          setCameraError('Could not read a valid Folio Sync QR code from that image.')
        }
      }
      img.src = String(reader.result || '')
    }
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  if (!isOpen) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-surface border-t sm:border border-line rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-deep flex flex-col animate-in slide-in-from-bottom sm:fade-in duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pt-2.5 pb-0.5 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-ink/25" />
        </div>
        <div className="px-5 py-3.5 border-b border-line flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-accent" />
            <h3 className="font-display text-base font-bold text-ink">Scan Desktop Sync QR</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-bg-alt"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4">
          <div className="relative aspect-square max-h-72 mx-auto rounded-2xl overflow-hidden bg-bg-alt border border-line flex items-center justify-center">
            {cameraError ? (
              <div className="p-6 text-center space-y-2">
                <Camera className="w-8 h-8 text-ink-muted mx-auto" />
                <p className="text-xs text-ink-muted leading-relaxed">{cameraError}</p>
              </div>
            ) : (
              <>
                <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
                <div className="absolute inset-8 border-2 border-accent/80 rounded-2xl pointer-events-none shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
              </>
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>

          <p className="text-[11px] text-center text-ink-muted">
            Point your camera at the QR code in <strong>Windows Desktop → Settings → Wi-Fi Sync</strong>.
          </p>

          <label className="w-full h-10 rounded-xl border border-line bg-bg-alt hover:bg-surface text-xs font-medium text-ink flex items-center justify-center gap-2 cursor-pointer transition-colors">
            <Upload className="w-3.5 h-3.5" />
            <span>Or Scan from QR Image / Screenshot</span>
            <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
          </label>
        </div>
      </div>
    </div>,
    document.body
  )
}
