/**
 * Optiques & calculs de centrage — logique métier pure (sans React)
 * Mapping convention : image gauche = patient OD (œil droit), image droite = patient OG (œil gauche)
 */

import { validateMeasurements } from './validation'
import { imageToClipPlane } from './facialSpans'
import { projectPupilPoints } from './poseProjection'

/**
 * Calcule l'échelle pixel→mm à partir des 3 repères de calibration
 * Distance totale Gauche↔Droite = 100mm (clip physique 3 mires × 50mm)
 * @param {Array} points - [{x,y}, {x,y}, {x,y}] dans l'ordre Gauche, Centre, Droite
 * @param {number} spacingMm - Écart entre mires adjacentes (défaut 50mm)
 * @returns {Object} { scalePxToMm, pixelDist1, pixelDist2, headRotation, poseAssessment, totalSpanMm }
 */
export function calculateScale(points, spacingMm = 50) {
  if (!points || points.length !== 3) {
    throw new Error('calculateScale nécessite exactement 3 points [gauche, centre, droite]')
  }

  // Distance géométrique directe Gauche → Droite (100mm physiques)
  const dTotal = Math.hypot(points[2].x - points[0].x, points[2].y - points[0].y)
  const totalSpacingMm = spacingMm * 2
  const scalePxToMm = totalSpacingMm / dTotal

  // Analyse symétrie (rotation/inclinaison tête)
  const d1 = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y) // G → C
  const d2 = Math.hypot(points[2].x - points[1].x, points[2].y - points[1].y) // C → D
  const ratio = Math.abs(d1 - d2) / ((d1 + d2) / 2)
  const headRotation = Math.round(ratio * 100)

  let poseAssessment = 'Excellente (Centrage 100%)'
  if (headRotation > 4) poseAssessment = `Bonne (Légère inclinaison ${headRotation}%)`
  if (headRotation > 10) poseAssessment = `Correction requise (Tête tournée à ${headRotation}%)`

  // Incertitude d'échelle : incohérence relative entre les deux espacements.
  // Si les 3 mires ne sont pas équidistantes, la confiance dans l'échelle baisse.
  // 0% = mires parfaitement régulières ; >4% = à vérifier ; >10% = échelle douteuse.
  const scaleVariation = Math.round(ratio * 100)

  return {
    scalePxToMm,
    pixelDist1: Math.round(d1),
    pixelDist2: Math.round(d2),
    scaleVariation,
    headRotation,
    poseAssessment,
    totalSpanMm: totalSpacingMm
  }
}

/**
 * Échelle validée : celle de la pose serveur tant que les mires n'ont pas été
 * retouchées, sinon recalcul sur les 3 points de la rangée.
 * @returns {Object|null} échelle + `source`
 */
export function resolveValidatedCalibration(points, spacingMm = 50, detectedCalibration = null, manuallyAdjusted = false) {
  if (!points || points.length !== 3) return null
  if (detectedCalibration && !manuallyAdjusted) {
    return { ...detectedCalibration, source: detectedCalibration.source || 'backend_auto' }
  }
  return { ...calculateScale(points, spacingMm), source: 'manual_validation' }
}

/**
 * Calcule les DP monoculaires par projection sur l'axe Centre Nez
 * @param {Object} leftEye - {x,y} côté gauche de l'IMAGE
 * @param {Object} rightEye - {x,y} côté droit de l'IMAGE
 * @param {Object} bridge - {x,y} centre du nez (haut du clip)
 * @param {number} scale - scalePxToMm
 * @param {{mirrored?:boolean}} [options] - `mirrored` : image retournée
 *   (selfie). Le côté gauche de l'image est alors l'œil GAUCHE du patient.
 * @returns {Object} { pdOD, pdOG, pdBinoc } — toujours indexés par côté PATIENT.
 */
