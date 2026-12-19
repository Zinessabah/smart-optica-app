/**
 * Contrôle automatique des mires faciales — étalons du clip.
 *
 * Le calibrage repose sur des écarts CONNUS entre mires : 50 mm entre mires
 * voisines de la rangée, 100 mm entre les extrêmes, 50 mm entre les deux mires
 * hautes. On peut donc VÉRIFIER une détection sans poser aucun repère : il
 * suffit de mesurer ces segments et de comparer aux cotes du clip.
 *
 * Les cinq mires faciales sont COPLANAIRES (plan y = -0,75 du clip). Une
 * simple échelle px→mm, valable au centre, gonfle artificiellement les mires
 * hautes dès que le clip est incliné : mesuré +3,62 % sur une photo réelle,
 * alors que le clip est exact à 0,05 mm près. On estime donc l'homographie
 * plan du clip → image (DLT normalisée) puis on rétro-projette les mires
 * détectées DANS le repère du clip. Les longueurs sont lues dans ce repère et
 * deviennent insensibles à l'inclinaison.
 *
 * Limite assumée : une homographie absorbe un déplacement le long d'une
 * rangée comme un changement de pose (les trois mires basses sont alignées,
 * les deux hautes aussi). Le contrôle valide donc la cohérence projective —
 * mire hors de sa rangée, mauvais appariement, échelle incohérente — mais ne
 * peut pas distinguer un écartement réel le long d'une rangée d'une rotation
 * du plan. Sur 3 ou 4 mires, le plan n'est pas déterminé : on retombe sur
 * l'échelle scalaire.
 *
 * Cotes : `backend/clip_geometry.py` (clip v23.5, mesuré sur le STL imprimé).
 */

export const FACIAL_SPANS_NOMINAL_MM = Object.freeze({
  adjacent: 50,   // mires voisines de la rangée
  extreme: 100,   // mires extrêmes de la rangée
  upper: 50,      // les deux mires hautes (x = ±25 mm)
})

/** Cotes du plan facial dans le repère du clip (mm). */
export const FACIAL_PLANE_MM = Object.freeze({
  barZ: 3.0,      // rangée basse, z = 3,00 mm
  upperZ: 34.92,  // mires hautes, z = 34,92 mm
})

/**
 * Tolérances d'affichage, en pourcentage de la cote nominale.
 * Mesuré sur photo réelle après correction perspective (pose RMS 0,55 px) :
 * tous les étalons tombent sous 0,07 %. 1 % laisse donc passer le bruit de
 * détection sans masquer un défaut ; au-delà de 2,5 %, l'écart est un vrai
 * signal (mauvais appariement, mire hors rangée), pas du bruit.
 */
export const SPAN_TOLERANCE_PCT = Object.freeze({ ok: 1.0, warn: 2.5 })

export function spanTone(deviationPct) {
  const abs = Math.abs(deviationPct)
  if (abs <= SPAN_TOLERANCE_PCT.ok) return 'ok'
  if (abs <= SPAN_TOLERANCE_PCT.warn) return 'warn'
  return 'bad'
}

const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y)
const valide = (m) => m != null && Number.isFinite(m.x) && Number.isFinite(m.y)

// ── Homographie plan du clip → image ────────────────────────────────────────

/**
 * Coordonnées des cinq mires faciales dans le plan du clip (x, z), dans
 * l'ordre du backend : gauche, centre, droite, haute (+x), haute_gauche (−x).
 */
function miresDansLePlan(cotes) {
  const demiExtreme = cotes.extreme / 2
  const demiHaute = cotes.upper / 2
  return [
    { x: -demiExtreme, z: FACIAL_PLANE_MM.barZ },
    { x: 0, z: FACIAL_PLANE_MM.barZ },
    { x: demiExtreme, z: FACIAL_PLANE_MM.barZ },
    { x: demiHaute, z: FACIAL_PLANE_MM.upperZ },
    { x: -demiHaute, z: FACIAL_PLANE_MM.upperZ },
  ]
}

/** Normalisation de Hartley : centre au barycentre, distance moyenne √2. */
function normaliser(points) {
  const n = points.length
  let cx = 0
  let cy = 0
  for (const p of points) { cx += p.x; cy += p.y }
  cx /= n
  cy /= n
  let d = 0
  for (const p of points) d += Math.hypot(p.x - cx, p.y - cy)
  d /= n
  const s = d > 1e-12 ? Math.SQRT2 / d : 1
  return {
    T: [s, 0, -s * cx, 0, s, -s * cy, 0, 0, 1],
    points: points.map((p) => ({ x: s * (p.x - cx), y: s * (p.y - cy) })),
  }
}

