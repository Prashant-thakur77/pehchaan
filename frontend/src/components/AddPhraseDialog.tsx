import { useState } from 'react'
import { api, ApiError } from '../api'
import { PALETTE, PICKABLE } from '../lib/meaning'
import { Bi } from './Bi'
import { Icon } from './Icon'

/** Caregiver form: a new phrase (words) or the speaker's own sound. */
export function AddPhraseDialog({ onClose, onAdded }: { onClose: () => void; onAdded: (id: string) => void }) {
  const [text, setText] = useState('')
  const [sentence, setSentence] = useState('')
  const [sentenceHi, setSentenceHi] = useState('')
  const [urgent, setUrgent] = useState(false)
  const [kind, setKind] = useState<'words' | 'sound'>('words')
  const [icon, setIcon] = useState('water')
  const [error, setError] = useState<ApiError | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    try {
      const { id } = await api.createPhrase({
        text: text.trim(),
        sentence: sentence.trim() || text.trim(),
        sentence_hi: sentenceHi.trim() || undefined,
        urgent,
        kind,
        icon,
      })
      onAdded(id)
    } catch (err) {
      setError(err instanceof ApiError ? err : null)
    }
  }

  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <form className="dialog card stack" role="dialog" aria-modal="true" aria-labelledby="add-title"
        onClick={(e) => e.stopPropagation()} onSubmit={(e) => void submit(e)}>
        <h2 id="add-title"><Bi k="addPhraseTitle" /></h2>
        <fieldset className="row kind-pick">
          <legend><Bi k="fieldKind" /></legend>
          <label className="radio">
            <input type="radio" name="kind" checked={kind === 'words'} onChange={() => setKind('words')} />
            <Bi k="kindWords" />
          </label>
          <label className="radio">
            <input type="radio" name="kind" checked={kind === 'sound'} onChange={() => setKind('sound')} />
            <Bi k="kindSound" />
          </label>
        </fieldset>
        <fieldset>
          <legend><Bi k="addIcon" /></legend>
          <div className="icon-pick">
            {PICKABLE.map((name) => (
              <button key={name} type="button" aria-pressed={icon === name} aria-label={name}
                style={{ ['--tile' as string]: PALETTE[name] }} onClick={() => setIcon(name)}>
                <Icon name={name} size={34} />
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          <Bi k="fieldText" />
          <input value={text} onChange={(e) => setText(e.target.value)} required maxLength={60} autoFocus />
        </label>
        <label>
          <Bi k="fieldSentence" />
          <input value={sentence} onChange={(e) => setSentence(e.target.value)} maxLength={200} />
        </label>
        <label>
          <Bi k="fieldSentenceHi" />
          <input value={sentenceHi} onChange={(e) => setSentenceHi(e.target.value)} maxLength={200} lang="hi" />
        </label>
        <label className="check">
          <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />
          <Bi k="fieldUrgent" />
        </label>
        {error && <p className="banner red" role="alert">{error.hi}<br />{error.en}</p>}
        <div className="row">
          <button className="btn" type="submit"><Bi k="save" /></button>
          <button className="btn ghost" type="button" onClick={onClose}><Bi k="cancel" /></button>
        </div>
      </form>
    </div>
  )
}
