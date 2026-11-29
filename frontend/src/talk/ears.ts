// Sources of utterances for the voice loop. The mic is one; bundled demo clips are another; both go
// through exactly the same runner, so the no-mic demo shows the real flow.

import type { Ear, RecordOptions } from '../audio/recorder'
import type { Source } from './machine'

export interface SourcedEar extends Ear {
  readonly source: Source
  cancel(): void
}

/** Never hears anything (no mic): waits out the timeout, so demo clips can take over. */
export class SilentEar implements SourcedEar {
  readonly source = 'voice' as const
  private wake: (() => void) | null = null
  recordOne(opts: RecordOptions = {}): Promise<Blob | null> {
    return new Promise((resolve) => {
      const t = window.setTimeout(() => done(), opts.timeoutMs ?? 10000)
      const done = () => {
        window.clearTimeout(t)
        this.wake = null
        resolve(null)
      }
      this.wake = done
      opts.signal?.addEventListener('abort', done, { once: true })
    })
  }
  cancel(): void {
    this.wake?.()
  }
  pause(): void {}
  resume(): void {}
}

/** Hands out the given clips in order (utterance, then the haan/nahi answer), then silence. */
export class ScriptedEar implements SourcedEar {
  readonly source = 'demo' as const
  private clips: (Blob | null)[]
  private readonly gapMs: number
  constructor(clips: (Blob | null)[], gapMs = 600) {
    this.clips = [...clips]
    this.gapMs = gapMs
  }
  get remaining(): number {
    return this.clips.length
  }
  async recordOne(opts: RecordOptions = {}): Promise<Blob | null> {
    const next = this.clips.shift()
    await new Promise((r) => window.setTimeout(r, next === undefined ? Math.min(opts.timeoutMs ?? 1500, 1500) : this.gapMs))
    return next ?? null
  }
  cancel(): void {}
  pause(): void {}
  resume(): void {}
}

/** Wraps the mic so it fits the same interface. */
export function micEar(rec: Ear & { cancel(): void }): SourcedEar {
  return {
    source: 'voice',
    recordOne: (o) => rec.recordOne(o),
    cancel: () => rec.cancel(),
    pause: () => rec.pause(),
    resume: () => rec.resume(),
  }
}
