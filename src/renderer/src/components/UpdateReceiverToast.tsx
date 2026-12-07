import React, { useState, useEffect } from 'react'
import { Download, RefreshCw, CheckCircle2, AlertCircle, X, ArrowUpCircle } from 'lucide-react'
import { UpdateStatus } from '../../../shared/types'

/**
 * UpdateReceiverToast
 * Listens for electron-updater events from the Electron main process via IPC.
 * Displays background download progress, notifications, and a 1-click 'Restart & Install' action.
 * Faithful to the Doodle Desk Update Receiver architecture.
 */
export const UpdateReceiverToast: React.FC = () => {
  const [updateState, setUpdateState] = useState<UpdateStatus | null>(null)
  const [isDismissed, setIsDismissed] = useState(false)

  useEffect(() => {
    // Check initial cached status on mount
    const fetchInitial = window.electronAPI?.getUpdateStatus || window.api?.getUpdateStatus
    if (fetchInitial) {
      fetchInitial()
        .then((status) => {
          if (status && status.status !== 'idle') {
            setUpdateState(status)
          }
        })
        .catch(() => {})
    }

    // Subscribe to live updater events via electronAPI.on or api.onUpdaterStatus
    let unsubscribe: (() => void) | undefined

    if (window.electronAPI?.on) {
      unsubscribe = window.electronAPI.on('updater:status', (data: UpdateStatus) => {
        if (!data) return
        setUpdateState(data)
        setIsDismissed(false)

        // Auto-dismiss transient states after 5 seconds
        if (data.status === 'not-available' || data.status === 'dev-mode' || data.status === 'error') {
          const timer = setTimeout(() => {
            setIsDismissed(true)
          }, 5000)
          return () => clearTimeout(timer)
        }
      })
    } else if (window.api?.onUpdaterStatus) {
      unsubscribe = window.api.onUpdaterStatus((data: UpdateStatus) => {
        if (!data) return
        setUpdateState(data)
        setIsDismissed(false)

        if (data.status === 'not-available' || data.status === 'dev-mode' || data.status === 'error') {
          const timer = setTimeout(() => {
            setIsDismissed(true)
          }, 5000)
          return () => clearTimeout(timer)
        }
      })
    }

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe()
    }
  }, [])

  if (!updateState || isDismissed || updateState.status === 'idle') {
    return null
  }

  const handleRestart = () => {
    if (window.electronAPI?.quitAndInstall) {
      window.electronAPI.quitAndInstall()
    } else if (window.api?.quitAndInstall) {
      window.api.quitAndInstall()
    }
  }

  const formatSpeed = (bytesPerSec?: number): string => {
    if (!bytesPerSec || bytesPerSec <= 0) return ''
    if (bytesPerSec > 1024 * 1024) {
      return `${(bytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`
    }
    return `${Math.round(bytesPerSec / 1024)} KB/s`
  }

  return (
    <aside
      className="doodle-update-toast fixed bottom-6 right-6 z-[99999] max-w-[400px] min-w-[320px] rounded-2xl border border-line bg-surface/95 backdrop-blur-xl shadow-2xl p-4 text-ink transition-all animate-in fade-in slide-in-from-bottom-4 duration-300 select-none"
      role="status"
      aria-live="polite"
    >
      {/* Checking for updates */}
      {updateState.status === 'checking' && (
        <div className="update-toast-content flex items-center gap-3">
          <div className="update-toast-icon spin w-8 h-8 rounded-xl bg-bg-alt flex items-center justify-center text-ink-muted flex-shrink-0 animate-spin">
            <RefreshCw size={16} />
          </div>
          <div className="update-toast-text flex-1 min-w-0">
            <h4 className="update-toast-title text-xs font-semibold text-ink">Checking for updates...</h4>
            <p className="update-toast-desc text-[11px] text-ink-muted truncate">Connecting to GitHub Releases</p>
          </div>
          <button
            type="button"
            className="update-toast-close p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-bg-alt transition-colors"
            onClick={() => setIsDismissed(true)}
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Update Available */}
      {updateState.status === 'available' && (
        <div className="update-toast-content flex items-center gap-3">
          <div className="update-toast-icon highlight w-8 h-8 rounded-xl bg-accent text-accent-contrast flex items-center justify-center flex-shrink-0">
            <Download size={16} />
          </div>
          <div className="update-toast-text flex-1 min-w-0">
            <h4 className="update-toast-title text-xs font-semibold text-ink">Update Available: v{updateState.version}</h4>
            <p className="update-toast-desc text-[11px] text-ink-muted">Downloading update from GitHub in background...</p>
          </div>
          <button
            type="button"
            className="update-toast-close p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-bg-alt transition-colors"
            onClick={() => setIsDismissed(true)}
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Downloading with live progress bar */}
      {updateState.status === 'downloading' && (
        <div className="update-toast-content column flex flex-col gap-3">
          <div className="update-toast-header flex items-center gap-3">
            <div className="update-toast-icon spin w-8 h-8 rounded-xl bg-bg-alt flex items-center justify-center text-ink flex-shrink-0">
              <Download size={16} className="animate-pulse" />
            </div>
            <div className="update-toast-text flex-1 min-w-0">
              <h4 className="update-toast-title text-xs font-semibold text-ink">
                Downloading Update v{updateState.version || ''}
              </h4>
              <p className="update-toast-desc text-[11px] font-mono text-ink-muted">
                {updateState.percent || 0}%
                {updateState.bytesPerSecond ? ` • ${formatSpeed(updateState.bytesPerSecond)}` : ''}
              </p>
            </div>
            <button
              type="button"
              className="update-toast-close p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-bg-alt transition-colors"
              onClick={() => setIsDismissed(true)}
              aria-label="Dismiss notification"
            >
              <X size={14} />
            </button>
          </div>
          <div className="update-toast-progress-track w-full h-1.5 bg-bg-alt rounded-full overflow-hidden">
            <div
              className="update-toast-progress-bar h-full bg-ink rounded-full transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, updateState.percent || 0))}%` }}
            />
          </div>
        </div>
      )}

      {/* Download Complete - Ready to Install */}
      {updateState.status === 'downloaded' && (
        <div className="update-toast-content column flex flex-col gap-3">
          <div className="update-toast-header flex items-center gap-3">
            <div className="update-toast-icon success w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center flex-shrink-0">
              <CheckCircle2 size={16} />
            </div>
            <div className="update-toast-text flex-1 min-w-0">
              <h4 className="update-toast-title text-xs font-semibold text-ink">Update Ready: v{updateState.version}</h4>
              <p className="update-toast-desc text-[11px] text-ink-muted">Downloaded and verified. Restart to apply updates.</p>
            </div>
            <button
              type="button"
              className="update-toast-close p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-bg-alt transition-colors"
              onClick={() => setIsDismissed(true)}
              aria-label="Dismiss notification"
            >
              <X size={14} />
            </button>
          </div>
          <div className="update-toast-actions flex items-center gap-2 pt-1">
            <button
              type="button"
              className="update-toast-btn primary flex-1 py-2 px-3 rounded-xl bg-accent text-accent-contrast text-xs font-semibold hover:opacity-90 active:scale-95 transition-all flex items-center justify-center gap-1.5 shadow-sm"
              onClick={handleRestart}
            >
              <ArrowUpCircle size={14} />
              <span>Restart and Install</span>
            </button>
            <button
              type="button"
              className="update-toast-btn secondary py-2 px-3.5 rounded-xl border border-line text-xs font-medium text-ink-muted hover:text-ink hover:bg-bg-alt transition-colors"
              onClick={() => setIsDismissed(true)}
            >
              Later
            </button>
          </div>
        </div>
      )}

      {/* Already Up to date */}
      {updateState.status === 'not-available' && (
        <div className="update-toast-content flex items-center gap-3">
          <div className="update-toast-icon success w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center flex-shrink-0">
            <CheckCircle2 size={16} />
          </div>
          <div className="update-toast-text flex-1 min-w-0">
            <h4 className="update-toast-title text-xs font-semibold text-ink">You're up to date</h4>
            <p className="update-toast-desc text-[11px] text-ink-muted">LexiLearn v{updateState.version} is the latest release</p>
          </div>
          <button
            type="button"
            className="update-toast-close p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-bg-alt transition-colors"
            onClick={() => setIsDismissed(true)}
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Dev mode notice */}
      {updateState.status === 'dev-mode' && (
        <div className="update-toast-content flex items-center gap-3">
          <div className="update-toast-icon highlight w-8 h-8 rounded-xl bg-bg-alt flex items-center justify-center text-ink flex-shrink-0">
            <CheckCircle2 size={16} />
          </div>
          <div className="update-toast-text flex-1 min-w-0">
            <h4 className="update-toast-title text-xs font-semibold text-ink">Development Mode (v{updateState.version})</h4>
            <p className="update-toast-desc text-[11px] text-ink-muted leading-tight">{updateState.message}</p>
          </div>
          <button
            type="button"
            className="update-toast-close p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-bg-alt transition-colors"
            onClick={() => setIsDismissed(true)}
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Error */}
      {updateState.status === 'error' && (
        <div className="update-toast-content flex items-center gap-3">
          <div className="update-toast-icon error w-8 h-8 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center flex-shrink-0">
            <AlertCircle size={16} />
          </div>
          <div className="update-toast-text flex-1 min-w-0">
            <h4 className="update-toast-title text-xs font-semibold text-ink">Update Check</h4>
            <p className="update-toast-desc text-[11px] text-ink-muted">
              {(() => {
                const msg = updateState.error || ''
                if (msg.includes('404') || msg.includes('latest.yml') || msg.includes('Cannot find')) {
                  return 'You are on the latest version or no release has been published yet.'
                }
                if (msg.length > 90) {
                  return 'Unable to reach the update server. Please check your internet connection.'
                }
                return msg || 'Could not connect to update service.'
              })()}
            </p>
          </div>
          <button
            type="button"
            className="update-toast-close p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-bg-alt transition-colors"
            onClick={() => setIsDismissed(true)}
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </aside>
  )
}
