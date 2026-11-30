import { useEffect, useState } from 'react'

/**
 * The website's light ("day") and dark ("night") looks.
 * The visitor's choice is kept on this device; with no choice the device setting decides.
 */
export type Theme = 'day' | 'night'
export type ThemeChoice = Theme | 'auto'

const KEY = 'pehchaan.siteTheme'

export function parseChoice(raw: string | null): ThemeChoice {
  return raw === 'day' || raw === 'night' ? raw : 'auto'
}

export function resolveTheme(choice: ThemeChoice, prefersDark: boolean): Theme {
  if (choice === 'auto') return prefersDark ? 'night' : 'day'
  return choice
}

/** The toggle flips to the other look and stores it, so a later visit keeps it. */
export function nextChoice(current: Theme): ThemeChoice {
  return current === 'day' ? 'night' : 'day'
}

const darkQuery = () =>
  typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null

function readChoice(): ThemeChoice {
  try {
    return parseChoice(localStorage.getItem(KEY))
  } catch {
    return 'auto'
  }
}

/** The current site theme, following the device until the visitor picks one. */
export function useSiteTheme(): [Theme, () => void] {
  const [choice, setChoice] = useState<ThemeChoice>(readChoice)
  const [dark, setDark] = useState(() => !!darkQuery()?.matches)
  useEffect(() => {
    const q = darkQuery()
    if (!q) return
    const on = (e: MediaQueryListEvent) => setDark(e.matches)
    q.addEventListener('change', on)
    return () => q.removeEventListener('change', on)
  }, [])
  const theme = resolveTheme(choice, dark)
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]')
    meta?.setAttribute('content', theme === 'day' ? '#f7f2e7' : '#12151f')
  }, [theme])
  const toggle = () => {
    const c = nextChoice(theme)
    setChoice(c)
    try {
      localStorage.setItem(KEY, c)
    } catch {
      // private mode: the choice lasts for this visit only
    }
  }
  return [theme, toggle]
}
