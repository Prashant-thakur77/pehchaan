import { useEffect, useState } from 'react'
import { Bi } from './Bi'

const POLL_MS = 1500
const DOWN_AFTER_MS = 3000

/** Red banner when /api/health has failed for more than 3 seconds. */
export function ServerBanner() {
  const [down, setDown] = useState(false)
  useEffect(() => {
    let lastOk = Date.now()
    let stopped = false
    const tick = async () => {
      try {
        const r = await fetch('/api/health', { cache: 'no-store' })
        if (r.ok) lastOk = Date.now()
      } catch {
        // network error: counted by the time since the last good reply
      }
      if (!stopped) setDown(Date.now() - lastOk > DOWN_AFTER_MS)
    }
    const id = window.setInterval(tick, POLL_MS)
    void tick()
    return () => {
      stopped = true
      window.clearInterval(id)
    }
  }, [])
  if (!down) return null
  return (
    <div className="banner red" role="alert">
      <Bi k="serverDown" />
    </div>
  )
}
