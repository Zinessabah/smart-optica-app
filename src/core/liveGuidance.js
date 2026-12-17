/**
 * Guidage caméra en direct — logique pure (testable), sans React.
 *
 * Complète `cameraFraming` (distance / centrage) avec trois contrôles issus
 * des 68 landmarks face-api : inclinaison de la tête (roulis), tête tournée
 * (yaw approximatif) et yeux fermés (EAR).
 *
 * ⚠️ Ces contrôles servent UNIQUEMENT à guider la prise de vue. Ils ne
 * produisent aucune mesure et ne remplacent ni la pose IPPE du backend sur
 * les mires du clip, ni la loupe de `PupilMarker`.
 */
import { classifyCameraFraming, framingGuideMessage } from './cameraFraming'
import { ROLL_WARN_DEG } from './photoChecks'

export const HEAD_ROLL_MAX_DEG = ROLL_WARN_DEG // même tolérance que le contrôle photo
export const YAW_RATIO_MAX = 0.12              // décalage du nez / écart inter-oculaire
export const EYE_CLOSED_MAX_EAR = 0.20         // œil fermé ≈ EAR < 0,18-0,20

// Indices des 68 landmarks face-api (dlib) :
// œil droit image 36..41, œil gauche image 42..47, bout du nez 30.
const EYE_RIGHT = [36, 37, 38, 39, 40, 41]
const EYE_LEFT = [42, 43, 44, 45, 46, 47]
const NOSE_TIP = 30
const MIN_LANDMARKS = 48

const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y)

const validPoint = (p) => p != null && Number.isFinite(p.x) && Number.isFinite(p.y)

function eyeCenter(landmarks, indices) {
  const pts = indices.map((i) => landmarks[i])
  if (!pts.every(validPoint)) return null
  return {
    x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
    y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
  }
}

/**
 * Eye Aspect Ratio d'un œil (6 points dans l'ordre face-api) :
 * (|p2-p6| + |p3-p5|) / (2 × |p1-p4|). ~0,25-0,35 œil ouvert, < 0,2 fermé.
 */
export function eyeAspectRatio(points) {
  if (!points || points.length < 6 || !points.every(validPoint)) return null
  const horizontal = distance(points[0], points[3])
  if (horizontal <= 0) return null
  return (distance(points[1], points[5]) + distance(points[2], points[4])) / (2 * horizontal)
}

/**
 * Mesures d'orientation et d'ouverture des yeux à partir des landmarks.
 * @returns {{rollDeg:number, yawRatio:number, eyeOpenness:number}|null}
 */
export function measureFaceGuidance(landmarks) {
  if (!Array.isArray(landmarks) || landmarks.length < MIN_LANDMARKS) return null

  const rightEye = eyeCenter(landmarks, EYE_RIGHT)
  const leftEye = eyeCenter(landmarks, EYE_LEFT)
  const nose = landmarks[NOSE_TIP]
  if (!rightEye || !leftEye || !validPoint(nose)) return null

  const dx = leftEye.x - rightEye.x
  const dy = leftEye.y - rightEye.y
  const eyeDistance = Math.hypot(dx, dy)
  if (eyeDistance <= 0) return null

  const rollDeg = Math.abs((Math.atan2(dy, dx) * 180) / Math.PI)
  const midX = (leftEye.x + rightEye.x) / 2
  const yawRatio = (nose.x - midX) / eyeDistance

  const rightEar = eyeAspectRatio(EYE_RIGHT.map((i) => landmarks[i]))
  const leftEar = eyeAspectRatio(EYE_LEFT.map((i) => landmarks[i]))
  const eyeOpenness = (rightEar != null && leftEar != null)
    ? (rightEar + leftEar) / 2
    : (rightEar ?? leftEar)

  return { rollDeg, yawRatio, eyeOpenness }
}

/** Verdicts qui doivent empêcher la capture (mêmes règles que l'ancien cadrage). */
export function isBlockingGuidance(verdict) {
  return verdict === 'too_far'
    || verdict === 'too_close'
    || verdict === 'too_offset'
    || verdict === 'eyes_closed'
    || verdict === 'head_turned'
    || verdict === 'head_rolled'
}

/**
 * Classe une image caméra : cadrage d'abord, puis orientation et clignement
 * si les landmarks sont disponibles. Retourne toujours un verdict exploitable.
 * @returns {{verdict:string, framing:string, message:string,
 *            rollDeg:number|null, yawRatio:number|null, eyeOpenness:number|null}}
 */
export function classifyLiveGuidance({ box, landmarks = null, videoWidth, videoHeight }) {
  const framing = classifyCameraFraming({ box, videoWidth, videoHeight })
  const metrics = landmarks ? measureFaceGuidance(landmarks) : null
  const rollDeg = metrics?.rollDeg ?? null
  const yawRatio = metrics?.yawRatio ?? null
  const eyeOpenness = metrics?.eyeOpenness ?? null

  let verdict = framing
  if (framing === 'ok' && metrics) {
    if (eyeOpenness != null && eyeOpenness < EYE_CLOSED_MAX_EAR) verdict = 'eyes_closed'
    else if (Math.abs(yawRatio) > YAW_RATIO_MAX) verdict = 'head_turned'
    else if (rollDeg > HEAD_ROLL_MAX_DEG) verdict = 'head_rolled'
  }

  return {
    verdict,
    framing,
    message: guidanceMessage(verdict, { rollDeg }),
    rollDeg,
    yawRatio,
    eyeOpenness,
  }
}

/** Message d'aide affiché pendant la prise de vue. */
export function guidanceMessage(verdict, metrics = null) {
  switch (verdict) {
    case 'eyes_closed': return '👁 Yeux fermés — ouvrez les yeux'
    case 'head_turned': return '↔ Tête tournée — regardez droit devant'
    case 'head_rolled': {
      const deg = metrics && Number.isFinite(metrics.rollDeg)
        ? ` (${metrics.rollDeg.toFixed(1)}°)`
        : ''
      return `↻ Tête inclinée${deg} — redressez la tête`
    }
    default: return framingGuideMessage(verdict)
  }
}
