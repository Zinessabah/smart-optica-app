import { describe, it, expect } from 'vitest'
import {
  eyeAspectRatio,
  measureFaceGuidance,
  classifyLiveGuidance,
  guidanceMessage,
  isBlockingGuidance,
  EYE_CLOSED_MAX_EAR,
  YAW_RATIO_MAX,
  HEAD_ROLL_MAX_DEG,
} from './liveGuidance'

// Construit 68 landmarks « visage de face » synthétique :
// yeux centrés en (xR=440, xL=560, y=400), nez au milieu, yeux ouverts.
function buildLandmarks({
  yRight = 400,
  yLeft = 400,
  noseDx = 0,
  eyeOpen = true,
} = {}) {
  const pts = Array.from({ length: 68 }, () => ({ x: 500, y: 400 }))
  // Œil droit image (36..41) autour de (440, yRight), largeur 40, ouverture 12
  const r = [
    { x: 420, y: yRight },
    { x: 432, y: yRight - (eyeOpen ? 12 : 1) },
    { x: 448, y: yRight - (eyeOpen ? 12 : 1) },
    { x: 460, y: yRight },
    { x: 448, y: yRight + (eyeOpen ? 12 : 1) },
    { x: 432, y: yRight + (eyeOpen ? 12 : 1) },
  ]
  const l = [
    { x: 540, y: yLeft },
    { x: 552, y: yLeft - (eyeOpen ? 12 : 1) },
    { x: 568, y: yLeft - (eyeOpen ? 12 : 1) },
    { x: 580, y: yLeft },
    { x: 568, y: yLeft + (eyeOpen ? 12 : 1) },
    { x: 552, y: yLeft + (eyeOpen ? 12 : 1) },
  ]
  r.forEach((p, i) => { pts[36 + i] = p })
  l.forEach((p, i) => { pts[42 + i] = p })
  pts[30] = { x: 500 + noseDx, y: 440 }
  return pts
}

const BOX_OK = { x: 350, y: 150, width: 500, height: 500 }
const VIDEO = { videoWidth: 1600, videoHeight: 1200 }

describe('eyeAspectRatio', () => {
  it('œil ouvert → EAR élevé ; œil fermé → EAR faible', () => {
    const open = buildLandmarks({ eyeOpen: true })
    const closed = buildLandmarks({ eyeOpen: false })
    const openEar = eyeAspectRatio([36, 37, 38, 39, 40, 41].map((i) => open[i]))
    const closedEar = eyeAspectRatio([36, 37, 38, 39, 40, 41].map((i) => closed[i]))
    expect(openEar).toBeGreaterThan(EYE_CLOSED_MAX_EAR)
    expect(closedEar).toBeLessThan(EYE_CLOSED_MAX_EAR)
    expect(openEar / closedEar).toBeGreaterThan(5)
  })

  it('données invalides → null, jamais une valeur inventée', () => {
    expect(eyeAspectRatio(null)).toBeNull()
    expect(eyeAspectRatio([{ x: 0, y: 0 }])).toBeNull()
  })
})

describe('measureFaceGuidance', () => {
  it('visage droit → roulis ~0, yaw ~0, yeux ouverts', () => {
    const m = measureFaceGuidance(buildLandmarks())
    expect(m.rollDeg).toBeCloseTo(0, 3)
    expect(Math.abs(m.yawRatio)).toBeLessThan(0.01)
    expect(m.eyeOpenness).toBeGreaterThan(EYE_CLOSED_MAX_EAR)
  })

  it('axe des yeux incliné de ~9,5° → roulis détecté', () => {
    // 20 px de dénivelé sur 120 px d'écartement → atan(20/120) ≈ 9,5°
    const m = measureFaceGuidance(buildLandmarks({ yLeft: 420 }))
    expect(m.rollDeg).toBeGreaterThan(HEAD_ROLL_MAX_DEG)
  })

  it('nez décalé au-delà du seuil → yaw approximatif signalé', () => {
    const m = measureFaceGuidance(buildLandmarks({ noseDx: 30 })) // 30/120 = 0,25
    expect(Math.abs(m.yawRatio)).toBeGreaterThan(YAW_RATIO_MAX)
  })

  it('moins de 48 landmarks → null', () => {
    expect(measureFaceGuidance([])).toBeNull()
    expect(measureFaceGuidance(Array.from({ length: 10 }, () => ({ x: 0, y: 0 })))).toBeNull()
  })
})

describe('classifyLiveGuidance', () => {
  it('cadrage correct et visage droit → ok', () => {
    const r = classifyLiveGuidance({ box: BOX_OK, landmarks: buildLandmarks(), ...VIDEO })
    expect(r.verdict).toBe('ok')
    expect(r.message).toContain('clip de calibration')
  })

  it('le cadrage reste prioritaire sur l’orientation', () => {
    const far = { x: 700, y: 550, width: 150, height: 150 }
    const r = classifyLiveGuidance({ box: far, landmarks: buildLandmarks({ noseDx: 30 }), ...VIDEO })
    expect(r.verdict).toBe('too_far')
  })

  it('yeux fermés → verdict bloquant', () => {
    const r = classifyLiveGuidance({ box: BOX_OK, landmarks: buildLandmarks({ eyeOpen: false }), ...VIDEO })
    expect(r.verdict).toBe('eyes_closed')
    expect(isBlockingGuidance(r.verdict)).toBe(true)
  })

  it('tête tournée → verdict head_turned', () => {
    const r = classifyLiveGuidance({ box: BOX_OK, landmarks: buildLandmarks({ noseDx: 30 }), ...VIDEO })
    expect(r.verdict).toBe('head_turned')
  })

  it('tête inclinée → verdict head_rolled', () => {
    const r = classifyLiveGuidance({ box: BOX_OK, landmarks: buildLandmarks({ yLeft: 420 }), ...VIDEO })
    expect(r.verdict).toBe('head_rolled')
    expect(r.message).toMatch(/9\.5°/)
  })

  it('sans landmarks, on ne bloque que sur le cadrage', () => {
    const r = classifyLiveGuidance({ box: BOX_OK, landmarks: null, ...VIDEO })
    expect(r.verdict).toBe('ok')
    expect(r.rollDeg).toBeNull()
  })

  it('aucun visage → none, non bloquant pour la capture', () => {
    const r = classifyLiveGuidance({ box: null, landmarks: null, ...VIDEO })
    expect(r.verdict).toBe('none')
    expect(isBlockingGuidance(r.verdict)).toBe(false)
  })
})

describe('guidanceMessage', () => {
  it('donne un message pour chaque nouveau verdict', () => {
    expect(guidanceMessage('eyes_closed')).toContain('Yeux fermés')
    expect(guidanceMessage('head_turned')).toContain('Tête tournée')
    expect(guidanceMessage('head_rolled')).toContain('Tête inclinée')
    expect(guidanceMessage('too_far')).toContain('approchez')
  })

  it('affiche le roulis chiffré quand il est connu', () => {
    expect(guidanceMessage('head_rolled', { rollDeg: 4.2 })).toContain('4.2°')
    expect(guidanceMessage('head_rolled', null)).not.toContain('°')
  })
})
