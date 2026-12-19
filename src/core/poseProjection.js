/**
 * Projection d'un point image dans un plan 3D du repère du clip, à partir de
 * la pose caméra (rvec, tvec, focale) renvoyée par le backend.
 *
 * Sert à corriger les mesures qui ne sont PAS dans le plan des mires :
 *   • les pupilles sont ~13 mm DERRIÈRE le plan des mires faciales
 *     (elles sont plus loin de la caméra que le clip) ;
 *   • le plan du clip est y = −0,75 mm dans le repère de `facial_2d._modele_3d`.
 *
 * Conventions (identiques à `backend/facial_2d.py`) :
 *   X_cam = R · X_obj + t
 *   K : cx = largeur / 2, cy = largeur × 0,4, fx = fy = focal_px
 *   plan du clip : y_obj = FACIAL_PLANE_Y_MM
 */

export const FACIAL_PLANE_Y_MM = -0.75
export const PUPIL_PLANE_OFFSET_MM = 13.0
/** Plan des pupilles quand la face avant du clip regarde la caméra. */
export const PUPIL_PLANE_Y_MM = FACIAL_PLANE_Y_MM - PUPIL_PLANE_OFFSET_MM

/** Matrice de rotation 3×3 (lignes) depuis un vecteur de Rodrigues. */
export function rotationFromRodrigues(rvec) {
  if (!Array.isArray(rvec) || rvec.length !== 3) return null
  const [rx, ry, rz] = rvec.map(Number)
  if (![rx, ry, rz].every(Number.isFinite)) return null
  const theta = Math.hypot(rx, ry, rz)
  if (theta < 1e-12) {
    return [1, 0, 0, 0, 1, 0, 0, 0, 1]
  }
  const kx = rx / theta
  const ky = ry / theta
  const kz = rz / theta
  const c = Math.cos(theta)
  const s = Math.sin(theta)
  const v = 1 - c
  return [
    c + kx * kx * v, kx * ky * v - kz * s, kx * kz * v + ky * s,
    ky * kx * v + kz * s, c + ky * ky * v, ky * kz * v - kx * s,
    kz * kx * v - ky * s, kz * ky * v + kx * s, c + kz * kz * v,
  ]
}

/** Valide et normalise une pose venue du backend. */
export function normalizePose(pose) {
  if (!pose || typeof pose !== 'object') return null
  const rvec = Array.isArray(pose.rvec) ? pose.rvec.map(Number) : null
  const tvec = Array.isArray(pose.tvec) ? pose.tvec.map(Number) : null
  const focal = Number(pose.focal_px)
  const width = Number(pose.width)
  const height = Number(pose.height)
  if (!rvec || rvec.length !== 3 || !tvec || tvec.length !== 3) return null
  if (![focal, width, height].every((v) => Number.isFinite(v) && v > 0)) return null
  if (!rvec.concat(tvec, [focal]).every(Number.isFinite)) return null
  const R = rotationFromRodrigues(rvec)
  if (!R) return null
  return { R, t: tvec, focal, width, height }
}

/**
 * Plan des pupilles dans le repère objet, selon la pose.
 *
 * La cible du clip est symétrique gauche/droite : le solveur PnP peut retenir
 * la pose équivalente « vue de dos » (rotation 180° autour de l'axe vertical).
 * Les pupilles sont toujours du côté OPPOSÉ à la caméra par rapport au plan
 * des mires ; on choisit donc le signe du décalage de 13 mm d'après le côté
 * où se trouve réellement le centre optique dans le repère objet.
 */
export function pupilPlaneYForPose(pose) {
  const p = normalizePose(pose)
  if (!p) return null
  const { R, t } = p
  // n = colonne 1 de R (normale au plan y_obj = cste) ; C_obj = −Rᵀ t.
  const n = [R[1], R[4], R[7]]
  const nDotT = n[0] * t[0] + n[1] * t[1] + n[2] * t[2]
  const cameraY = -nDotT
  const coteCamera = cameraY - FACIAL_PLANE_Y_MM
  if (Math.abs(coteCamera) < 1e-9) return null
  // Caméra du côté +Y → pupilles vers −Y (derrière le clip) ; sinon l'inverse.
  return FACIAL_PLANE_Y_MM - PUPIL_PLANE_OFFSET_MM * Math.sign(coteCamera)
}

/**
 * Intersection du rayon image avec le plan y_obj = planeY.
 * @param {{x:number,y:number}} point En pixels de l'image native
 * @param {object} pose {rvec,tvec,focal_px,width,height}
 * @param {number|null} [planeY] Plan objet (mm). null = plan des pupilles
 *   (13 mm derrière le plan du clip, du côté opposé à la caméra).
 * @returns {{x:number, y:number}|null} Coordonnées dans le plan : x = largeur,
 *   y = hauteur (z du clip) en mm. Null si la pose/le rayon est dégénéré.
 */
export function imagePointToObjectPlane(point, pose, planeY = null) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null
  const p = normalizePose(pose)
  if (!p) return null
  const plan = planeY == null ? pupilPlaneYForPose(pose) : planeY
  if (plan == null || !Number.isFinite(plan)) return null
  const { R, t, focal, width } = p
  const cx = width / 2
  const cy = width * 0.4
  const ray = [(point.x - cx) / focal, (point.y - cy) / focal, 1]

  // Normale du plan y_obj = cste, exprimée dans le repère caméra : colonne 1 de R.
  const n = [R[1], R[4], R[7]]
  const nDotT = n[0] * t[0] + n[1] * t[1] + n[2] * t[2]
  const nDotRay = n[0] * ray[0] + n[1] * ray[1] + n[2] * ray[2]
  if (!Number.isFinite(nDotRay) || Math.abs(nDotRay) < 1e-12) return null
  const s = (plan + nDotT) / nDotRay
  if (!Number.isFinite(s) || s <= 0) return null

  const diff = [s * ray[0] - t[0], s * ray[1] - t[1], s * ray[2] - t[2]]
  // X_obj = Rᵀ · (P_cam − t) : x = colonne 0, z (hauteur) = colonne 2.
  const x = R[0] * diff[0] + R[3] * diff[1] + R[6] * diff[2]
  const z = R[2] * diff[0] + R[5] * diff[1] + R[8] * diff[2]
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null
  return { x, y: z }
}

/** Projette les trois repères (pupilles + pont) dans le plan des pupilles. */
export function projectPupilPoints(leftEye, rightEye, bridge, pose) {
  if (!leftEye || !rightEye || !bridge) return null
  const left = imagePointToObjectPlane(leftEye, pose)
  const right = imagePointToObjectPlane(rightEye, pose)
  const mid = imagePointToObjectPlane(bridge, pose)
  if (!left || !right || !mid) return null
  return { leftEye: left, rightEye: right, bridge: mid }
}
