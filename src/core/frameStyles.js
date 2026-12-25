/**
 * Catalogue de montures pour l'essayage virtuel — géométrie pure (sans React).
 *
 * Aucune image nécessaire : chaque forme est un tracé SVG vectoriel paramétré,
 * défini en MILLIMÈTRES dans un repère local :
 *   - origine (0, 0) = milieu entre les deux verres (centre de la monture) ;
 *   - x vers la droite, y vers le bas ;
 *   - le verre droit est dessiné centré en (0, 0), le gauche est son miroir.
 *
 * Ce n'est PAS une mesure : les dimensions servent à donner une échelle
 * crédible (« essayage indicatif »), pas à coter un appareil.
 */

export const SECTIONS = [
  { id: 'femme', label: 'Femme', faceWidthRefMm: 132, frameScale: 0.97 },
  { id: 'adulte', label: 'Adulte', faceWidthRefMm: 138, frameScale: 1.0 },
  { id: 'enfant', label: 'Enfant', faceWidthRefMm: 116, frameScale: 0.86 },
]

export const FRAME_COLORS = [
  { id: 'noir', label: 'Noir', rim: '#111827', highlight: '#4b5563' },
  { id: 'dore', label: 'Doré', rim: '#c9a227', highlight: '#f1d77a' },
  { id: 'ecaille', label: 'Écaille', rim: '#7a4a1e', highlight: '#b07a3f' },
  { id: 'argent', label: 'Argent', rim: '#9ca3af', highlight: '#e5e7eb' },
  { id: 'bleu-marine', label: 'Bleu marine', rim: '#1e3a5f', highlight: '#3e6390' },
  { id: 'rose-poudre', label: 'Rose poudré', rim: '#c98f98', highlight: '#f3cdd3' },
]

export const LENS_FILL = 'rgba(203, 224, 240, 0.14)'

// ── Helpers de tracé ──────────────────────────────────────────────────────────
const KAPPA = 0.5522847498
const round = (v) => Math.round(v * 100) / 100

function ellipsePath(w, h) {
  const rx = w / 2
  const ry = h / 2
  return [
    `M 0 ${round(-ry)}`,
    `C ${round(rx * KAPPA)} ${round(-ry)} ${round(rx)} ${round(-ry * KAPPA)} ${round(rx)} 0`,
    `C ${round(rx)} ${round(ry * KAPPA)} ${round(rx * KAPPA)} ${round(ry)} 0 ${round(ry)}`,
    `C ${round(-rx * KAPPA)} ${round(ry)} ${round(-rx)} ${round(ry * KAPPA)} ${round(-rx)} 0`,
    `C ${round(-rx)} ${round(-ry * KAPPA)} ${round(-rx * KAPPA)} ${round(-ry)} 0 ${round(-ry)} Z`,
  ].join(' ')
}

function roundedPolygonPath(points, radius) {
  const n = points.length
  const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
  const dir = (from, to) => {
    const d = len(from, to) || 1
    return [(to[0] - from[0]) / d, (to[1] - from[1]) / d]
  }
  const afterPrev = []
  const beforeNext = []
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n]
    const cur = points[i]
    const next = points[(i + 1) % n]
    const r = Math.min(radius, len(prev, cur) / 2, len(next, cur) / 2)
    const vp = dir(cur, prev)
    const vn = dir(cur, next)
    afterPrev.push([cur[0] + vp[0] * r, cur[1] + vp[1] * r])
    beforeNext.push([cur[0] + vn[0] * r, cur[1] + vn[1] * r])
  }
  const p = (pt) => `${round(pt[0])} ${round(pt[1])}`
  let d = `M ${p(afterPrev[0])}`
  for (let i = 0; i < n; i++) {
    d += ` Q ${p(points[i])} ${p(beforeNext[i])}`
    d += ` L ${p(afterPrev[(i + 1) % n])}`
  }
  return `${d} Z`
}

function roundedRectPath(w, h, r) {
  const hw = w / 2
  const hh = h / 2
  return roundedPolygonPath(
    [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]],
    r,
  )
}

