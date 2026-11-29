import { both, uiLang, type Key, type Vars } from '../i18n'

/** The chosen language on top, English below: the only way UI text is rendered. */
export function Bi({ k, vars, className }: { k: Key; vars?: Vars; className?: string }) {
  const t = both(k, vars)
  const lang = uiLang()
  return (
    <span className={`bi ${className ?? ''}`}>
      <span className="bi-hi" lang={lang}>{t.hi}</span>
      {lang !== 'en' && <span className="bi-en" lang="en">{t.en}</span>}
    </span>
  )
}
