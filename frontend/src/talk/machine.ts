// The zero-tap Talk loop as a pure reducer: (state, event) -> { state, effects }.
//
// calibrating -> listening -> thinking -> asking -> confirming -> speaking -> retract window -> listening
//
// Safety: the only branch that emits `postEvent` or speaks a sentence is CONFIRM_RESULT with answer
// "haan" for the candidate being asked about. The sentence shown while speaking is the very same string
// that is spoken (state.sentence).

import type { Candidate, MatchResult } from '../api'
import { tLocal, type Key } from '../i18n'
import { spokenSentence } from '../lib/phrases'

export const LISTEN_MS = 30000
export const CONFIRM_MS = 10000
export const RETRACT_MS = 5000
export const MAX_NAHI = 2
export const MAX_REJECTS = 3

export type Phase =
  | 'idle'
  | 'calibrating'
  | 'listening'
  | 'thinking'
  | 'asking'
  | 'confirming'
  | 'speaking'
  | 'retract'
  | 'stopped'

export type Source = 'voice' | 'demo'

export interface TalkState {
  phase: Phase
  match: MatchResult | null
  /** candidates still to ask about, current first */
  queue: Candidate[]
  asking: Candidate | null
  nahis: number
  unknowns: number
  rejects: number
  utteranceId: string | null
  source: Source
  /** set only after the user's own haan: shown big AND spoken */
  sentence: string | null
  said: { phraseId: string; eventId: string | null; urgent: boolean } | null
  /** the last line the app said (always shown on screen too) */
  line: string | null
  error: { hi: string; en: string } | null
  retracted: boolean
}

export type Purpose = 'utterance' | 'confirm' | 'retract'

export type Effect =
  | { type: 'calibrate' }
  | { type: 'say'; text: string; kind: 'prompt' | 'readback' | 'sentence' }
  | { type: 'record'; purpose: Purpose; timeoutMs: number }
  | { type: 'postMatch' }
  | { type: 'postConfirm'; phraseId: string; utteranceId: string | null; context: 'confirm' | 'retract' }
  | { type: 'postEvent'; phraseId: string; utteranceId: string | null; source: Source }
  | { type: 'postHelp' }
  | { type: 'postRetract'; eventId: string }

export type TalkEvent =
  | { type: 'START' }
  | { type: 'CALIBRATED'; noisy: boolean }
  | { type: 'UTTERANCE'; source: Source }
  | { type: 'SILENCE_TIMEOUT'; purpose: Purpose }
  | { type: 'MATCH_RESULT'; result: MatchResult }
  | { type: 'CONFIRM_RESULT'; answer: 'haan' | 'nahi' | 'unknown' | 'galat' }
  | { type: 'CONFIRM_HEARD' }
  | { type: 'SPOKEN_DONE' }
  | { type: 'EVENT_LOGGED'; eventId: string; urgent: boolean }
  | { type: 'EVENT_FAILED'; hi: string; en: string }
  | { type: 'RETRACT_HEARD' }
  | { type: 'RETRACT_RESULT'; answer: 'haan' | 'nahi' | 'unknown' | 'galat' }
  | { type: 'RETRACT_WINDOW_END' }
  | { type: 'ERROR'; hi: string; en: string; fatal?: boolean }
  | { type: 'STOP' }

export interface Step {
  state: TalkState
  effects: Effect[]
}

export const initialTalk: TalkState = {
  phase: 'idle',
  match: null,
  queue: [],
  asking: null,
  nahis: 0,
  unknowns: 0,
  rejects: 0,
  utteranceId: null,
  source: 'voice',
  sentence: null,
  said: null,
  line: null,
  error: null,
  retracted: false,
}

const prompt = (key: Key, vars?: Record<string, string>): Effect => ({ type: 'say', text: tLocal(key, vars), kind: 'prompt' })
const listen: Effect = { type: 'record', purpose: 'utterance', timeoutMs: LISTEN_MS }
const confirmListen: Effect = { type: 'record', purpose: 'confirm', timeoutMs: CONFIRM_MS }

/** What is read back: the Hindi sentence when there is one (clear for the room), else the phrase. */
export function readbackText(c: Candidate): string {
  return c.sentence_hi || c.text
}

function question(c: Candidate, first: boolean, confident: boolean): string {
  return first && confident
    ? tLocal('talkAskConfident', { text: readbackText(c) })
    : tLocal('talkAskMaybe', { text: readbackText(c) })
}

function toListening(s: TalkState, extra: Partial<TalkState> = {}, effects: Effect[] = []): Step {
  return {
    state: {
      ...s,
      phase: 'listening',
      queue: [],
      asking: null,
      nahis: 0,
      unknowns: 0,
      sentence: null,
      utteranceId: null,
      source: 'voice',
      ...extra,
    },
    effects: [...effects, listen],
  }
}

function ask(s: TalkState, c: Candidate, first: boolean): Step {
  const confident = s.match?.outcome === 'confident'
  const text = question(c, first, confident)
  return {
    state: { ...s, phase: 'asking', asking: c, unknowns: first ? 0 : s.unknowns, line: text },
    effects: [{ type: 'say', text, kind: 'readback' }],
  }
}

