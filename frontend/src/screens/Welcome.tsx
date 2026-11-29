import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, ApiError } from '../api'
import { Bi } from '../components/Bi'
import { both } from '../i18n'

export default function Welcome() {
  const nav = useNavigate()
  const [speaker, setSpeaker] = useState('')
  const [caregiver, setCaregiver] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ hi: string; en: string } | null>(null)

  const start = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!speaker.trim()) return setError(both('welcomeNeedName'))
    setBusy(true)
    try {
      await api.setProfile({ speaker_name: speaker.trim(), caregiver_name: caregiver.trim() })
      nav('/enroll?start=1')
    } catch (err) {
      if (err instanceof ApiError) setError(err)
      setBusy(false)
    }
  }

  const demo = async () => {
    setBusy(true)
    try {
      await api.demoReset()
      nav('/')
    } catch (err) {
      if (err instanceof ApiError) setError(err)
      setBusy(false)
    }
  }

  return (
    <main className="page stack welcome">
      <h1><Bi k="welcomeTitle" /></h1>
      <p><Bi k="welcomeIntro" /></p>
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
      <section className="card stack">
        <p className="muted"><Bi k="welcomeDemoNote" /></p>
        <button className="btn secondary" onClick={() => void demo()} disabled={busy}><Bi k="welcomeDemo" /></button>
      </section>
    </main>
  )
}
