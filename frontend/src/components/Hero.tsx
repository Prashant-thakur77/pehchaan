import type { ReactNode } from 'react'
import { Diya, type Mood } from './Diya'

/** The pale top area of a screen with Diya rising from its bottom edge, and a bar of controls on top. */
export function Hero({ mood, color, level = 0, bar, badge, onPress, label }: {
  mood: Mood
  color: string
  level?: number
  bar?: ReactNode
  badge?: ReactNode
  onPress?: () => void
  label?: string
}) {
  return (
    <div className={`hero mood-${mood}`} style={{ ['--main' as string]: color }}>
      {bar && <div className="hero-bar">{bar}</div>}
      <button type="button" className="hero-stage" onClick={onPress} aria-label={label} tabIndex={onPress ? 0 : -1}>
        <Diya mood={mood} color={color} level={level} />
      </button>
      {badge && <div className="hero-badge" aria-hidden>{badge}</div>}
    </div>
  )
}
