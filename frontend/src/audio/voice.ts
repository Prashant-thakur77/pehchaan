// The app's single way to talk or play a sound: always through the playback coordinator, so the
// recorder is paused for the whole time. Uses the user's rate and voice from Settings.

import { hasHindiVoice, loadVoices, playUrl, speak } from './speak'
import { playback } from './playback'

export const prefs = {
  rate: 0.8,
  voiceURI: '',
  serverTts: false,
  noiseSuppression: false,
  lang: 'hi-IN',
}

let hindiVoice: boolean | null = null

async function browserHasHindi(): Promise<boolean> {
  if (hindiVoice === null) hindiVoice = hasHindiVoice(await loadVoices())
  return hindiVoice
}

/** Speak `text` in the chosen language. Resolves when done. For Hindi, the server's offline voice is used
 * when the browser has no Hindi voice. */
export function say(text: string, signal?: AbortSignal): Promise<void> {
  return playback.play(async () => {
    if (prefs.serverTts && prefs.lang.startsWith('hi') && !(await browserHasHindi())) {
      await playUrl(`/api/tts?text=${encodeURIComponent(text)}`, { signal })
      return
    }
    await speak(text, { rate: prefs.rate, voiceURI: prefs.voiceURI || undefined, lang: prefs.lang, signal })
  })
}

export function sound(name: 'chime' | 'urgent', volume = 1, signal?: AbortSignal): Promise<void> {
  return playback.play(() => playUrl(`/sounds/${name}.wav`, { volume, signal }))
}

export function playBlob(blob: Blob): Promise<void> {
  const url = URL.createObjectURL(blob)
  return playback.play(() => playUrl(url)).finally(() => URL.revokeObjectURL(url))
}
