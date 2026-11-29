import { useCallback, useEffect, useState } from 'react'
import { api, ApiError, type Phrase } from '../api'

const SYSTEM_HI: Record<string, string> = { haan: 'हाँ', nahi: 'नहीं', retract: 'ग़लत था' }

/** How a phrase is shown big on screen: Hindi script for haan/nahi/galat tha, else its own text. */
export function displayText(p: Pick<Phrase, 'text' | 'system_role'>): string {
  return (p.system_role && SYSTEM_HI[p.system_role]) || p.text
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
      setPhrases(await api.phrases())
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
