import { describe, it, expect } from 'vitest'
import {
  checkFacialSpans,
  spanTone,
  estimateClipPlaneHomography,
  imageToClipPlane,
  FACIAL_SPANS_NOMINAL_MM,
  FACIAL_PLANE_MM,
  SPAN_TOLERANCE_PCT,
} from './facialSpans'

// Mires d'une photo réelle de face (clip v23.5, 4032×3024), telles que le
// backend les renvoie : gauche, centre, droite, haute, haute_gauche.
// L'échelle est celle de la pose (RMS de reprojection 0,55 px).
const MIresReelles = [
  { x: 2790.0997701834895, y: 936.4030968832988 },
  { x: 2273.8534782845177, y: 950.8038379719386 },
  { x: 1753.2272114313992, y: 963.6587193002815 },
  { x: 2004.7551680045465, y: 617.0401672467701 },
  { x: 2527.1718158257027, y: 603.6496387935705 },
]
const ECHELLE_REELLE = 0.09631101481561455

// Même clip, photo inclinée (RMS de pose 2,17 px). L'échelle scalaire du
// centre gonfle la paire haute à 51,81 mm (+3,62 %) ; c'est exactement le
// faux écart que la réglette avait mis au jour.
const MIresInclinees = [
  { x: 2829.2067, y: 1057.9704 },  // gauche
  { x: 2417.5147, y: 1058.6564 },  // centre
  { x: 2010.0118, y: 1065.0736 },  // droite
  { x: 2222.8527, y: 804.1196 },   // haute
  { x: 2647.0895, y: 798.1548 },   // haute_gauche
]
const ECHELLE_INCLINEE = 0.1221214911823799

// Projection fronto-parallèle exacte du plan du clip : 1 mm = 4 px, rangée
// basse à y = 700, mires hautes à y = 644.
const MIresSynthetiques = [
  { x: 299, y: 700 }, { x: 499, y: 700 }, { x: 699, y: 700 },
  { x: 599, y: 644 }, { x: 399, y: 644 },
]

describe('checkFacialSpans — contrôle des étalons', () => {
  it('mesure les quatre étalons du clip à 5 mires (50 / 50 / 100 / 50)', () => {
    const check = checkFacialSpans(MIresReelles, ECHELLE_REELLE)
    expect(check).not.toBeNull()
    expect(check.spans.map((s) => s.key))
      .toEqual(['gauche_centre', 'centre_droite', 'gauche_droite', 'hautes'])
    expect(check.spans.map((s) => s.nominalMm)).toEqual([50, 50, 100, 50])
    expect(check.method).toBe('homography')
  })

  it('retrouve les valeurs du plan du clip sur la photo réelle', () => {
    // Rétro-projection dans le plan du clip : les quatre étalons tombent à
    // moins de 0,07 % — alors que l'échelle scalaire donnait +0,66 % sur la
    // paire haute.
    const check = checkFacialSpans(MIresReelles, ECHELLE_REELLE)
    const [gc, cd, gd, hh] = check.spans
    expect(gc.mm).toBeCloseTo(49.9669, 3)
    expect(cd.mm).toBeCloseTo(50.0326, 3)
    expect(gd.mm).toBeCloseTo(99.9994, 3)
    expect(hh.mm).toBeCloseTo(49.9999, 3)
    expect(check.tone).toBe('ok')
  })

  it('corrige le biais de perspective sur un clip incliné', () => {
    // Sans correction, la paire haute vaut 51,81 mm (+3,62 %) et le contrôle
    // passerait au rouge à tort. Dans le plan du clip, elle vaut 50,00 mm.
    const brut = Math.hypot(
      MIresInclinees[4].x - MIresInclinees[3].x,
      MIresInclinees[4].y - MIresInclinees[3].y,
    ) * ECHELLE_INCLINEE
    expect(brut).toBeCloseTo(51.81, 2)

    const check = checkFacialSpans(MIresInclinees, ECHELLE_INCLINEE)
    expect(check.method).toBe('homography')
    const [gc, cd, gd, hh] = check.spans
    expect(gc.mm).toBeCloseTo(50.0028, 3)
    expect(cd.mm).toBeCloseTo(50.0152, 3)
    expect(gd.mm).toBeCloseTo(100.0153, 3)
    expect(hh.mm).toBeCloseTo(49.9958, 3)
    expect(check.tone).toBe('ok')
    expect(check.maxAbsDeviationPct).toBeLessThan(0.1)
  })

  it('ignore une échelle scalaire faussée quand le plan est déterminé', () => {
    // À 5 mires, la mesure ne dépend plus de l'échelle : mêmes mires, échelle
    // +5,8 %, résultats inchangés. Le contrôle ne valide donc plus l'échelle
    // (c'est le rôle du damier), il valide la géométrie de la détection.
    const check = checkFacialSpans(MIresSynthetiques, 0.2645)
    expect(check.method).toBe('homography')
    const [gc, cd, gd, hh] = check.spans
    expect(gc.mm).toBeCloseTo(50, 6)
    expect(cd.mm).toBeCloseTo(50, 6)
    expect(gd.mm).toBeCloseTo(100, 6)
    expect(hh.mm).toBeCloseTo(50, 6)
    expect(check.tone).toBe('ok')
  })

  it('signale une mire hors de sa rangée', () => {
    // Le centre est détecté 30 px trop bas : aucune pose du plan ne peut
    // expliquer cet écart, et la correction perspective le traduit en +3,92 %
    // sur les deux demi-portées.
    const mires = MIresSynthetiques.map((m, i) => i === 1 ? { x: m.x, y: m.y + 30 } : m)
    const check = checkFacialSpans(mires, 0.25)
    const [gc, cd] = check.spans
    expect(gc.deviationPct).toBeCloseTo(3.92, 2)
    expect(cd.deviationPct).toBeCloseTo(3.92, 2)
    expect(gc.tone).toBe('bad')
    expect(check.tone).toBe('bad')
    expect(check.maxAbsDeviationPct).toBeCloseTo(3.92, 2)
  })

  it('ne contrôle que la rangée quand le clip est à 3 mires', () => {
    const check = checkFacialSpans(MIresReelles.slice(0, 3), ECHELLE_REELLE)
    expect(check.spans).toHaveLength(3)
    expect(check.spans.some((s) => s.key === 'hautes')).toBe(false)
    // Plan non déterminé : on retombe sur l'échelle scalaire.
    expect(check.method).toBe('scalar')
    expect(check.spans[0].mm).toBeCloseTo(49.74, 2)
  })

  it('ne contrôle pas de paire haute avec une seule mire surélevée (v19.5)', () => {
    const check = checkFacialSpans(MIresReelles.slice(0, 4), ECHELLE_REELLE)
    expect(check.spans).toHaveLength(3)
    expect(check.method).toBe('scalar')
  })

  it('refuse de conclure sans 3 mires ou sans échelle', () => {
    expect(checkFacialSpans(MIresReelles.slice(0, 2), ECHELLE_REELLE)).toBeNull()
    expect(checkFacialSpans(MIresReelles, 0)).toBeNull()
    expect(checkFacialSpans(MIresReelles, NaN)).toBeNull()
    expect(checkFacialSpans(null, ECHELLE_REELLE)).toBeNull()
    expect(checkFacialSpans([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: NaN, y: 0 }], 0.1))
      .toBeNull()
  })

  it('accepte des cotes nominales personnalisées (clip non standard)', () => {
    const mires = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 200, y: 0 }]
    const check = checkFacialSpans(mires, 0.4, { adjacent: 40, extreme: 80 })
    expect(check.spans.map((s) => s.nominalMm)).toEqual([40, 40, 80])
    expect(check.tone).toBe('ok')
  })
})

