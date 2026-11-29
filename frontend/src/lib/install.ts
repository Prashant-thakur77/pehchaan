// "Add to home screen": keeps the browser's install prompt so a button can offer it (Android / desktop
// Chrome). iPhone users use Share -> Add to Home Screen; the button is hidden there.

import { useEffect, useState } from 'react'

interface InstallEvent extends Event {
  prompt(): Promise<void>
}

let deferred: InstallEvent | null = null
const listeners = new Set<() => void>()

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as InstallEvent
    for (const fn of listeners) fn()
  })
}

export function useInstall(): { canInstall: boolean; install: () => Promise<void> } {
  const [can, setCan] = useState(deferred !== null)
  useEffect(() => {
    const fn = () => setCan(deferred !== null)
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
    }
  }, [])
  return {
    canInstall: can,
    install: async () => {
      if (!deferred) return
      await deferred.prompt()
      deferred = null
      setCan(false)
    },
  }
}
