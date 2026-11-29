import { describe, expect, it, vi } from 'vitest'

const calls: { fn: string; arg?: unknown }[] = []
const clip = new Blob(['clip'], { type: 'audio/wav' })
const haan = new Blob(['haan'], { type: 'audio/wav' })

vi.mock('../audio/voice', () => ({ say: vi.fn(async () => undefined) }))
vi.mock('../api', async (orig) => {
  const real = await orig<typeof import('../api')>()
  return {
    ...real,
    api: {
      match: vi.fn(async (b: Blob) => {
        calls.push({ fn: 'match', arg: b })
        return {
          outcome: 'confident',
          candidates: [{ id: 'paani', text: 'paani chahiye', sentence: 'Mujhe paani chahiye', sentence_hi: 'मुझे पानी चाहिए', urgent: false, kind: 'words', score: 0.1, pct: 80 }],
          utterance_id: 'u1',
          margin: 0.2,
          cutoff: 0.3,
          timing: {},
        }
      }),
      confirm: vi.fn(async (b: Blob) => {
        calls.push({ fn: 'confirm', arg: b })
        return b === haan ? { answer: 'haan', token: 't1' } : { answer: 'unknown' }
      }),
      postEvent: vi.fn(async (e: unknown) => {
        calls.push({ fn: 'event', arg: e })
        return { id: 'e1', urgent: false, learned: false }
      }),
      help: vi.fn(),
      retract: vi.fn(),
    },
  }
})

describe('demo samples drive the same runner as the mic', () => {
  it('clip -> match, bundled haan -> confirm, then the event with the token', async () => {
    const { createTalkRunner } = await import('./runner')
    const { ScriptedEar, SilentEar } = await import('./ears')
    const { initialTalk } = await import('./machine')
    const ear = new ScriptedEar([clip, haan], new SilentEar(), 1)
    const runner = createTalkRunner(initialTalk, { ear: () => ear, calibrate: async () => ({ noisy: false }) })
    runner.dispatch({ type: 'START' })
    await vi.waitFor(() => expect(calls.some((c) => c.fn === 'event')).toBe(true), { timeout: 3000 })
    runner.stop()
    expect(calls[0]).toEqual({ fn: 'match', arg: clip })
    expect(calls[1]).toEqual({ fn: 'confirm', arg: haan })
    expect(calls[2]).toEqual({
      fn: 'event',
      arg: { phrase_id: 'paani', utterance_id: 'u1', source: 'demo', confirm_token: 't1' },
    })
    expect(runner.state.sentence).toBe('मुझे पानी चाहिए')
  })
})
