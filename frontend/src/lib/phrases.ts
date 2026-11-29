import { useCallback, useEffect, useState } from 'react'
import { api, ApiError, type Phrase } from '../api'

import { notePhrases } from './journey'
import { info } from './language'

// The last list any screen loaded: a newly learned phrase lights its lamp once, wherever it was noticed.
let lastSeen: Phrase[] | null = null

/** How a phrase is shown big on screen: the chosen language's yes / no / "it was wrong" for the system
 * phrases, else the phrase's own text. */
export function displayText(p: Pick<Phrase, 'text' | 'system_role'>): string {
  const l = info()
  const system: Record<string, string> = { haan: l.yes, nahi: l.no, retract: l.wrong }
  return (p.system_role && system[p.system_role]) || p.text
}

/** The Hindi sentence that is spoken aloud (falls back to the Roman sentence, then the text). */
export function spokenSentence(p: { sentence: string; sentence_hi: string; text: string }): string {
  return p.sentence_hi || p.sentence || p.text
}

export function usePhrases() {
  const [phrases, setPhrases] = useState<Phrase[] | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const reload = useCallback(async () => {
    try {
      const next = await api.phrases()
      if (lastSeen) notePhrases(lastSeen, next)
      lastSeen = next
      setPhrases(next)
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e : null)
    }
  }, [])
  useEffect(() => {
    void reload()
  }, [reload])
  return { phrases, error, reload }
}
