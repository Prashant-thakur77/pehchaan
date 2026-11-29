import { api, type Settings } from '../api'
import { prefs } from '../audio/voice'

/** Copy the saved settings into the audio prefs used by every screen. */
export function applySettings(s: Settings): void {
  prefs.rate = s.tts_rate
  prefs.voiceURI = s.voice
  prefs.noiseSuppression = s.noise_suppression
}

export async function loadPrefs(): Promise<void> {
  try {
    applySettings(await api.settings())
    prefs.serverTts = (await api.config()).tts === 'piper'
  } catch {
    // defaults stay in place; the server banner shows if the server is down
  }
}
