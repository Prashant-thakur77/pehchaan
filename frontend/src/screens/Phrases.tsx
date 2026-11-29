import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, ApiError, fetchBlob, type Phrase } from '../api'
import { playBlob } from '../audio/voice'
import { AddPhraseDialog } from '../components/AddPhraseDialog'
import { Bi } from '../components/Bi'
import { Icon } from '../components/Icon'
import { EditPhraseDialog } from '../components/EditPhraseDialog'
import { PhraseGrid } from '../components/PhraseGrid'
import { Lamps } from '../components/Lamps'
import { Settings } from '../components/Settings'
import { both } from '../i18n'
import { usePhrases } from '../lib/phrases'

const confirmBoth = (k: Parameters<typeof both>[0], vars?: Record<string, string | number>) => {
  const t = both(k, vars)
  return window.confirm(`${t.hi}\n${t.en}`)
}

export default function Phrases() {
  const nav = useNavigate()
  const { phrases, reload, error } = usePhrases()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Phrase | null>(null)
  const [notice, setNotice] = useState<{ hi: string; en: string } | null>(null)

  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn()
      setNotice(null)
    } catch (e) {
      if (e instanceof ApiError) setNotice({ hi: e.hi, en: e.en })
    }
    await reload()
  }

  const actions = {
    onUrgent: (p: Phrase) => void act(() => api.patchPhrase(p.id, { urgent: !p.urgent })),
    onEdit: (p: Phrase) => setEditing(p),
    onPlay: (p: Phrase) =>
      void act(async () => {
        for (const s of await api.samples(p.id)) await playBlob(await fetchBlob(s.url))
      }),
    onRerecord: (p: Phrase) => {
      if (p.samples > 0 && !confirmBoth('phRerecordConfirm', { text: p.text })) return
      void act(async () => {
        if (p.samples > 0) await api.clearSamples(p.id)
        nav(`/app/enroll?phrase=${p.id}&start=1`)
      })
    },
    onDelete: (p: Phrase) => {
      if (confirmBoth('phDeleteConfirm', { text: p.text })) void act(() => api.deletePhrase(p.id))
    },
  }

  const importFile = async (f: File | undefined) => {
    if (!f || !confirmBoth('phImportConfirm')) return
    try {
      const r = await api.importProfile(f)
      setNotice(both('phImportDone', { phrases: r.phrases, samples: r.samples }))
    } catch (e) {
      if (e instanceof ApiError) setNotice({ hi: e.hi, en: e.en })
    }
    await reload()
  }

  const system = phrases?.filter((p) => p.is_system) ?? []
  const normal = phrases?.filter((p) => !p.is_system) ?? []

  return (
    <main className="page stack">
      <div className="row between">
        <h1><Bi k="phTitle" /></h1>
        <div className="row">
          <button className="btn" onClick={() => setAdding(true)}><Bi k="phTeachNew" /></button>
          <a className="btn secondary" href="/api/export" download><Bi k="phExport" /></a>
          <label className="btn secondary file-btn">
            <Bi k="phImport" />
            <input type="file" accept=".zip,application/zip" onChange={(e) => void importFile(e.target.files?.[0])} />
          </label>
        </div>
      </div>
      {(notice || error) && (
        <p className="banner amber" role="status">{(notice ?? error)!.hi}<br />{(notice ?? error)!.en}</p>
      )}
      {phrases === null && !error && <p className="muted"><Bi k="loading" /></p>}
      {phrases && <Lamps phrases={phrases} />}
      <PhraseGrid phrases={normal} actions={actions} />
      <h2><Bi k="phSystem" /></h2>
      <p className="muted small"><Bi k="phSystemNote" /></p>
      <PhraseGrid phrases={system} actions={actions} />
      <Settings />
      <section className="card row between">
        <span className="small muted"><Bi k="newProfileConfirm" /></span>
        <button className="btn danger" onClick={() => {
          if (confirmBoth('newProfileConfirm')) void api.deleteProfile().then(() => nav('/app/welcome'))
        }}>
          <Bi k="newProfile" />
        </button>
      </section>
      <nav className="row more-links" aria-label="More">
        <Link className="btn secondary" to="/app/lab"><Icon name="lab" size={24} /> <Bi k="navLab" /></Link>
        <Link className="btn secondary" to="/app/debug"><Icon name="wrench" size={24} /> <Bi k="navDebug" /></Link>
      </nav>
      {adding && (
        <AddPhraseDialog onClose={() => setAdding(false)} onAdded={(id) => {
          setAdding(false)
          nav(`/app/enroll?phrase=${id}&start=1`)
        }} />
      )}
      {editing && (
        <EditPhraseDialog phrase={editing} onClose={() => setEditing(null)} onSaved={() => {
          setEditing(null)
          void reload()
        }} />
      )}
    </main>
  )
}
