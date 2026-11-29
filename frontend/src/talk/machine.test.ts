import { describe, expect, it } from 'vitest'
import type { Candidate, MatchResult } from '../api'
import { initialTalk, reduce, type Effect, type Step, type TalkEvent, type TalkState } from './machine'

const cand = (id: string, extra: Partial<Candidate> = {}): Candidate => ({
  id,
  text: id,
  sentence: `Mujhe ${id}`,
  sentence_hi: `मुझे ${id}`,
  urgent: false,
  kind: 'words',
  score: 0.1,
  pct: 80,
  ...extra,
})

const match = (outcome: MatchResult['outcome'], ids = ['paani', 'dard']): MatchResult => ({
  outcome,
  candidates: outcome === 'reject' ? [] : ids.map((i) => cand(i)),
  utterance_id: 'u1',
  margin: 0.1,
  cutoff: 0.3,
  timing: {},
})

function run(s: TalkState, ...events: TalkEvent[]): { state: TalkState; all: Effect[]; last: Step } {
  let last: Step = { state: s, effects: [] }
  const all: Effect[] = []
  for (const e of events) {
    last = reduce(last.state, e)
    all.push(...last.effects)
  }
  return { state: last.state, all, last }
}

const listening = run(initialTalk, { type: 'START' }, { type: 'CALIBRATED', noisy: false }).state
const asked = (outcome: MatchResult['outcome'] = 'confident') =>
  run(listening, { type: 'UTTERANCE', source: 'voice' }, { type: 'MATCH_RESULT', result: match(outcome) }, { type: 'SPOKEN_DONE' })

const types = (fx: Effect[]) => fx.map((f) => f.type)
const said = (fx: Effect[]) => fx.filter((f): f is Extract<Effect, { type: 'say' }> => f.type === 'say')

