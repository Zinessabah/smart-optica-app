import { describe, it, expect } from 'vitest'
import { demoInfo, lensDemoMarkup, DEMO_WIDTH, DEMO_HEIGHT } from './lensDemos'
import { LENS_COATINGS, LENS_TINTS } from './lensStyles'

describe('démonstrations dédiées — scènes et effets', () => {
  it('choisit une scène adaptée à chaque traitement', () => {
    expect(demoInfo({ coatingId: 'anti-reflet' }).scene).toBe('salon')
    expect(demoInfo({ coatingId: 'clean-coat' }).scene).toBe('salon')
    expect(demoInfo({ coatingId: 'anti-buee' }).scene).toBe('kitchen')
    expect(demoInfo({ coatingId: 'anti-lumiere-bleue' }).scene).toBe('desk')
    expect(demoInfo({ coatingId: 'anti-rayures' }).scene).toBe('car')
    expect(demoInfo({ coatingId: 'hydrophobe' }).scene).toBe('rain')
    expect(demoInfo({ coatingId: 'polarise' }).scene).toBe('beach')
    expect(demoInfo({ coatingId: 'miroir-argent' }).scene).toBe('sunset')
    expect(demoInfo({ coatingId: 'miroir-or' }).scene).toBe('sunset')
    expect(demoInfo({ tintId: 'gris-50' }).scene).toBe('beach')
    expect(demoInfo({ tintId: 'photochromique' }).scene).toBe('beach')
    expect(demoInfo(null).scene).toBe('salon')
  })

  it('verre neutre : scène d’aperçu sans comparateur', () => {
    const info = demoInfo({ tintId: 'clair', coatingId: 'aucun' })
    expect(info.split).toBe(false)
    expect(info.title).toBe('Aperçu des verres')
    const markup = lensDemoMarkup({ lens: null, prefix: 't' })
    expect(markup).toContain('data-demo-frame="1"')
    expect(markup).toContain('width="800"')
    expect(markup).not.toContain('data-demo-compare')
    expect(markup).not.toContain('data-demo-before')
    expect(markup).not.toContain('data-demo-after')
    expect(markup).not.toContain('NaN')
  })

  it('chaque traitement produit une démo avant / après avec sa scène', () => {
    for (const coating of LENS_COATINGS) {
      if (coating.id === 'aucun') continue
      const info = demoInfo({ coatingId: coating.id })
      expect(info.split).toBe(true)
      expect(info.title.length).toBeGreaterThan(3)
      expect(info.hint.length).toBeGreaterThan(10)
      const markup = lensDemoMarkup({ lens: { coatingId: coating.id }, prefix: 't' })
      expect(markup).not.toContain('NaN')
      expect(markup).toContain('data-demo-frame="1"')
      expect(markup).toContain('data-demo-compare="1"')
      expect(markup).toContain('id="t-clip-before"')
      expect(markup).toContain('id="t-clip-after"')
      expect(markup).toContain('data-demo-after="1"')
      expect(markup).toContain('>Sans filtre</text>')
      expect(markup).toContain('>Avec filtre</text>')
      if (coating.before) expect(markup).toContain('data-demo-before="1"')
    }
    // Clean-Coat : traces de doigts côté « Sans ».
    const clean = lensDemoMarkup({ lens: { coatingId: 'clean-coat' }, prefix: 't' })
    expect(clean).toContain('t-lens-smudges')
  })

  it('chaque teinte non neutre produit une démo avec le verre teinté', () => {
    for (const tint of LENS_TINTS) {
      if (tint.id === 'clair') continue
      const info = demoInfo({ tintId: tint.id })
      expect(info.split).toBe(true)
      const markup = lensDemoMarkup({ lens: { tintId: tint.id, uvLevel: 0.8 }, prefix: 't' })
      expect(markup).toContain('data-demo-after="1"')
      expect(markup).toContain(`data-lens-tint="${tint.id}"`)
      expect(markup).not.toContain('NaN')
    }
  })

  it('le photochromique suit le niveau UV dans la démo', () => {
    const light = lensDemoMarkup({ lens: { tintId: 'photochromique', uvLevel: 0 }, prefix: 't' })
    const dark = lensDemoMarkup({ lens: { tintId: 'photochromique', uvLevel: 1 }, prefix: 't' })
    expect(light).toContain('stop-opacity="0.041"')
    expect(dark).toContain('stop-opacity="0.672"')
  })

  it('la position du curseur déplace la découpe avant / après', () => {
    const markup = lensDemoMarkup({ lens: { coatingId: 'clean-coat' }, cut: 0.25, prefix: 't' })
    const expected = Math.round(DEMO_WIDTH * 0.25)
    expect(markup).toContain(`-clip-before"><rect x="0" y="0" width="${expected}"`)
    expect(markup).toContain(`-clip-after"><rect x="${expected}" y="0" width="${DEMO_WIDTH - expected}"`)
    // Bornage de la découpe.
    const extreme = lensDemoMarkup({ lens: { coatingId: 'clean-coat' }, cut: 2, prefix: 't' })
    expect(extreme).toContain(`width="${Math.round(DEMO_WIDTH * 0.95)}"`)
    expect(DEMO_HEIGHT).toBe(450)
  })
})
