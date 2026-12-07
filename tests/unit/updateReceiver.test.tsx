// @vitest-environment happy-dom
// @ts-ignore
globalThis.IS_REACT_ACT_ENVIRONMENT = true

import React from 'react'
import { act } from 'react'
import { createRoot, Root } from 'react-dom/client'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { UpdateReceiverToast } from '../../src/renderer/src/components/UpdateReceiverToast'
import { UpdateStatus } from '../../src/shared/types'

describe('UpdateReceiverToast (GitHub Actions Update Receiver)', () => {
  let container: HTMLDivElement
  let root: Root
  let listeners: Record<string, (data: any) => void> = {}

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    listeners = {}

    // Mock both window.electronAPI and window.api
    window.electronAPI = {
      on: vi.fn((channel: string, callback: (...args: any[]) => void) => {
        listeners[channel] = callback
        return () => {
          delete listeners[channel]
        }
      }),
      getUpdateStatus: vi.fn().mockResolvedValue({ status: 'idle' }),
      quitAndInstall: vi.fn().mockResolvedValue(undefined),
      checkForUpdates: vi.fn().mockResolvedValue({ status: 'not-available' }),
      openExternal: vi.fn()
    } as any

    window.api = {
      getUpdateStatus: vi.fn().mockResolvedValue({ status: 'idle' }),
      quitAndInstall: vi.fn().mockResolvedValue(undefined),
      checkForUpdates: vi.fn().mockResolvedValue({ status: 'not-available' }),
      onUpdaterStatus: vi.fn((callback: (data: UpdateStatus) => void) => {
        listeners['updater:status'] = callback
        return () => {
          delete listeners['updater:status']
        }
      })
    } as any
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    if (container.parentNode) {
      document.body.removeChild(container)
    }
    delete (window as any).electronAPI
    delete (window as any).api
  })

  it('renders nothing when update status is idle', async () => {
    await act(async () => {
      root.render(<UpdateReceiverToast />)
    })
    expect(container.querySelector('.doodle-update-toast')).toBeNull()
  })

  it('renders downloading progress bar when updater:status emits downloading', async () => {
    await act(async () => {
      root.render(<UpdateReceiverToast />)
    })

    expect(window.electronAPI.on).toHaveBeenCalledWith('updater:status', expect.any(Function))

    // Simulate update downloading event from Electron Main process
    await act(async () => {
      listeners['updater:status']({
        status: 'downloading',
        version: '1.1.0',
        percent: 65,
        bytesPerSecond: 2500000
      })
    })

    const toast = container.querySelector('.doodle-update-toast')
    expect(toast).not.toBeNull()
    expect(toast?.textContent).toContain('Downloading Update v1.1.0')
    expect(toast?.textContent).toContain('65%')
    expect(toast?.textContent).toContain('2.4 MB/s')

    const progressBar = container.querySelector('.update-toast-progress-bar') as HTMLElement
    expect(progressBar).not.toBeNull()
    expect(progressBar.style.width).toBe('65%')
  })

  it('renders restart button and triggers quitAndInstall when update is downloaded', async () => {
    await act(async () => {
      root.render(<UpdateReceiverToast />)
    })

    // Simulate update downloaded event from Electron Main
    await act(async () => {
      listeners['updater:status']({
        status: 'downloaded',
        version: '1.1.0',
        releaseNotes: 'Performance improvements and bug fixes'
      })
    })

    const toast = container.querySelector('.doodle-update-toast')
    expect(toast).not.toBeNull()
    expect(toast?.textContent).toContain('Update Ready: v1.1.0')

    const restartBtn = container.querySelector('.update-toast-btn.primary') as HTMLButtonElement
    expect(restartBtn).not.toBeNull()
    expect(restartBtn.textContent).toContain('Restart and Install')

    await act(async () => {
      restartBtn.click()
    })

    expect(window.electronAPI.quitAndInstall).toHaveBeenCalledTimes(1)
  })

  it('dismisses toast when close button is clicked', async () => {
    await act(async () => {
      root.render(<UpdateReceiverToast />)
    })

    await act(async () => {
      listeners['updater:status']({
        status: 'available',
        version: '1.1.0'
      })
    })

    expect(container.querySelector('.doodle-update-toast')).not.toBeNull()

    const closeBtn = container.querySelector('.update-toast-close') as HTMLButtonElement
    expect(closeBtn).not.toBeNull()

    await act(async () => {
      closeBtn.click()
    })

    expect(container.querySelector('.doodle-update-toast')).toBeNull()
  })

  it('renders dev-mode notice with message description', async () => {
    await act(async () => {
      root.render(<UpdateReceiverToast />)
    })

    await act(async () => {
      listeners['updater:status']({
        status: 'dev-mode',
        version: '1.0.0',
        message: 'Running in development mode.'
      })
    })

    const toast = container.querySelector('.doodle-update-toast')
    expect(toast).not.toBeNull()
    expect(toast?.textContent).toContain('Development Mode')
    expect(toast?.textContent).toContain('Running in development mode.')
  })
})