/** Résout un système linéaire par élimination de Gauss avec pivot partiel. */
function resoudre(matrice, secondMembre) {
  const n = secondMembre.length
  const a = matrice.map((ligne, i) => [...ligne, secondMembre[i]])

  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let ligne = col + 1; ligne < n; ligne++) {
      if (Math.abs(a[ligne][col]) > Math.abs(a[pivot][col])) pivot = ligne
    }
    if (Math.abs(a[pivot][col]) < 1e-10) return null
    if (pivot !== col) {
      const tmp = a[pivot]
      a[pivot] = a[col]
      a[col] = tmp
    }
    const p = a[col][col]
    for (let ligne = col + 1; ligne < n; ligne++) {
      const f = a[ligne][col] / p
      if (f === 0) continue
      for (let c = col; c <= n; c++) a[ligne][c] -= f * a[col][c]
    }
  }

  const x = new Array(n).fill(0)
  for (let ligne = n - 1; ligne >= 0; ligne--) {
    let somme = a[ligne][n]
    for (let c = ligne + 1; c < n; c++) somme -= a[ligne][c] * x[c]
    x[ligne] = somme / a[ligne][ligne]
  }
  return x
}

/** Produit matriciel 3×3 (lignes). */
function multiplier3(a, b) {
  const out = new Array(9)
  for (let l = 0; l < 3; l++) {
    for (let c = 0; c < 3; c++) {
      out[l * 3 + c] = a[l * 3] * b[c] + a[l * 3 + 1] * b[3 + c] + a[l * 3 + 2] * b[6 + c]
    }
  }
  return out
}

/** Inverse d'une matrice 3×3 (lignes), ou null si elle est singulière. */
function inverser3(m) {
  const [a, b, c, d, e, f, g, h, i] = m
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null
  const inv = [
    e * i - f * h, c * h - b * i, b * f - c * e,
    f * g - d * i, a * i - c * g, c * d - a * f,
    d * h - e * g, b * g - a * h, a * e - b * d,
  ]
  return inv.map((v) => v / det)
}

/**
 * Estime l'homographie H (plan mm → image px) par DLT normalisée, h33 = 1.
 * @returns {number[]|null} H en lignes (9 coefficients), ou null si le
 *   système est dégénéré.
 */
function estimerHomographie(plan, image) {
  const np = normaliser(plan)
  const ni = normaliser(image)
  const A = []
  const b = []

  for (let k = 0; k < plan.length; k++) {
    const { x: X, y: Z } = np.points[k]
    const { x: u, y: v } = ni.points[k]
    A.push([X, Z, 1, 0, 0, 0, -u * X, -u * Z])
    b.push(u)
    A.push([0, 0, 0, X, Z, 1, -v * X, -v * Z])
    b.push(v)
  }

  // Équations normales AᵀA h = Aᵀb (8 inconnues, h33 = 1).
  const n = 8
  const ata = Array.from({ length: n }, () => new Array(n).fill(0))
  const atb = new Array(n).fill(0)
  for (let l = 0; l < A.length; l++) {
    for (let i = 0; i < n; i++) {
      atb[i] += A[l][i] * b[l]
      for (let j = 0; j < n; j++) ata[i][j] += A[l][i] * A[l][j]
    }
  }

  const h = resoudre(ata, atb)
  if (!h) return null

  const hn = [
    h[0], h[1], h[2],
    h[3], h[4], h[5],
    h[6], h[7], 1,
  ]

  // Dé-normalisation : H = T_image⁻¹ · Hn · T_plan.
  const [si, , cxi, , siY, cyi] = ni.T
  const tInv = [1 / si, 0, -cxi / si, 0, 1 / siY, -cyi / siY, 0, 0, 1]
  const r = multiplier3(tInv, multiplier3(hn, np.T))
  if (!Number.isFinite(r[8]) || Math.abs(r[8]) < 1e-12) return null
  return r.map((v) => v / r[8])
}

/**
 * Rétro-projette des points image dans le plan du clip, via H⁻¹.
 * @returns {Array<{x:number,y:number}>|null}
 */
function retroprojeter(h, image) {
  const inv = inverser3(h)
  if (!inv) return null
  const plan = []
  for (const p of image) {
    const w = inv[6] * p.x + inv[7] * p.y + inv[8]
    if (!Number.isFinite(w) || Math.abs(w) < 1e-12) return null
    const x = (inv[0] * p.x + inv[1] * p.y + inv[2]) / w
    const y = (inv[3] * p.x + inv[4] * p.y + inv[5]) / w
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null
    plan.push({ x, y })
  }
  return plan
}

/** Mesure dans le plan du clip, ou null si l'homographie n'est pas utilisable. */
function mesurerDansLePlan(markers, cotes) {
  const h = estimateClipPlaneHomography(markers, cotes)
  if (!h) return null
  return retroprojeter(h, markers.slice(0, 5))
}

/**
 * Homographie H (plan du clip en mm → image en px) estimée sur les cinq mires
 * faciales. Retourne null si les 5 mires ne sont pas disponibles/valides ou
 * si le système est dégénéré (repli sur l'échelle scalaire).
 * @param {Array<{x:number,y:number}>} markers Ordre backend :
 *   gauche, centre, droite, haute (+25), haute_gauche (−25).
 * @param {{adjacent?:number,extreme?:number,upper?:number}} [nominal]
 * @returns {number[]|null} 9 coefficients, en lignes (h33 = 1).
 */