describe('talk machine: flow', () => {
  it('calibrates, then listens', () => {
    const a = reduce(initialTalk, { type: 'START' })
    expect(a.state.phase).toBe('calibrating')
    expect(types(a.effects)).toEqual(['calibrate'])
    const b = reduce(a.state, { type: 'CALIBRATED', noisy: false })
    expect(b.state.phase).toBe('listening')
    expect(b.effects).toEqual([{ type: 'record', purpose: 'utterance', timeoutMs: 30000 }])
  })

  it('says "too noisy" when the room is loud', () => {
    const b = run(initialTalk, { type: 'START' }, { type: 'CALIBRATED', noisy: true })
    expect(said(b.all)[0].text).toContain('शोर')
  })

  it('confident: reads back candidate 1 and listens 10 s for haan/nahi', () => {
    const r = run(listening, { type: 'UTTERANCE', source: 'voice' }, { type: 'MATCH_RESULT', result: match('confident') })
    expect(r.state.phase).toBe('asking')
    expect(said(r.last.effects)[0]).toEqual({ type: 'say', text: 'आपने कहा: मुझे paani। सही है?', kind: 'readback' })
    const c = reduce(r.state, { type: 'SPOKEN_DONE' })
    expect(c.state.phase).toBe('confirming')
    expect(c.effects).toEqual([{ type: 'record', purpose: 'confirm', timeoutMs: 10000 }])
  })

  it('haan: logs the event and speaks the sentence; shown text === spoken text', () => {
    const r = run(asked().state, { type: 'CONFIRM_HEARD' }, { type: 'CONFIRM_RESULT', answer: 'haan' })
    expect(r.state.phase).toBe('speaking')
    expect(types(r.last.effects)).toEqual(['postEvent', 'say'])
    const sentence = said(r.last.effects)[0]
    expect(sentence.kind).toBe('sentence')
    expect(sentence.text).toBe(r.state.sentence)
    expect(r.state.sentence).toBe('मुझे paani')
  })

  it('after speaking, a 5 s retract window; "galat tha" retracts and says cancelled', () => {
    const r = run(asked().state, { type: 'CONFIRM_RESULT', answer: 'haan' }, { type: 'EVENT_LOGGED', eventId: 'e1', urgent: false },
      { type: 'SPOKEN_DONE' })
    expect(r.state.phase).toBe('retract')
    expect(r.last.effects).toEqual([{ type: 'record', purpose: 'retract', timeoutMs: 5000 }])
    const heard = reduce(r.state, { type: 'RETRACT_HEARD' })
    expect(heard.effects).toEqual([{ type: 'postConfirm', phraseId: 'paani', utteranceId: null, context: 'retract' }])
    const undo = reduce(heard.state, { type: 'RETRACT_RESULT', answer: 'galat' })
    expect(undo.state.phase).toBe('listening')
    expect(undo.state.retracted).toBe(true)
    expect(types(undo.effects)).toEqual(['postRetract', 'say', 'record'])
    expect(undo.effects[0]).toEqual({ type: 'postRetract', eventId: 'e1' })
    // retract never speaks the sentence again
    expect(said(undo.effects).every((f) => f.kind === 'prompt')).toBe(true)
  })

  it('nahi in the retract window also retracts; haan or silence does not', () => {
    const base = run(asked().state, { type: 'CONFIRM_RESULT', answer: 'haan' }, { type: 'EVENT_LOGGED', eventId: 'e1', urgent: false },
      { type: 'SPOKEN_DONE' }).state
    expect(types(reduce(base, { type: 'RETRACT_RESULT', answer: 'nahi' }).effects)).toContain('postRetract')
    expect(types(reduce(base, { type: 'RETRACT_RESULT', answer: 'haan' }).effects)).not.toContain('postRetract')
    expect(types(reduce(base, { type: 'SILENCE_TIMEOUT', purpose: 'retract' }).effects)).toEqual(['record'])
  })

  it('nahi -> asks about candidate 2', () => {
    const r = run(asked().state, { type: 'CONFIRM_RESULT', answer: 'nahi' })
    expect(r.state.phase).toBe('asking')
    expect(r.state.asking?.id).toBe('dard')
    expect(said(r.last.effects)[0].text).toBe('क्या आपने कहा: मुझे dard?')
  })

  it('nahi, nahi -> apology, no event', () => {
    const r = run(asked().state, { type: 'CONFIRM_RESULT', answer: 'nahi' }, { type: 'SPOKEN_DONE' }, { type: 'CONFIRM_RESULT', answer: 'nahi' })
    expect(r.state.phase).toBe('listening')
    expect(said(r.last.effects)[0].text).toBe('माफ़ कीजिए, एक बार फिर बोलिए।')
    expect(types(r.all)).not.toContain('postEvent')
  })

  it('unknown -> repeats once; unknown again -> back to listening quietly', () => {
    const a = reduce(asked().state, { type: 'CONFIRM_RESULT', answer: 'unknown' })
    expect(a.state.phase).toBe('asking')
    expect(said(a.effects)).toHaveLength(1)
    const b = run(a.state, { type: 'SPOKEN_DONE' }, { type: 'CONFIRM_RESULT', answer: 'unknown' })
    expect(b.state.phase).toBe('listening')
    expect(said(b.last.effects)).toHaveLength(0)
    expect(types(b.all)).not.toContain('postEvent')
  })

  it('10 s of silence while confirming -> listening with no action', () => {
    const r = reduce(asked().state, { type: 'SILENCE_TIMEOUT', purpose: 'confirm' })
    expect(r.state.phase).toBe('listening')
    expect(r.effects).toEqual([{ type: 'record', purpose: 'utterance', timeoutMs: 30000 }])
  })

  it('ambiguous -> asks candidate 1 as a question, then candidate 2', () => {
    const r = asked('ambiguous')
    expect(r.state.asking?.id).toBe('paani')
    expect(said(r.all).find((f) => f.kind === 'readback')?.text).toBe('क्या आपने कहा: मुझे paani?')
    const n = reduce(r.state, { type: 'CONFIRM_RESULT', answer: 'nahi' })
    expect(n.state.asking?.id).toBe('dard')
  })

  it('reject -> "say again"; 3 rejects in a row -> calls the caregiver (help)', () => {
    let s = listening
    const all: Effect[] = []
    for (let k = 0; k < 3; k++) {
      const r = run(s, { type: 'UTTERANCE', source: 'voice' }, { type: 'MATCH_RESULT', result: match('reject') })
      s = r.state
      all.push(...r.all)
      if (k < 2) expect(types(r.last.effects)).toEqual(['say', 'record'])
    }
    expect(types(all).filter((t) => t === 'postHelp')).toHaveLength(1)
    expect(said(all).at(-1)?.text).toBe('मैं देखभाल करने वाले को बुला रहा हूँ।')
    expect(s.rejects).toBe(0)
    expect(types(all)).not.toContain('postEvent')
  })

  it('a good match resets the reject count', () => {
    const r = run(listening, { type: 'UTTERANCE', source: 'voice' }, { type: 'MATCH_RESULT', result: match('reject') },
      { type: 'UTTERANCE', source: 'voice' }, { type: 'MATCH_RESULT', result: match('confident') })
    expect(r.state.rejects).toBe(0)
  })

  it('silence while listening just listens again, with no other effect', () => {
    const r = reduce(listening, { type: 'SILENCE_TIMEOUT', purpose: 'utterance' })
    expect(r.state.phase).toBe('listening')
    expect(r.effects).toEqual([{ type: 'record', purpose: 'utterance', timeoutMs: 30000 }])
  })

  it('demo source is carried into the event', () => {
    const r = run(listening, { type: 'UTTERANCE', source: 'demo' }, { type: 'MATCH_RESULT', result: match('confident') },
      { type: 'SPOKEN_DONE' }, { type: 'CONFIRM_RESULT', answer: 'haan' })
    expect(r.last.effects[0]).toEqual({ type: 'postEvent', phraseId: 'paani', utteranceId: 'u1', source: 'demo' })
  })

  it('a failed event log keeps speaking the confirmed sentence', () => {
    const r = run(asked().state, { type: 'CONFIRM_RESULT', answer: 'haan' }, { type: 'EVENT_FAILED', hi: 'x', en: 'y' })
    expect(r.state.phase).toBe('speaking')
    expect(r.state.error).toEqual({ hi: 'x', en: 'y' })
  })
})