export function calculateMonocularPD(leftEye, rightEye, bridge, scale, { mirrored = false } = {}) {
  if (!leftEye || !rightEye || !bridge || !scale) {
    return { pdOD: null, pdOG: null, pdBinoc: null }
  }

  // Repère de l'image → côté du patient. Sur une image NON retournée, le côté
  // gauche de l'image est l'œil droit du patient (OD) ; sur un selfie, c'est son
  // œil gauche (OG). Les DP renvoyées restent donc indexées par côté PATIENT.
  const odEye = mirrored ? rightEye : leftEye
  const ogEye = mirrored ? leftEye : rightEye

  // Les DP monoculaires sont mesurées SUR l’axe interpupillaire : le repère nasal
  // est d’abord projeté orthogonalement sur cet axe, afin qu’un décalage vertical
  // du marqueur ne gonfle pas artificiellement les distances.
  const dx = ogEye.x - odEye.x
  const dy = ogEye.y - odEye.y
  const axisLengthPx = Math.hypot(dx, dy)
  if (axisLengthPx <= 0) return { pdOD: null, pdOG: null, pdBinoc: null }

  const ux = dx / axisLengthPx
  const uy = dy / axisLengthPx
  const bridgeProjectionPx = (bridge.x - odEye.x) * ux + (bridge.y - odEye.y) * uy
  if (bridgeProjectionPx < 0 || bridgeProjectionPx > axisLengthPx) {
    return { pdOD: null, pdOG: null, pdBinoc: null }
  }

  const pdOD = Math.round(bridgeProjectionPx * scale * 10) / 10
  const pdOG = Math.round((axisLengthPx - bridgeProjectionPx) * scale * 10) / 10
  const pdBinoc = Math.round(axisLengthPx * scale * 10) / 10

  return { pdOD, pdOG, pdBinoc }
}

/** Sources de pupilles, de la plus métrologique à la plus approximative. */
const PUPIL_SOURCE_RANK = Object.freeze({
  iris: 2,      // centres d'iris MediaPipe (backend)
  contour: 1,   // points de contour oculaire (face-api / natif)
  manual: 1,    // pointage manuel à la loupe
  estimated: 0, // proportions / boîte englobante
})

/**
 * Niveau de confiance réellement justifié par la chaîne de mesure.
 *
 * Aucun facteur empirique : on ne fait que constater ce que l'on sait de la
 * mesure. Chaque cause de doute abaisse le niveau d'un cran ; le niveau le plus
 * bas l'emporte. `non_calibree` reste réservé à l'absence totale d'échelle.
 *
 * @param {Object} [options]
 * @param {Object|null} [options.calibration] - échelle + métadonnées de pose
 * @param {'iris'|'contour'|'manual'|'estimated'} [options.pupilSource]
 * @param {Array<{level:'ok'|'warn'|'bad'}>} [options.quality]
 * @param {number|null} [options.markerCount] - nombre de mires du clip
 * @returns {'haute'|'moyenne'|'faible'|'non_calibree'}
 */
export function resolveConfidence({
  calibration = null,
  pupilSource = 'manual',
  quality = [],
  markerCount = null,
} = {}) {
  if (!calibration?.scalePxToMm) return 'non_calibree'

  let rang = 2 // 'haute'
  const abaisser = (niveau) => { rang = Math.min(rang, niveau) }

  // La pose serveur est la seule qui valide les mires ; une échelle
  // reconstruite à la main reste exploitable mais moins vérifiée.
  if (calibration.source !== 'backend_auto') abaisser(1)
  // Sans orientation connue, les DP monoculaires OD/OG peuvent être inversées.
  if (calibration.imageMirrored == null) abaisser(1)

  const variation = Math.abs(Number(calibration.scaleVariation))
  if (Number.isFinite(variation)) {
    if (variation > 2.5) abaisser(0)
    else if (variation > 1) abaisser(1)
  }

  const confianceServeur = Number(calibration.backendConfidence)
  if (Number.isFinite(confianceServeur)
      && confianceServeur > 0 && confianceServeur < 0.5) abaisser(1)

  // À moins de 5 mires, pas d'auto-contrôle des mires hautes.
  if (markerCount != null && markerCount < 5) abaisser(1)

  const niveaux = quality.map((q) => q.level)
  if (niveaux.includes('bad')) abaisser(0)
  else if (niveaux.includes('warn')) abaisser(1)

  abaisser(PUPIL_SOURCE_RANK[pupilSource] ?? 1)

  return rang >= 2 ? 'haute' : rang === 1 ? 'moyenne' : 'faible'
}

