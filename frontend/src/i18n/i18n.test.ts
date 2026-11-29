import { describe, expect, it } from 'vitest'
import { both, DICTS, LANGS, setLang, tLocal } from './index'

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',')

describe('i18n', () => {
  it('every language has every key, none empty, with the same {placeholders} as Hindi', () => {
    const keys = Object.keys(DICTS.hi).sort()
    for (const l of LANGS) {
      expect(Object.keys(DICTS[l]).sort(), l).toEqual(keys)
      for (const k of keys) {
        const v = DICTS[l][k as keyof typeof DICTS.hi]
        expect(v.trim().length, `${l}.${k}`).toBeGreaterThan(0)
        expect(placeholders(v), `${l}.${k}`).toBe(placeholders(DICTS.hi[k as keyof typeof DICTS.hi]))
      }
    }
  })

  it('switches language and fills variables', () => {
    setLang('ta')
    expect(tLocal('appName')).toBe(DICTS.ta.appName)
    expect(both('appName').en).toBe('Pehchaan')
    setLang('hi')
    expect(tLocal('enrollTake', { k: 2, n: 3 })).toContain('2')
  })
})