// ── Tracés des verres (côté droit ; le gauche est le miroir) ──────────────────
function aviatorLensPath(w, h) {
  const hw = w / 2
  const hh = h / 2
  return [
    `M ${round(-hw * 0.94)} ${round(-hh * 0.62)}`,
    `C ${round(-hw * 0.55)} ${round(-hh * 1.02)} ${round(hw * 0.5)} ${round(-hh * 1.02)} ${round(hw * 0.9)} ${round(-hh * 0.68)}`,
    `C ${round(hw * 1.04)} ${round(-hh * 0.28)} ${round(hw * 0.94)} ${round(hh * 0.35)} ${round(hw * 0.58)} ${round(hh * 0.78)}`,
    `C ${round(hw * 0.28)} ${round(hh * 1.06)} ${round(-hw * 0.32)} ${round(hh * 1.06)} ${round(-hw * 0.62)} ${round(hh * 0.74)}`,
    `C ${round(-hw * 0.96)} ${round(hh * 0.38)} ${round(-hw * 1.02)} ${round(-hh * 0.25)} ${round(-hw * 0.94)} ${round(-hh * 0.62)} Z`,
  ].join(' ')
}

function butterflyLensPath(w, h) {
  const hw = w / 2
  const hh = h / 2
  return [
    `M ${round(-hw * 0.86)} ${round(-hh * 0.58)}`,
    `C ${round(-hw * 0.4)} ${round(-hh * 0.95)} ${round(hw * 0.3)} ${round(-hh * 0.98)} ${round(hw * 1.08)} ${round(-hh * 1.12)}`,
    `C ${round(hw * 1.06)} ${round(-hh * 0.45)} ${round(hw * 0.96)} ${round(hh * 0.3)} ${round(hw * 0.62)} ${round(hh * 0.76)}`,
    `C ${round(hw * 0.24)} ${round(hh * 1.04)} ${round(-hw * 0.34)} ${round(hh * 1.02)} ${round(-hw * 0.68)} ${round(hh * 0.68)}`,
    `C ${round(-hw * 0.96)} ${round(hh * 0.3)} ${round(-hw * 0.98)} ${round(-hh * 0.22)} ${round(-hw * 0.86)} ${round(-hh * 0.58)} Z`,
  ].join(' ')
}

// ── Catalogue ─────────────────────────────────────────────────────────────────
// lensWidth / lensHeight / bridge / rim en millimètres (section « adulte »,
// avant application du facteur d'échelle de la section).
export const FRAME_SHAPES = [
  {
    id: 'aviateur',
    label: 'Aviateur',
    sections: ['femme', 'adulte', 'enfant'],
    lensWidth: 56, lensHeight: 48, bridge: 15, rim: 2.2,
    doubleBridge: true,
    lensPath: aviatorLensPath,
  },
  {
    id: 'papillon',
    label: 'Papillon',
    sections: ['femme'],
    lensWidth: 52, lensHeight: 40, bridge: 16, rim: 2.4,
    lensPath: butterflyLensPath,
  },
  {
    id: 'ronde',
    label: 'Ronde',
    sections: ['femme', 'adulte', 'enfant'],
    lensWidth: 46, lensHeight: 46, bridge: 18, rim: 2.2,
    lensPath: (w, h) => ellipsePath(w, h),
  },
  {
    id: 'ovale',
    label: 'Ovale',
    sections: ['femme', 'adulte', 'enfant'],
    lensWidth: 50, lensHeight: 38, bridge: 17, rim: 2.1,
    lensPath: (w, h) => ellipsePath(w, h),
  },
  {
    id: 'carree',
    label: 'Carrée',
    sections: ['femme', 'adulte', 'enfant'],
    lensWidth: 50, lensHeight: 42, bridge: 17, rim: 2.6,
    lensPath: (w, h) => roundedRectPath(w, h, w * 0.2),
  },
  {
    id: 'rectangulaire',
    label: 'Rectangulaire',
    sections: ['femme', 'adulte', 'enfant'],
    lensWidth: 52, lensHeight: 34, bridge: 17, rim: 2.2,
    lensPath: (w, h) => roundedRectPath(w, h, h * 0.16),
  },
  {
    id: 'wayfarer',
    label: 'Wayfarer',
    sections: ['adulte'],
    lensWidth: 52, lensHeight: 42, bridge: 17, rim: 3.0,
    lensPath: (w, h) => roundedPolygonPath([
      [-w * 0.5, -h * 0.45],
      [w * 0.5, -h * 0.48],
      [w * 0.4, h * 0.48],
      [-w * 0.44, h * 0.44],
    ], w * 0.16),
  },
  {
    id: 'clubmaster',
    label: 'Clubmaster',
    sections: ['femme', 'adulte'],
    lensWidth: 50, lensHeight: 42, bridge: 16, rim: 1.4,
    browMm: 4.2,
    lensPath: (w, h) => roundedRectPath(w, h, w * 0.18),
  },
]