/**
 * Calcule le Pont (EIV, écart inter-verres) via Boxing
 * boxOG = gauche image = verre OD, boxOD = droite image = verre OG
 * @param {Object} boxOG - {x, y, width, height}
 * @param {Object} boxOD - {x, y, width, height}
 * @param {number} scale - scalePxToMm
 * @param {{homography?:number[]|null}} [options] - homographie plan du clip → image
 * @returns {number|null} Pont en mm
 */
export function calculatePont(boxOG, boxOD, scale, { homography = null } = {}) {
  if (!boxOG || !boxOD || !scale) return null
  const wOG = Number(boxOG.width) || 0
  const wOD = Number(boxOD.width) || 0
  if (wOG <= 0 || wOD <= 0) return null

  // Les rectangles sont définis par leur CENTRE (x, y).
  // Gauche image = patient OD : bord nasal à droite du rectangle.
  const nasalOD = boxOG.x + wOG / 2
  // Droite image = patient OG : bord nasal à gauche du rectangle.
  const nasalOG = boxOD.x - wOD / 2
  const gapPx = nasalOG - nasalOD
  if (gapPx < 0) return null // calibres croisés / géométrie invalide

  if (homography) {
    const gauche = imageToClipPlane(homography, { x: nasalOD, y: boxOG.y })
    const droite = imageToClipPlane(homography, { x: nasalOG, y: boxOD.y })
    if (gauche && droite) {
      return Math.round(Math.abs(droite.x - gauche.x) * 10) / 10
    }
  }
  return Math.round(gapPx * scale * 10) / 10
}

/**
 * Calcule les dimensions boxing (largeurs calibres, hauteurs montage)
 * @param {Object} boxOG - {x, y, width, height}
 * @param {Object} boxOD - {x, y, width, height}
 * @param {Object} leftEye - pupille côté gauche de l'IMAGE
 * @param {Object} rightEye - pupille côté droit de l'IMAGE
 * @param {number} scale - scalePxToMm
 * @param {{mirrored?:boolean, homography?:number[]|null}} [options] - `mirrored` :
 *   image retournée ; `homography` : homographie plan du clip → image (corrige
 *   perspective et échelle locale au lieu d'une échelle scalaire unique)
 * @returns {Object} { largeurOD, largeurOG, hauteurCalibre, hauteurMontageOG, hauteurMontageOD }
 *   ⚠️ Convention d'affichage historique : `hauteurMontageOG` porte la hauteur
 *   du verre OD (gauche image) et inversement. `mirrored` échange les quatre
 *   valeurs indexées par côté patient, sans toucher à `hauteurCalibre`.
 */
