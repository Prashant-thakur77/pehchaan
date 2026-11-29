import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, ApiError } from '../api'
import { Bi } from '../components/Bi'
import { both, uiLang } from '../i18n'
import { chooseLang, useLang, useLanguages } from '../lib/language'
import { useInstall } from '../lib/install'

export default function Welcome() {
  const nav = useNavigate()
  const [speaker, setSpeaker] = useState('')
  const [caregiver, setCaregiver] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ hi: string; en: string } | null>(null)
  const lang = useLang()
  const langs = useLanguages()
  const { canInstall, install } = useInstall()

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

  return (
    <main className="page stack welcome">
      <h1><Bi k="welcomeTitle" /></h1>
      <p><Bi k="welcomeIntro" /></p>
      <section className="card stack" aria-labelledby="lang-title">
        <h2 id="lang-title"><Bi k="welcomeLanguage" /></h2>
        <div className="lang-pick">
          {langs.map((l) => (
            <button key={l.code} type="button" className={`btn ${l.code === lang ? '' : 'secondary'}`}
              aria-pressed={l.code === lang} onClick={() => chooseLang(l.code)} lang={l.code}>
              <span className="bi"><span className="bi-hi">{l.name}</span><span className="bi-en" lang="en">{l.name_en}</span></span>
            </button>
          ))}
        </div>
        <p className="small muted"><Bi k="setLanguageNote" /></p>
      </section>
      <form className="card stack" onSubmit={(e) => void start(e)}>
        <label>
          <Bi k="speakerName" />
          <input value={speaker} onChange={(e) => setSpeaker(e.target.value)} maxLength={60} autoComplete="off" />
        </label>
        <label>
          <Bi k="caregiverName" />
          <input value={caregiver} onChange={(e) => setCaregiver(e.target.value)} maxLength={60} autoComplete="off" />
        </label>
        {error && <p className="banner red" role="alert">{error.hi}<br />{error.en}</p>}
        <button className="btn big" type="submit" disabled={busy}><Bi k="welcomeStart" /></button>
      </form>
      {canInstall && (
        <button className="btn secondary" onClick={() => void install()}><Bi k="installApp" /></button>
      )}
      <section className="card stack">
        <p className="muted"><Bi k="welcomeDemoNote" /></p>
        <button className="btn secondary" onClick={() => void demo()} disabled={busy}><Bi k="welcomeDemo" /></button>
      </section>
    </main>
  )
}
