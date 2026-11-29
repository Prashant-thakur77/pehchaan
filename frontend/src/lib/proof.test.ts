import { describe, expect, it } from 'vitest'
import { pct, readProof } from './proof'

const sample = {
  heldout: {
    data: { all_synthetic: true, note: 'SYNTHETIC' },
    main: {
      per_speaker: [{ speaker: 'a', synthetic: true, n: 10, understood: 0.9, rates: { correct: 0.8, correct_after_asking: 0.1, rejected: 0.1 } }],
      pooled: { rates: { correct: 0.8 } },
    },
    baseline: { per_speaker: [{ speaker: 'a', correct: 0.2 }] },
    takes_curve: [{ takes: 1, understood: 0.5, top1: 0.6 }],
    ab: [{ change: 'none', understood: 0.9, top1: 1, wrong_action_rate: 0 }],
  },
  reject: { groups: { silence: { n: 50, refused_rate: 1 } }, false_haan: { noise: { n: 50, haan: 0 } } },
  real_user: { found: false, note: 'not yet' },
  negative_result: { text: 'X falls.' },
  summary: { features: 'wavlm' },
  thresholds: { wavlm: { cutoff: 0.4, margin: 0.1 } },
}

describe('proof data', () => {
  it('reads every chart from results.json', () => {
    const p = readProof(sample)!
    expect(p.synthetic).toBe(true)
    expect(p.speakers[0]).toMatchObject({ speaker: 'a', pehchaan: 0.9, assistant: 0.2 })
    expect(p.speakers[0].rates.wrong_action).toBe(0)
    expect(p.reject).toEqual([{ group: 'silence', n: 50, refused: 1 }])
    expect(p.negative).toBe('X falls.')
    expect(p.thresholds).toEqual({ cutoff: 0.4, margin: 0.1 })
  })

  it('reads the real dysarthric speech (TORGO) section on its own', () => {
    const p = readProof({
      ...sample,
      corpus_heldout: {
        main: { per_speaker: [{ speaker: 'torgo-m01', n: 7, understood: 0.57, rates: {} }], pooled: { n: 62, understood: 0.74, top1: 0.84, wrong_action_rate: 0 } },
        baseline: { per_speaker: [{ speaker: 'torgo-m01', correct: 0.1 }], pooled: { correct: 0.21 } },
      },
      corpus_reject: { groups: { noise: { n: 350, refused_rate: 1 } }, false_haan: { noise: { n: 350, haan: 0 }, other_phrases: { n: 62, haan: 0 } } },
    })!
    expect(p.corpus).toMatchObject({ n: 62, understood: 0.74, assistant: 0.21, wrong: 0, noiseRefused: 1, falseHaan: { n: 412, haan: 0 } })
    expect(p.corpus?.speakers[0]).toMatchObject({ speaker: 'M01', pehchaan: 0.57, assistant: 0.1 })
    expect(readProof(sample)?.corpus).toBeNull()
  })

  it('returns null when there are no results yet', () => {
    expect(readProof({})).toBeNull()
  })

  it('formats percentages without inventing values', () => {
    expect(pct(null)).toBe('–')
    expect(pct(0.954)).toBe('95%')
  })
})
