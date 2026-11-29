// Executes Talk effects: speak through the playback coordinator, record from the current ear, call the API.

import { api, ApiError, type MatchResult } from '../api'
import { say } from '../audio/voice'
import { Runner } from '../lib/runner'
import type { SourcedEar } from './ears'
import { reduce, type Effect, type TalkEvent, type TalkState } from './machine'

export interface TalkDeps {
  ear(): SourcedEar
  calibrate(): Promise<{ noisy: boolean }>
  onMatch?(m: MatchResult): void
  onAlert?(alertId: number): void
}

export type TalkRunner = Runner<TalkState, TalkEvent, Effect>

const errorOf = (e: unknown) =>
  e instanceof ApiError ? e : new ApiError(0, 'network', 'कुछ गड़बड़ हुई।', 'Something went wrong.')

export function createTalkRunner(initial: TalkState, deps: TalkDeps): TalkRunner {
  const heard: Record<string, Blob | null> = { utterance: null, confirm: null, retract: null }
  let token: { phraseId: string; value: string } | null = null

  return new Runner(reduce, initial, async (f, dispatch, signal) => {
    switch (f.type) {
      case 'calibrate':
        dispatch({ type: 'CALIBRATED', noisy: (await deps.calibrate()).noisy })
        return
      case 'say':
        await say(f.text, signal)
        if (f.kind !== 'prompt') dispatch({ type: 'SPOKEN_DONE' })
        return
      case 'record': {
        const ear = deps.ear()
        const source = ear.source // read before recording: a scripted ear moves on once it hands a clip out
        const blob = await ear.recordOne({ timeoutMs: f.timeoutMs, signal })
        if (signal.aborted) return
        heard[f.purpose] = blob
        if (!blob) return dispatch({ type: 'SILENCE_TIMEOUT', purpose: f.purpose })
        if (f.purpose === 'utterance') dispatch({ type: 'UTTERANCE', source })
        else if (f.purpose === 'confirm') dispatch({ type: 'CONFIRM_HEARD' })
        else dispatch({ type: 'RETRACT_HEARD' })
        return
      }
      case 'postMatch': {
        const blob = heard.utterance
        if (!blob) return dispatch({ type: 'SILENCE_TIMEOUT', purpose: 'utterance' })
        try {
          const m = await api.match(blob)
          deps.onMatch?.(m)
          dispatch({ type: 'MATCH_RESULT', result: m })
        } catch (e) {
          const err = errorOf(e)
          dispatch({ type: 'ERROR', hi: err.hi, en: err.en, fatal: err.code === 'teach_more' })
        }
        return
      }
      case 'postConfirm': {
        const blob = f.context === 'confirm' ? heard.confirm : heard.retract
        token = null
        try {
          const r = blob
            ? await api.confirm(blob, { utteranceId: f.utteranceId, phraseId: f.phraseId, context: f.context })
            : { answer: 'unknown' as const }
          if (r.token) token = { phraseId: f.phraseId, value: r.token }
          dispatch(f.context === 'confirm' ? { type: 'CONFIRM_RESULT', answer: r.answer } : { type: 'RETRACT_RESULT', answer: r.answer })
        } catch (e) {
          const err = errorOf(e)
          dispatch({ type: 'ERROR', hi: err.hi, en: err.en, fatal: err.code === 'confirm_not_ready' })
        }
        return
      }
      case 'postEvent': {
        const t = token && token.phraseId === f.phraseId ? token.value : ''
        token = null
        // not awaited: the user already said haan, so the sentence is spoken at once while this is logged
        void api
          .postEvent({ phrase_id: f.phraseId, utterance_id: f.utteranceId, source: f.source, confirm_token: t })
          .then((r) => {
            dispatch({ type: 'EVENT_LOGGED', eventId: r.id, urgent: r.urgent })
            if (r.alert_id) deps.onAlert?.(r.alert_id)
          })
          .catch((e: unknown) => {
            const err = errorOf(e)
            dispatch({ type: 'EVENT_FAILED', hi: err.hi, en: err.en })
          })
        return
      }
      case 'postHelp':
        try {
          const r = await api.help()
          deps.onAlert?.(r.alert_id)
        } catch {
          // the spoken line already told the user; the caregiver screen will show the server banner
        }
        return
      case 'postRetract':
        try {
          await api.retract(f.eventId)
        } catch (e) {
          const err = errorOf(e)
          dispatch({ type: 'ERROR', hi: err.hi, en: err.en })
        }
        return
    }
  })
}
