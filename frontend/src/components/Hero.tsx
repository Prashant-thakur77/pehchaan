import { useState, type ReactNode } from 'react'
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
  const [boop, setBoop] = useState(0)
  return (
    <div className={`hero mood-${mood} ${boop ? `boop boop-${boop % 2}` : ''}`} style={{ ['--main' as string]: color }}>
      {bar && <div className="hero-bar">{bar}</div>}
      {onPress ? (
        <button type="button" className="hero-stage" onClick={() => {
          setBoop((b) => b + 1)
          onPress()
        }} aria-label={label}>
          <Diya mood={mood} color={color} level={level} />
        </button>
      ) : (
        <div className="hero-stage" aria-hidden onClick={() => setBoop((b) => b + 1)}>
          <Diya mood={mood} color={color} level={level} />
        </div>
      )}
      {badge && <div className="hero-badge" aria-hidden>{badge}</div>}
    </div>
  )
}