export function framesForSection(sectionId) {
  return FRAME_SHAPES.filter((shape) => shape.sections.includes(sectionId))
}

export function getFrameShape(shapeId) {
  return FRAME_SHAPES.find((shape) => shape.id === shapeId) || null
}

export function getFrameColor(colorId) {
  return FRAME_COLORS.find((color) => color.id === colorId) || FRAME_COLORS[0]
}

/**
 * Géométrie complète d'une monture pour une section et un coloris.
 * Retourne null si la forme n'existe pas ou n'appartient pas à la section.
 */
export function getFrameGeometry(shapeId, sectionId, colorId = 'noir') {
  const shape = getFrameShape(shapeId)
  const section = SECTIONS.find((s) => s.id === sectionId)
  if (!shape || !section || !shape.sections.includes(sectionId)) return null

  const s = section.frameScale
  const lensWidth = shape.lensWidth * s
  const lensHeight = shape.lensHeight * s
  const bridge = shape.bridge * s
  const rim = shape.rim * s
  const hw = lensWidth / 2
  const hh = lensHeight / 2
  const cx = (lensWidth + bridge) / 2 // centre d'un verre depuis le centre monture
  const endpiece = Math.max(1.4, rim * 0.9)
  const outer = cx + hw + endpiece
  const lensD = shape.lensPath(lensWidth, lensHeight)
  const right = `translate(${round(cx)} 0)`
  const left = `translate(${round(-cx)} 0) scale(-1 1)`

  const parts = [
    { kind: 'lens', d: lensD, transform: right },
    { kind: 'lens', d: lensD, transform: left },
  ]

  // Pont entre les verres.
  const bridgeY = -lensHeight * 0.14
  if (shape.doubleBridge) {
    parts.push({
      kind: 'bridge',
      d: `M ${round(-bridge / 2)} ${round(-lensHeight * 0.5)} Q 0 ${round(-lensHeight * 0.64)} ${round(bridge / 2)} ${round(-lensHeight * 0.5)}`,
      strokeWidth: rim * 0.9,
    })
    parts.push({
      kind: 'bridge',
      d: `M ${round(-bridge / 2)} ${round(bridgeY)} Q 0 ${round(bridgeY - bridge * 0.35)} ${round(bridge / 2)} ${round(bridgeY)}`,
      strokeWidth: rim * 0.85,
    })
  } else {
    parts.push({
      kind: 'bridge',
      d: `M ${round(-bridge / 2)} ${round(bridgeY)} Q 0 ${round(bridgeY - bridge * 0.3)} ${round(bridge / 2)} ${round(bridgeY)}`,
      strokeWidth: rim,
    })
  }

  // Branches (amorces de charnières visibles de face).
  for (const side of [-1, 1]) {
    parts.push({
      kind: 'endpiece',
      d: `M ${round(side * (cx + hw * 0.92))} ${round(-lensHeight * 0.12)} L ${round(side * (cx + hw + endpiece))} ${round(-lensHeight * 0.1)}`,
      strokeWidth: rim,
    })
  }

  // Cerclage des verres.
  parts.push({ kind: 'rim', d: lensD, transform: right, strokeWidth: rim })
  parts.push({ kind: 'rim', d: lensD, transform: left, strokeWidth: rim })

  // Barre supérieure (clubmaster).
  if (shape.browMm) {
    parts.push({
      kind: 'brow',
      d: `M ${round(-(cx + hw * 0.94))} ${round(-lensHeight * 0.44)} Q 0 ${round(-lensHeight * 0.7)} ${round(cx + hw * 0.94)} ${round(-lensHeight * 0.44)}`,
      strokeWidth: shape.browMm * s,
    })
  }

  const top = -lensHeight * 0.78
  const bottom = lensHeight * 0.7
  const widthMm = outer * 2 + 4
  const heightMm = bottom - top
  const viewBox = `${round(-widthMm / 2)} ${round(top)} ${round(widthMm)} ${round(heightMm)}`

  return {
    shapeId: shape.id,
    shapeLabel: shape.label,
    sectionId: section.id,
    colorId: getFrameColor(colorId).id,
    color: getFrameColor(colorId),
    lensWidthMm: lensWidth,
    lensHeightMm: lensHeight,
    bridgeMm: bridge,
    rimMm: rim,
    widthMm: outer * 2,
    eyeDropMm: lensHeight * 0.12,
    viewBox,
    widthBox: widthMm,
    heightBox: heightMm,
    parts,
  }
}

