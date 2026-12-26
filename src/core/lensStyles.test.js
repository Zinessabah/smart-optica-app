import { describe, it, expect } from 'vitest'
import {
  LENS_TINTS, LENS_COATINGS, DEFAULT_LENS,
  getLensTint, getLensCoating, normalizeLens, isDefaultLens, lensLabel,
  lensDefsMarkup, lensOverlayMarkup, lensBeforeMarkup, lensClipMarkup,
} from './lensStyles'
import { FRAME_SHAPES, getFrameGeometry } from './frameStyles'

const roundGeometry = () => getFrameGeometry('ronde', 'adulte', 'noir')

describe('catalogue de verres', () => {
  it('identifiants uniques et valeurs par défaut présentes', () => {
    expect(new Set(LENS_TINTS.map((t) => t.id)).size).toBe(LENS_TINTS.length)
    expect(new Set(LENS_COATINGS.map((c) => c.id)).size).toBe(LENS_COATINGS.length)
    expect(getLensTint(DEFAULT_LENS.tintId).id).toBe('clair')
    expect(getLensCoating(DEFAULT_LENS.coatingId).id).toBe('aucun')
  })

  it('propose tous les traitements attendus, chacun avec un bénéfice lisible', () => {
    const ids = LENS_COATINGS.map((c) => c.id)
    expect(ids).toEqual(expect.arrayContaining([
      'anti-reflet', 'anti-buee', 'anti-lumiere-bleue', 'anti-rayures',
      'clean-coat', 'hydrophobe', 'polarise', 'miroir-argent', 'miroir-or',
    ]))
    for (const coating of LENS_COATINGS) {
      if (coating.id === 'aucun') continue
      expect(coating.benefit.length).toBeGreaterThan(10)
      expect(coating.stops.length).toBeGreaterThan(0)
    }
    expect(getLensCoating('anti-lumiere-bleue').label).toBe('Anti-lumière bleue')
    expect(getLensCoating('anti-buee').label).toBe('Anti-buée')
    expect(getLensCoating('clean-coat').label).toBe('Clean-Coat')
    expect(lensLabel({ tintId: 'clair', coatingId: 'anti-lumiere-bleue' })).toBe('Anti-lumière bleue')
    expect(lensLabel({ tintId: 'clair', coatingId: 'anti-buee' })).toBe('Anti-buée')
    expect(lensLabel({ tintId: 'clair', coatingId: 'clean-coat' })).toBe('Clean-Coat')
  })

  it('retombe sur le défaut pour un id inconnu ou absent', () => {
    expect(getLensTint('inexistant').id).toBe('clair')
    expect(getLensCoating(undefined).id).toBe('aucun')
    expect(normalizeLens(null)).toMatchObject({ tintId: 'clair', coatingId: 'aucun' })
    expect(isDefaultLens(undefined)).toBe(true)
  })

  it('le libellé ne cite que les choix non neutres', () => {
    expect(lensLabel(DEFAULT_LENS)).toBe('')
    expect(lensLabel({ tintId: 'gris-50', coatingId: 'aucun' })).toBe('Gris 50 %')
    expect(lensLabel({ tintId: 'clair', coatingId: 'anti-reflet' })).toBe('Anti-reflet')
    expect(lensLabel({ tintId: 'vert-g15', coatingId: 'miroir-or' }))
      .toBe('Vert G-15 · Miroir or')
  })

  it('le photochromique s’assombrit selon l’exposition UV', () => {
    const t0 = normalizeLens({ tintId: 'photochromique', uvLevel: 0 }).tint
    const t1 = normalizeLens({ tintId: 'photochromique', uvLevel: 1 }).tint
    const tMid = normalizeLens({ tintId: 'photochromique', uvLevel: 0.5 }).tint
    const tDefault = normalizeLens({ tintId: 'photochromique' }).tint
    expect(t0.opacity).toBeCloseTo(0.05, 5)
    expect(t1.opacity).toBeCloseTo(0.82, 5)
    expect(tMid.opacity).toBeGreaterThan(t0.opacity)
    expect(tMid.opacity).toBeLessThan(t1.opacity)
    expect(tDefault.opacity).toBeGreaterThan(tMid.opacity)
    // Bornage des valeurs hors plage.
    expect(normalizeLens({ tintId: 'photochromique', uvLevel: 9 }).tint.opacity).toBeCloseTo(0.82, 5)
    expect(normalizeLens({ tintId: 'photochromique', uvLevel: -3 }).tint.opacity).toBeCloseTo(0.05, 5)
  })
})

