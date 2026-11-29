import { useEffect, useState } from 'react'
import { api, type Settings as S } from '../api'
import { loadVoices } from '../audio/speak'
import { say } from '../audio/voice'
import { tLocal } from '../i18n'
import { useLanguages } from '../lib/language'
import { applySettings, bigText, setBigText } from '../lib/prefs'
import { Bi } from './Bi'

export function Settings() {
  const [s, setS] = useState<S | null>(null)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [saved, setSaved] = useState(false)
  const langs = useLanguages()
  const [big, setBig] = useState(bigText)
  useEffect(() => {
    void api.settings().then(setS)
    void loadVoices().then(setVoices)
  }, [])
  if (!s) return null
  const save = async (patch: Partial<S>) => {
    const next = await api.patchSettings(patch)
    setS(next)
    applySettings(next)
    setSaved(true)
    window.setTimeout(() => setSaved(false), 1500)
  }
  return (
    <section className="card stack settings">
      <h2><Bi k="phSettings" /></h2>
      <fieldset className="row">
        <legend><Bi k="setCaution" /></legend>
        {(['savdhan', 'santulit', 'tez'] as const).map((c) => (
          <label key={c} className="radio">
            <input type="radio" name="caution" checked={s.caution === c} onChange={() => void save({ caution: c })} />
            <Bi k={c === 'savdhan' ? 'setSavdhan' : c === 'santulit' ? 'setSantulit' : 'setTez'} />
          </label>
        ))}
      </fieldset>
      <label>
        <Bi k="setLanguage" />
        <select value={s.language} onChange={(e) => void save({ language: e.target.value })}>
          {langs.map((l) => (
            <option key={l.code} value={l.code}>{l.name} · {l.name_en}</option>
          ))}
        </select>
      </label>
      <p className="small muted"><Bi k="setLanguageNote" /></p>
      <label>
        <Bi k="setRate" /> ({s.tts_rate.toFixed(2)})
        <input type="range" min={0.5} max={1.3} step={0.05} value={s.tts_rate}
          onChange={(e) => setS({ ...s, tts_rate: Number(e.target.value) })}
          onPointerUp={() => void save({ tts_rate: s.tts_rate }).then(() => say(tLocal('debugTtsLine')))}
          onKeyUp={() => void save({ tts_rate: s.tts_rate })} />
      </label>
      <label>
        <Bi k="setVoice" />
        <select value={s.voice} onChange={(e) => void save({ voice: e.target.value })}>
          <option value="">{tLocal('setVoiceAuto')}</option>
          {voices.map((v) => (
            <option key={v.voiceURI} value={v.voiceURI}>{v.name} · {v.lang}</option>
          ))}
        </select>
      </label>
      <label className="check">
        <input type="checkbox" checked={s.noise_suppression} onChange={(e) => void save({ noise_suppression: e.target.checked })} />
        <Bi k="setNoise" />
      </label>
      <label className="check">
        <input type="checkbox" checked={big} onChange={(e) => {
          setBig(e.target.checked)
          setBigText(e.target.checked)
        }} />
        <Bi k="setBigText" />
      </label>
      {saved && <p className="badge green" role="status"><Bi k="setSaved" /></p>}
    </section>
  )
}