export function reduce(s: TalkState, e: TalkEvent): Step {
  if (e.type === 'STOP') return { state: { ...s, phase: 'stopped' }, effects: [] }
  if (s.phase === 'stopped' && e.type !== 'START') return { state: s, effects: [] }

  switch (e.type) {
    case 'START':
      if (s.phase !== 'idle' && s.phase !== 'stopped') return { state: s, effects: [] }
      return { state: { ...initialTalk, phase: 'calibrating' }, effects: [{ type: 'calibrate' }] }

    case 'CALIBRATED':
      if (s.phase !== 'calibrating') return { state: s, effects: [] }
      return toListening(s, { line: e.noisy ? tLocal('tooNoisy') : null }, e.noisy ? [prompt('tooNoisy')] : [])

    case 'UTTERANCE':
      if (s.phase !== 'listening') return { state: s, effects: [] }
      return { state: { ...s, phase: 'thinking', source: e.source, error: null }, effects: [{ type: 'postMatch' }] }

    case 'SILENCE_TIMEOUT':
      if (e.purpose === 'utterance' && s.phase === 'listening') return { state: s, effects: [listen] }
      if (e.purpose === 'confirm' && s.phase === 'confirming') return toListening(s) // 10 s of silence: cancel quietly
      if (e.purpose === 'retract' && s.phase === 'retract') return toListening(s, { said: s.said })
      return { state: s, effects: [] }

    case 'MATCH_RESULT': {
      if (s.phase !== 'thinking') return { state: s, effects: [] }
      const m = e.result
      if (m.outcome === 'reject' || m.candidates.length === 0) {
        const rejects = s.rejects + 1
        if (rejects >= MAX_REJECTS) {
          return toListening(s, { rejects: 0, match: m, line: tLocal('talkCallingCaregiver') }, [
            prompt('talkCallingCaregiver'),
            { type: 'postHelp' },
          ])
        }
        return toListening(s, { rejects, match: m, line: tLocal('talkSayAgain') }, [prompt('talkSayAgain')])
      }
      const queue = m.candidates.slice(0, 2)
      const next = { ...s, match: m, queue, rejects: 0, nahis: 0, utteranceId: m.utterance_id }
      return ask(next, queue[0], true)
    }

    case 'SPOKEN_DONE':
      if (s.phase === 'asking') return { state: { ...s, phase: 'confirming' }, effects: [confirmListen] }
      if (s.phase === 'speaking') {
        return { state: { ...s, phase: 'retract' }, effects: [{ type: 'record', purpose: 'retract', timeoutMs: RETRACT_MS }] }
      }
      return { state: s, effects: [] }

    case 'CONFIRM_HEARD':
      if (s.phase !== 'confirming' || !s.asking) return { state: s, effects: [] }
      return {
        state: s,
        effects: [{ type: 'postConfirm', phraseId: s.asking.id, utteranceId: s.utteranceId, context: 'confirm' }],
      }

    case 'CONFIRM_RESULT': {
      if (s.phase !== 'confirming' || !s.asking) return { state: s, effects: [] }
      const c = s.asking
      if (e.answer === 'haan') {
        const sentence = spokenSentence(c)
        return {
          state: {
            ...s,
            phase: 'speaking',
            sentence,
            line: sentence,
            said: { phraseId: c.id, eventId: null, urgent: c.urgent },
            retracted: false,
          },
          effects: [
            { type: 'postEvent', phraseId: c.id, utteranceId: s.utteranceId, source: s.source },
            { type: 'say', text: sentence, kind: 'sentence' },
          ],
        }
      }
      if (e.answer === 'nahi') {
        const nahis = s.nahis + 1
        const rest = s.queue.slice(1)
        if (nahis < MAX_NAHI && rest.length > 0) return ask({ ...s, nahis, queue: rest }, rest[0], false)
        return toListening(s, { line: tLocal('talkSayAgain') }, [prompt('talkSayAgain')])
      }
      // unknown (or anything else): repeat the question once, then quietly go back to listening
      if (s.unknowns < 1) {
        const text = question(c, false, false)
        return { state: { ...s, phase: 'asking', unknowns: s.unknowns + 1, line: text }, effects: [{ type: 'say', text, kind: 'readback' }] }
      }
      return toListening(s)
    }

    case 'EVENT_LOGGED':
      if (!s.said) return { state: s, effects: [] }
      return { state: { ...s, said: { ...s.said, eventId: e.eventId, urgent: e.urgent } }, effects: [] }

    case 'EVENT_FAILED':
      // the user did say haan, so the sentence is still spoken; only the log/alert failed
      return { state: { ...s, error: { hi: e.hi, en: e.en } }, effects: [] }

    case 'RETRACT_HEARD':
      if (s.phase !== 'retract' || !s.said) return { state: s, effects: [] }
      return {
        state: s,
        effects: [{ type: 'postConfirm', phraseId: s.said.phraseId, utteranceId: null, context: 'retract' }],
      }

    case 'RETRACT_RESULT': {
      if (s.phase !== 'retract' || !s.said) return { state: s, effects: [] }
      const wantsUndo = e.answer === 'nahi' || e.answer === 'galat'
      if (wantsUndo && s.said.eventId) {
        return toListening(s, { said: s.said, retracted: true, line: tLocal('talkCancelled') }, [
          { type: 'postRetract', eventId: s.said.eventId },
          prompt('talkCancelled'),
        ])
      }
      return toListening(s, { said: s.said })
    }

    case 'RETRACT_WINDOW_END':
      if (s.phase !== 'retract') return { state: s, effects: [] }
      return toListening(s, { said: s.said })

    case 'ERROR':
      if (e.fatal) return { state: { ...s, phase: 'stopped', error: { hi: e.hi, en: e.en } }, effects: [] }
      return toListening(s, { error: { hi: e.hi, en: e.en } })
  }
}
