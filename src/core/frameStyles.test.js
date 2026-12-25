import { describe, it, expect } from 'vitest'
import {
  SECTIONS,
  FRAME_COLORS,
  FRAME_SHAPES,
  framesForSection,
  getFrameGeometry,
  frameTransform,
  frameMarkup,
  frameDefsMarkup,
  outlinePolygonPath,
  faceMaskMarkup,
} from './frameStyles'

describe('catalogue de montures', () => {
  it('chaque section Femme / Adulte / Enfant propose des formes', () => {
    expect(SECTIONS.map((s) => s.id)).toEqual(['femme', 'adulte', 'enfant'])
    for (const section of SECTIONS) {
      const frames = framesForSection(section.id)
      expect(frames.length).toBeGreaterThanOrEqual(4)
      expect(frames.every((f) => f.sections.includes(section.id))).toBe(true)
    }
    expect(framesForSection('femme').some((f) => f.id === 'papillon')).toBe(true)
    expect(framesForSection('enfant').some((f) => f.id === 'wayfarer')).toBe(false)
  })

  it('identifiants de formes et de coloris uniques', () => {
    expect(new Set(FRAME_SHAPES.map((f) => f.id)).size).toBe(FRAME_SHAPES.length)
    expect(new Set(FRAME_COLORS.map((c) => c.id)).size).toBe(FRAME_COLORS.length)
    expect(FRAME_COLORS.length).toBeGreaterThanOrEqual(6)
  })

  it('chaque forme × section produit deux verres, un cerclage et des reflets', () => {
    for (const shape of FRAME_SHAPES) {
      for (const sectionId of shape.sections) {
        const geo = getFrameGeometry(shape.id, sectionId)
        expect(geo).not.toBeNull()
        expect(geo.parts.filter((p) => p.fill === 'glass')).toHaveLength(2)
        // Deux cerclages principaux au minimum (peinture « rim »).
        expect(geo.parts.filter((p) => p.stroke === 'rim' && p.fill === 'none').length).toBeGreaterThanOrEqual(2)
        expect(geo.parts.some((p) => p.fill === 'glare')).toBe(true)
        expect(geo.parts.some((p) => p.stroke === 'dark')).toBe(true)
        expect(geo.parts.some((p) => p.stroke === 'shadow' || p.fill === 'shadow')).toBe(true)
        for (const part of geo.parts) {
          expect(part.d.length).toBeGreaterThan(10)
          expect(part.d).not.toContain('NaN')
        }
        expect(geo.widthMm).toBeGreaterThan(80)
        expect(geo.widthMm).toBeLessThan(170)
      }
    }
  })

  it('chaque monture a des branches derrière le visage (reflet + ombre)', () => {
    for (const shape of FRAME_SHAPES) {
      const sectionId = shape.sections.includes('adulte') ? 'adulte' : shape.sections[0]
      const geo = getFrameGeometry(shape.id, sectionId)
      const behind = geo.parts.filter((p) => p.behind)
      // Par côté : remplissage + reflet + ombre → 6 pièces.
      expect(behind).toHaveLength(6)
      expect(behind.filter((p) => p.fill === 'arm')).toHaveLength(2)
      expect(behind.some((p) => p.stroke === 'light')).toBe(true)
      expect(geo.armLenMm).toBeGreaterThan(5)
      expect(frameDefsMarkup(geo, 'x')).toContain('id="x-arm"')
    }
  })

  it('masque « hors visage » pour la profondeur des branches', () => {
    const outline = [{ x: 100, y: 100 }, { x: 500, y: 100 }, { x: 500, y: 600 }, { x: 100, y: 600 }]
    expect(outlinePolygonPath(outline)).toBe('M 100 100 L 500 100 L 500 600 L 100 600 Z')
    const mask = faceMaskMarkup(outline, { prefix: 'p', width: 1000, height: 800, blur: 4 })
    expect(mask).toContain('id="p-facecut"')
    expect(mask).toContain('id="p-feather"')
    expect(mask).toContain('fill="#ffffff"')
    expect(mask).toContain('fill="#000000"')
    expect(faceMaskMarkup([], { prefix: 'p', width: 1000, height: 800 })).toBe('')
    expect(outlinePolygonPath([{ x: 1, y: 1 }])).toBe('')
  })

  it('les montures métal ont des plaquettes de nez, l\'acétate un pont plein', () => {
    const metal = getFrameGeometry('aviateur', 'adulte')
    expect(metal.parts.some((p) => p.fill === 'nosepad')).toBe(true)
    const acetate = getFrameGeometry('wayfarer', 'adulte')
    expect(acetate.parts.some((p) => p.fill === 'rim' && p.stroke === 'dark')).toBe(true)
    const club = getFrameGeometry('clubmaster', 'adulte')
    // Barre supérieure épaisse + plaquettes.
    expect(club.parts.some((p) => p.fill === 'nosepad')).toBe(true)
  })

  it('refuse une forme absente de la section', () => {
    expect(getFrameGeometry('papillon', 'adulte')).toBeNull()
    expect(getFrameGeometry('wayfarer', 'enfant')).toBeNull()
    expect(getFrameGeometry('inconnue', 'adulte')).toBeNull()
  })

  it('applique la matière et le coloris choisis', () => {
    const dore = getFrameGeometry('ronde', 'adulte', 'dore')
    expect(dore.color.rim).toBe('#c9a227')
    const markup = frameMarkup(dore)
    // Dégradé métallique + référence à la peinture « rim ».
    expect(markup).toContain('#f7e08e')
    expect(markup).toContain('url(#frame-rim)')
    expect(markup).toContain('<path d="M')

    const ecaille = getFrameGeometry('carree', 'adulte', 'ecaille')
    const defs = frameDefsMarkup(ecaille, 'x')
    expect(ecaille.color.pattern).toBe('ecaille')
    expect(defs).toContain('<pattern id="x-rim"')
    expect(defs).toContain('#8a5522')
    // Les reflets des verres sont des ellipses blanches translucides.
    const glare = ecaille.parts.filter((p) => p.fill === 'glare')
    expect(glare.length).toBe(4)
    expect(glare.every((p) => p.opacity > 0 && p.opacity < 0.5)).toBe(true)
  })

  it('la monture enfant est plus petite que la même monture adulte', () => {
    const adulte = getFrameGeometry('ronde', 'adulte')
    const enfant = getFrameGeometry('ronde', 'enfant')
    expect(enfant.widthMm).toBeLessThan(adulte.widthMm)
  })
})

