// Caregiver inbox state as plain functions: apply pushed messages, decide when to sound the alarm.

import type { AlertMsg, Today } from '../api'
import { tEn, tLocal } from '../i18n'

export type Inbox = AlertMsg[]

/** Insert or update an alert; newest first. An escalate message marks it escalated. */
export function apply(list: Inbox, m: AlertMsg): Inbox {
  if (m.type === 'ping') return list
  const next: AlertMsg = m.type === 'escalate' ? { ...m, escalated: true } : m
  const i = list.findIndex((a) => a.id === m.id)
  const out = i >= 0 ? list.map((a, k) => (k === i ? { ...a, ...next } : a)) : [next, ...list]
  return out.sort((a, b) => b.id - a.id)
}

/** Urgent alerts that nobody has handled yet: the urgent sound loops while any exist. */
export function openUrgent(list: Inbox): AlertMsg[] {
  return list.filter((a) => a.urgent && a.state === 'open')
}

export function escalated(list: Inbox): AlertMsg[] {
  return openUrgent(list).filter((a) => a.escalated)
}

/** "आज: 7 बार paani chahiye, 2 बार dard ho raha hai" (+ English). */
export function digest(today: Today | null): { hi: string; en: string } {
  const items = today?.digest ?? []
  if (!items.length) return { hi: tLocal('cgDigestNone'), en: tEn('cgDigestNone') }
  const hi = items.map((d) => tLocal('cgDigestItem', { n: d.count, text: d.text })).join(', ')
  const en = items.map((d) => tEn('cgDigestItem', { n: d.count, text: d.text })).join(', ')
  return { hi: tLocal('cgDigest', { items: hi }), en: tEn('cgDigest', { items: en }) }
}

/** Only alerts from today are shown in the live list. */
export function isToday(at: number, now = Date.now()): boolean {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  return at * 1000 >= d.getTime()
}
