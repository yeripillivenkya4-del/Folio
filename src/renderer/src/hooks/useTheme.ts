import { useEffect } from 'react'
import { Capacitor } from '@capacitor/core'
import { StatusBar, Style } from '@capacitor/status-bar'
import { useSettingsStore } from '../store/useSettingsStore'

export function useTheme() {
  const { settings } = useSettingsStore()

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = async () => {
      const resolved =
        settings.theme === 'system' ? (media.matches ? 'dark' : 'light') : settings.theme
      document.documentElement.setAttribute('data-theme', resolved)

      if (Capacitor.isNativePlatform()) {
        try {
          await StatusBar.setStyle({
            style: resolved === 'dark' ? Style.Dark : Style.Light
          })
          await StatusBar.setBackgroundColor({
            color: resolved === 'dark' ? '#0C0E0D' : '#FAF8F5'
          })
        } catch {
          // Ignore on unsupported platforms
        }
      }
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [settings.theme])
}