export function calculateBoxingDimensions(boxOG, boxOD, leftEye, rightEye, scale, { mirrored = false, homography = null } = {}) {
  if (!scale) return {
    largeurOD: null, largeurOG: null, hauteurCalibre: null,
    hauteurMontageOG: null, hauteurMontageOD: null
  }

  const boxOGOk = boxOG && boxOG.width > 0 && boxOG.height > 0
  const boxODOk = boxOD && boxOD.width > 0 && boxOD.height > 0

  // Dimensions du rectangle lues dans le PLAN DU CLIP (mm), via l'homographie.
  // On projette les milieux des quatre bords : l'écart en x du plan donne la
  // largeur, l'écart en hauteur (y du plan = z du clip) donne la hauteur.
  // Null si l'homographie est absente/invalide → repli sur l'échelle scalaire.
  const planeBox = (box) => {
    if (!homography || !box) return null
    const hw = box.width / 2
    const hh = box.height / 2
    const leftMid = imageToClipPlane(homography, { x: box.x - hw, y: box.y })
    const rightMid = imageToClipPlane(homography, { x: box.x + hw, y: box.y })
    const topMid = imageToClipPlane(homography, { x: box.x, y: box.y - hh })
    const bottomMid = imageToClipPlane(homography, { x: box.x, y: box.y + hh })
    if (!leftMid || !rightMid || !topMid || !bottomMid) return null
    return {
      widthMm: Math.abs(rightMid.x - leftMid.x),
      heightMm: Math.abs(bottomMid.y - topMid.y),
    }
  }

  // Hauteur de montage lue dans le plan (bas du verre → pupille), en projetant
  // le bas du verre au x de la pupille.
  const planeMountHeight = (box, eye) => {
    if (!homography || !box || !eye) return null
    const hw = box.width / 2
    const hh = box.height / 2
    const x = Math.max(box.x - hw, Math.min(box.x + hw, eye.x))
    const bottom = imageToClipPlane(homography, { x, y: box.y + hh })
    const pupil = imageToClipPlane(homography, eye)
    if (!bottom || !pupil) return null
    return Math.abs(bottom.y - pupil.y)
  }

  let largeurOD = null, largeurOG = null
  let hauteurCalibre = null
  let hauteurMontageOG = null, hauteurMontageOD = null

  const pOG = boxOGOk ? planeBox(boxOG) : null
  const pOD = boxODOk ? planeBox(boxOD) : null

  if (boxOGOk) {
    largeurOD = Math.round((pOG ? pOG.widthMm : boxOG.width * scale) * 10) / 10
    if (leftEye) {
      const bottomY = boxOG.y + boxOG.height / 2
      const hMm = planeMountHeight(boxOG, leftEye) ?? Math.abs(bottomY - leftEye.y) * scale
      hauteurMontageOG = Math.round(hMm * 10) / 10
    }
  }
  if (boxODOk) {
    largeurOG = Math.round((pOD ? pOD.widthMm : boxOD.width * scale) * 10) / 10
    if (rightEye) {
      const bottomY = boxOD.y + boxOD.height / 2
      const hMm = planeMountHeight(boxOD, rightEye) ?? Math.abs(bottomY - rightEye.y) * scale
      hauteurMontageOD = Math.round(hMm * 10) / 10
    }
  }
  if (boxOGOk && boxODOk) {
    const h1 = pOG ? pOG.heightMm : boxOG.height * scale
    const h2 = pOD ? pOD.heightMm : boxOD.height * scale
    hauteurCalibre = Math.round(((h1 + h2) / 2) * 10) / 10
  } else if (boxOGOk) {
    const h1 = pOG ? pOG.heightMm : boxOG.height * scale
    hauteurCalibre = Math.round(h1 * 10) / 10
  } else if (boxODOk) {
    const h2 = pOD ? pOD.heightMm : boxOD.height * scale
    hauteurCalibre = Math.round(h2 * 10) / 10
  }

  // Image retournée : les quatre valeurs indexées par côté patient s'échangent.
  // `hauteurCalibre` est une moyenne, donc inchangée.
  if (!mirrored) {
    return { largeurOD, largeurOG, hauteurCalibre, hauteurMontageOG, hauteurMontageOD }
  }
  return {
    largeurOD: largeurOG,
    largeurOG: largeurOD,
    hauteurCalibre,
    hauteurMontageOG: hauteurMontageOD,
    hauteurMontageOD: hauteurMontageOG,
  }
}

/**
 * Taille par défaut du rectangle boxing (45×35mm convertis en pixels selon l'échelle)
 * @param {number} scale - scalePxToMm
 * @returns {Object} { width, height } en pixels
 */
export function getDefaultBoxSize(scale) {
  if (scale && scale > 0) {
    return { width: Math.round(45 / scale), height: Math.round(35 / scale) }
  }
  return { width: 72, height: 56 } // fallback proportionnel
}