describe('rendu SVG des verres', () => {
  it('chaque forme de monture expose les tracés des deux verres', () => {
    for (const shape of FRAME_SHAPES) {
      const geo = getFrameGeometry(shape.id, shape.sections[0])
      expect(geo.lenses).toHaveLength(2)
      expect(geo.lenses[0].transform).not.toBe(geo.lenses[1].transform)
      for (const lens of geo.lenses) {
        expect(lens.d.length).toBeGreaterThan(10)
        expect(lens.d).not.toContain('NaN')
      }
      const clip = lensClipMarkup(geo, 'p')
      expect(clip).toContain('id="p-lensclip"')
      expect((clip.match(/<path /g) || [])).toHaveLength(2)
    }
  })

  it('aucun calque pour un verre clair sans traitement', () => {
    const geo = roundGeometry()
    expect(lensDefsMarkup(null, 'p')).toBe('')
    expect(lensOverlayMarkup(geo, null, 'p')).toBe('')
    expect(lensOverlayMarkup(geo, DEFAULT_LENS, 'p')).toBe('')
    expect(lensBeforeMarkup(geo, DEFAULT_LENS, 'p')).toBe('')
  })

  it('une teinte pose un dégradé (plus dense sur le bord) et un calque par verre', () => {
    const geo = roundGeometry()
    const lens = { tintId: 'gris-50', coatingId: 'aucun' }
    const defs = lensDefsMarkup(lens, 'p')
    expect(defs).toContain('<radialGradient id="p-lens-tint"')
    expect(defs).toContain('stop-color="#3f4652"')
    expect(defs).toContain('stop-opacity="0.41"')
    expect(defs).toContain('stop-opacity="0.525"')
    const markup = lensOverlayMarkup(geo, lens, 'p')
    const tintPaths = markup.match(/data-lens-tint="gris-50"/g) || []
    expect(tintPaths).toHaveLength(2)
    expect(markup).toContain('fill="url(#p-lens-tint)"')
    expect(markup).not.toContain('lens-coat')
    expect(markup).not.toContain('NaN')
    // Une teinte seule n'a pas de défaut « sans verre » : le côté gauche reste clair.
    expect(lensBeforeMarkup(geo, lens, 'p')).toBe('')
  })

  it('un traitement ajoute son dégradé et un calque par verre', () => {
    const geo = roundGeometry()
    const lens = { tintId: 'clair', coatingId: 'miroir-argent' }
    const defs = lensDefsMarkup(lens, 'p')
    expect(defs).toContain('<linearGradient id="p-lens-coat"')
    expect(defs).toContain('#94a3b8')
    const markup = lensOverlayMarkup(geo, lens, 'p')
    expect((markup.match(/data-lens-coating="miroir-argent"/g) || [])).toHaveLength(2)
    expect(markup).toContain('fill="url(#p-lens-coat)"')
    expect(markup).not.toContain('data-lens-tint')
  })

  it('chaque traitement à démonstration dessine le défaut côté « sans »', () => {
    const geo = roundGeometry()
    const cases = [
      ['anti-reflet', 'p-lens-reflect', 'p-lens-reflect'],
      ['anti-buee', 'p-lens-fog', 'p-lens-drops'],
      ['anti-lumiere-bleue', 'p-lens-blue', 'p-lens-blue'],
      ['polarise', 'p-lens-glare', 'p-lens-glare'],
      ['hydrophobe', 'p-lens-drops', 'p-lens-drops'],
      ['clean-coat', 'p-lens-smudges', 'p-lens-smudges'],
      ['anti-rayures', 'p-lens-scratches', 'p-lens-scratches'],
    ]
    for (const [id, defNeedle, beforeNeedle] of cases) {
      const lens = { tintId: 'clair', coatingId: id }
      expect(lensDefsMarkup(lens, 'p')).toContain(defNeedle)
      const before = lensBeforeMarkup(geo, lens, 'p')
      expect(before.length).toBeGreaterThan(5)
      expect(before).toContain(beforeNeedle)
      expect(before).not.toContain('NaN')
    }
    // Miroirs : pas de défaut à montrer à gauche (le verre clair est la référence).
    expect(lensBeforeMarkup(geo, { coatingId: 'miroir-or' }, 'p')).toBe('')
  })

  it('teinte + traitement cumulent les deux calques', () => {
    const geo = roundGeometry()
    const markup = lensOverlayMarkup(geo, { tintId: 'brun-50', coatingId: 'anti-reflet' }, 'p')
    expect((markup.match(/data-lens-tint="brun-50"/g) || [])).toHaveLength(2)
    expect((markup.match(/data-lens-coating="anti-reflet"/g) || [])).toHaveLength(2)
  })

  it('le photochromique suit le niveau UV dans le rendu', () => {
    const geo = roundGeometry()
    const light = lensDefsMarkup({ tintId: 'photochromique', uvLevel: 0 }, 'p')
    const dark = lensDefsMarkup({ tintId: 'photochromique', uvLevel: 1 }, 'p')
    expect(light).toContain('stop-opacity="0.041"')
    expect(dark).toContain('stop-opacity="0.672"')
    expect(lensOverlayMarkup(geo, { tintId: 'photochromique', uvLevel: 0.5 }, 'p'))
      .toContain('data-lens-tint="photochromique"')
  })

  it('tolère une géométrie sans tracés de verres', () => {
    expect(lensOverlayMarkup({}, { tintId: 'gris-50' }, 'p')).toBe('')
    expect(lensOverlayMarkup(null, { tintId: 'gris-50' }, 'p')).toBe('')
    expect(lensBeforeMarkup({}, { coatingId: 'anti-reflet' }, 'p')).toBe('')
    expect(lensClipMarkup(null, 'p')).toBe('')
  })
})
