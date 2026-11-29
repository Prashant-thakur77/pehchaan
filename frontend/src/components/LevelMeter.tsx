import { both } from '../i18n'

/** Horizontal loudness bar, 0..1. */
export function LevelMeter({ level, active = true }: { level: number; active?: boolean }) {
  const pct = Math.round(Math.min(1, Math.max(0, level)) * 100)
  const t = both('level')
  return (
    <div className={`meter ${active ? '' : 'off'}`} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}
      aria-label={`${t.hi} / ${t.en}`}>
      <div className="meter-fill" style={{ width: `${pct}%` }} />
    </div>
  )
}