describe('spanTone — seuils', () => {
  it('vert sous 1 %, ambre jusqu’à 2,5 %, rouge au-delà', () => {
    expect(SPAN_TOLERANCE_PCT).toEqual({ ok: 1.0, warn: 2.5 })
    expect(spanTone(0)).toBe('ok')
    expect(spanTone(-0.99)).toBe('ok')
    expect(spanTone(1.0)).toBe('ok')
    expect(spanTone(1.01)).toBe('warn')
    expect(spanTone(-2.5)).toBe('warn')
    expect(spanTone(2.51)).toBe('bad')
    expect(spanTone(5.8)).toBe('bad')
  })

  it('expose les cotes du clip comme source unique', () => {
    expect(FACIAL_SPANS_NOMINAL_MM).toEqual({ adjacent: 50, extreme: 100, upper: 50 })
    expect(FACIAL_PLANE_MM).toEqual({ barZ: 3.0, upperZ: 34.92 })
  })
})

describe('homographie du plan du clip — réutilisation pour le boxing', () => {
  it('estime H sur une projection affine et rétro-projette exactement', () => {
    const h = estimateClipPlaneHomography(MIresSynthetiques)
    expect(h).not.toBeNull()
    const coin = imageToClipPlane(h, { x: 299, y: 700 })
    expect(coin.x).toBeCloseTo(-50, 6)
    expect(coin.y).toBeCloseTo(3, 6)
    const haute = imageToClipPlane(h, { x: 599, y: 644 })
    expect(haute.x).toBeCloseTo(25, 6)
    expect(haute.y).toBeCloseTo(34.92, 6)
  })

  it('gère une vraie perspective et retrouve un point quelconque du plan', () => {
    const H = [4, 0.2, 500, 0.1, 4, 700, 0.0005, 0.0002, 1]
    const planPts = [
      { x: -50, z: 3 }, { x: 0, z: 3 }, { x: 50, z: 3 },
      { x: 25, z: 34.92 }, { x: -25, z: 34.92 },
    ]
    const projeter = (p) => {
      const w = H[6] * p.x + H[7] * p.z + H[8]
      return {
        x: (H[0] * p.x + H[1] * p.z + H[2]) / w,
        y: (H[3] * p.x + H[4] * p.z + H[5]) / w,
      }
    }
    const mires = planPts.map(projeter)
    const hEst = estimateClipPlaneHomography(mires)
    expect(hEst).not.toBeNull()
    const cible = projeter({ x: 17, z: 21 })
    const out = imageToClipPlane(hEst, cible)
    expect(out.x).toBeCloseTo(17, 4)
    expect(out.y).toBeCloseTo(21, 4)
  })

  it('refuse une homographie sans les 5 mires ou avec un point invalide', () => {
    expect(estimateClipPlaneHomography(MIresSynthetiques.slice(0, 4))).toBeNull()
    expect(estimateClipPlaneHomography([...MIresSynthetiques.slice(0, 4), null])).toBeNull()
    expect(imageToClipPlane(null, { x: 1, y: 2 })).toBeNull()
    expect(imageToClipPlane(estimateClipPlaneHomography(MIresSynthetiques), { x: NaN, y: 2 })).toBeNull()
  })
})
