// One output at a time. While anything plays (speech or a sound), the recorder is paused, so the app
// never hears itself; it resumes only when the queue is empty.

export interface Pausable {
  pause(): void
  resume(): void
}

type Job = () => Promise<void>

export class Playback {
  private chain: Promise<void> = Promise.resolve()
  private depth = 0
  private input: Pausable | null = null
  private listeners = new Set<(playing: boolean) => void>()

  setInput(input: Pausable | null): void {
    this.input = input
    if (input && this.depth > 0) input.pause()
  }

  get playing(): boolean {
    return this.depth > 0
  }

  onChange(fn: (playing: boolean) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  /** Queue an output; resolves when it has finished. Errors are swallowed so the queue keeps going. */
  play(job: Job): Promise<void> {
    this.depth += 1
    if (this.depth === 1) {
      this.input?.pause()
      this.emit()
    }
    const run = this.chain.then(async () => {
      try {
        await job()
      } catch {
        // an output that fails must not block the next one
      } finally {
        this.depth -= 1
        if (this.depth === 0) {
          this.input?.resume()
          this.emit()
        }
      }
    })
    this.chain = run
    return run
  }

  private emit(): void {
    for (const fn of this.listeners) fn(this.depth > 0)
  }
}

export const playback = new Playback()