describe('placement sur le visage', () => {
  const anchors = {
    eye_left: { x: 400, y: 400 },
    eye_right: { x: 600, y: 400 },
    bridge: { x: 500, y: 380 },
    face_width_px: 500,
    pd_px: 200,
    roll_deg: 0,
  }

  it('centre la monture sur le milieu des yeux et met la ligne des yeux à sa place', () => {
    const geo = getFrameGeometry('ronde', 'adulte')
    const t = frameTransform(anchors, geo)
    expect(t).not.toBeNull()
    expect(t.pxPerMm).toBeCloseTo(500 / 138, 6)
    expect(t.rotation).toBe(0)
    // Le point local (0, -eyeDropMm) doit retomber sur (500, 400).
    expect(t.x).toBeCloseTo(500, 6)
    expect(t.y + -geo.eyeDropMm * t.scale).toBeCloseTo(400, 6)
  })

  it('applique le roulis des yeux', () => {
    const geo = getFrameGeometry('ronde', 'adulte')
    const rolled = { ...anchors, roll_deg: 10 }
    const t = frameTransform(rolled, geo)
    expect(t.rotation).toBeCloseTo(10, 6)
    const rad = (10 * Math.PI) / 180
    const lx = 0
    const ly = -geo.eyeDropMm
    const wx = t.x + (lx * Math.cos(rad) - ly * Math.sin(rad)) * t.scale
    const wy = t.y + (lx * Math.sin(rad) + ly * Math.cos(rad)) * t.scale
    expect(wx).toBeCloseTo(500, 4)
    expect(wy).toBeCloseTo(400, 4)
  })

  it('applique le facteur de taille et le déplacement manuel', () => {
    const geo = getFrameGeometry('ronde', 'adulte')
    const base = frameTransform(anchors, geo)
    const moved = frameTransform(anchors, geo, { scale: 1.2, offsetX: 30, offsetY: -15 })
    expect(moved.scale).toBeCloseTo(base.scale * 1.2, 6)
    // La taille change autour de la ligne des yeux : le repère des yeux reste
    // à (500 + 30, 400 - 15), quel que soit le facteur d'échelle.
    expect(moved.x).toBeCloseTo(530, 6)
    expect(moved.y + -geo.eyeDropMm * moved.scale).toBeCloseTo(385, 6)
  })

  it('retourne null si les ancrages manquent', () => {
    const geo = getFrameGeometry('ronde', 'adulte')
    expect(frameTransform(null, geo)).toBeNull()
    expect(frameTransform({ ...anchors, face_width_px: 0 }, geo)).toBeNull()
  })
})
