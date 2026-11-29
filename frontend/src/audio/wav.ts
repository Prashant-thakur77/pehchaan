// 16 kHz mono PCM16 WAV: the only audio format the backend accepts.

export const SAMPLE_RATE = 16000

/** Downsample by averaging every input sample that falls into each output sample. */
export function downsample(input: Float32Array, fromRate: number, toRate = SAMPLE_RATE): Float32Array {
  if (fromRate === toRate) return input.slice()
  if (fromRate < toRate) throw new Error('upsampling is not supported')
  const ratio = fromRate / toRate
  const outLen = Math.max(0, Math.round(input.length / ratio))
  const out = new Float32Array(outLen)
  let start = 0
  for (let i = 0; i < outLen; i++) {
    const end = Math.min(input.length, Math.round((i + 1) * ratio))
    let sum = 0
    for (let k = start; k < end; k++) sum += input[k]
    out[i] = end > start ? sum / (end - start) : 0
    start = end
  }
  return out
}

/** PCM16 WAV bytes with a 44-byte header. */
export function encodeWavBytes(samples: Float32Array, rate = SAMPLE_RATE): Uint8Array {
  const buf = new ArrayBuffer(44 + samples.length * 2)
  const v = new DataView(buf)
  const text = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i))
  }
  text(0, 'RIFF')
  v.setUint32(4, 36 + samples.length * 2, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  v.setUint32(16, 16, true) // fmt chunk size
  v.setUint16(20, 1, true) // PCM
  v.setUint16(22, 1, true) // mono
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true) // byte rate
  v.setUint16(32, 2, true) // block align
  v.setUint16(34, 16, true) // bits per sample
  text(36, 'data')
  v.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return new Uint8Array(buf)
}

export function encodeWav(samples: Float32Array, rate = SAMPLE_RATE): Blob {
  return new Blob([encodeWavBytes(samples, rate) as BlobPart], { type: 'audio/wav' })
}

export function rms(frame: Float32Array): number {
  let s = 0
  for (let i = 0; i < frame.length; i++) s += frame[i] * frame[i]
  return frame.length ? Math.sqrt(s / frame.length) : 0
}
