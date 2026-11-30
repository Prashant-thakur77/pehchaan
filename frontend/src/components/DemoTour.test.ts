import { describe, expect, it } from 'vitest'
import { tourStep } from './DemoTour'

describe('demo tour rail', () => {
  it('lights the step the voice loop is in, in order', () => {
    expect(['listening', 'thinking', 'asking', 'confirming', 'speaking'].map(tourStep)).toEqual([0, 1, 2, 3, 4])
    expect(tourStep('retract')).toBe(4)
    expect(tourStep('calibrating')).toBe(0)
  })

  it('shows nothing lit when the loop is idle or stopped', () => {
    expect(tourStep('idle')).toBeNull()
    expect(tourStep('stopped')).toBeNull()
    expect(tourStep(undefined)).toBeNull()
  })
})