/**
 * Rectangle boxing par défaut.
 *
 * Quand la pupille correspondante est connue, la boîte est centrée dessus
 * (comme une monture portée : l'œil est proche du centre du verre). Avant,
 * elle était centrée sur le repère du NEZ (plus bas et plus nasal) : la boîte
 * restait décalée vers le bas, ce qui gonflait la hauteur de montage et le
 * diamètre d'ébauche nécessaire.
 * Repli sur l'ancien centrage autour du nez si la pupille manque.
 */
export function defaultBoxFor(which, { eye = null, bridge = null, width, height }) {
  if (!bridge && !eye) return null
  if (eye) return { x: eye.x, y: eye.y, width, height }
  return {
    x: bridge.x + (which === 'boxOG' ? -width / 2 : width / 2),
    y: bridge.y,
    width,
    height,
  }
}

/**
 * Calcule la position miroir d'un rectangle par rapport au Centre Nez
 * @param {Object} bridge - {x, y} centre nez (peut être null)
 * @param {Object} sourceBox - {x, y, width, height} rectangle source
 * @returns {Object} { x, y, width, height } rectangle miroir
 */
export function mirrorBox(bridge, sourceBox) {
  if (!sourceBox) return null

  // Axe de miroir : bridge.x si dispo, sinon centre du sourceBox
  const bridgeCenterX = bridge ? bridge.x : sourceBox.x
  const offset = sourceBox.x - bridgeCenterX
  const mirrorX = bridgeCenterX - offset // symétrie

  return {
    x: mirrorX,
    y: sourceBox.y, // même hauteur
    width: sourceBox.width,
    height: sourceBox.height
  }
}

/** Vrai si la pupille est à l'intérieur du rectangle boxing (coordonnées image). */
export function isEyeInsideBox(eye, box) {
  if (!eye || !box || !(box.width > 0) || !(box.height > 0)) return false
  const eps = 0.5
  return eye.x >= box.x - box.width / 2 - eps
    && eye.x <= box.x + box.width / 2 + eps
    && eye.y >= box.y - box.height / 2 - eps
    && eye.y <= box.y + box.height / 2 + eps
}

/**
 * Les DEUX pupilles doivent être dans leur rectangle boxing.
 *
 * Sinon la hauteur de montage peut dépasser la hauteur du calibre (pupille
 * hors du verre) et le Ø d'ébauche devient absurde : la boîte est mal placée
 * (trop basse ou trop petite), il faut la corriger avant de valider.
 */
export function isBoxingPlacementValid({ leftEye, rightEye, boxOG, boxOD }) {
  return isEyeInsideBox(leftEye, boxOG) && isEyeInsideBox(rightEye, boxOD)
}

/**
 * Vrai si l'écran facial possède tout le nécessaire pour valider une mesure.
 * @param {Object} state - { calibration, leftEye, rightEye, bridge, boxOG, boxOD }
 */
export function isFrontMeasurementReady({ calibration, leftEye, rightEye, bridge, boxOG, boxOD, imageMirrored = false }) {
  const scale = calibration?.scalePxToMm
  if (!scale || !leftEye || !rightEye || !bridge || !boxOG || !boxOD) return false
  if (boxOG.width <= 0 || boxOG.height <= 0 || boxOD.width <= 0 || boxOD.height <= 0) return false
  if (!isBoxingPlacementValid({ leftEye, rightEye, boxOG, boxOD })) return false
  const monocular = calculateMonocularPD(leftEye, rightEye, bridge, scale, { mirrored: imageMirrored })
  return monocular.pdOD != null && monocular.pdOG != null
    && calculatePont(boxOG, boxOD, scale, { homography: calibration?.clipHomography }) != null
}

/**
 * Calcule toutes les mesures finales à partir de l'état complet.
 * @param {Object} state - { imageSize, calibration, bridge, leftEye, rightEye,
 *   boxOG, boxOD, imageMirrored, pupilSource, photoQuality, markerCount }
 * @returns {Object} Mesures complètes + validation
 */
