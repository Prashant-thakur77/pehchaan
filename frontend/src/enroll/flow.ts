// Voice-only enrolment as a pure reducer: (state, event) -> { state, effects }.
// Order: haan x3, nahi x3, then the six most important phrases, then "galat tha", then the rest.
// Every spoken line comes from i18n; a quality reason is spoken and the same take is retried.

import type { Phrase, QualityReason, UploadResult } from '../api'
import type { Key } from '../i18n'

export const TAKES = 3
export const PRIORITY = ['paani', 'dard', 'bathroom', 'madad', 'beta', 'theek']
const MAX_SILENCES = 2
export const LISTEN_MS = 10000

export interface PlanItem {
  id: string
  text: string
  role: Phrase['system_role']
  kind: Phrase['kind']
}

export type Phase = 'idle' | 'speaking' | 'listening' | 'uploading' | 'done' | 'stopped'

export interface EnrollState {
  phase: Phase
  plan: PlanItem[]
  counts: Record<string, number>
  current: string | null
  silences: number
  lastReason: QualityReason | null
  learned: { id: string; selfRecognition: number | null } | null
  error: { hi: string; en: string } | null
}

export interface Line {
  key: Key
  vars?: Record<string, string>
}

export type Effect =
  | { type: 'say'; lines: Line[] }
  | { type: 'record'; timeoutMs: number }
  | { type: 'upload'; phraseId: string }

export type EnrollEvent =
  | { type: 'START' }
  | { type: 'SPOKEN' }
  | { type: 'HEARD' }
  | { type: 'SILENCE' }
  | { type: 'UPLOADED'; result: UploadResult }
  | { type: 'ERROR'; hi: string; en: string }
  | { type: 'LATER' }

export interface Step {
  state: EnrollState
  effects: Effect[]
}

const REASON_LINE: Record<QualityReason, Key> = {
  too_short: 'enrollTooShort',
  too_quiet: 'enrollTooQuiet',
  clipped: 'enrollClipped',
  too_long: 'enrollTooLong',
}

/** The enrolment order for these phrases (or only `only`, e.g. re-recording one phrase). */
export function buildPlan(phrases: Phrase[], only?: string): PlanItem[] {
  const item = (p: Phrase): PlanItem => ({ id: p.id, text: p.text, role: p.system_role, kind: p.kind })
  if (only) return phrases.filter((p) => p.id === only).map(item)
  const byRole = (r: string) => phrases.filter((p) => p.system_role === r)
  const priority = PRIORITY.map((id) => phrases.find((p) => p.id === id && !p.is_system)).filter(
    (p): p is Phrase => !!p,
  )
  const rest = phrases.filter((p) => !p.is_system && !PRIORITY.includes(p.id))
  return [...byRole('haan'), ...byRole('nahi'), ...priority, ...byRole('retract'), ...rest].map(item)
}

export function initial(phrases: Phrase[], only?: string): EnrollState {
  return {
    phase: 'idle',
    plan: buildPlan(phrases, only),
    counts: Object.fromEntries(phrases.map((p) => [p.id, p.samples])),
    current: null,
    silences: 0,
    lastReason: null,
    learned: null,
    error: null,
  }
}

/** Talk unlocks once haan and nahi have 3 takes each. */
export function talkUnlocked(phrases: Phrase[]): boolean {
  const n = (r: string) => phrases.find((p) => p.system_role === r)?.samples ?? 0
  return n('haan') >= TAKES && n('nahi') >= TAKES
}

export function nextItem(s: EnrollState): PlanItem | null {
  return s.plan.find((p) => (s.counts[p.id] ?? 0) < TAKES) ?? null
}

export function progress(s: EnrollState): { done: number; total: number } {
  const total = s.plan.length
  return { done: s.plan.filter((p) => (s.counts[p.id] ?? 0) >= TAKES).length, total }
}

/** What to say before the first take of an item (or when resuming it). */
export function promptLines(item: PlanItem, count: number): Line[] {
  if (item.role === 'haan') return [{ key: count === 0 ? 'enrollIntroHaan' : 'enrollSayHaan' }]
  if (item.role === 'nahi') return [{ key: 'enrollSayNahi' }]
  if (item.role === 'retract') return [{ key: 'enrollSayGalat' }]
  return [{ key: item.kind === 'sound' ? 'enrollYourSound' : 'enrollYourWay' }]
}

function speakThenRecord(s: EnrollState, lines: Line[]): Step {
  return { state: { ...s, phase: 'speaking' }, effects: [{ type: 'say', lines }] }
}

function begin(s: EnrollState, before: Line[] = []): Step {
  const item = nextItem(s)
  if (!item) {
    return { state: { ...s, phase: 'done', current: null }, effects: [{ type: 'say', lines: [...before, { key: 'enrollAllDone' }] }] }
  }
  const lines = [...before, ...promptLines(item, s.counts[item.id] ?? 0)]
  return speakThenRecord({ ...s, current: item.id, silences: 0 }, lines)
}

export function reduce(s: EnrollState, e: EnrollEvent): Step {
  switch (e.type) {
    case 'START':
      if (s.phase !== 'idle' && s.phase !== 'stopped') return { state: s, effects: [] }
      return begin({ ...s, error: null, learned: null, lastReason: null })

    case 'SPOKEN':
      if (s.phase !== 'speaking') return { state: s, effects: [] }
      if (!s.current) return { state: { ...s, phase: 'done' }, effects: [] }
      return { state: { ...s, phase: 'listening' }, effects: [{ type: 'record', timeoutMs: LISTEN_MS }] }

    case 'HEARD':
      if (s.phase !== 'listening' || !s.current) return { state: s, effects: [] }
      return { state: { ...s, phase: 'uploading' }, effects: [{ type: 'upload', phraseId: s.current }] }

    case 'SILENCE': {
      if (s.phase !== 'listening') return { state: s, effects: [] }
      const silences = s.silences + 1
      if (silences >= MAX_SILENCES) {
        return { state: { ...s, phase: 'stopped', silences }, effects: [{ type: 'say', lines: [{ key: 'enrollPaused' }] }] }
      }
      const item = s.plan.find((p) => p.id === s.current)
      return speakThenRecord({ ...s, silences }, item ? promptLines(item, s.counts[item.id] ?? 0) : [])
    }

    case 'UPLOADED': {
      if (s.phase !== 'uploading' || !s.current) return { state: s, effects: [] }
      const r = e.result
      if (!r.ok) {
        const key = r.reason ? REASON_LINE[r.reason] : 'enrollTooShort'
        return speakThenRecord({ ...s, lastReason: r.reason ?? null }, [{ key }])
      }
      const id = s.current
      const counts = { ...s.counts, [id]: r.count }
      const item = s.plan.find((p) => p.id === id)
      const base = { ...s, counts, lastReason: null, silences: 0 }
      if (r.count >= TAKES) {
        return begin({ ...base, learned: { id, selfRecognition: r.self_recognition ?? null } }, [{ key: 'enrollLearned' }])
      }
      const isSystem = item?.role === 'haan' || item?.role === 'nahi' || item?.role === 'retract'
      return speakThenRecord(base, [{ key: isSystem ? 'enrollOnceMore' : 'enrollOk' }])
    }

    case 'ERROR':
      return { state: { ...s, phase: 'stopped', error: { hi: e.hi, en: e.en } }, effects: [] }

    case 'LATER':
      return { state: { ...s, phase: 'stopped' }, effects: [] }
  }
}
