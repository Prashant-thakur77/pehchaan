// Executes enrolment effects: speak (through the playback coordinator), record one take, upload it.

import { api, ApiError } from '../api'
import type { Ear } from '../audio/recorder'
import { say } from '../audio/voice'
import { tLocal } from '../i18n'
import { Runner } from '../lib/runner'
import { reduce, type Effect, type EnrollEvent, type EnrollState } from './flow'

export function createEnrollRunner(initial: EnrollState, ear: Ear): Runner<EnrollState, EnrollEvent, Effect> {
  let take: Blob | null = null
  return new Runner(reduce, initial, async (f, dispatch, signal) => {
    if (f.type === 'say') {
      for (const line of f.lines) await say(tLocal(line.key, line.vars), signal)
      dispatch({ type: 'SPOKEN' })
    } else if (f.type === 'record') {
      take = await ear.recordOne({ timeoutMs: f.timeoutMs, signal })
      if (signal.aborted) return
      dispatch(take ? { type: 'HEARD' } : { type: 'SILENCE' })
    } else if (f.type === 'upload') {
      const blob = take
      take = null
      if (!blob) return dispatch({ type: 'SILENCE' })
      try {
        dispatch({ type: 'UPLOADED', result: await api.uploadSample(f.phraseId, blob) })
      } catch (e) {
        const err = e instanceof ApiError ? e : new ApiError(0, 'network', '', String(e))
        dispatch({ type: 'ERROR', hi: err.hi, en: err.en })
      }
    }
  })
}