export function computeAllMeasurements(state) {
  const {
    imageSize, calibration, bridge, leftEye, rightEye, boxOG, boxOD,
    imageMirrored = false, pupilSource = 'manual', photoQuality = [], markerCount = null,
  } = state

  if (!imageSize) return null

  const scale = calibration?.scalePxToMm || null
  const confiance = scale
    ? resolveConfidence({ calibration, pupilSource, quality: photoQuality, markerCount })
    : 'non_calibree'
  const pontOk = !!bridge
  const pupilsOk = !!(leftEye && rightEye)

  if (!scale) {
    return {
      pd: null,
      pdMonoculaireGauche: null,
      pdMonoculaireDroit: null,
      pont: null,
      pontOk,
      pupilsOk,
      frameOk: !!(boxOG || boxOD),
      largeurOG: null,
      largeurOD: null,
      hauteurCalibre: null,
      hauteurMontageOG: null,
      hauteurMontageOD: null,
      confiance,
      methode: 'non_calibree',
      validation: {
        valid: false,
        issues: [{ code: 'CALIBRATION_REQUIRED', message: 'Calibration physique requise pour produire des millimètres', severity: 'error' }],
        level: 'error'
      }
    }
  }

  // DP — indexées par côté PATIENT, même si l'image est retournée.
  // Si la pose 3D est disponible, les pupilles sont reconstruites dans leur
  // plan (~13 mm derrière le clip) ; sinon repli sur l'échelle scalaire.
  const projected = calibration?.clipPose
    ? projectPupilPoints(leftEye, rightEye, bridge, calibration.clipPose)
    : null
  const { pdOD, pdOG, pdBinoc } = projected
    ? calculateMonocularPD(projected.leftEye, projected.rightEye, projected.bridge, 1, { mirrored: imageMirrored })
    : calculateMonocularPD(leftEye, rightEye, bridge, scale, { mirrored: imageMirrored })
  const pdSource = projected && pdBinoc != null ? 'pose' : 'scalar'

  // Boxing
  const boxOGOk = boxOG && boxOG.width > 0 && boxOG.height > 0
  const boxODOk = boxOD && boxOD.width > 0 && boxOD.height > 0
  const frameOk = boxOGOk || boxODOk
  const homography = calibration?.clipHomography || null

  // Pont (EIV) via boxing
  const pontMm = calculatePont(boxOG, boxOD, scale, { homography })

  // Dimensions boxing
  const { largeurOD, largeurOG, hauteurCalibre, hauteurMontageOG, hauteurMontageOD } =
    calculateBoxingDimensions(boxOG, boxOD, leftEye, rightEye, scale, { mirrored: imageMirrored, homography })

  return {
    pd: pdBinoc,
    pdMonoculaireGauche: pdOG,
    pdMonoculaireDroit: pdOD,
    pont: pontMm,
    pontOk,
    pupilsOk,
    frameOk,
    largeurOG,
    largeurOD,
    hauteurCalibre,
    hauteurMontageOG,
    hauteurMontageOD,
    imageMirrored,
    pupilSource,
    pdSource,
    confiance,
    methode: calibration.source === 'backend_auto'
      ? 'calibration_monture_reference'
      : 'calibration_manuelle',
    validation: validateMeasurements({
      pd: pdBinoc,
      pdMonoculaireGauche: pdOG,
      pdMonoculaireDroit: pdOD,
      pont: pontMm
    })
  }
}
/** Ø de verre par défaut (ébauche courante) quand l'opticien active le cercle sans avoir dragé. */
export const DEFAULT_LENS_DIAMETER_MM = 60

/**
 * Échelle locale (mm/px) dans le PLAN DU CLIP au voisinage d'un point image.
 *
 * L'échelle scalaire `scalePxToMm` est une moyenne valable au centre du clip.
 * Comme pour le pont et le boxing, l'homographie du plan du clip (5 mires)
 * donne l'échelle LOCALE réelle à l'endroit du verre : elle tient compte de
 * la perspective (clip incliné / visage tourné) qui gonfle légèrement le Ø
 * mesuré sur l'image si on garde l'échelle globale.
 * Retombe sur `fallbackScale` sans homographie exploitable.
 */
