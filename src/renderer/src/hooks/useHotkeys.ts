import { useEffect } from 'react'

interface HotkeyMap {
  [key: string]: () => void
}

export function useHotkeys(keyMap: HotkeyMap, enabled = true) {
  useEffect(() => {
    if (!enabled) return

    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger hotkeys if user is currently typing in an input/textarea
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || (e.target as HTMLElement)?.isContentEditable) {
        return
      }

      const key = e.key.toLowerCase()
      if (keyMap[key]) {
        e.preventDefault()
        keyMap[key]()
      } else if (e.code === 'Space' && keyMap['space']) {
        e.preventDefault()
        keyMap['space']()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [keyMap, enabled])
}
