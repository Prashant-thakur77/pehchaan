import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, ApiError } from '../api'
import { Bi } from '../components/Bi'
import { Hero } from '../components/Hero'
import type { Mood } from '../components/Diya'
import { both, uiLang, type Key } from '../i18n'
import { chooseLang, useLang, useLanguages } from '../lib/language'
import { useInstall } from '../lib/install'

const SLIDES: { mood: Mood; color: string; title: Key; body: Key }[] = [
  { mood: 'happy', color: '#ffb627', title: 'onbHiT', body: 'onbHiB' },
  { mood: 'listening', color: '#7ee2a8', title: 'onbTeachT', body: 'onbTeachB' },
  { mood: 'asking', color: '#8fd3ff', title: 'onbAskT', body: 'onbAskB' },
  { mood: 'idle', color: '#f8a4d2', title: 'onbHelpT', body: 'onbHelpB' },
]

/** First run: Diya introduces herself in four short slides, then the person sets up their profile. */
export default function Welcome() {
  const nav = useNavigate()
  const [slide, setSlide] = useState(0)
  const [speaker, setSpeaker] = useState('')
  const [caregiver, setCaregiver] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ hi: string; en: string } | null>(null)
  const lang = useLang()
  const langs = useLanguages()
  const { canInstall, install } = useInstall()
  const touch = useRef<number | null>(null)
  const last = SLIDES.length
  const go = (n: number) => setSlide(Math.max(0, Math.min(last, n)))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, select, textarea')) return
      if (e.key === 'ArrowRight') setSlide((x) => Math.min(last, x + 1))
      if (e.key === 'ArrowLeft') setSlide((x) => Math.max(0, x - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [last])

  const start = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!speaker.trim()) return setError(both('welcomeNeedName'))
    setBusy(true)
    try {
      await api.setProfile({ speaker_name: speaker.trim(), caregiver_name: caregiver.trim(), language: uiLang() })
      nav('/app/enroll?start=1')
    } catch (err) {
      if (err instanceof ApiError) setError(err)
      setBusy(false)
    }
  }

  const demo = async () => {
    setBusy(true)
    try {
      await api.demoReset()
      nav('/app')
    } catch (err) {
      if (err instanceof ApiError) setError(err)
      setBusy(false)
    }
  }

  const s = SLIDES[slide]
  const dots = (
    <div className="dots">
      {Array.from({ length: last + 1 }, (_, i) => (
        <button key={i} type="button" aria-current={i === slide ? 'step' : undefined} aria-label={`${i + 1} / ${last + 1}`}
          className={i === slide ? 'on' : ''} onClick={() => go(i)} />
      ))}
    </div>
  )

  return (
    <main className="page talk welcome"
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return
        const dx = e.changedTouches[0].clientX - touch.current
        if (Math.abs(dx) > 50) go(slide + (dx < 0 ? 1 : -1))
        touch.current = null
      }}>
      <Hero
        mood={s?.mood ?? 'happy'}
        color={s?.color ?? '#ffb627'}
        bar={
          <>
            <span className="hero-wm"><Bi k="appName" /></span>
            {slide < last && (
              <button type="button" className="btn skip" onClick={() => go(last)}><Bi k="onbSkip" /></button>
            )}
          </>
        }
      />
      <div className="below stack center onb" key={slide}>
        {dots}
        {s ? (
          <>
            <h1 className="h1 c"><Bi k={s.title} /></h1>
            <p className="sub c"><Bi k={s.body} /></p>
            {slide === 0 && (
              <div className="lang-chips" role="group" aria-label="Language">
                {langs.map((l) => (
                  <button key={l.code} type="button" className={`chip ${l.code === lang ? '' : 'outline'}`}
                    aria-pressed={l.code === lang} onClick={() => chooseLang(l.code)} lang={l.code}>
                    {l.name}
                  </button>
                ))}
              </div>
            )}
            <button type="button" className="btn xl primary onb-next" onClick={() => go(slide + 1)}>
              <Bi k="onbNext" />
            </button>
          </>
        ) : (
          <>
            <h1 className="h1 c"><Bi k="welcomeTitle" /></h1>
            <p className="sub c"><Bi k="welcomeIntro" /></p>
            <form className="stack setup" onSubmit={(e) => void start(e)}>
              <label>
                <Bi k="speakerName" />
                <input value={speaker} onChange={(e) => setSpeaker(e.target.value)} maxLength={60} autoComplete="off" />
              </label>
              <label>
                <Bi k="caregiverName" />
                <input value={caregiver} onChange={(e) => setCaregiver(e.target.value)} maxLength={60} autoComplete="off" />
              </label>
              <label>
                <Bi k="welcomeLanguage" />
                <select value={lang} onChange={(e) => chooseLang(e.target.value)}>
                  {langs.map((l) => (
                    <option key={l.code} value={l.code}>{l.name} · {l.name_en}</option>
                  ))}
                </select>
              </label>
              {error && <p className="banner red" role="alert">{error.hi}<br />{error.en}</p>}
              <button className="btn xl primary" type="submit" disabled={busy}><Bi k="welcomeStart" /></button>
            </form>
            {canInstall && (
              <button className="btn outline" onClick={() => void install()}><Bi k="installApp" /></button>
            )}
            <div className="card stack demo-card">
              <p className="note"><Bi k="welcomeDemoNote" /></p>
              <button className="btn outline" onClick={() => void demo()} disabled={busy}><Bi k="welcomeDemo" /></button>
            </div>
          </>
        )}
      </div>
    </main>
  )
}
