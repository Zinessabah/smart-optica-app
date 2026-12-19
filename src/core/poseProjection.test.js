import { describe, it, expect } from 'vitest'
import {
  rotationFromRodrigues,
  pupilPlaneYForPose,
  imagePointToObjectPlane,
  projectPupilPoints,
  PUPIL_PLANE_Y_MM,
  FACIAL_PLANE_Y_MM,
} from './poseProjection'

// Pose synthétique simple : R = Rx(-90°) (clip tourné vers la caméra),
// t = (0, 0, 700), focale 3200 px sur 4032×3024.
// X_cam = [x_obj, z_obj, 700 − y_obj] → Z_cam = 700 − y_obj.
const R_DIRECT = rotationFromRodrigues([-Math.PI / 2, 0, 0])
const POSE = {
  rvec: [-Math.PI / 2, 0, 0],
  tvec: [0, 0, 700],
  focal_px: 3200,
  width: 4032,
  height: 3024,
}
const CX = 4032 / 2
const CY = 4032 * 0.4

function pixelDe(x, planeY, z) {
  const Z = 700 - planeY
  return { x: (3200 * x) / Z + CX, y: (3200 * z) / Z + CY }
}

describe('rotationFromRodrigues', () => {
  it('rotation nulle → identité', () => {
    expect(rotationFromRodrigues([0, 0, 0])).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1])
  })

  it('−90° autour de X correspond à la rotation attendue', () => {
    const expected = [1, 0, 0, 0, 0, 1, 0, -1, 0]
    R_DIRECT.forEach((v, i) => expect(v).toBeCloseTo(expected[i], 10))
  })

  it('entrée invalide → null', () => {
    expect(rotationFromRodrigues([0, 0])).toBeNull()
    expect(rotationFromRodrigues([0, NaN, 0])).toBeNull()
  })
})

describe('imagePointToObjectPlane', () => {
  it('reconstruit un point du plan des pupilles (13 mm derrière les mires)', () => {
    const p = pixelDe(32, PUPIL_PLANE_Y_MM, -10)
    const out = imagePointToObjectPlane(p, POSE)
    expect(out).not.toBeNull()
    expect(out.x).toBeCloseTo(32, 4)
    expect(out.y).toBeCloseTo(-10, 4)
  })

  it('reconstruit aussi un point du plan du clip', () => {
    const p = pixelDe(-25, FACIAL_PLANE_Y_MM, 34.92)
    const out = imagePointToObjectPlane(p, POSE, FACIAL_PLANE_Y_MM)
    expect(out.x).toBeCloseTo(-25, 4)
    expect(out.y).toBeCloseTo(34.92, 4)
  })

  it('le plan des pupilles est bien 13 mm derrière celui du clip', () => {
    expect(FACIAL_PLANE_Y_MM - PUPIL_PLANE_Y_MM).toBeCloseTo(13, 9)
    // Un point projeté dans le plan du clip ne se relit pas comme étant dans
    // le plan des pupilles : le décalage est réellement appliqué.
    const p = pixelDe(32, FACIAL_PLANE_Y_MM, 0)
    const dansClip = imagePointToObjectPlane(p, POSE, FACIAL_PLANE_Y_MM)
    const dansPupilles = imagePointToObjectPlane(p, POSE, PUPIL_PLANE_Y_MM)
    expect(dansPupilles.x).not.toBeCloseTo(dansClip.x, 2)
  })

  it('pose incomplète ou invalide → null', () => {
    expect(imagePointToObjectPlane({ x: 1, y: 2 }, null)).toBeNull()
    expect(imagePointToObjectPlane({ x: 1, y: 2 }, { ...POSE, focal_px: 0 })).toBeNull()
    expect(imagePointToObjectPlane(null, POSE)).toBeNull()
  })
})

describe('projectPupilPoints', () => {
  it('projette pupilles et pont dans le plan des pupilles', () => {
    const L = pixelDe(-32, PUPIL_PLANE_Y_MM, 0)
    const R = pixelDe(32, PUPIL_PLANE_Y_MM, 0)
    const B = pixelDe(0, PUPIL_PLANE_Y_MM, 0)
    const out = projectPupilPoints(L, R, B, POSE)
    expect(out).not.toBeNull()
    expect(out.leftEye.x).toBeCloseTo(-32, 4)
    expect(out.rightEye.x).toBeCloseTo(32, 4)
    expect(out.bridge.x).toBeCloseTo(0, 4)
  })

  it('retourne null si un repère manque', () => {
    expect(projectPupilPoints(null, { x: 1, y: 2 }, { x: 1, y: 2 }, POSE)).toBeNull()
    expect(projectPupilPoints({ x: 1, y: 2 }, { x: 1, y: 2 }, { x: 1, y: 2 }, null)).toBeNull()
  })
})

describe('pose équivalente « vue de dos » (cible symétrique)', () => {
  // Rotation de 180° autour de l'axe [0, 1/√2, 1/√2] : le solveur PnP peut la
  // préférer sur un clip symétrique gauche/droite. La normale au plan pointe
  // alors du côté opposé à la caméra ; les pupilles restent à 13 mm du côté
  // OPPOSÉ à la caméra, soit y = −0,75 + 13 = +12,25 mm.
  const rvec = [0, Math.PI / Math.SQRT2, Math.PI / Math.SQRT2]
  const POSE_FLIP = { rvec, tvec: [0, 0, 700], focal_px: 3200, width: 4032, height: 3024 }
  const R_FLIP = rotationFromRodrigues(rvec)
  // X_cam = [−x, z, 700 + y]
  const pixelFlip = (x, planeY, z) => {
    const Z = 700 + planeY
    return { x: (3200 * -x) / Z + CX, y: (3200 * z) / Z + CY }
  }

  it('la matrice estimée est bien la rotation attendue', () => {
    const expected = [-1, 0, 0, 0, 0, 1, 0, 1, 0]
    R_FLIP.forEach((v, i) => expect(v).toBeCloseTo(expected[i], 6))
  })

  it('choisit le plan +12,25 mm quand la caméra est du côté −Y', () => {
    expect(pupilPlaneYForPose(POSE_FLIP)).toBeCloseTo(-0.75 + 13, 9)
    expect(pupilPlaneYForPose(POSE)).toBeCloseTo(PUPIL_PLANE_Y_MM, 9)
  })

  it('reconstruit correctement les pupilles malgré la pose retournée', () => {
    const p = pixelFlip(32, -0.75 + 13, 0)
    const out = imagePointToObjectPlane(p, POSE_FLIP)
    expect(out).not.toBeNull()
    expect(out.x).toBeCloseTo(32, 4)
    expect(out.y).toBeCloseTo(0, 4)
  })
})
