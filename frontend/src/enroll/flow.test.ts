import { describe, expect, it } from 'vitest'
import type { Phrase } from '../api'
import { buildPlan, initial, reduce, talkUnlocked, type EnrollState, type Step } from './flow'

const ph = (id: string, extra: Partial<Phrase> = {}): Phrase => ({
  id,
  text: id,
  sentence: '',
  sentence_hi: '',
  urgent: false,
  kind: 'words',
  is_system: false,
  system_role: null,
  samples: 0,
  confirmed: 0,
  self_recognition: null,
  confusion: null,
  ...extra,
})

const PHRASES: Phrase[] = [
  ph('sys-haan', { is_system: true, system_role: 'haan' }),
  ph('sys-nahi', { is_system: true, system_role: 'nahi' }),
  ph('sys-galat', { is_system: true, system_role: 'retract' }),
  ph('tv'),
  ph('paani'),
  ph('theek'),
  ph('dard'),
  ph('madad'),
  ph('bathroom'),
  ph('beta'),
]

const keys = (st: Step) => st.effects.flatMap((e) => (e.type === 'say' ? e.lines.map((l) => l.key) : [e.type]))

function run(s: EnrollState, ...events: Parameters<typeof reduce>[1][]): Step {
  let step: Step = { state: s, effects: [] }
  for (const e of events) step = reduce(step.state, e)
  return step
}

describe('enrol flow', () => {
  it('orders haan, nahi, the six priority phrases, galat tha, then the rest', () => {
    expect(buildPlan(PHRASES).map((p) => p.id)).toEqual([
      'sys-haan', 'sys-nahi', 'paani', 'dard', 'bathroom', 'madad', 'beta', 'theek', 'sys-galat', 'tv',
    ])
  })

  it('starts with the haan intro and then records', () => {
    const a = reduce(initial(PHRASES), { type: 'START' })
    expect(a.state.current).toBe('sys-haan')
    expect(keys(a)).toEqual(['enrollIntroHaan'])
    const b = reduce(a.state, { type: 'SPOKEN' })
    expect(b.effects).toEqual([{ type: 'record', timeoutMs: 10000 }])
    const c = reduce(b.state, { type: 'HEARD' })
    expect(c.effects).toEqual([{ type: 'upload', phraseId: 'sys-haan' }])
  })

  it('says "once more" after a good haan take, and "learned" after the third', () => {
    const s = run(initial(PHRASES), { type: 'START' }, { type: 'SPOKEN' }, { type: 'HEARD' })
    const ok1 = reduce(s.state, { type: 'UPLOADED', result: { ok: true, count: 1 } })
    expect(keys(ok1)).toEqual(['enrollOnceMore'])
    const s3 = run(ok1.state, { type: 'SPOKEN' }, { type: 'HEARD' }, { type: 'UPLOADED', result: { ok: true, count: 2 } },
      { type: 'SPOKEN' }, { type: 'HEARD' })
    const done = reduce(s3.state, { type: 'UPLOADED', result: { ok: true, count: 3, self_recognition: 100 } })
    expect(keys(done)).toEqual(['enrollLearned', 'enrollSayNahi'])
    expect(done.state.current).toBe('sys-nahi')
  })

  it('a phrase take says just "theek hai"', () => {
    const s = initial(PHRASES.map((p) => (p.system_role === 'haan' || p.system_role === 'nahi' ? { ...p, samples: 3 } : p)))
    const a = run(s, { type: 'START' })
    expect(a.state.current).toBe('paani')
    expect(keys(a)).toEqual(['enrollYourWay'])
    const b = run(a.state, { type: 'SPOKEN' }, { type: 'HEARD' }, { type: 'UPLOADED', result: { ok: true, count: 1 } })
    expect(keys(b)).toEqual(['enrollOk'])
  })

  it('retries the same take with the spoken reason', () => {
    const s = run(initial(PHRASES), { type: 'START' }, { type: 'SPOKEN' }, { type: 'HEARD' })
    for (const [reason, key] of [
      ['too_short', 'enrollTooShort'],
      ['too_quiet', 'enrollTooQuiet'],
      ['clipped', 'enrollClipped'],
      ['too_long', 'enrollTooLong'],
    ] as const) {
      const r = reduce(s.state, { type: 'UPLOADED', result: { ok: false, reason, count: 0 } })
      expect(keys(r)).toEqual([key])
      expect(r.state.current).toBe('sys-haan')
      expect(r.state.counts['sys-haan']).toBe(0)
    }
  })

  it('resumes where it left off', () => {
    const s = initial(PHRASES.map((p) => (p.id === 'sys-haan' ? { ...p, samples: 3 } : p.id === 'sys-nahi' ? { ...p, samples: 1 } : p)))
    const a = reduce(s, { type: 'START' })
    expect(a.state.current).toBe('sys-nahi')
  })

  it('stops quietly after two silences', () => {
    const s = run(initial(PHRASES), { type: 'START' }, { type: 'SPOKEN' })
    const again = reduce(s.state, { type: 'SILENCE' })
    expect(again.state.phase).toBe('speaking')
    const stop = run(again.state, { type: 'SPOKEN' }, { type: 'SILENCE' })
    expect(stop.state.phase).toBe('stopped')
    expect(keys(stop)).toEqual(['enrollPaused'])
  })

  it('"later" stops cleanly', () => {
    const s = run(initial(PHRASES), { type: 'START' }, { type: 'SPOKEN' }, { type: 'LATER' })
    expect(s.state.phase).toBe('stopped')
    expect(s.effects).toEqual([])
  })

  it('locks Talk until haan and nahi have 3 takes', () => {
    expect(talkUnlocked(PHRASES)).toBe(false)
    const ready = PHRASES.map((p) => (p.system_role === 'haan' || p.system_role === 'nahi' ? { ...p, samples: 3 } : p))
    expect(talkUnlocked(ready)).toBe(true)
  })

  it('can re-record only one phrase', () => {
    expect(buildPlan(PHRASES, 'dard').map((p) => p.id)).toEqual(['dard'])
  })

  it('finishes with the all-done line', () => {
    const s = initial([ph('paani', { samples: 2 })])
    const step = run(s, { type: 'START' }, { type: 'SPOKEN' }, { type: 'HEARD' })
    const done = reduce(step.state, { type: 'UPLOADED', result: { ok: true, count: 3, self_recognition: 100 } })
    expect(done.state.phase).toBe('done')
    expect(keys(done)).toEqual(['enrollLearned', 'enrollAllDone'])
    expect(done.state.learned).toEqual({ id: 'paani', selfRecognition: 100 })
  })
})