export function estimateClipPlaneHomography(markers, nominal = null) {
  if (!Array.isArray(markers) || markers.length < 5) return null
  if (!markers.slice(0, 5).every(valide)) return null
  const cotes = { ...FACIAL_SPANS_NOMINAL_MM, ...(nominal || {}) }
  // Le plan est décrit en (x, z) ; la DLT travaille sur deux coordonnées
  // quelconques, on les nomme donc (x, y).
  const pointsPlan = miresDansLePlan(cotes).map((p) => ({ x: p.x, y: p.z }))
  return estimerHomographie(pointsPlan, markers.slice(0, 5))
}

/**
 * Rétro-projette un point image (px) dans le plan du clip (mm).
 * Le champ `y` retourné est la HAUTEUR (z du clip).
 * @param {number[]|null} homography H plan → image (voir ci-dessus)
 * @returns {{x:number, y:number}|null}
 */
export function imageToClipPlane(homography, point) {
  if (!Array.isArray(homography) || homography.length < 9) return null
  if (!valide(point)) return null
  const out = retroprojeter(homography, [point])
  if (!out || !out[0]) return null
  return { x: out[0].x, y: out[0].y }
}

/**
 * Mesure les étalons faciaux sur les mires détectées.
 *
 * @param {Array<{x:number,y:number}>} markers Mires dans l'ordre du backend :
 *   gauche, centre, droite, puis (si présentes) les deux mires hautes.
 * @param {number} scaleMmPerPx Échelle active. Sert de repli quand le plan
 *   n'est pas déterminé (3–4 mires) ; à 5 mires, la mesure est faite dans le
 *   plan du clip et l'échelle n'intervient pas.
 * @param {{adjacent?:number,extreme?:number,upper?:number}} [nominal]
 * @returns {null|{
 *   spans: Array<{key:string,label:string,title:string,nominalMm:number,
 *                 px:number,mm:number,deviationPct:number,tone:string}>,
 *   maxAbsDeviationPct:number, tone:string, method:'homography'|'scalar'
 * }} `null` si les trois mires de la rangée ou l'échelle manquent.
 */
export function checkFacialSpans(markers, scaleMmPerPx, nominal = null) {
  if (!Array.isArray(markers) || markers.length < 3) return null
  if (!Number.isFinite(scaleMmPerPx) || scaleMmPerPx <= 0) return null
  if (!markers.slice(0, 3).every(valide)) return null

  const cotes = { ...FACIAL_SPANS_NOMINAL_MM, ...(nominal || {}) }

  const definitions = [
    { key: 'gauche_centre', label: 'G–C', title: 'Gauche – Centre',
      nominalMm: cotes.adjacent, a: 0, b: 1 },
    { key: 'centre_droite', label: 'C–D', title: 'Centre – Droite',
      nominalMm: cotes.adjacent, a: 1, b: 2 },
    { key: 'gauche_droite', label: 'G–D', title: 'Gauche – Droite',
      nominalMm: cotes.extreme, a: 0, b: 2 },
  ]
  // Les deux mires hautes n'existent qu'à partir du clip v22.1 (miroir de la
  // mire surélevée). Sur un clip à 3 ou 4 mires, il n'y a pas de paire à
  // contrôler — et on n'invente pas un étalon.
  if (markers.length >= 5 && valide(markers[3]) && valide(markers[4])) {
    definitions.push({
      key: 'hautes', label: 'H–H', title: 'Mires hautes',
      nominalMm: cotes.upper, a: 3, b: 4,
    })
  }

  // À 5 mires, le plan du clip est déterminé : on mesure dans le repère du
  // clip. Sinon (3–4 mires), on garde l'échelle scalaire.
  const dansLePlan = mesurerDansLePlan(markers, cotes)
  const methode = dansLePlan ? 'homography' : 'scalar'

  const spans = definitions.map((d) => {
    const px = distance(markers[d.a], markers[d.b])
    const mm = dansLePlan
      ? distance(dansLePlan[d.a], dansLePlan[d.b])
      : px * scaleMmPerPx
    const deviationPct = ((mm - d.nominalMm) / d.nominalMm) * 100
    return {
      key: d.key,
      label: d.label,
      title: d.title,
      nominalMm: d.nominalMm,
      px,
      mm,
      deviationPct,
      tone: spanTone(deviationPct),
    }
  })

  const maxAbsDeviationPct = spans.reduce(
    (max, s) => Math.max(max, Math.abs(s.deviationPct)), 0)
  const tone = spans.some((s) => s.tone === 'bad')
    ? 'bad'
    : spans.some((s) => s.tone === 'warn') ? 'warn' : 'ok'

  return { spans, maxAbsDeviationPct, tone, method: methode }
}
