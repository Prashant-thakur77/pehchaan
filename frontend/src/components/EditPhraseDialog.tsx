import { useState } from 'react'
import { api, ApiError, type Phrase } from '../api'
import { Bi } from './Bi'

export function EditPhraseDialog({ phrase, onClose, onSaved }: { phrase: Phrase; onClose: () => void; onSaved: () => void }) {
  const [text, setText] = useState(phrase.text)
  const [sentence, setSentence] = useState(phrase.sentence)
  const [sentenceHi, setSentenceHi] = useState(phrase.sentence_hi)
  const [error, setError] = useState<ApiError | null>(null)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await api.patchPhrase(phrase.id, { text: text.trim(), sentence: sentence.trim(), sentence_hi: sentenceHi.trim() })
      onSaved()
    } catch (err) {
      setError(err instanceof ApiError ? err : null)
    }
  }
  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <form className="dialog card stack" role="dialog" aria-modal="true" aria-labelledby="edit-title"
        onClick={(e) => e.stopPropagation()} onSubmit={(e) => void submit(e)}>
        <h2 id="edit-title"><Bi k="phEditTitle" /></h2>
        <label><Bi k="fieldText" /><input value={text} onChange={(e) => setText(e.target.value)} required maxLength={60} autoFocus /></label>
        <label><Bi k="fieldSentence" /><input value={sentence} onChange={(e) => setSentence(e.target.value)} maxLength={200} /></label>
        <label><Bi k="fieldSentenceHi" /><input value={sentenceHi} onChange={(e) => setSentenceHi(e.target.value)} maxLength={200} lang="hi" /></label>
        {error && <p className="banner red" role="alert">{error.hi}<br />{error.en}</p>}
        <div className="row">
          <button className="btn" type="submit"><Bi k="save" /></button>
          <button className="btn ghost" type="button" onClick={onClose}><Bi k="cancel" /></button>
        </div>
      </form>
    </div>
  )
}
