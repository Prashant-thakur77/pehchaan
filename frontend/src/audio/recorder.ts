// Microphone recorder: AudioWorklet tap (ScriptProcessor fallback) -> 16 kHz -> VAD -> one WAV per utterance.
// It is paused whenever the app speaks or plays a sound, so it never records itself.

import { noiseFloor, Segmenter } from './segmenter'
import { downsample, encodeWav, rms, SAMPLE_RATE } from './wav'

export type RecorderErrorCode = 'no_media_devices' | 'permission_denied' | 'no_input' | 'busy'

export class RecorderError extends Error {
  readonly code: RecorderErrorCode
  constructor(code: RecorderErrorCode, message?: string) {
    super(message ?? code)
    this.code = code
  }
}

export interface RecordOptions {
  /** Give up (resolve null) if no speech starts within this time. */
  timeoutMs?: number
  signal?: AbortSignal
}

export interface Calibration {
  floor: number
  noisy: boolean
}

/** Anything that can hand the voice loop one utterance: the mic, or a bundled demo clip. */
export interface Ear {
  recordOne(opts?: RecordOptions): Promise<Blob | null>
  pause(): void
  resume(): void
}

const TAP = `class PehchaanTap extends AudioWorkletProcessor {
  process(inputs) { const c = inputs[0] && inputs[0][0]; if (c) this.port.postMessage(c.slice(0)); return true; }
}
registerProcessor('pehchaan-tap', PehchaanTap);`

const NOISY_FLOOR = 0.05
const RESUME_GUARD_MS = 250 // ignore the echo tail right after the app stops talking

export function toRecorderError(e: unknown): RecorderError {
  if (e instanceof RecorderError) return e
  const name = e instanceof DOMException || e instanceof Error ? e.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return new RecorderError('permission_denied')
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return new RecorderError('no_input')
  if (name === 'NotReadableError' || name === 'AbortError') return new RecorderError('busy')
  return new RecorderError('no_input', String(e))
}

interface Pending {
  resolve: (b: Blob | null) => void
  timer: number | undefined
}

export class Recorder implements Ear {
  private ctx: AudioContext | null = null
  private stream: MediaStream | null = null
  private source: MediaStreamAudioSourceNode | null = null
  private node: AudioNode | null = null
  private sink: GainNode | null = null
  private seg = new Segmenter()
  private pending: Pending | null = null
  private calib: { buf: Float32Array[]; resolve: (c: Calibration) => void } | null = null
  private paused = false
  private guardUntil = 0
  private levelListeners = new Set<(v: number) => void>()
  private lastLevelAt = 0
  level = 0

  static supported(): boolean {
    return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
  }

  get ready(): boolean {
    return this.ctx !== null
  }

  async init(opts: { noiseSuppression?: boolean } = {}): Promise<void> {
    if (this.ctx) return
    if (!Recorder.supported()) throw new RecorderError('no_media_devices')
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: !!opts.noiseSuppression,
          autoGainControl: false,
        },
      })
    } catch (e) {
      throw toRecorderError(e)
    }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    this.ctx = ctx
    await ctx.resume()
    this.source = ctx.createMediaStreamSource(this.stream)
    this.sink = ctx.createGain()
    this.sink.gain.value = 0 // keep the graph pulling audio without playing the mic back
    this.sink.connect(ctx.destination)
    const onChunk = (chunk: Float32Array) => this.onChunk(chunk, ctx.sampleRate)
    try {
      const url = URL.createObjectURL(new Blob([TAP], { type: 'application/javascript' }))
      await ctx.audioWorklet.addModule(url)
      URL.revokeObjectURL(url)
      const node = new AudioWorkletNode(ctx, 'pehchaan-tap')
      node.port.onmessage = (e: MessageEvent<Float32Array>) => onChunk(e.data)
      this.node = node
    } catch {
      const sp = ctx.createScriptProcessor(2048, 1, 1)
      sp.onaudioprocess = (e) => onChunk(e.inputBuffer.getChannelData(0).slice())
      this.node = sp
    }
    this.source.connect(this.node)
    this.node.connect(this.sink)
  }

  onLevel(fn: (v: number) => void): () => void {
    this.levelListeners.add(fn)
    return () => this.levelListeners.delete(fn)
  }

  private emitLevel(v: number): void {
    this.level = v
    const now = performance.now()
    if (now - this.lastLevelAt < 33) return // ~30 fps
    this.lastLevelAt = now
    for (const fn of this.levelListeners) fn(v)
  }

  /** Feed 16 kHz samples directly (used by the mic callback; also handy for tests). */
  feed(samples: Float32Array): void {
    this.emitLevel(this.paused ? 0 : Math.min(1, rms(samples) * 8))
    if (this.paused || performance.now() < this.guardUntil) return
    if (this.calib) {
      this.calib.buf.push(samples)
      return
    }
    if (!this.pending) return
    for (const s of this.seg.push(samples)) this.finish(encodeWav(s.samples))
    if (this.pending && this.seg.speaking && this.pending.timer !== undefined) {
      window.clearTimeout(this.pending.timer) // speech started: wait for its end, not the timeout
      this.pending.timer = undefined
    }
  }

  private onChunk(chunk: Float32Array, rate: number): void {
    this.feed(rate === SAMPLE_RATE ? chunk : downsample(chunk, rate))
  }

  /** Listen to the room for `ms` and set the VAD floor to the median frame loudness. */
  calibrate(ms = 2000): Promise<Calibration> {
    return new Promise((resolve) => {
      this.calib = { buf: [], resolve }
      window.setTimeout(() => {
        const c = this.calib
        this.calib = null
        if (!c) return
        const all = new Float32Array(c.buf.reduce((n, b) => n + b.length, 0))
        let off = 0
        for (const b of c.buf) {
          all.set(b, off)
          off += b.length
        }
        const floor = noiseFloor(all)
        this.seg.floor = Math.max(0.001, Math.min(floor, NOISY_FLOOR))
        c.resolve({ floor, noisy: floor > NOISY_FLOOR })
      }, ms)
    })
  }

  recordOne(opts: RecordOptions = {}): Promise<Blob | null> {
    this.cancel()
    this.seg.reset()
    return new Promise((resolve) => {
      const timeoutMs = opts.timeoutMs ?? 10000
      const timer = window.setTimeout(() => this.finish(null), timeoutMs)
      this.pending = { resolve, timer }
      opts.signal?.addEventListener('abort', () => this.finish(null), { once: true })
    })
  }

  private finish(b: Blob | null): void {
    const p = this.pending
    if (!p) return
    this.pending = null
    if (p.timer !== undefined) window.clearTimeout(p.timer)
    p.resolve(b)
  }

  /** Stop any recording in progress (resolves it with null). */
  cancel(): void {
    this.finish(null)
  }

  pause(): void {
    this.paused = true
    this.seg.reset()
  }

  resume(): void {
    this.paused = false
    this.seg.reset()
    this.guardUntil = performance.now() + RESUME_GUARD_MS
  }

  get isPaused(): boolean {
    return this.paused
  }

  get speaking(): boolean {
    return this.seg.speaking
  }

  close(): void {
    this.cancel()
    this.node?.disconnect()
    this.source?.disconnect()
    this.sink?.disconnect()
    this.stream?.getTracks().forEach((t) => t.stop())
    void this.ctx?.close()
    this.ctx = null
  }
}

let shared: Recorder | null = null

/** One recorder for the whole app (one mic stream, one pause switch). */
export function getRecorder(): Recorder {
  shared ??= new Recorder()
  return shared
}
