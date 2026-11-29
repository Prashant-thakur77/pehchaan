// The language table from the server (names, BCP-47 codes, the words for yes / no / "it was wrong").

import { useEffect, useState } from 'react'
import { isLang, onLang, setLang, uiLang, type Lang } from '../i18n'

export interface LangInfo {
  code: string
  name: string
  name_en: string
  bcp47: string
  yes: string
  no: string
  wrong: string
}

const FALLBACK: LangInfo = { code: 'hi', name: 'हिन्दी', name_en: 'Hindi', bcp47: 'hi-IN', yes: 'हाँ', no: 'नहीं', wrong: 'ग़लत था' }
let table: LangInfo[] = [FALLBACK]
const tableListeners = new Set<(t: LangInfo[]) => void>()

export function setLanguageTable(t: LangInfo[]): void {
  if (!t.length) return
  table = t
  for (const fn of tableListeners) fn(t)
}

/** The language list, re-rendering when it arrives from the server. */
export function useLanguages(): LangInfo[] {
  const [t, setT] = useState(table)
  useEffect(() => {
    setT(table)
    tableListeners.add(setT)
    return () => {
      tableListeners.delete(setT)
    }
  }, [])
  return t
}

export function languages(): LangInfo[] {
  return table
}

export function info(code: string = uiLang()): LangInfo {
  return table.find((l) => l.code === code) ?? FALLBACK
}

export function chooseLang(code: string): void {
  if (isLang(code)) setLang(code)
}

/** Re-render when the language changes. */
export function useLang(): Lang {
  const [l, setL] = useState(uiLang())
  useEffect(() => onLang(setL), [])
  return l
}