describe('talk machine: safety', () => {
  const nonHaan: TalkEvent[] = [
    { type: 'UTTERANCE', source: 'voice' },
    { type: 'MATCH_RESULT', result: match('confident') },
    { type: 'MATCH_RESULT', result: match('ambiguous') },
    { type: 'MATCH_RESULT', result: match('reject') },
    { type: 'SPOKEN_DONE' },
    { type: 'CONFIRM_HEARD' },
    { type: 'CONFIRM_RESULT', answer: 'nahi' },
    { type: 'CONFIRM_RESULT', answer: 'unknown' },
    { type: 'CONFIRM_RESULT', answer: 'galat' },
    { type: 'SILENCE_TIMEOUT', purpose: 'utterance' },
    { type: 'SILENCE_TIMEOUT', purpose: 'confirm' },
    { type: 'SILENCE_TIMEOUT', purpose: 'retract' },
    { type: 'RETRACT_HEARD' },
    { type: 'RETRACT_RESULT', answer: 'galat' },
    { type: 'RETRACT_WINDOW_END' },
    { type: 'EVENT_LOGGED', eventId: 'x', urgent: true },
    { type: 'ERROR', hi: 'a', en: 'b' },
  ]

  it('never emits postEvent or speaks a sentence without a haan (2000 random sequences)', () => {
    let seed = 12345
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31
      return seed / 2 ** 31
    }
    for (let trial = 0; trial < 2000; trial++) {
      let s = listening
      for (let k = 0; k < 30; k++) {
        const e = nonHaan[Math.floor(rand() * nonHaan.length)]
        const r = reduce(s, e)
        for (const f of r.effects) {
          expect(f.type).not.toBe('postEvent')
          if (f.type === 'say') expect(f.kind).not.toBe('sentence')
        }
        expect(r.state.sentence).toBeNull()
        s = r.state
      }
    }
  })

  it('every postEvent follows a haan for that same candidate', () => {
    let seed = 99
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31
      return seed / 2 ** 31
    }
    const events: TalkEvent[] = [...nonHaan, { type: 'CONFIRM_RESULT', answer: 'haan' }]
    for (let trial = 0; trial < 2000; trial++) {
      let s = listening
      for (let k = 0; k < 30; k++) {
        const e = events[Math.floor(rand() * events.length)]
        const before = s
        const r = reduce(s, e)
        for (const f of r.effects) {
          if (f.type === 'postEvent' || (f.type === 'say' && f.kind === 'sentence')) {
            expect(e).toEqual({ type: 'CONFIRM_RESULT', answer: 'haan' })
            expect(before.phase).toBe('confirming')
            if (f.type === 'postEvent') expect(f.phraseId).toBe(before.asking?.id)
          }
        }
        s = r.state
      }
    }
  })
})
