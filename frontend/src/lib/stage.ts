// What the Talk screen shares with the desktop stage: the latest match (for the engine column) and the
// demo-sample handler (for the story column). On narrow screens Talk shows both inline instead.

import { useEffect, useState } from 'react'
import type { Config, DemoClip, DemoSamples, MatchResult } from '../api'

export interface StageState {
  match: MatchResult | null
  config: Config | null
  onAsr?: (text: string | null) => void
  playDemo?: (clip: DemoClip, demo: DemoSamples) => void
  demoBusy: boolean
  /** the Talk loop's phase, so the demo tour can light the step that is running */
  phase?: string
}

let state: StageState = { match: null, config: null, demoBusy: false }
const listeners = new Set<(s: StageState) => void>()

export function setStage(patch: Partial<StageState>): void {
  state = { ...state, ...patch }
  for (const fn of listeners) fn(state)
}

export function useStage(): StageState {
  const [s, setS] = useState(state)
  useEffect(() => {
    listeners.add(setS)
    setS(state)
    return () => {
      listeners.delete(setS)
    }
  }, [])
  return s
}

/** true on screens wide enough for the stage (story | phone | engine). */
export function useWide(): boolean {
  const q = '(min-width: 1180px)'
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(q).matches)
  useEffect(() => {
    const m = window.matchMedia?.(q)
    if (!m) return
    const fn = () => setWide(m.matches)
    m.addEventListener('change', fn)
    return () => m.removeEventListener('change', fn)
  }, [])
  return wide
}
