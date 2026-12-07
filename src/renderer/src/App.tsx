import React, { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Capacitor } from '@capacitor/core'
import { App as CapApp } from '@capacitor/app'
import { StatusBar, Style } from '@capacitor/status-bar'
import { TitleBar } from './components/layout/TitleBar'
import { Sidebar } from './components/layout/Sidebar'
import { MobileBottomNav } from './components/layout/MobileBottomNav'
import { useTheme } from './hooks/useTheme'
import { useSettingsStore } from './store/useSettingsStore'
import { useStatsStore } from './store/useStatsStore'
import { useWordStore } from './store/useWordStore'

const MobileMoreSheet = lazy(() =>
  import('./components/layout/MobileMoreSheet').then((m) => ({ default: m.MobileMoreSheet }))
)
const CommandPalette = lazy(() =>
  import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette }))
)
const OnboardingModal = lazy(() =>
  import('./components/OnboardingModal').then((m) => ({ default: m.OnboardingModal }))
)
const UpdateReceiverToast = lazy(() =>
  import('./components/UpdateReceiverToast').then((m) => ({ default: m.UpdateReceiverToast }))
)

export const App: React.FC = () => {
  useTheme()
  const location = useLocation()
  const navigate = useNavigate()
  const { loadSettings, settings } = useSettingsStore()
  const { loadStats } = useStatsStore()
  const { loadDueReviews } = useWordStore()
  const [commandOpen, setCommandOpen] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const lastSyncRef = useRef<number>(0)

  useEffect(() => {
    loadSettings()
  }, [])

  // Keep stats & due counts synchronized across page transitions (throttled to avoid redundant IPC)
  useEffect(() => {
    const now = Date.now()
    if (now - lastSyncRef.current < 2500) return
    lastSyncRef.current = now
    loadStats()
    loadDueReviews()
  }, [location.pathname])

  useEffect(() => {
    const syncOnFocus = () => {
      const now = Date.now()
      if (now - lastSyncRef.current < 15000) return
      lastSyncRef.current = now
      loadStats()
      loadDueReviews()
    }
    window.addEventListener('focus', syncOnFocus)
    return () => window.removeEventListener('focus', syncOnFocus)
  }, [])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandOpen(prev => !prev)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  // Native Android StatusBar & Hardware Back Button integration
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    const isLight =
      settings.theme === 'light' ||
      (settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: light)').matches)
    StatusBar.setStyle({ style: isLight ? Style.Light : Style.Dark }).catch(() => {})
    StatusBar.setBackgroundColor({ color: isLight ? '#FAF8F5' : '#0C0E0D' }).catch(() => {})
  }, [settings.theme])

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    let listenerPromise = CapApp.addListener('backButton', ({ canGoBack }) => {
      if (mobileNavOpen) {
        setMobileNavOpen(false)
      } else if (commandOpen) {
        setCommandOpen(false)
      } else if (location.pathname !== '/' && canGoBack) {
        navigate(-1)
      } else if (location.pathname !== '/') {
        navigate('/')
      } else {
        CapApp.minimizeApp().catch(() => {})
      }
    })
    return () => {
      listenerPromise.then((handle) => handle.remove()).catch(() => {})
    }
  }, [mobileNavOpen, commandOpen, location.pathname, navigate])

  return (
    <div className="flex h-[100dvh] w-screen overflow-hidden bg-bg text-ink selection:bg-ink/15 selection:text-ink pt-[env(safe-area-inset-top)]">
      {/* Full-Height Left Navigation Rail (Desktop only) */}
      <Sidebar />

      {/* Right Main Column: Unified Topbar + Content + Mobile Bottom Nav */}
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <TitleBar onOpenCommandPalette={() => setCommandOpen(true)} />
        <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden overscroll-y-contain">
          <Outlet />
        </main>
        <MobileBottomNav onOpenMenu={() => setMobileNavOpen(true)} />
        <Suspense fallback={null}>
          {mobileNavOpen && (
            <MobileMoreSheet isOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />
          )}
        </Suspense>
      </div>

      {/* Global Ctrl+K Command Palette & Overlays */}
      <Suspense fallback={null}>
        {commandOpen && (
          <CommandPalette isOpen={commandOpen} onClose={() => setCommandOpen(false)} />
        )}
        <OnboardingModal />
        <UpdateReceiverToast />
      </Suspense>
    </div>
  )
}