/**
 * Placement de la monture sur la photo, en pixels image.
 * Le milieu des yeux est posé sur la ligne des yeux de la monture (un peu
 * au-dessus du centre des verres), incliné du roulis mesuré, à l'échelle de
 * la largeur du visage.
 */
export function frameTransform(anchors, geometry, { scale = 1, offsetX = 0, offsetY = 0 } = {}) {
  if (!anchors?.eye_left || !anchors?.eye_right || !geometry) return null
  const section = SECTIONS.find((s) => s.id === geometry.sectionId)
  if (!section) return null
  const faceWidth = Number(anchors.face_width_px)
  if (!Number.isFinite(faceWidth) || faceWidth <= 0) return null

  const midX = (Number(anchors.eye_left.x) + Number(anchors.eye_right.x)) / 2
  const midY = (Number(anchors.eye_left.y) + Number(anchors.eye_right.y)) / 2
  const pxPerMm = faceWidth / section.faceWidthRefMm
  const s = pxPerMm * scale
  const rotation = Number.isFinite(Number(anchors.roll_deg)) ? Number(anchors.roll_deg) : 0

  // Le point local (0, -eyeDropMm) doit tomber sur le milieu des yeux.
  const rad = (rotation * Math.PI) / 180
  const eyeY = -geometry.eyeDropMm * s
  const dx = -Math.sin(rad) * eyeY
  const dy = Math.cos(rad) * eyeY

  return {
    x: midX - dx + offsetX,
    y: midY - dy + offsetY,
    rotation,
    scale: s,
    pxPerMm,
    transform: `translate(${round(midX - dx + offsetX)} ${round(midY - dy + offsetY)}) rotate(${round(rotation)}) scale(${round(s * 1000) / 1000})`,
  }
}

/** Attributs SVG d'une pièce (pour le rendu React ou l'export). */
export function partAttrs(part, geometry) {
  if (part.kind === 'lens') {
    return { fill: LENS_FILL, stroke: 'none' }
  }
  return {
    fill: 'none',
    stroke: geometry.color.rim,
    strokeWidth: part.strokeWidth,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  }
}

/** Rendu SVG d'une pièce en chaîne (export PNG, vignettes). */
export function partMarkup(part, geometry) {
  const color = geometry.color
  const attrs = part.kind === 'lens'
    ? `fill="${LENS_FILL}" stroke="none"`
    : `fill="none" stroke="${color.rim}" stroke-width="${round(part.strokeWidth)}" stroke-linecap="round" stroke-linejoin="round"`
  const transform = part.transform ? ` transform="${part.transform}"` : ''
  let out = `<path d="${part.d}" ${attrs}${transform}/>`
  if (part.kind === 'rim' || part.kind === 'brow') {
    // Reflet discret : trait clair fin superposé au cerclage.
    out += `<path d="${part.d}" fill="none" stroke="${color.highlight}" stroke-opacity="0.3" stroke-width="${round(part.strokeWidth * 0.3)}" stroke-linecap="round" stroke-linejoin="round"${transform}/>`
  }
  return out
}

/** La monture seule (repère local en mm), utilisable dans un <svg viewBox=geometry.viewBox>. */
export function frameMarkup(geometry) {
  return geometry.parts.map((part) => partMarkup(part, geometry)).join('')
}
