// Typed client for the backend API (PLAN §6). Every error is an ApiError carrying both languages.

export interface Health {
  ok: boolean
  ready: boolean
  features: string
  compare_asr: boolean
  version: string
}

export interface Config {
  features: 'wavlm' | 'mfcc'
  model: { name: string; layer: number | null; params: number | null; device: string }
  thresholds: { cutoff: number; margin: number; from_loo: boolean }
  phrase_score: string
  augment: boolean
  tts: string
  compare_asr: boolean
}

export interface Profile {
  speaker_name: string
  caregiver_name: string
  language?: string
}

export interface Phrase {
  id: string
  text: string
  sentence: string
  sentence_hi: string
  urgent: boolean
  kind: 'words' | 'sound'
  icon?: string | null
  is_system: boolean
  system_role: 'haan' | 'nahi' | 'retract' | null
  samples: number
  confirmed: number
  self_recognition: number | null
  confusion: { id: string; text: string; d: number } | null
}

export interface SampleInfo {
  id: string
  source: 'enrol' | 'confirmed'
  seconds: number
  at: number
  url: string
}

export type QualityReason = 'too_short' | 'too_long' | 'too_quiet' | 'clipped'

export interface UploadResult {
  ok: boolean
  reason?: QualityReason
  count: number
  self_recognition?: number | null
}

export interface Candidate {
  id: string
  text: string
  sentence: string
  sentence_hi: string
  urgent: boolean
  kind: string
  score: number
  pct: number
}

export type Outcome = 'confident' | 'ambiguous' | 'reject'

export interface MatchResult {
  outcome: Outcome
  reason?: string
  candidates: Candidate[]
  utterance_id: string | null
  margin: number
  margin_needed?: number
  cutoff: number
  timing: { features_ms?: number; dtw_ms?: number; total_ms?: number }
}

export type Answer = 'haan' | 'nahi' | 'unknown' | 'galat'

export interface ConfirmResult {
  answer: Answer
  token?: string
}

export interface EventResult {
  id: string
  urgent: boolean
  alert_id?: number
  learned: boolean
}

export interface Alignment {
  phrase_id: string
  text: string
  rows: number
  cols: number
  sim: string
  path: [number, number][]
  frames_query: number
  frames_stored: number
}

export interface EngineView {
  peaks: number[]
  frames: number
  seconds: number
  align: Alignment[]
  distances: { id: string; text: string; d: number }[]
  timing: { features_ms?: number; dtw_ms?: number; total_ms?: number }
  cutoff: number
  margin_abs: number
  features: string
}

export interface TodayEvent {
  id: string
  kind: 'said' | 'help'
  text: string
  urgent: boolean
  at: number
  state: 'done' | 'retracted'
  alert_id: number | null
}

export interface Today {
  events: TodayEvent[]
  digest: { phrase_id: string; text: string; count: number }[]
  attempts: Record<string, number>
}

export interface AlertMsg {
  type: 'alert' | 'update' | 'escalate' | 'ping'
  id: number
  event_id: string
  text: string
  sub: string
  urgent: boolean
  at: number
  state: 'open' | 'acked' | 'retracted'
  escalated: boolean
  acked_by: string | null
}

export interface Settings {
  caution: 'savdhan' | 'santulit' | 'tez'
  tts_rate: number
  voice: string
  noise_suppression: boolean
  language: string
}

export interface DemoClip {
  id: string
  label: string
  label_hi: string
  expect: string | null
  answer: 'haan' | 'nahi'
  then: 'galat' | null
  url: string
}

export interface DemoSamples {
  clips: DemoClip[]
  synthetic: boolean
  haan_url?: string
  nahi_url?: string
  galat_url?: string
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly hi: string
  readonly en: string
  constructor(status: number, code: string, hi: string, en: string) {
    super(en)
    this.status = status
    this.code = code
    this.hi = hi
    this.en = en
  }
}

const NETWORK_HI = 'सर्वर से जुड़ नहीं पाए। थोड़ी देर में फिर कोशिश करें।'
const NETWORK_EN = 'Could not reach the server. Please try again in a moment.'

async function request<T>(method: string, path: string, body?: BodyInit | object): Promise<T> {
  const init: RequestInit = { method, headers: {} }
  if (body instanceof FormData || body instanceof Blob) {
    init.body = body
  } else if (body !== undefined) {
    init.body = JSON.stringify(body)
    init.headers = { 'Content-Type': 'application/json' }
  }
  let r: Response
  try {
    r = await fetch(path, init)
  } catch {
    throw new ApiError(0, 'network', NETWORK_HI, NETWORK_EN)
  }
  if (!r.ok) {
    let e: { error?: string; message_hi?: string; message_en?: string } = {}
    try {
      e = await r.json()
    } catch {
      // not JSON: keep the generic message
    }
    throw new ApiError(r.status, e.error ?? 'server_error', e.message_hi ?? NETWORK_HI, e.message_en ?? NETWORK_EN)
  }
  const type = r.headers.get('content-type') ?? ''
  return (type.includes('application/json') ? r.json() : r.blob()) as Promise<T>
}

