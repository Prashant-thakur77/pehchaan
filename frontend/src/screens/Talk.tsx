import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, ApiError, fetchBlob, type Config, type DemoClip, type DemoSamples as Demo, type MatchResult } from '../api'
import { cancelSpeech } from '../audio/speak'
import { say } from '../audio/voice'
import { Icon } from '../components/Icon'
import { useMic } from '../audio/useMic'
import { AskCard } from '../components/AskCard'
import { BigSentence } from '../components/BigSentence'
import { Burst } from '../components/Burst'
import { DemoTour } from '../components/DemoTour'
import { Hero } from '../components/Hero'
import type { Mood } from '../components/Diya'
import { EnginePanel } from '../components/EnginePanel'
import { Bi } from '../components/Bi'
import { LevelMeter } from '../components/LevelMeter'
import { MicBanner } from '../components/MicBanner'
import { talkUnlocked } from '../enroll/flow'
import { useRunnerState } from '../lib/runner'
import { usePhrases } from '../lib/phrases'
import { meaningOf } from '../lib/meaning'
import { setStage, useWide } from '../lib/stage'
import { noteSpoken } from '../lib/journey'
import type { Key } from '../i18n'
import { micEar, ScriptedEar, SilentEar, type SourcedEar } from '../talk/ears'
import { initialTalk, type Phase } from '../talk/machine'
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
  const wide = useWide()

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
      if (e instanceof ApiError && e.status === 404) nav('/app/welcome')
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

  // the desktop stage shows the engine and the demo samples beside the phone
  const demoBusy = s.phase !== 'idle' && s.phase !== 'listening' && s.phase !== 'stopped'
  useEffect(() => {
    setStage({ match: lastMatch, config, onAsr: setHeardBy, playDemo: (c, d) => void playDemo(c, d), demoBusy, phase: s.phase })
  }, [lastMatch, config, playDemo, demoBusy, s.phase])
  useEffect(() => () => setStage({ playDemo: undefined, match: null }), [])

  // a sentence spoken after the person's own "haan" may light a lamp (counted once per sentence)
  const counted = useRef<unknown>(null)
  useEffect(() => {
    if (s.phase !== 'speaking' || !s.said || counted.current === s.said) return
    counted.current = s.said
    if (phrases) noteSpoken(phrases)
  }, [s.phase, s.said, phrases])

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
        <Link className="btn big" to="/app/enroll"><Bi k="talkGoEnroll" /></Link>
      </main>
    )
  }

  const showAsk = (s.phase === 'asking' || s.phase === 'confirming') && s.asking
  const showSentence = (s.phase === 'speaking' || s.phase === 'retract') && s.sentence
  const other = s.match?.outcome === 'ambiguous' ? s.queue.find((c) => c.id !== s.asking?.id) : null
  const focus = s.asking ?? (s.said ? { id: s.said.phraseId } : null)
  const meaning = focus ? meaningOf(focus) : null

  const mood: Mood =
    s.phase === 'thinking' ? 'thinking'
      : s.phase === 'asking' ? 'asking'
        : s.phase === 'speaking' ? 'happy'
          : s.phase === 'listening' && s.match?.outcome === 'reject' && s.line ? 'sorry'
            : s.phase === 'listening' || s.phase === 'confirming' || s.phase === 'retract' ? 'listening'
              : 'idle'
  const heroColor = meaning && (showAsk || showSentence || s.phase === 'retract') ? meaning.color : PHASE_COLOR[s.phase] ?? '#ffb020'

  return (
    <main className="page talk">
      <Hero
        mood={mood}
        color={heroColor}
        level={s.phase === 'listening' || s.phase === 'confirming' || s.phase === 'retract' ? level : 0}
        onPress={() => void start()}
        label={s.phase === 'idle' || s.phase === 'stopped' ? 'start' : undefined}
        bar={
          <>
            <span className="hero-wm"><Bi k="appName" /></span>
            <span className={`tag phase-tag phase-${s.phase}`} aria-live="polite"><Bi k={TITLE[s.phase]} /></span>
          </>
        }
        badge={meaning && (showAsk || showSentence) ? <Icon name={meaning.icon} size={30} /> : undefined}
      />
      <div className="below talk-main stack center">
        {micError && <MicBanner code={micError} onRetry={() => void startMic()} />}
        {!showAsk && !showSentence && (
          <h1 className="h1 c">{s.phase === 'idle' || s.phase === 'stopped' ? <Bi k="talkHello" /> : <Bi k={TITLE[s.phase]} />}</h1>
        )}
        {showAsk && s.asking && <AskCard asking={s.asking} other={other} question={s.line} heardBy={heardBy} />}
        {showSentence && s.sentence && <BigSentence text={s.sentence} urgent={s.said?.urgent} />}
        {s.phase === 'speaking' && !s.said?.urgent && <Burst />}
        {!showAsk && !showSentence && s.line && <p className="sub c" aria-live="polite">{s.line}</p>}
        {s.phase === 'retract' && <p className="sub c" aria-live="polite"><Bi k="talkRetractHint" /></p>}
        {(s.phase === 'listening' || s.phase === 'confirming' || s.phase === 'retract') && <LevelMeter level={level} active />}
        {(s.phase === 'idle' || s.phase === 'stopped') && (
          <button className="btn xl primary" onClick={() => void start()}><Icon name="mic" size={26} /> <Bi k="talkStart" /></button>
        )}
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
        <div className="quick">
          {s.sentence && (s.phase === 'speaking' || s.phase === 'retract' || s.phase === 'listening') && (
            <button className="btn outline" onClick={() => setShowing(true)}>
              <Icon name="flip" size={22} /> <Bi k="talkShow" />
            </button>
          )}
          <button className="btn danger" onClick={() => void callHelp()} disabled={helpSent}>
            <Icon name="help" size={22} /> <Bi k={helpSent ? 'talkHelpSent' : 'talkHelp'} />
          </button>
          {s.phase !== 'idle' && s.phase !== 'stopped' && (
            <button className="btn outline" onClick={() => {
              runner.dispatch({ type: 'STOP' })
              earRef.current.cancel()
              cancelSpeech()
            }}>
              <Icon name="x" size={22} /> <Bi k="talkStop" />
            </button>
          )}
        </div>
        {(s.phase === 'idle' || s.phase === 'listening') && <p className="note c"><Bi k="talkSpaceHint" /></p>}
        {!wide && <DemoTour onPlay={(c, d) => void playDemo(c, d)} busy={demoBusy} phase={s.phase} />}
        {!wide && <EnginePanel match={lastMatch} config={config} onAsr={setHeardBy} />}
      </div>
      {showing && s.sentence && (
        <div className="show-card" role="dialog" aria-modal="true" style={{ ['--hue' as string]: meaning?.color }}>
          <span className="tile-icon" aria-hidden><Icon name={meaning?.icon ?? 'speak'} size={34} /></span>
          <p className="show-text">{s.sentence}</p>
          <div className="stack">
            <button className="btn xl black" onClick={() => s.sentence && void say(s.sentence)}>
              <Icon name="speak" size={28} /> <Bi k="talkSayAgainBtn" />
            </button>
            <button className="btn outline-ink" onClick={() => setShowing(false)}><Bi k="talkDone" /></button>
          </div>
        </div>
      )}
    </main>
  )
}

const TITLE: Record<Phase, Key> = {
  idle: 'talkIdle',
  calibrating: 'talkCalibrating',
  listening: 'talkListening',
  thinking: 'talkThinking',
  asking: 'talkAsking',
  confirming: 'talkConfirming',
  speaking: 'talkSpeaking',
  retract: 'talkRetractWindow',
  stopped: 'talkStopped',
}

const PHASE_COLOR: Partial<Record<Phase, string>> = {
  idle: '#ffb020',
  stopped: '#ffb020',
  calibrating: '#ffb020',
  listening: '#7ee2a8',
  confirming: '#7ee2a8',
  thinking: '#ffd27a',
}
