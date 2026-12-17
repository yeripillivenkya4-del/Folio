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
import { triggerHaptic } from './mobile/haptics'
import { RefreshCw } from 'lucide-react'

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
  const mainRef = useRef<HTMLElement>(null)
  const pullStartYRef = useRef<number | null>(null)
  const [pullDist, setPullDist] = useState(0)
  const [isRefreshing, setIsRefreshing] = useState(false)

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
        <main
          ref={mainRef}
          onTouchStart={(e) => {
            if (isRefreshing) return
            if ((mainRef.current?.scrollTop ?? 0) <= 2) {
              pullStartYRef.current = e.touches[0].clientY
            }
          }}
          onTouchMove={(e) => {
            if (pullStartYRef.current === null || isRefreshing) return
            if ((mainRef.current?.scrollTop ?? 0) > 2) {
              pullStartYRef.current = null
              setPullDist(0)
              return
            }
            const dy = e.touches[0].clientY - pullStartYRef.current
            if (dy > 8) {
              setPullDist(Math.min(80, dy * 0.45))
            }
          }}
          onTouchEnd={async () => {
            if (pullDist >= 48 && !isRefreshing) {
              triggerHaptic('medium')
              setIsRefreshing(true)
              setPullDist(44)
              await Promise.all([loadStats(), loadDueReviews()]).catch(() => {})
              setTimeout(() => {
                setIsRefreshing(false)
                setPullDist(0)
              }, 350)
            } else {
              setPullDist(0)
            }
            pullStartYRef.current = null
          }}
          className="relative flex-1 min-w-0 overflow-y-auto overflow-x-hidden overscroll-y-contain"
        >
          {(pullDist > 12 || isRefreshing) && (
            <div
              className="md:hidden flex justify-center pointer-events-none transition-all duration-150"
              style={{ height: `${Math.round(pullDist)}px` }}
            >
              <div className="mt-2 w-8 h-8 rounded-full bg-surface border border-line shadow-md flex items-center justify-center text-accent">
                <RefreshCw
                  className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`}
                  style={!isRefreshing ? { transform: `rotate(${pullDist * 4}deg)` } : undefined}
                />
              </div>
            </div>
          )}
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
