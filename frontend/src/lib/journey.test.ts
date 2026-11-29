import { describe, expect, it } from 'vitest'
import type { Phrase } from '../api'
import { EMPTY_LOG, lamps, newlyLit, parseLog, recordSpoken } from './journey'

const phrase = (id: string, samples: number, role: Phrase['system_role'] = null): Phrase => ({
  id, text: id, sentence: id, sentence_hi: id, urgent: false, kind: 'words', is_system: role !== null,
  system_role: role, samples, confirmed: 0, self_recognition: null, confusion: null,
})

describe('journey lamps', () => {
  it('counts a phrase as learned only with 3 takes and ignores system phrases for phrase lamps', () => {
    const ps = [phrase('sys-haan', 3, 'haan'), phrase('sys-nahi', 2, 'nahi'), phrase('paani', 3), phrase('dard', 1)]
    const l = Object.fromEntries(lamps(ps, EMPTY_LOG).map((x) => [x.id, x]))
    expect(l['yes-no']).toMatchObject({ lit: false, have: 1, need: 2 })
    expect(l['first-phrase'].lit).toBe(true)
    expect(l['all-phrases']).toMatchObject({ lit: false, have: 1, need: 2 })
    expect(l['first-spoken'].lit).toBe(false)
  })

  it('records spoken sentences and distinct days; a missed day never removes a lamp', () => {
    let log = EMPTY_LOG
    log = recordSpoken(log, new Date(2026, 10, 28, 9))
    log = recordSpoken(log, new Date(2026, 10, 28, 18))
    log = recordSpoken(log, new Date(2026, 10, 30, 8))
    expect(log).toEqual({ days: ['2026-11-28', '2026-11-30'], spoken: 3 })
    log = recordSpoken(log, new Date(2026, 11, 3, 8))
    const l = Object.fromEntries(lamps([], log).map((x) => [x.id, x]))
    expect(l['three-days'].lit).toBe(true)
    expect(l['first-spoken'].lit).toBe(true)
  })

  it('reports newly lit lamps once', () => {
    const before = lamps([], { days: [], spoken: 0 })
    const after = lamps([], { days: ['2026-11-30'], spoken: 1 })
    expect(newlyLit(before, after).map((x) => x.id)).toEqual(['first-spoken'])
    expect(newlyLit(after, after)).toEqual([])
  })

  it('reads a damaged log as empty', () => {
    expect(parseLog('not json')).toEqual(EMPTY_LOG)
    expect(parseLog('{"days":[1,"2026-11-30"],"spoken":-4}')).toEqual({ days: ['2026-11-30'], spoken: 0 })
  })
})
