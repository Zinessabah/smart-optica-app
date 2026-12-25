/**
 * Smart Optica — API Service
 * Utilise le proxy Vite pour contacter le backend Python.
 */

import { fetchWithTimeout, LONG_TIMEOUT_MS, SHORT_TIMEOUT_MS } from '../core/http'
import { getToken } from './auth'

// Les routes d'analyse exigent un JWT côté backend. Sans en-tête, la requête
// part en 401 : on joint le token de session à chaque appel authentifié.
function authHeaders() {
  try {
    const token = getToken()
    return token ? { Authorization: `Bearer ${token}` } : {}
  } catch {
    return {} // environnement sans localStorage (tests unitaires node)
  }
}

/**
 * Construit une erreur lisible à partir d'une réponse HTTP en échec.
 * Le backend renvoie le plus souvent `{detail: "..."}` : le message doit
 * remonter jusqu'à l'écran au lieu d'un « API error: 422 » opaque.
 */
async function apiError(res, label) {
  let message = `${label} : ${res.status}`
  try {
    const body = await res.json()
    if (body?.detail) message = body.detail
  } catch { /* réponse non JSON */ }
  const err = new Error(message)
  err.status = res.status
  return err
}

export async function analyzeCalibration(imageBlob) {
  const formData = new FormData()
  formData.append('file', imageBlob, 'photo.jpg')

  const res = await fetchWithTimeout('/api/analyze-calibration', {
    method: 'POST',
    headers: authHeaders(),
    body: formData,
  }, LONG_TIMEOUT_MS)

  if (!res.ok) {
    // ⚠️ Le code HTTP est porté sur l'ERREUR, pas seulement noyé dans le message :
    // l'appelant doit pouvoir distinguer « le serveur a échoué » (500) de
    // « la détection n'a rien trouvé » — deux situations opposées pour
    // l'opticien, qui doit recadrer dans un cas et patienter dans l'autre.
    throw await apiError(res, 'Analyse de la calibration')
  }

  return res.json()
}

export async function analyzeImage(imageBlob) {
  const formData = new FormData()
  formData.append('file', imageBlob, 'photo.jpg')

  const res = await fetchWithTimeout('/api/analyze', {
    method: 'POST',
    headers: authHeaders(),
    body: formData,
  }, LONG_TIMEOUT_MS)

  if (!res.ok) throw await apiError(res, 'Analyse de la photo')

  return res.json()
}

/**
 * Analyse MORPHOLOGIQUE seule — parcours « Réalité augmentée ».
 * Endpoint distinct de /api/analyze : pas de seuil métrologique de 2000 px,
 * puisqu'aucune mesure clinique n'est produite. Une capture webcam suffit.
 */
export async function analyzeFaceShape(imageBlob) {
  const formData = new FormData()
  formData.append('file', imageBlob, 'face.jpg')

  const res = await fetchWithTimeout('/api/analyze-face', {
    method: 'POST',
    headers: authHeaders(),
    body: formData,
  }, LONG_TIMEOUT_MS)

  if (!res.ok) throw await apiError(res, 'Analyse du visage')

  return res.json()
}

/**
 * Enregistre la forme confirmée/corrigée par l'opticien.
 * Payload volontairement minimal : ratios, pose, forme détectée et corrigée.
 * Aucune photo ni identité patient.
 */
export async function sendMorphologyFeedback(payload) {
  const res = await fetchWithTimeout('/api/morphology-feedback', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(payload),
  }, SHORT_TIMEOUT_MS)

  if (!res.ok) throw await apiError(res, 'Enregistrement de la forme')

  return res.json()
}

/**
 * Analyse la photo de PROFIL — détecte les 2 mires latérales du clip,
 * l'angle de la branche et la cornée, puis retourne les segments prêts
 * pour le placement auto dans ProfileMeasure.
 *
 * ⚠️ Aucune échelle n'est transmise : la détection est INDÉPENDANTE de la photo faciale (les
 * deux clichés sont pris à des distances différentes). Le backend mesure l'échelle sur les mires
 * latérales elles-mêmes (25,00 mm). L'endpoint accepte encore `scale_mm_per_px` comme simple
 * ordre d'essai, mais l'app n'a rien à lui donner.
 * @param {Blob} imageBlob
 */
export async function analyzeProfile(imageBlob) {
  const formData = new FormData()
  formData.append('file', imageBlob, 'profile.jpg')

  const res = await fetchWithTimeout('/api/analyze-profile', {
    method: 'POST',
    headers: authHeaders(),
    body: formData,
  }, LONG_TIMEOUT_MS)

  if (!res.ok) {
    throw await apiError(res, 'Analyse du profil')
  }

  return res.json()
}

export async function checkHealth() {
  try {
    const res = await fetchWithTimeout('/health')
    return res.ok
  } catch {
    return false
  }
}
