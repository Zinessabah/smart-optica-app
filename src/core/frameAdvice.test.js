import { describe, it, expect } from 'vitest'
import { getFrameAdvice, FRAME_LABELS } from './frameAdvice'

const FORMES = ['ovale', 'ronde', 'carree', 'rectangulaire', 'coeur', 'triangle', 'losange']

describe('conseils de montures', () => {
  it('chaque forme a des conseils, des libellés connus et une explication', () => {
    for (const shape of FORMES) {
      const a = getFrameAdvice(shape)
      expect(a.shape).toBe(shape)
      expect(a.favor.length).toBeGreaterThanOrEqual(3)
      expect(a.why.length).toBeGreaterThan(10)
      for (const item of [...a.favor, ...a.avoid]) {
        expect(FRAME_LABELS[item.key]).toBe(item.label)
      }
    }
  })

  it('les formes à éviter ne doublonnent pas les formes conseillées', () => {
    for (const shape of FORMES) {
      const a = getFrameAdvice(shape)
      const favor = new Set(a.favor.map((i) => i.key))
      for (const item of a.avoid) expect(favor.has(item.key)).toBe(false)
      expect(new Set(a.favor.map((i) => i.key)).size).toBe(a.favor.length)
      expect(new Set(a.avoid.map((i) => i.key)).size).toBe(a.avoid.length)
    }
  })

  it('une forme inconnue retombe sur « indéterminée », sans invention', () => {
    for (const shape of [null, undefined, '', 'inconnue']) {
      const a = getFrameAdvice(shape)
      expect(a.shape).toBe('indeterminee')
      expect(a.favor).toEqual([])
      expect(a.avoid).toEqual([])
      expect(a.why).toContain('Photo de face')
    }
  })

  it('la limite de formes conseillées est respectée', () => {
    expect(getFrameAdvice('ovale', { limit: 2 }).favor).toHaveLength(2)
    expect(getFrameAdvice('ovale', { limit: 0 }).favor).toHaveLength(0)
  })
})
