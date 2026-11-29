import { afterEach, describe, expect, it, vi } from 'vitest'
import { Playback } from './playback'
import { FRAME, noiseFloor, Segmenter } from './segmenter'
import { resolveVoice, speak, speechTimeoutMs } from './speak'
import { downsample, encodeWavBytes } from './wav'

const loud = (n: number, amp = 0.2) => {
  const out = new Float32Array(n * FRAME)
  for (let i = 0; i < out.length; i++) out[i] = amp * Math.sin((2 * Math.PI * 300 * i) / 16000)
  return out
}
const quiet = (n: number) => new Float32Array(n * FRAME)
const cat = (...xs: Float32Array[]) => {
  const out = new Float32Array(xs.reduce((n, x) => n + x.length, 0))
  let o = 0
  for (const x of xs) {
    out.set(x, o)
    o += x.length
  }
  return out
}

describe('wav', () => {
  it('writes a 44-byte PCM16 mono 16 kHz header', () => {
    const b = encodeWavBytes(new Float32Array([0, 0.5, -0.5, 1]), 16000)
    const v = new DataView(b.buffer)
    const str = (o: number) => String.fromCharCode(...b.slice(o, o + 4))
    expect(b.length).toBe(44 + 8)
    expect(str(0)).toBe('RIFF')
    expect(str(8)).toBe('WAVE')
    expect(str(12)).toBe('fmt ')
    expect(str(36)).toBe('data')
    expect(v.getUint32(4, true)).toBe(36 + 8)
    expect(v.getUint16(20, true)).toBe(1)
    expect(v.getUint16(22, true)).toBe(1)
    expect(v.getUint32(24, true)).toBe(16000)
    expect(v.getUint16(34, true)).toBe(16)
    expect(v.getUint32(40, true)).toBe(8)
    expect(v.getInt16(44 + 6, true)).toBe(0x7fff)
  })

  it('downsamples 48 kHz to 16 kHz by averaging', () => {
    const x = new Float32Array(48000).fill(0.25)
    const y = downsample(x, 48000)
    expect(y.length).toBe(16000)
    expect(y[100]).toBeCloseTo(0.25)
    expect(downsample(new Float32Array(44100), 44100).length).toBe(16000)
  })
})

describe('segmenter (VAD)', () => {
  it('starts only after 3 loud frames', () => {
    const s = new Segmenter({ floor: 0.001 })
    s.push(cat(quiet(10), loud(2)))
    expect(s.speaking).toBe(false)
    s.push(loud(1))
    expect(s.speaking).toBe(true)
  })

  it('ends after 700 ms of quiet and keeps the pre-roll', () => {
    const s = new Segmenter({ floor: 0.001 })
    expect(s.push(cat(quiet(20), loud(25), quiet(34)))).toHaveLength(0)
    const out = s.push(quiet(1))
    expect(out).toHaveLength(1)
    // 10 pre-roll frames + 25 speech + 10 kept pause frames
    expect(out[0].samples.length).toBe((10 + 25 + 10) * FRAME)
    expect(out[0].cut).toBe(false)
  })

  it('drops utterances under 300 ms', () => {
    const s = new Segmenter({ floor: 0.001 })
    expect(s.push(cat(quiet(10), loud(10), quiet(40)))).toHaveLength(0)
    expect(s.speaking).toBe(false)
  })

  it('cuts at 6 s', () => {
    const s = new Segmenter({ floor: 0.001 })
    const out = s.push(cat(quiet(5), loud(400)))
    expect(out).toHaveLength(1)
    expect(out[0].cut).toBe(true)
    expect(out[0].samples.length).toBe(300 * FRAME)
  })

  it('a short blip does not start speech', () => {
    const s = new Segmenter({ floor: 0.001 })
    s.push(cat(quiet(5), loud(2), quiet(5), loud(2), quiet(5)))
    expect(s.speaking).toBe(false)
  })

  it('reset() forgets an utterance in progress', () => {
    const s = new Segmenter({ floor: 0.001 })
    s.push(cat(quiet(5), loud(20)))
    s.reset()
    expect(s.speaking).toBe(false)
    expect(s.push(quiet(40))).toHaveLength(0)
  })

  it('noise floor is the median frame RMS', () => {
    const x = cat(quiet(5), loud(2, 0.1))
    expect(noiseFloor(x)).toBe(0)
    expect(noiseFloor(loud(9, 0.1))).toBeCloseTo(0.1 / Math.SQRT2, 2)
  })
})

describe('speak', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('resolves when the utterance ends', async () => {
    const spoken: string[] = []
    class Utt {
      text: string
      lang = ''
      rate = 1
      voice: unknown = null
      onend: (() => void) | null = null
      onerror: (() => void) | null = null
      constructor(t: string) {
        this.text = t
      }
    }
    const fake = {
      getVoices: () => [{ lang: 'en-US', voiceURI: 'en', default: true }, { lang: 'hi-IN', voiceURI: 'hi', default: false }],
      cancel: vi.fn(),
      speak: (u: Utt) => {
        spoken.push(u.text)
        setTimeout(() => u.onend?.(), 5)
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }
    vi.stubGlobal('SpeechSynthesisUtterance', Utt)
    Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true })
    await speak('नमस्ते', { rate: 0.8 })
    expect(spoken).toEqual(['नमस्ते'])
    expect(fake.cancel).toHaveBeenCalled()
  })

  it('prefers hi-IN, then hi, then en-IN, then default', () => {
    const v = (lang: string, def = false) => ({ lang, voiceURI: lang, default: def }) as SpeechSynthesisVoice
    expect(resolveVoice([v('en-US', true), v('hi-IN')])?.lang).toBe('hi-IN')
    expect(resolveVoice([v('en-US', true), v('hi')])?.lang).toBe('hi')
    expect(resolveVoice([v('en-US', true), v('en-IN')])?.lang).toBe('en-IN')
    expect(resolveVoice([v('fr-FR'), v('en-US', true)])?.lang).toBe('en-US')
    expect(resolveVoice([v('hi-IN'), v('en-IN')], 'en-IN')?.lang).toBe('en-IN')
  })

  it('timeout guard is 120 ms per character + 2 s', () => {
    expect(speechTimeoutMs('abcde')).toBe(5 * 120 + 2000)
  })
})

describe('playback coordinator', () => {
  it('pauses the input while playing and resumes after the last job', async () => {
    const log: string[] = []
    const p = new Playback()
    p.setInput({ pause: () => log.push('pause'), resume: () => log.push('resume') })
    const a = p.play(async () => {
      log.push('a')
    })
    const b = p.play(async () => {
      log.push('b')
    })
    await Promise.all([a, b])
    expect(log).toEqual(['pause', 'a', 'b', 'resume'])
  })

  it('keeps going after a failing job', async () => {
    const p = new Playback()
    await p.play(async () => {
      throw new Error('boom')
    })
    let ran = false
    await p.play(async () => {
      ran = true
    })
    expect(ran).toBe(true)
    expect(p.playing).toBe(false)
  })
})
