// Voice activity segmenter on 20 ms frames at 16 kHz. Pure logic: push samples in, get utterances out.
//
// start: RMS > max(floor x 3, 0.012) for 3 frames in a row, keeping 200 ms of pre-roll
// end:   700 ms below max(floor x 2, 0.006)
// drop:  utterances with < 300 ms of speech;   cut: at 6 s
// While idle the floor drifts slowly toward the room's loudness, so it follows the user's own room.

import { rms, SAMPLE_RATE } from './wav'

export const FRAME = SAMPLE_RATE / 50 // 320 samples = 20 ms
const MS_PER_FRAME = 20

export interface SegmenterOptions {
  floor?: number
  startFrames?: number
  preRollMs?: number
  endSilenceMs?: number
  minSpeechMs?: number
  maxMs?: number
  minStart?: number
  minEnd?: number
}

export interface Segment {
  samples: Float32Array
  /** true when the 6 s limit cut it, not a pause */
  cut: boolean
}

export class Segmenter {
  floor: number
  level = 0
  private readonly startFrames: number
  private readonly preFrames: number
  private readonly endFrames: number
  private readonly minSpeechFrames: number
  private readonly maxFrames: number
  private readonly minStart: number
  private readonly minEnd: number
  private pending = new Float32Array(0)
  private pre: Float32Array[] = []
  private loudRun: Float32Array[] = []
  private active: Float32Array[] | null = null
  private quiet = 0
  private speechFrames = 0

  constructor(o: SegmenterOptions = {}) {
    this.floor = o.floor ?? 0.003
    this.startFrames = o.startFrames ?? 3
    this.preFrames = Math.round((o.preRollMs ?? 200) / MS_PER_FRAME)
    this.endFrames = Math.round((o.endSilenceMs ?? 700) / MS_PER_FRAME)
    this.minSpeechFrames = Math.round((o.minSpeechMs ?? 300) / MS_PER_FRAME)
    this.maxFrames = Math.round((o.maxMs ?? 6000) / MS_PER_FRAME)
    this.minStart = o.minStart ?? 0.012
    this.minEnd = o.minEnd ?? 0.006
  }

  get speaking(): boolean {
    return this.active !== null
  }

  get startThreshold(): number {
    return Math.max(this.floor * 3, this.minStart)
  }

  get endThreshold(): number {
    return Math.max(this.floor * 2, this.minEnd)
  }

  /** Forget anything in progress (used when the app starts speaking, so it never hears itself). */
  reset(): void {
    this.pending = new Float32Array(0)
    this.pre = []
    this.loudRun = []
    this.active = null
    this.quiet = 0
    this.speechFrames = 0
  }

  push(samples: Float32Array): Segment[] {
    const merged = new Float32Array(this.pending.length + samples.length)
    merged.set(this.pending)
    merged.set(samples, this.pending.length)
    const done: Segment[] = []
    let i = 0
    for (; i + FRAME <= merged.length; i += FRAME) {
      const seg = this.frame(merged.slice(i, i + FRAME))
      if (seg) done.push(seg)
    }
    this.pending = merged.slice(i)
    return done
  }

  private frame(f: Float32Array): Segment | null {
    const r = rms(f)
    this.level = r
    if (!this.active) {
      if (r > this.startThreshold) {
        this.loudRun.push(f)
        if (this.loudRun.length >= this.startFrames) {
          this.active = [...this.pre, ...this.loudRun]
          this.speechFrames = this.loudRun.length
          this.loudRun = []
          this.pre = []
          this.quiet = 0
        }
        return null
      }
      // a short blip that did not last 3 frames goes back to the pre-roll
      for (const x of this.loudRun) this.keepPre(x)
      this.loudRun = []
      this.keepPre(f)
      this.floor = this.floor * 0.995 + r * 0.005
      return null
    }
    this.active.push(f)
    if (r < this.endThreshold) {
      this.quiet += 1
    } else {
      this.quiet = 0
      this.speechFrames += 1
    }
    const cut = this.active.length >= this.maxFrames
    if (this.quiet >= this.endFrames || cut) {
      const tailKeep = Math.min(this.quiet, 10) // keep 200 ms of the pause
      const keep = this.active.length - (this.quiet - tailKeep)
      const frames = this.active.slice(0, keep)
      const enough = this.speechFrames >= this.minSpeechFrames
      this.active = null
      this.quiet = 0
      this.speechFrames = 0
      if (!enough) return null
      const out = new Float32Array(frames.length * FRAME)
      frames.forEach((fr, k) => out.set(fr, k * FRAME))
      return { samples: out, cut }
    }
    return null
  }

  private keepPre(f: Float32Array): void {
    this.pre.push(f)
    if (this.pre.length > this.preFrames) this.pre.shift()
  }
}

/** Median frame RMS of a calibration recording: the room's noise floor. */
export function noiseFloor(samples: Float32Array): number {
  const vals: number[] = []
  for (let i = 0; i + FRAME <= samples.length; i += FRAME) vals.push(rms(samples.subarray(i, i + FRAME)))
  if (!vals.length) return 0
  vals.sort((a, b) => a - b)
  return vals[Math.floor(vals.length / 2)]
}
