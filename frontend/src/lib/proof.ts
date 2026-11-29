// Reads eval/results.json (from /api/proof) into what the Proof charts draw. No number is typed here.

type J = Record<string, unknown>

const obj = (x: unknown): J => (x && typeof x === 'object' && !Array.isArray(x) ? (x as J) : {})
const arr = (x: unknown): J[] => (Array.isArray(x) ? (x as J[]) : [])
const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null)

export const OUTCOMES = ['correct', 'correct_after_asking', 'asked_again', 'rejected', 'wrong_action'] as const
export type OutcomeKey = (typeof OUTCOMES)[number]

export interface SpeakerRow {
  speaker: string
  synthetic: boolean
  n: number
  pehchaan: number | null
  assistant: number | null
  rates: Record<OutcomeKey, number>
}

export interface CorpusData {
  speakers: SpeakerRow[]
  n: number
  understood: number | null
  top1: number | null
  wrong: number | null
  assistant: number | null
  noiseRefused: number | null
  falseHaan: { n: number; haan: number }
  takes: { takes: number; understood: number | null }[]
}

export interface ProofData {
  synthetic: boolean
  note: string
  summary: J
  speakers: SpeakerRow[]
  pooledRates: Record<OutcomeKey, number> | null
  takes: { takes: number; understood: number | null; top1: number | null }[]
  ab: { change: string; understood: number | null; top1: number | null; wrong: number | null }[]
  reject: { group: string; n: number; refused: number | null }[]
  falseHaan: { group: string; n: number; haan: number }[]
  realUser: J
  negative: string | null
  thresholds: J
  det: { cutoff: number; far: number; frr: number }[]
  corpus: CorpusData | null
}

function rates(x: unknown): Record<OutcomeKey, number> {
  const r = obj(x)
  return Object.fromEntries(OUTCOMES.map((k) => [k, num(r[k]) ?? 0])) as Record<OutcomeKey, number>
}

export function readProof(raw: unknown): ProofData | null {
  const r = obj(raw)
  const h = obj(r.heldout)
  const main = obj(h.main)
  if (!Object.keys(main).length) return null
  const base = new Map(arr(obj(h.baseline).per_speaker).map((b) => [String(b.speaker), num(b.correct)]))
  const data = obj(h.data)
  const neg = obj(r.negative_result)
  const features = String(obj(r.summary).features ?? 'wavlm')
  return {
    synthetic: Boolean(data.all_synthetic),
    note: String(data.note ?? ''),
    summary: obj(r.summary),
    speakers: arr(main.per_speaker).map((s) => ({
      speaker: String(s.speaker),
      synthetic: Boolean(s.synthetic),
      n: num(s.n) ?? 0,
      pehchaan: num(s.understood),
      assistant: base.get(String(s.speaker)) ?? null,
      rates: rates(s.rates),
    })),
    pooledRates: obj(main.pooled).rates ? rates(obj(main.pooled).rates) : null,
    takes: arr(h.takes_curve).map((t) => ({ takes: num(t.takes) ?? 0, understood: num(t.understood), top1: num(t.top1) })),
    ab: arr(h.ab).map((a) => ({ change: String(a.change), understood: num(a.understood), top1: num(a.top1), wrong: num(a.wrong_action_rate) })),
    reject: Object.entries(obj(obj(r.reject).groups)).map(([group, g]) => ({
      group,
      n: num(obj(g).n) ?? 0,
      refused: num(obj(g).refused_rate),
    })),
    falseHaan: Object.entries(obj(obj(r.reject).false_haan)).map(([group, g]) => ({
      group,
      n: num(obj(g).n) ?? 0,
      haan: num(obj(g).haan) ?? 0,
    })),
    realUser: obj(r.real_user),
    negative: neg.text ? `${String(neg.text)}${neg.also ? ` ${String(neg.also)}` : ''}` : null,
    thresholds: obj(obj(r.thresholds)[features]),
    det: arr(obj(r.det).points).map((p) => ({ cutoff: num(p.cutoff) ?? 0, far: num(p.far) ?? 0, frr: num(p.frr) ?? 0 })),
    corpus: readCorpus(r),
  }
}

function readCorpus(r: J): CorpusData | null {
  const h = obj(r.corpus_heldout)
  const main = obj(h.main)
  if (!Object.keys(main).length) return null
  const pooled = obj(main.pooled)
  const base = new Map(arr(obj(h.baseline).per_speaker).map((b) => [String(b.speaker), num(b.correct)]))
  const rej = obj(r.corpus_reject)
  const fh = Object.values(obj(rej.false_haan)).map(obj)
  return {
    speakers: arr(main.per_speaker).map((s) => ({
      speaker: String(s.speaker).replace('torgo-', '').toUpperCase(),
      synthetic: false,
      n: num(s.n) ?? 0,
      pehchaan: num(s.understood),
      assistant: base.get(String(s.speaker)) ?? null,
      rates: rates(s.rates),
    })),
    n: num(pooled.n) ?? 0,
    understood: num(pooled.understood),
    top1: num(pooled.top1),
    wrong: num(pooled.wrong_action_rate),
    assistant: num(obj(obj(h.baseline).pooled).correct),
    noiseRefused: num(obj(obj(rej.groups).noise).refused_rate),
    takes: arr(h.takes_curve).map((t) => ({ takes: num(t.takes) ?? 0, understood: num(t.understood) })),
    falseHaan: { n: fh.reduce((a, g) => a + (num(g.n) ?? 0), 0), haan: fh.reduce((a, g) => a + (num(g.haan) ?? 0), 0) },
  }
}

export const pct = (x: number | null | undefined): string => (x === null || x === undefined ? '–' : `${Math.round(x * 100)}%`)
