import { describe, it, expect } from 'vitest'
import { smoothClosedPath } from './faceOutline'

describe('tracé du contour du visage', () => {
  it('contour absent ou trop court → aucun chemin', () => {
    expect(smoothClosedPath(null)).toBe('')
    expect(smoothClosedPath([])).toBe('')
    expect(smoothClosedPath([{ x: 0, y: 0 }, { x: 1, y: 1 }])).toBe('')
  })

  it('contour invalide → aucun chemin, jamais un tracé faux', () => {
    expect(smoothClosedPath([{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 'a', y: 2 }])).toBe('')
  })

  it('un carré fermé produit un chemin lissé fermé', () => {
    const d = smoothClosedPath([
      { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 },
    ])
    expect(d.startsWith('M 0.00 0.00')).toBe(true)
    expect(d.endsWith('Z')).toBe(true)
    expect(d.match(/C/g)).toHaveLength(4)
  })

  it('les coordonnées sont arrondies à deux décimales', () => {
    const d = smoothClosedPath([
      { x: 1.23456, y: 2.34567 },
      { x: 10.98765, y: 2.34567 },
      { x: 10.98765, y: 20.11111 },
    ])
    expect(d).toContain('M 1.23 2.35')
    expect(d).toContain('10.99')
  })
})
