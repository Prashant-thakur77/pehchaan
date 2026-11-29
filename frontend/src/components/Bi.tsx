import { both, type Key, type Vars } from '../i18n'

/** Hindi on top, English below: the only way UI text is rendered. */
export function Bi({ k, vars, className }: { k: Key; vars?: Vars; className?: string }) {
  const t = both(k, vars)
  return (
    <span className={`bi ${className ?? ''}`}>
      <span className="bi-hi" lang="hi">{t.hi}</span>
      <span className="bi-en" lang="en">{t.en}</span>
    </span>
  )
}
