import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, ApiError, fetchBlob, type Config, type DemoClip, type DemoSamples as Demo, type MatchResult } from '../api'
import { cancelSpeech } from '../audio/speak'
import { say } from '../audio/voice'
import { Icon } from '../components/Icon'
import { useMic } from '../audio/useMic'
import { AskCard } from '../components/AskCard'
import { BigSentence } from '../components/BigSentence'
import { DemoSamples } from '../components/DemoSamples'
import { EnginePanel } from '../components/EnginePanel'
import { Bi } from '../components/Bi'
import { LevelMeter } from '../components/LevelMeter'
import { MicBanner } from '../components/MicBanner'
import { StateCircle } from '../components/StateCircle'
import { talkUnlocked } from '../enroll/flow'
import { useRunnerState } from '../lib/runner'
import { usePhrases } from '../lib/phrases'
import { meaningOf } from '../lib/meaning'
import { micEar, ScriptedEar, SilentEar, type SourcedEar } from '../talk/ears'
import { initialTalk } from '../talk/machine'
import { createTalkRunner } from '../talk/runner'

export default function Talk() {
  const nav = useNavigate()
  const { phrases } = usePhrases()
  const { rec, error: micError, level, start: startMic } = useMic(false)
  const earRef = useRef<SourcedEar>(new SilentEar())
  const [lastMatch, setLastMatch] = useState<MatchResult | null>(null)
  const [alerted, setAlerted] = useState(false)
  const [config, setConfig] = useState<Config | null>(null)
  const [heardBy, setHeardBy] = useState<string | null>(null)
  const [showing, setShowing] = useState(false)
  const [helpSent, setHelpSent] = useState(false)

  const callHelp = async () => {
    try {
      await api.help()
      setHelpSent(true)
      window.setTimeout(() => setHelpSent(false), 6000)
    } catch {
      // the server banner shows the problem
    }
  }

  useEffect(() => {
    api.config().then(setConfig).catch(() => undefined)
  }, [])

  useEffect(() => {
    api.getProfile().catch((e) => {
      if (e instanceof ApiError && e.status === 404) nav('/welcome')
    })
  }, [nav])

  const runner = useMemo(
    () =>
      createTalkRunner(initialTalk, {
        ear: () => earRef.current,
        calibrate: async () => (rec.ready ? rec.calibrate(2000) : { floor: 0, noisy: false }),
        onMatch: (m) => {
          setLastMatch(m)
          setHeardBy(null)
          setAlerted(false)
        },
        onAlert: () => setAlerted(true),
      }),
    [rec],
  )
  const s = useRunnerState(runner, initialTalk)

  useEffect(
    () => () => {
      runner.stop()
      earRef.current.cancel()
      cancelSpeech()
    },
    [runner],
  )

  const start = useCallback(async () => {
    if (s.phase !== 'idle' && s.phase !== 'stopped') return
    const ok = rec.ready || (await startMic())
    earRef.current = ok ? micEar(rec) : new SilentEar()
    runner.dispatch({ type: 'START' })
  }, [rec, runner, s.phase, startMic])

  const playDemo = useCallback(
    async (clip: DemoClip, demo: Demo) => {
      const answerUrl = clip.answer === 'nahi' ? demo.nahi_url : demo.haan_url
      const urls = [clip.url, answerUrl, clip.then === 'galat' ? demo.galat_url : undefined].filter((u): u is string => !!u)
      let blobs: Blob[]
      try {
        blobs = await Promise.all(urls.map(fetchBlob))
      } catch {
        return
      }
      const previous = earRef.current
      const after = rec.ready ? micEar(rec) : new SilentEar()
      earRef.current = new ScriptedEar(blobs, after)
      if (s.phase === 'idle' || s.phase === 'stopped') runner.dispatch({ type: 'START' })
      else previous.cancel() // stop waiting on the mic; the next listen takes the demo clip
    },
    [rec, runner, s.phase],
  )

  // a demo button sits at the bottom: bring the question / sentence into view when the loop talks
  useEffect(() => {
    if (s.phase !== 'asking' && s.phase !== 'speaking') return
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    document.querySelector('.talk-main')?.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' })
  }, [s.phase])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || (e.target as HTMLElement)?.closest('input, textarea, button, select')) return
      e.preventDefault()
      void start()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [start])

  if (phrases && !talkUnlocked(phrases)) {
    return (
      <main className="page stack center">
        <h1><Bi k="talkNeedsEnroll" /></h1>
        <Link className="btn big" to="/enroll"><Bi k="talkGoEnroll" /></Link>
      </main>
    )
  }

  const showAsk = (s.phase === 'asking' || s.phase === 'confirming') && s.asking
  const showSentence = (s.phase === 'speaking' || s.phase === 'retract') && s.sentence
  const other = s.match?.outcome === 'ambiguous' ? s.queue.find((c) => c.id !== s.asking?.id) : null
  const focus = s.asking ?? (s.said ? { id: s.said.phraseId } : null)
  const meaning = focus ? meaningOf(focus) : null

  return (
    <main className="page talk">
      {micError && <MicBanner code={micError} onRetry={() => void startMic()} />}
      <div className="talk-grid with-engine">
        <div className="talk-main stack center">
          <StateCircle phase={s.phase} level={level} onPress={() => void start()} color={meaning?.color} icon={meaning?.icon} />
          <LevelMeter level={level} active={s.phase === 'listening' || s.phase === 'confirming' || s.phase === 'retract'} />
          {(s.phase === 'idle' || s.phase === 'stopped') && (
            <button className="btn big" onClick={() => void start()}><Bi k="talkStart" /></button>
          )}
          {showAsk && s.asking && <AskCard asking={s.asking} other={other} question={s.line} heardBy={heardBy} />}
          {showSentence && s.sentence && <BigSentence text={s.sentence} urgent={s.said?.urgent} />}
          {s.phase === 'retract' && <p className="small muted" aria-live="polite"><Bi k="talkRetractHint" /></p>}
          <div className="quick">
            {s.sentence && (s.phase === 'speaking' || s.phase === 'retract' || s.phase === 'listening') && (
              <button className="btn secondary" onClick={() => setShowing(true)}>
                <Icon name="flip" size={24} /> <Bi k="talkShow" />
              </button>
            )}
            <button className="btn danger" onClick={() => void callHelp()} disabled={helpSent}>
              <Icon name="help" size={24} /> <Bi k={helpSent ? 'talkHelpSent' : 'talkHelp'} />
            </button>
          </div>
          {!showAsk && !showSentence && s.line && <p className="talk-line" lang="hi" aria-live="polite">{s.line}</p>}
          {s.said && (s.phase === 'listening' || s.phase === 'retract') && (
            <p className={`badge ${s.retracted ? 'amber' : 'green'}`} role="status">
              {s.retracted ? <Bi k="talkRetracted" /> : <Bi k="talkLastSaid" vars={{ text: s.sentence ?? s.said.phraseId }} />}
              {alerted && !s.retracted && (
                <>
                  {' · '}
                  <Bi k="talkAlertSent" />
                </>
              )}
            </p>
          )}
          {s.error && <p className="banner red" role="alert">{s.error.hi}<br />{s.error.en}</p>}
          {(s.phase === 'idle' || s.phase === 'listening') && <p className="small muted"><Bi k="talkSpaceHint" /></p>}
          {s.phase !== 'idle' && s.phase !== 'stopped' && (
            <button className="btn ghost" onClick={() => {
              runner.dispatch({ type: 'STOP' })
              earRef.current.cancel()
              cancelSpeech()
            }}>
              <Bi k="talkStop" />
            </button>
          )}
        </div>
        <EnginePanel match={lastMatch} config={config} onAsr={setHeardBy} />
      </div>
      {showing && s.sentence && (
        <div className="show-card" role="dialog" aria-modal="true" style={{ ['--hue' as string]: meaning?.color }}>
          <span className="tile-icon" aria-hidden><Icon name={meaning?.icon ?? 'speak'} size={34} /></span>
          <p className="show-text">{s.sentence}</p>
          <div className="stack">
            <button className="btn big" onClick={() => s.sentence && void say(s.sentence)}>
              <Icon name="speak" size={30} /> <Bi k="talkSayAgainBtn" />
            </button>
            <button className="btn big secondary" onClick={() => setShowing(false)}><Bi k="talkDone" /></button>
          </div>
        </div>
      )}
      <DemoSamples onPlay={(c, d) => void playDemo(c, d)} busy={s.phase !== 'idle' && s.phase !== 'listening' && s.phase !== 'stopped'} />
    </main>
  )
}
