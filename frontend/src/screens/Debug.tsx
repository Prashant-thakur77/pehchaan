import { useEffect, useState } from 'react'
import { api, ApiError, type MatchResult } from '../api'
import { loadVoices } from '../audio/speak'
import { useMic } from '../audio/useMic'
import { playBlob, prefs, say } from '../audio/voice'
import { Bi } from '../components/Bi'
import { LevelMeter } from '../components/LevelMeter'
import { MicBanner } from '../components/MicBanner'
import { RecordHelper } from '../components/RecordHelper'
import { usePhrases } from '../lib/phrases'
import { tLocal } from '../i18n'

export default function Debug() {
  const { rec, state, error, level, start } = useMic(false)
  const [busy, setBusy] = useState(false)
  const [clip, setClip] = useState<Blob | null>(null)
  const [heardNothing, setHeardNothing] = useState(false)
  const [floor, setFloor] = useState<number | null>(null)
  const [result, setResult] = useState<MatchResult | ApiError | null>(null)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const { phrases } = usePhrases()

  useEffect(() => {
    void loadVoices().then(setVoices)
  }, [])

  const recordOne = async () => {
    if (state !== 'on' && !(await start())) return
    setBusy(true)
    setHeardNothing(false)
    if (floor === null) setFloor((await rec.calibrate(1500)).floor)
    const b = await rec.recordOne({ timeoutMs: 8000 })
    setBusy(false)
    setClip(b)
    setHeardNothing(b === null)
  }

  const match = async () => {
    if (!clip) return
    try {
      setResult(await api.match(clip))
    } catch (e) {
      setResult(e instanceof ApiError ? e : null)
    }
  }

  const hindi = voices.filter((v) => v.lang.toLowerCase().startsWith('hi'))
  return (
    <main className="page stack">
      <h1><Bi k="debugTitle" /></h1>
      {error && <MicBanner code={error} onRetry={() => void start()} />}
      <section className="card stack">
        <LevelMeter level={level} active={state === 'on'} />
        {floor !== null && (
          <p className="small muted">
            <Bi k="debugFloor" />: {floor.toFixed(4)}
          </p>
        )}
        <div className="row">
          {state !== 'on' && (
            <button className="btn secondary" onClick={() => void start()} disabled={state === 'starting'}>
              <Bi k="debugStartMic" />
            </button>
          )}
          <button className="btn" onClick={() => void recordOne()} disabled={busy}>
            <Bi k="debugRecordOne" />
          </button>
          <button className="btn secondary" onClick={() => clip && void playBlob(clip)} disabled={!clip}>
            <Bi k="debugPlayBack" />
          </button>
          <button className="btn secondary" onClick={() => void match()} disabled={!clip}>
            <Bi k="debugMatch" />
          </button>
        </div>
        {busy && <p aria-live="polite"><Bi k="debugListening" /></p>}
        {heardNothing && <p aria-live="polite"><Bi k="debugNothingHeard" /></p>}
        <p className="small muted"><Bi k="debugSelfHearing" /></p>
      </section>

      <section className="card stack">
        <div className="row">
          <button className="btn" onClick={() => void say(tLocal('debugTtsLine'))}>
            <Bi k="debugTtsTest" />
          </button>
        </div>
        <h2><Bi k="debugVoices" /></h2>
        {voices.length === 0 && <p><Bi k="debugNoVoices" /></p>}
        {hindi.length === 0 && (
          <p className="banner amber"><Bi k={prefs.serverTts ? 'debugServerVoice' : 'debugNoHindi'} /></p>
        )}
        <ul className="voice-list small">
          {voices.map((v) => (
            <li key={v.voiceURI}>
              {v.name} · {v.lang}
              {v.default ? ' · default' : ''}
            </li>
          ))}
        </ul>
      </section>

      {phrases && phrases.length > 0 && (
        <RecordHelper rec={rec} phrases={phrases} ensureMic={async () => state === 'on' || (await start())} />
      )}

      {result && (
        <section className="card">
          <h2><Bi k="debugRaw" /></h2>
          <pre className="json">
            {result instanceof ApiError
              ? JSON.stringify({ error: result.code, message_hi: result.hi, message_en: result.en }, null, 2)
              : JSON.stringify(result, null, 2)}
          </pre>
        </section>
      )}
    </main>
  )
}
