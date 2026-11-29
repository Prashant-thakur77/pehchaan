// The urgent alarm: urgent.wav on repeat until stopped. Runs through the playback coordinator, so a mic
// open in this tab stays paused while it sounds.

import { playback } from './playback'

export class Alarm {
  private audio: HTMLAudioElement | null = null
  private release: (() => void) | null = null

  get on(): boolean {
    return this.audio !== null
  }

  start(volume: number): void {
    if (this.audio) {
      this.audio.volume = volume
      return
    }
    const a = new Audio('/sounds/urgent.wav')
    a.loop = true
    a.volume = volume
    this.audio = a
    void playback.play(
      () =>
        new Promise<void>((resolve) => {
          this.release = resolve
          a.play().catch(() => this.stop())
        }),
    )
  }

  stop(): void {
    this.audio?.pause()
    this.audio = null
    this.release?.()
    this.release = null
  }
}
