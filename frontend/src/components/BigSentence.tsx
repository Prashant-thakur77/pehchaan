/** The sentence being spoken, as large as the screen allows. The same string is passed to speech. */
export function BigSentence({ text, sub, urgent }: { text: string; sub?: string; urgent?: boolean }) {
  return (
    <div className={`big-sentence ${urgent ? 'urgent' : ''}`} aria-live="assertive">
      <p className="big-sentence-text" lang="hi">{text}</p>
      {sub && sub !== text && <p className="big-sentence-sub">{sub}</p>}
    </div>
  )
}
