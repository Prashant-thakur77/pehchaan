import { describe, expect, it } from 'vitest'
import { en } from './en'
import { hi } from './hi'
import { both } from './index'

describe('i18n', () => {
  it('has an English string for every Hindi key, and none empty', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(hi).sort())
    for (const v of [...Object.values(hi), ...Object.values(en)]) expect(v.trim().length).toBeGreaterThan(0)
  })
  it('fills variables', () => {
    expect(both('appName').en).toBe('Pehchaan')
  })
})
