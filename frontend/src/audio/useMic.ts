import { useCallback, useEffect, useState } from 'react'
import { playback } from './playback'
import { getRecorder, Recorder, RecorderError, type RecorderErrorCode } from './recorder'
import { prefs } from './voice'

export type MicState = 'off' | 'starting' | 'on' | 'error'

/** Opens the shared recorder, wires it to the playback coordinator and reports level + errors. */
export function useMic(autoStart = false, noiseSuppression = false) {
  const rec = getRecorder()
  const [state, setState] = useState<MicState>(rec.ready ? 'on' : Recorder.supported() ? 'off' : 'error')
  const [error, setError] = useState<RecorderErrorCode | null>(Recorder.supported() ? null : 'no_media_devices')
  const [level, setLevel] = useState(0)

  const start = useCallback(async () => {
    setState('starting')
    try {
      await rec.init({ noiseSuppression })
      playback.setInput(rec)
      setError(null)
      setState('on')
      return true
    } catch (e) {
      setError(e instanceof RecorderError ? e.code : 'no_input')
      setState('error')
      return false
    }
  }, [rec, noiseSuppression])

  useEffect(() => rec.onLevel(setLevel), [rec])
  useEffect(() => {
    if (autoStart && state === 'off') void start()
  }, [autoStart, state, start])

  return { rec, state, error, level, start, prefs }
}
