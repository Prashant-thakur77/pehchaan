// Text to speech with the browser voice. Resolves when speech ends (or errors, or times out), so the
// voice loop knows exactly when it may listen again.
//
// Chrome quirks handled: speak() right after cancel() can be dropped, so speaking waits one tick after
// cancel(); a generation counter stops an older deferred call from speaking after a newer one; the
// current utterance is held in module scope so it is not garbage-collected mid-sentence.

export interface SpeakOptions {
  rate?: number
  voiceURI?: string
  lang?: string
  signal?: AbortSignal
}

let generation = 0
let current: SpeechSynthesisUtterance | null = null

function synth(): SpeechSynthesis | null {
  return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null
}

export function speechSupported(): boolean {
  return synth() !== null
}

/** The language's Indian voice (e.g. hi-IN), then any voice of that language, then en-IN, then the default.
 * A saved choice wins if it still exists. */
export function resolveVoice(
  voices: readonly SpeechSynthesisVoice[],
  savedURI?: string,
  lang = 'hi-IN',
): SpeechSynthesisVoice | null {
  if (savedURI) {
    const saved = voices.find((v) => v.voiceURI === savedURI)
    if (saved) return saved
  }
  const norm = (l: string) => l.toLowerCase().replace('_', '-')
  const want = norm(lang)
  const base = want.split('-')[0]
  return (
    voices.find((v) => norm(v.lang) === want) ??
    voices.find((v) => norm(v.lang).startsWith(base)) ??
    voices.find((v) => norm(v.lang) === 'en-in') ??
    voices.find((v) => v.default) ??
    voices[0] ??
    null
  )
}

export function hasHindiVoice(voices: readonly SpeechSynthesisVoice[]): boolean {
  return voices.some((v) => v.lang.toLowerCase().startsWith('hi'))
}

/** The voice list, waiting up to 3 s for Chrome's async `voiceschanged`. */
export function loadVoices(waitMs = 3000): Promise<SpeechSynthesisVoice[]> {
  const s = synth()
  if (!s) return Promise.resolve([])
  const now = s.getVoices()
  if (now.length) return Promise.resolve(now)
  return new Promise((resolve) => {
    const done = () => {
      s.removeEventListener('voiceschanged', done)
      window.clearTimeout(t)
      resolve(s.getVoices())
    }
    const t = window.setTimeout(done, waitMs)
    s.addEventListener('voiceschanged', done)
  })
}

/** Guard so a lost `end` event never stalls the loop: 120 ms per character + 2 s. */
export function speechTimeoutMs(text: string, rate = 1): number {
  return Math.round((text.length * 120) / Math.max(0.5, rate)) + 2000
}

export async function speak(text: string, opts: SpeakOptions = {}): Promise<void> {
  const s = synth()
  if (!s || !text.trim() || opts.signal?.aborted) return
  const voices = await loadVoices()
  const voice = resolveVoice(voices, opts.voiceURI, opts.lang)
  const mine = ++generation
  s.cancel()
  await new Promise((r) => window.setTimeout(r, 0))
  if (mine !== generation || opts.signal?.aborted) return
  s.cancel()
  return new Promise<void>((resolve) => {
    const u = new SpeechSynthesisUtterance(text)
    u.lang = voice?.lang ?? opts.lang ?? 'hi-IN'
    if (voice) u.voice = voice
    u.rate = opts.rate ?? 0.8
    current = u
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      if (current === u) current = null
      resolve()
    }
    const timer = window.setTimeout(() => {
      s.cancel()
      finish()
    }, speechTimeoutMs(text, u.rate))
    u.onend = finish
    u.onerror = finish
    opts.signal?.addEventListener(
      'abort',
      () => {
        s.cancel()
        finish()
      },
      { once: true },
    )
    s.speak(u)
  })
}

export function cancelSpeech(): void {
  generation += 1
  synth()?.cancel()
}

/** Play a WAV/MP3 URL and resolve when it ends (or fails). */
export function playUrl(url: string, opts: { volume?: number; signal?: AbortSignal } = {}): Promise<void> {
  return new Promise((resolve) => {
    const a = new Audio(url)
    a.volume = opts.volume ?? 1
    const done = () => {
      a.onended = null
      a.onerror = null
      resolve()
    }
    a.onended = done
    a.onerror = done
    opts.signal?.addEventListener(
      'abort',
      () => {
        a.pause()
        done()
      },
      { once: true },
    )
    a.play().catch(done)
  })
}
