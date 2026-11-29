// Caregiver feed: a WebSocket that reconnects with jittered backoff and asks for everything it missed
// (`?since=<last alert id>`), so an alert sent while the screen was offline still arrives.

import type { AlertMsg } from '../api'

export type WsStatus = 'connecting' | 'open' | 'closed'

export interface Backoff {
  minMs: number
  maxMs: number
  grow: number
}

/** A start delay between 1 and 5 s (jitter, so many screens do not reconnect at once). */
export function jitteredBackoff(random = Math.random): Backoff {
  return { minMs: 1000 + random() * 4000, maxMs: 10000, grow: 1.3 }
}

export function delayFor(attempt: number, b: Backoff): number {
  if (attempt <= 0) return 0
  return Math.min(b.maxMs, b.minMs * Math.pow(b.grow, attempt - 1))
}

export interface FeedOptions {
  onMessage(m: AlertMsg): void
  onStatus(s: WsStatus): void
  path?: string
  makeSocket?: (url: string) => WebSocket
}

export class AlertFeed {
  lastId = 0
  private ws: WebSocket | null = null
  private attempt = 0
  private timer: number | undefined
  private stopped = false
  private readonly backoff = jitteredBackoff()
  private readonly o: FeedOptions

  constructor(o: FeedOptions) {
    this.o = o
  }

  url(): string {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${proto}//${location.host}${this.o.path ?? '/ws/caregiver'}?since=${this.lastId}`
  }

  start(): void {
    this.stopped = false
    this.connect()
  }

  private connect(): void {
    if (this.stopped) return
    this.o.onStatus('connecting')
    const ws = (this.o.makeSocket ?? ((u) => new WebSocket(u)))(this.url())
    this.ws = ws
    ws.onopen = () => {
      this.attempt = 0
      this.o.onStatus('open')
    }
    ws.onmessage = (e: MessageEvent<string>) => {
      let m: AlertMsg
      try {
        m = JSON.parse(e.data) as AlertMsg
      } catch {
        return
      }
      if (m.type === 'ping') return
      if (m.type === 'alert') this.lastId = Math.max(this.lastId, m.id)
      this.o.onMessage(m)
    }
    ws.onclose = () => {
      this.ws = null
      if (this.stopped) return
      this.o.onStatus('closed')
      this.attempt += 1
      this.timer = window.setTimeout(() => this.connect(), delayFor(this.attempt, this.backoff))
    }
    ws.onerror = () => ws.close()
  }

  stop(): void {
    this.stopped = true
    window.clearTimeout(this.timer)
    this.ws?.close()
  }
}