export function clipPlaneLocalScale(homography, point, fallbackScale) {
  if (!homography || !point) return fallbackScale
  const centre = imageToClipPlane(homography, point)
  const dx = imageToClipPlane(homography, { x: point.x + 1, y: point.y })
  const dy = imageToClipPlane(homography, { x: point.x, y: point.y + 1 })
  if (!centre || !dx || !dy) return fallbackScale
  const sx = Math.hypot(dx.x - centre.x, dx.y - centre.y)
  const sy = Math.hypot(dy.x - centre.x, dy.y - centre.y)
  if (![sx, sy].every((v) => Number.isFinite(v) && v > 0)) return fallbackScale
  // Moyenne géométrique : un cercle tracé sur l'image est isotrope ; sous
  // perspective les deux directions locales diffèrent très légèrement.
  return Math.sqrt(sx * sy)
}

/**
 * Résout le Ø (mm) choisi par l'opticien (drag du cercle), centré sur la pupille.
 * Aucune dépendance au boxing ; seul le rayon par rapport à la PUPILLE compte.
 * Avec `homography`, le rayon est converti par l'échelle locale du plan du clip
 * (au centre du cercle si fourni, sinon à la pupille).
 */
export function resolveLensDiameter(eye, scale, chosenRadiusPx, { homography = null, center = null } = {}) {
  if (!eye || !scale) return null
  const mmPerPx = clipPlaneLocalScale(homography, center || eye, scale)
  const rDefaultPx = (DEFAULT_LENS_DIAMETER_MM / 2) / mmPerPx
  const rPx = chosenRadiusPx != null ? chosenRadiusPx : rDefaultPx
  const radiusMm = Math.round(rPx * mmPerPx * 10) / 10
  const diameterMm = Math.round(2 * radiusMm * 10) / 10
  return { rDefaultPx, chosenRadiusPx: rPx, diameterMm, mmPerPx }
}

/**
 * Ø à commander pour la paire de verres.
 *
 * Un œil NON réglé garde le Ø par défaut (60 mm) à l'affichage, mais ce défaut
 * n'est PAS une mesure : s'il participait au max, régler l'autre œil sous 60 mm
 * (55 mm par exemple) afficherait quand même 60 mm — valeur exagérée. On ne
 * retient donc que les yeux effectivement réglés ; à défaut, le défaut standard.
 */
export function resolveOrderDiameter({ lensOG, lensOD, radiusOG, radiusOD }) {
  const chosen = []
  if (lensOG && radiusOG != null) chosen.push(lensOG.diameterMm)
  if (lensOD && radiusOD != null) chosen.push(lensOD.diameterMm)
  if (chosen.length) return Math.max(...chosen)
  return lensOG?.diameterMm ?? lensOD?.diameterMm ?? null
}


/**
 * Ø minimum théorique d'ébauche (indicatif) à partir du boxing et du centrage.
 *
 * Formule classique du laboratoire : diagonale du boxing (ED) + décentrement
 * horizontal total. Le décentrement horizontal total vaut
 *   |(pont + largeur moyenne) − DP binoculaire|
 * (écart entre la DP monture et la DP patient).
 * Ne remplace pas le tracé du verre : un cadre très arrondi demande moins,
 * un cadre très carré un peu plus. Sert de repère de comparaison au Ø retenu.
 */
export function estimateMinBlankDiameter({ largeurOG, largeurOD, hauteurCalibre, pont, pd }) {
  const widths = [largeurOG, largeurOD].filter((v) => Number.isFinite(v) && v > 0)
  if (!widths.length || !(Number.isFinite(hauteurCalibre) && hauteurCalibre > 0)) return null
  if (!Number.isFinite(pont) || !Number.isFinite(pd)) return null
  const largeurMoyenne = widths.reduce((a, b) => a + b, 0) / widths.length
  const ed = Math.hypot(largeurMoyenne, hauteurCalibre)
  const decentrement = Math.abs(pont + largeurMoyenne - pd)
  return Math.round((ed + decentrement) * 10) / 10
}