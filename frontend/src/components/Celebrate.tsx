import { useEffect, useState } from 'react'
import { onCelebrate, type Lamp as LampT } from '../lib/journey'
import { Bi } from './Bi'
import { Burst } from './Burst'
import { Lamp } from './Lamp'

/** A small toast when a new lamp is lit. It never blocks the voice loop and closes by itself. */
export function Celebrate() {
  const [lit, setLit] = useState<LampT | null>(null)
  useEffect(
    () =>
      onCelebrate((l) => setLit(l[0])),
    [],
  )
  useEffect(() => {
    if (!lit) return
    const t = window.setTimeout(() => setLit(null), 4200)
    return () => window.clearTimeout(t)
  }, [lit])
  if (!lit) return null
  return (
    <div className="celebrate" role="status">
      <Burst />
      <Lamp lit size={72} />
      <div>
        <p className="celebrate-t"><Bi k="lampNew" /></p>
        <p className="celebrate-l"><Bi k={lit.label} /></p>
      </div>
    </div>
  )
}