function wavForm(wav: Blob, extra: Record<string, string | undefined> = {}): FormData {
  const f = new FormData()
  f.append('audio', wav, 'utterance.wav')
  for (const [k, v] of Object.entries(extra)) if (v !== undefined) f.append(k, v)
  return f
}

export const api = {
  health: () => request<Health>('GET', '/api/health'),
  config: () => request<Config>('GET', '/api/config'),
  getProfile: () => request<Profile>('GET', '/api/profile'),
  deleteProfile: () => request<{ ok: boolean }>('DELETE', '/api/profile'),
  setProfile: (p: Profile) => request<{ ok: boolean; created: boolean }>('POST', '/api/profile', p),
  phrases: () => request<Phrase[]>('GET', '/api/phrases'),
  createPhrase: (p: { text: string; sentence: string; sentence_hi?: string; urgent: boolean; kind: 'words' | 'sound'; icon?: string }) =>
    request<{ id: string }>('POST', '/api/phrases', p),
  patchPhrase: (id: string, p: Partial<Pick<Phrase, 'text' | 'sentence' | 'sentence_hi' | 'urgent'>>) =>
    request<{ ok: boolean }>('PATCH', `/api/phrases/${id}`, p),
  deletePhrase: (id: string) => request<{ ok: boolean }>('DELETE', `/api/phrases/${id}`),
  uploadSample: (id: string, wav: Blob) => request<UploadResult>('POST', `/api/phrases/${id}/samples`, wavForm(wav)),
  clearSamples: (id: string) => request<{ ok: boolean }>('DELETE', `/api/phrases/${id}/samples`),
  samples: (id: string) => request<SampleInfo[]>('GET', `/api/phrases/${id}/samples`),
  selfTest: (id: string) =>
    request<{ self_recognition: number | null; redo: boolean; nearest_confusions: { id: string; text: string; d: number }[] }>(
      'POST',
      `/api/phrases/${id}/selftest`,
    ),
  match: (wav: Blob) => request<MatchResult>('POST', '/api/match', wavForm(wav)),
  engine: (uid: string) => request<EngineView>('GET', `/api/match/${uid}/engine`),
  asr: (uid: string) => request<{ text: string | null; ms: number | null; pending: boolean }>('GET', `/api/match/${uid}/asr`),
  confirm: (wav: Blob, o: { utteranceId?: string | null; phraseId?: string; context?: 'confirm' | 'retract' } = {}) =>
    request<ConfirmResult>(
      'POST',
      '/api/confirm',
      wavForm(wav, { utterance_id: o.utteranceId ?? undefined, phrase_id: o.phraseId, context: o.context ?? 'confirm' }),
    ),
  postEvent: (e: { phrase_id: string; utterance_id?: string | null; source: 'voice' | 'demo'; confirm_token: string }) =>
    request<EventResult>('POST', '/api/events', e),
  help: () => request<{ id: string; alert_id: number }>('POST', '/api/events/help'),
  retract: (id: string) => request<{ ok: boolean; changed: boolean }>('POST', `/api/events/${id}/retract`),
  today: () => request<Today>('GET', '/api/events?today=1'),
  ack: (id: number, by: string) => request<{ ok: boolean; first: boolean; state: string; acked_by: string | null }>(
    'POST',
    `/api/alerts/${id}/ack`,
    { by },
  ),
  settings: () => request<Settings>('GET', '/api/settings'),
  languages: () => request<import('./lib/language').LangInfo[]>('GET', '/api/languages'),
  patchSettings: (s: Partial<Settings>) => request<Settings>('PATCH', '/api/settings', s),
  demoSamples: () => request<DemoSamples>('GET', '/api/samples/demo'),
  demoReset: () => request<{ ok: boolean; samples: number; synthetic: boolean }>('POST', '/api/demo/reset'),
  proof: () => request<Record<string, unknown>>('GET', '/api/proof'),
  saveRecording: (wav: Blob, o: { kind: 'demo' | 'eval'; label: string; speaker?: string; session?: number }) =>
    request<{ ok: boolean; reason?: QualityReason; path?: string; count?: number }>(
      'POST',
      '/api/recordings',
      wavForm(wav, { kind: o.kind, label: o.label, speaker: o.speaker, session: o.session ? String(o.session) : undefined }),
    ),
  recordings: () => request<{ demo: string[]; eval: Record<string, number> }>('GET', '/api/recordings'),
  importProfile: (zip: Blob) => {
    const f = new FormData()
    f.append('file', zip, 'profile.zip')
    return request<{ ok: boolean; phrases: number; samples: number }>('POST', '/api/import', f)
  },
}

export async function fetchBlob(url: string): Promise<Blob> {
  const r = await fetch(url)
  if (!r.ok) throw new ApiError(r.status, 'not_found', 'फ़ाइल नहीं मिली।', 'File not found.')
  return r.blob()
}
