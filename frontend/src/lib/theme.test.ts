import { describe, expect, it } from 'vitest'
import { nextChoice, parseChoice, resolveTheme } from './theme'

describe('site theme', () => {
  it('follows the device until the visitor chooses', () => {
    expect(resolveTheme('auto', true)).toBe('night')
    expect(resolveTheme('auto', false)).toBe('day')
    expect(resolveTheme('day', true)).toBe('day')
    expect(resolveTheme('night', false)).toBe('night')
  })

  it('reads a stored choice and treats anything else as auto', () => {
    expect(parseChoice('day')).toBe('day')
    expect(parseChoice('night')).toBe('night')
    expect(parseChoice(null)).toBe('auto')
    expect(parseChoice('blue')).toBe('auto')
  })

  it('the toggle always switches to the other look', () => {
    expect(nextChoice('day')).toBe('night')
    expect(nextChoice('night')).toBe('day')
  })
})
