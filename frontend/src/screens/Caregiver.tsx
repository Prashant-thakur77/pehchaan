import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, type AlertMsg, type Today } from '../api'
import { Alarm } from '../audio/alarm'
import { sound } from '../audio/voice'
import { Bi } from '../components/Bi'
import { Hero } from '../components/Hero'
import { apply, digest, escalated, isToday, openUrgent, type Inbox } from '../caregiver/inbox'
import { tEn, tLocal } from '../i18n'
import { AlertFeed, type WsStatus } from '../lib/ws'

const NAME_KEY = 'pehchaan.caregiver'

export default function Caregiver() {
  const [inbox, setInbox] = useState<Inbox>([])
  const [status, setStatus] = useState<WsStatus>('connecting')
  const [soundOn, setSoundOn] = useState(false)
  const [today, setToday] = useState<Today | null>(null)
  const [notes, setNotes] = useState<Record<number, string>>({})
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? '')
  const alarm = useRef(new Alarm())
  const soundOnRef = useRef(false)

  const refreshToday = useCallback(() => {
    api.today().then(setToday).catch(() => undefined)
  }, [])

  useEffect(() => {
    const feed = new AlertFeed({
      onStatus: setStatus,
      onMessage: (m: AlertMsg) => {
        if (!isToday(m.at)) return
        setInbox((l) => {
          const known = l.some((a) => a.id === m.id)
          if (m.type === 'alert' && !known && !m.urgent && m.state === 'open' && soundOnRef.current) void sound('chime')
          // a phone notification when this screen is in the background: every new urgent alert, and escalations
          const newUrgent = m.type === 'alert' && !known && m.urgent && m.state === 'open' && document.hidden
          if ((newUrgent || m.type === 'escalate') && 'Notification' in window && Notification.permission === 'granted') {
            new Notification(tLocal('cgNotifyTitle'), { body: `${m.text}\n${m.sub}`, requireInteraction: true })
          }
          return apply(l, m)
        })
        refreshToday()
      },
    })
    feed.start()
    refreshToday()
    const a = alarm.current
    return () => {
      feed.stop()
      a.stop()
    }
  }, [refreshToday])

  const urgentOpen = openUrgent(inbox)
  const escalatedOpen = escalated(inbox)
  useEffect(() => {
    if (soundOn && urgentOpen.length) alarm.current.start(escalatedOpen.length ? 1 : 0.6)
    else alarm.current.stop()
  }, [soundOn, urgentOpen.length, escalatedOpen.length])

  const enableSound = () => {
    soundOnRef.current = true
    setSoundOn(true)
    void sound('chime', 0.4)
    if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission()
  }

  const ack = async (a: AlertMsg) => {
    const by = name.trim() || `${tLocal('navCaregiver')} / ${tEn('navCaregiver')}`
    try {
      const r = await api.ack(a.id, by)
      setInbox((l) => apply(l, { ...a, type: 'update', state: r.state as AlertMsg['state'], acked_by: r.acked_by }))
      if (!r.first) setNotes((n) => ({ ...n, [a.id]: r.acked_by ?? '' }))
    } catch {
      // the connection banner already shows the problem; the alert stays open and keeps sounding
    }
  }

  const d = useMemo(() => digest(today), [today])

  return (
    <main className={`page talk caregiver ${escalatedOpen.length ? 'escalated' : ''}`}>
      {status !== 'open' && (
        <div className="banner red" role="alert">
          <Bi k={status === 'closed' ? 'cgDisconnected' : 'cgConnecting'} />
        </div>
      )}
      {escalatedOpen.length > 0 && (
        <div className="escalation" role="alert">
          <p className="escalation-title"><Bi k="cgEscalated" /></p>
          <p lang="hi" className="escalation-text">{escalatedOpen[0].text}</p>
          <p><Bi k="cgEscalatedNote" /></p>
          <button className="btn big danger-invert" onClick={() => void ack(escalatedOpen[0])}><Bi k="cgHandled" /></button>
        </div>
      )}
      <Hero
        mood={urgentOpen.length ? 'asking' : 'sleep'}
        color={urgentOpen.length ? '#ff6b5e' : '#8fd3ff'}
        bar={<span className="hero-wm"><Bi k="cgTitle" /></span>}
      />
      <div className="below stack">
      <div className="calm c" aria-live="polite">
        <h1 className="h1"><Bi k={urgentOpen.length ? 'cgNeedT' : 'cgCalmT'} /></h1>
        <p className="sub"><Bi k={urgentOpen.length ? 'cgNeedB' : 'cgCalmB'} /></p>
      </div>

      <section className="stack" aria-label={`${tLocal('cgTitle')} / ${tEn('cgTitle')}`}>
        {inbox.length === 0 && <p className="muted"><Bi k="cgNoAlerts" /></p>}
        {inbox.map((a) => (
          <article key={a.id} className={`alert-card card state-${a.state} ${a.urgent ? 'urgent' : ''}`}>
            <div className="alert-head">
              {a.urgent && a.state !== 'retracted' && <span className="tag urgent-tag"><Bi k="cgUrgent" /></span>}
              <time className="muted small">{new Date(a.at * 1000).toLocaleTimeString()}</time>
            </div>
            <p className="alert-text" lang="hi">{a.text}</p>
            {a.sub && <p className="muted">{a.sub}</p>}
            {a.state === 'open' && (
              <button className={`btn big ${a.urgent ? 'danger' : ''}`} onClick={() => void ack(a)}><Bi k="cgHandled" /></button>
            )}
            {a.state === 'acked' && (
              <p className="badge green">
                {notes[a.id] !== undefined ? (
                  <Bi k="cgAlreadyHandled" vars={{ by: notes[a.id] }} />
                ) : (
                  <Bi k="cgHandledBy" vars={{ by: a.acked_by ?? '' }} />
                )}
              </p>
            )}
            {a.state === 'retracted' && <p className="badge grey"><Bi k="cgRetracted" /></p>}
          </article>
        ))}
      </section>

      {!soundOn && (
        <div className="card row between">
          <span className="muted small"><Bi k="cgEnableNote" /></span>
          <button className="btn" onClick={enableSound}><Bi k="cgEnableSound" /></button>
        </div>
      )}
      <p className="digest" aria-live="polite">{d.hi}<br /><span className="muted small">{d.en}</span></p>
      <section className="card stack">
        <h2><Bi k="cgHistory" /></h2>
        <ul className="history">
          {(today?.events ?? []).map((e) => (
            <li key={e.id} className={e.state === 'retracted' ? 'retracted' : ''}>
              <time className="muted small">{new Date(e.at * 1000).toLocaleTimeString()}</time> {e.text}
              {e.state === 'retracted' && <span className="muted small"> · <Bi k="cgRetracted" /></span>}
            </li>
          ))}
        </ul>
        <p className="muted small">
          <Bi k="cgAttempts" vars={{ n: Object.values(today?.attempts ?? {}).reduce((x, y) => x + y, 0) }} />
        </p>
      </section>
      <div className="row between cg-name-row">
        <label className="cg-name">
          <Bi k="cgYourName" />
          <input value={name} maxLength={40} onChange={(e) => {
            setName(e.target.value)
            localStorage.setItem(NAME_KEY, e.target.value)
          }} />
        </label>
      </div>
      </div>
    </main>
  )
}
