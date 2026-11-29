import { describe, expect, it } from 'vitest'
import type { AlertMsg } from '../api'
import { apply, digest, escalated, openUrgent } from './inbox'

const msg = (id: number, extra: Partial<AlertMsg> = {}): AlertMsg => ({
  type: 'alert',
  id,
  event_id: `e${id}`,
  text: 'मुझे दर्द हो रहा है',
  sub: 'Mujhe dard ho raha hai',
  urgent: true,
  at: 1,
  state: 'open',
  escalated: false,
  acked_by: null,
  ...extra,
})

describe('caregiver inbox', () => {
  it('keeps newest first and updates in place', () => {
    let l = apply([], msg(1))
    l = apply(l, msg(2, { urgent: false }))
    expect(l.map((a) => a.id)).toEqual([2, 1])
    l = apply(l, msg(1, { type: 'update', state: 'acked', acked_by: 'Ravi' }))
    expect(l).toHaveLength(2)
    expect(l[1].state).toBe('acked')
  })

  it('loops the alarm only for open urgent alerts', () => {
    let l = apply([], msg(1))
    l = apply(l, msg(2, { urgent: false }))
    expect(openUrgent(l).map((a) => a.id)).toEqual([1])
    l = apply(l, msg(1, { type: 'update', state: 'retracted' }))
    expect(openUrgent(l)).toEqual([])
  })

  it('an escalate message marks the alert escalated', () => {
    const l = apply(apply([], msg(1)), msg(1, { type: 'escalate' }))
    expect(escalated(l).map((a) => a.id)).toEqual([1])
  })

  it('replayed alerts do not duplicate', () => {
    const l = apply(apply([], msg(3)), msg(3))
    expect(l).toHaveLength(1)
  })

  it('digest line counts per phrase', () => {
    const d = digest({ events: [], attempts: {}, digest: [{ phrase_id: 'paani', text: 'paani', count: 7 }, { phrase_id: 'dard', text: 'dard', count: 2 }] })
    expect(d.hi).toBe('आज: 7 बार paani, 2 बार dard')
    expect(d.en).toBe('Today: paani 7 times, dard 2 times')
  })
})
