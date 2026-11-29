// "Light the lamps": small milestones that make progress visible. Pure logic; the usage log lives in
// localStorage on this device only (dates and a count, never audio or words). No streaks: a missed day
// never takes a lamp away.

import type { Phrase } from '../api'
import type { Key } from '../i18n'

export const TAKES_FOR_LEARNED = 3

export interface UsageLog {
  days: string[] // YYYY-MM-DD, local time, each day the person was understood at least once
  spoken: number // sentences spoken after the person's own "haan"
}

export interface Lamp {
  id: string
  label: Key
  lit: boolean
  have: number
  need: number
}

export const EMPTY_LOG: UsageLog = { days: [], spoken: 0 }

export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** One more sentence spoken after a confirmed "haan". */
export function recordSpoken(log: UsageLog, now: Date): UsageLog {
  const day = dayKey(now)
  const days = log.days.includes(day) ? log.days : [...log.days, day].slice(-400)
  return { days, spoken: log.spoken + 1 }
}

export function lamps(phrases: Phrase[], log: UsageLog): Lamp[] {
  const own = phrases.filter((p) => !p.is_system)
  const learned = own.filter((p) => p.samples >= TAKES_FOR_LEARNED).length
  const yesNo = phrases.filter((p) => p.system_role === 'haan' || p.system_role === 'nahi')
  const yesNoDone = yesNo.filter((p) => p.samples >= TAKES_FOR_LEARNED).length
  const make = (id: string, label: Key, have: number, need: number): Lamp => ({
    id,
    label,
    have: Math.min(have, need),
    need,
    lit: have >= need,
  })
  return [
    make('yes-no', 'lampYesNo', yesNoDone, Math.max(yesNo.length, 1)),
    make('first-phrase', 'lampFirstPhrase', learned, 1),
    make('five-phrases', 'lampFivePhrases', learned, 5),
    make('all-phrases', 'lampAllPhrases', learned, Math.max(own.length, 1)),
    make('first-spoken', 'lampFirstSpoken', log.spoken, 1),
    make('ten-spoken', 'lampTenSpoken', log.spoken, 10),
    make('fifty-spoken', 'lampFiftySpoken', log.spoken, 50),
    make('three-days', 'lampThreeDays', log.days.length, 3),
    make('seven-days', 'lampSevenDays', log.days.length, 7),
  ]
}

/** Lamps lit now that were not lit before (to celebrate them once). */
export function newlyLit(before: Lamp[], after: Lamp[]): Lamp[] {
  const was = new Set(before.filter((l) => l.lit).map((l) => l.id))
  return after.filter((l) => l.lit && !was.has(l.id))
}

export function parseLog(raw: string | null): UsageLog {
  try {
    const x = JSON.parse(raw ?? '') as Partial<UsageLog>
    const days = Array.isArray(x.days) ? x.days.filter((d): d is string => typeof d === 'string') : []
    const spoken = typeof x.spoken === 'number' && x.spoken >= 0 ? Math.floor(x.spoken) : 0
    return { days, spoken }
  } catch {
    return EMPTY_LOG
  }
}

// ---- the device-local store, and a tiny event bus for "a new lamp is lit" ----
const LOG_KEY = 'pehchaan.journey'
const subs = new Set<(lit: Lamp[]) => void>()

export function readLog(): UsageLog {
  return typeof localStorage === 'undefined' ? EMPTY_LOG : parseLog(localStorage.getItem(LOG_KEY))
}

/** Call once per sentence spoken after the person's own "haan". Celebrates any lamp this lights. */
export function noteSpoken(phrases: Phrase[], now = new Date()): void {
  const before = readLog()
  const after = recordSpoken(before, now)
  localStorage.setItem(LOG_KEY, JSON.stringify(after))
  celebrate(newlyLit(lamps(phrases, before), lamps(phrases, after)))
}

/** Call after phrases change (a phrase learned): celebrates lamps the new phrase list lights. */
export function notePhrases(before: Phrase[], after: Phrase[]): void {
  const log = readLog()
  celebrate(newlyLit(lamps(before, log), lamps(after, log)))
}

export function celebrate(lit: Lamp[]): void {
  if (lit.length) for (const fn of subs) fn(lit)
}

export function onCelebrate(fn: (lit: Lamp[]) => void): () => void {
  subs.add(fn)
  return () => {
    subs.delete(fn)
  }
}
