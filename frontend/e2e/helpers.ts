// Test helpers: synthetic tone "words" (no recordings needed), WAV files for Chrome's fake microphone,
// a fake speechSynthesis that logs every spoken line, and API shortcuts to set up a known profile.

import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { APIRequestContext, Page } from '@playwright/test'

const SR = 16000

export const VOCAB: Record<string, [number, number][]> = {
  haan: [[300, 1], [600, 1]],
  nahi: [[500, 2]],
  paani: [[250, 1], [400, 1], [650, 1]],
  dard: [[650, 1], [400, 1], [250, 1]],
  bathroom: [[350, 1], [900, 0.5], [350, 1]],
  madad: [[800, 1.5], [450, 1]],
  galat: [[1100, 1], [1500, 0.6], [1100, 1]],
  gibberish: [[1500, 0.4], [180, 0.4], [1500, 0.4], [180, 0.4]],
}

export const PHRASE_WORD: Record<string, string> = {
  'sys-haan': 'haan',
  'sys-nahi': 'nahi',
  'sys-galat': 'galat',
  paani: 'paani',
  dard: 'dard',
  bathroom: 'bathroom',
  madad: 'madad',
}

function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

export function word(name: string, seed: number): Float32Array {
  const r = rng(seed)
  const u = (a: number, b: number) => a + (b - a) * r()
  const segs = VOCAB[name]
  const rate = Math.exp(u(-0.15, 0.15))
  const pitch = Math.exp(u(-0.03, 0.03))
  const total = segs.reduce((n, [, d]) => n + d, 0)
  const freq: number[] = []
  for (const [f, d] of segs) {
    const n = Math.max(1, Math.round((SR * 0.6 * rate * d) / total))
    for (let i = 0; i < n; i++) freq.push(f * pitch)
  }
  const out = new Float32Array(freq.length)
  let phase = 0
  const att = Math.min(Math.floor(freq.length / 4), 0.03 * SR)
  const amp = u(0.45, 0.7)
  for (let i = 0; i < freq.length; i++) {
    phase += (2 * Math.PI * freq[i]) / SR
    const env = Math.min(1, i / att, (freq.length - 1 - i) / att)
    out[i] = (amp * env * (Math.sin(phase) + 0.5 * Math.sin(2 * phase) + 0.25 * Math.sin(3 * phase))) / 1.75
  }
  return out
}

export const silence = (s: number) => new Float32Array(Math.round(s * SR))

export function concat(...xs: Float32Array[]): Float32Array {
  const out = new Float32Array(xs.reduce((n, x) => n + x.length, 0))
  let o = 0
  for (const x of xs) {
    out.set(x, o)
    o += x.length
  }
  return out
}

export function wavBytes(x: Float32Array): Buffer {
  const b = Buffer.alloc(44 + x.length * 2)
  b.write('RIFF', 0)
  b.writeUInt32LE(36 + x.length * 2, 4)
  b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(SR, 24)
  b.writeUInt32LE(SR * 2, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(x.length * 2, 40)
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), 44 + i * 2)
  return b
}

/** Write a WAV for Chrome's --use-file-for-fake-audio-capture and return its path. */
export function micFile(name: string, x: Float32Array): string {
  const p = join(tmpdir(), `pehchaan-e2e-${name}.wav`)
  writeFileSync(p, wavBytes(x))
  return p
}

export function fakeMicArgs(file: string): string[] {
  return [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${file}`,
    '--autoplay-policy=no-user-gesture-required',
  ]
}

/** Replace speechSynthesis with one that "speaks" in 250 ms and records every line in window.__spoken. */
export async function fakeSpeech(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __spoken: string[] }
    w.__spoken = []
    class U {
      text: string
      onend: (() => void) | null = null
      onerror: (() => void) | null = null
      constructor(t: string) {
        this.text = t
      }
    }
    ;(window as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = U
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => [{ lang: 'hi-IN', voiceURI: 'hi', name: 'Hindi', default: true }],
        cancel() {},
        speak(u: U) {
          w.__spoken.push(u.text)
          setTimeout(() => u.onend?.(), 250)
        },
        addEventListener() {},
        removeEventListener() {},
      },
    })
  })
}

export async function spoken(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken)
}

/** A known profile: every existing take removed, then 3 synthetic takes for each phrase given. */
export async function setupProfile(request: APIRequestContext, phraseIds: string[] = Object.keys(PHRASE_WORD)): Promise<void> {
  await request.post('/api/profile', { data: { speaker_name: 'Test', caregiver_name: 'Care' } })
  for (let i = 0; i < 100; i++) {
    const h = await (await request.get('/api/health')).json()
    if (h.ready) break
    await new Promise((r) => setTimeout(r, 500))
  }
  await closeOpenAlerts(request)
  const phrases: { id: string; samples: number }[] = await (await request.get('/api/phrases')).json()
  for (const p of phrases) if (p.samples > 0) await request.delete(`/api/phrases/${p.id}/samples`)
  for (const [k, pid] of phraseIds.entries()) {
    for (let t = 0; t < 3; t++) {
      const buf = wavBytes(concat(silence(0.3), word(PHRASE_WORD[pid], 1000 * (k + 1) + t), silence(0.3)))
      const r = await request.post(`/api/phrases/${pid}/samples`, { multipart: { audio: { name: 'a.wav', mimeType: 'audio/wav', buffer: buf } } })
      const body = await r.json()
      if (!body.ok) throw new Error(`enrol ${pid}: ${JSON.stringify(body)}`)
    }
  }
}

/** A fresh browser whose microphone plays `micWav` in a loop; speech is faked and logged. */
export async function micPage(micWav: string, baseURL: string): Promise<{ page: Page; close: () => Promise<void> }> {
  const { chromium } = await import('@playwright/test')
  const browser = await chromium.launch({ args: fakeMicArgs(micWav) })
  const ctx = await browser.newContext({ baseURL, permissions: ['microphone'], viewport: { width: 1280, height: 900 } })
  const page = await ctx.newPage()
  await fakeSpeech(page)
  return { page, close: () => browser.close() }
}

/** Ack every alert earlier tests left open, so none escalates over the next test's screen. */
export async function closeOpenAlerts(request: APIRequestContext): Promise<void> {
  const today: { events: { alert_id: number | null }[] } = await (await request.get('/api/events?today=1')).json()
  for (const e of today.events) if (e.alert_id) await request.post(`/api/alerts/${e.alert_id}/ack`, { data: { by: 'e2e' } })
}
