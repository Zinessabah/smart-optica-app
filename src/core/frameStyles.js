/**
 * Catalogue de montures pour l'essayage virtuel — géométrie et rendu SVG purs
 * (sans React, sans image bitmap).
 *
 * Repère local en MILLIMÈTRES :
 *   - origine (0, 0) = milieu entre les deux verres (centre de la monture) ;
 *   - x vers la droite, y vers le bas ;
 *   - le verre droit est dessiné centré en (0, 0), le gauche est son miroir.
 *
 * Rendu réaliste par empilement de couches (aucune image externe) :
 *   - ombre portée décalée sous la monture ;
 *   - verres : dégradé bleuté + reflets lumineux inclinés ;
 *   - cerclage : contour sombre + matière (dégradé métal / motif écaille) +
 *     reflet clair, pour un effet de relief ;
 *   - pont plein « clé de voûte » (acétate) ou pont métal + plaquettes de nez ;
 *   - charnières, rivets et amorces de branches.
 *
 * Ce n'est PAS une mesure : les dimensions servent à donner une échelle
 * crédible (« essayage indicatif »), pas à coter un appareil.
 */

export const SECTIONS = [
  { id: 'femme', label: 'Femme', faceWidthRefMm: 132, frameScale: 0.97 },
  { id: 'adulte', label: 'Homme', faceWidthRefMm: 138, frameScale: 1.0 },
  { id: 'enfant', label: 'Enfant', faceWidthRefMm: 116, frameScale: 0.86 },
]

export const FRAME_COLORS = [
  {
    id: 'noir', label: 'Noir', rim: '#1f2430', dark: '#0b0d12', light: '#7b8798',
    stops: [['0%', '#3a4152'], ['45%', '#14171f'], ['100%', '#2b3140']],
  },
  {
    id: 'dore', label: 'Doré', rim: '#c9a227', dark: '#6d5210', light: '#fff3c4',
    stops: [['0%', '#8a6a16'], ['25%', '#f7e08e'], ['45%', '#b8901f'], ['65%', '#fff3c4'], ['100%', '#9c7a18']],
  },
  {
    id: 'ecaille', label: 'Écaille', rim: '#8a5522', dark: '#3a210d', light: '#c98b45',
    pattern: 'ecaille',
  },
  {
    id: 'argent', label: 'Argent', rim: '#8b95a3', dark: '#4b5563', light: '#ffffff',
    stops: [['0%', '#5f6977'], ['25%', '#e8ecf1'], ['45%', '#98a2b0'], ['65%', '#ffffff'], ['100%', '#737d8b']],
  },
  {
    id: 'bleu-marine', label: 'Bleu marine', rim: '#1e3a5f', dark: '#0c1a2c', light: '#7ba0cb',
    stops: [['0%', '#31588a'], ['50%', '#16304f'], ['100%', '#274a75']],
  },
  {
    id: 'rose-poudre', label: 'Rose poudré', rim: '#c98f98', dark: '#8a5a63', light: '#fbe6e9',
    stops: [['0%', '#dcaab2'], ['50%', '#bd828c'], ['100%', '#e6c0c5']],
  },
]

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
    `M ${round(-hw * 0.90)} ${round(-hh * 0.55)}`,
    `C ${round(-hw * 0.55)} ${round(-hh * 0.98)} ${round(hw * 0.45)} ${round(-hh * 0.98)} ${round(hw * 0.90)} ${round(-hh * 0.72)}`,
    `C ${round(hw * 1.05)} ${round(-hh * 0.30)} ${round(hw * 0.98)} ${round(hh * 0.28)} ${round(hw * 0.62)} ${round(hh * 0.74)}`,
    `C ${round(hw * 0.30)} ${round(hh * 1.10)} ${round(-hw * 0.36)} ${round(hh * 1.04)} ${round(-hw * 0.70)} ${round(hh * 0.66)}`,
    `C ${round(-hw * 0.98)} ${round(hh * 0.25)} ${round(-hw * 1.00)} ${round(-hh * 0.25)} ${round(-hw * 0.90)} ${round(-hh * 0.55)} Z`,
  ].join(' ')
}

function butterflyLensPath(w, h) {
  const hw = w / 2
  const hh = h / 2
  return [
    `M ${round(-hw * 0.84)} ${round(-hh * 0.56)}`,
    `C ${round(-hw * 0.40)} ${round(-hh * 0.92)} ${round(hw * 0.25)} ${round(-hh * 0.92)} ${round(hw * 1.12)} ${round(-hh * 1.15)}`,
    `C ${round(hw * 1.10)} ${round(-hh * 0.55)} ${round(hw * 1.02)} ${round(hh * 0.20)} ${round(hw * 0.66)} ${round(hh * 0.74)}`,
    `C ${round(hw * 0.28)} ${round(hh * 1.06)} ${round(-hw * 0.30)} ${round(hh * 1.04)} ${round(-hw * 0.66)} ${round(hh * 0.70)}`,
    `C ${round(-hw * 0.96)} ${round(hh * 0.32)} ${round(-hw * 1.00)} ${round(-hh * 0.20)} ${round(-hw * 0.84)} ${round(-hh * 0.56)} Z`,
  ].join(' ')
}

function wayfarerLensPath(w, h) {
  const hw = w / 2
  const hh = h / 2
  return roundedPolygonPath([
    [-hw * 0.94, -hh * 0.92],
    [hw * 0.98, -hh * 0.98],
    [hw * 0.86, -hh * 0.15],
    [hw * 0.70, hh * 0.92],
    [-hw * 0.82, hh * 0.84],
    [-hw * 0.90, -hh * 0.10],
  ], w * 0.18)
}

// ── Catalogue ─────────────────────────────────────────────────────────────────
// lensWidth / lensHeight / bridge / rim en millimètres (section « adulte »,
// avant application du facteur d'échelle de la section).
export const FRAME_SHAPES = [
  {
    id: 'aviateur', label: 'Aviateur',
    sections: ['femme', 'adulte', 'enfant'],
    material: 'metal', bridgeStyle: 'double', nosePads: true,
    lensWidth: 58, lensHeight: 50, bridge: 16, rim: 1.9,
    lensPath: aviatorLensPath,
  },
  {
    id: 'papillon', label: 'Papillon',
    sections: ['femme'],
    material: 'acetate', bridgeStyle: 'saddle',
    lensWidth: 54, lensHeight: 40, bridge: 16, rim: 3.2,
    lensPath: butterflyLensPath,
  },
  {
    id: 'ronde', label: 'Ronde',
    sections: ['femme', 'adulte', 'enfant'],
    material: 'metal', bridgeStyle: 'wire', nosePads: true,
    lensWidth: 50, lensHeight: 48, bridge: 20, rim: 1.8,
    lensPath: (w, h) => ellipsePath(w, h),
  },
  {
    id: 'ovale', label: 'Ovale',
    sections: ['femme', 'adulte', 'enfant'],
    material: 'metal', bridgeStyle: 'wire', nosePads: true,
    lensWidth: 52, lensHeight: 38, bridge: 18, rim: 1.9,
    lensPath: (w, h) => ellipsePath(w, h),
  },
  {
    id: 'carree', label: 'Carrée',
    sections: ['femme', 'adulte', 'enfant'],
    material: 'acetate', bridgeStyle: 'saddle',
    lensWidth: 53, lensHeight: 42, bridge: 18, rim: 3.4,
    lensPath: (w, h) => roundedRectPath(w, h, w * 0.2),
  },
  {
    id: 'rectangulaire', label: 'Rectangulaire',
    sections: ['femme', 'adulte', 'enfant'],
    material: 'acetate', bridgeStyle: 'saddle',
    lensWidth: 55, lensHeight: 34, bridge: 17, rim: 3.0,
    lensPath: (w, h) => roundedRectPath(w, h, h * 0.16),
  },
  {
    id: 'wayfarer', label: 'Wayfarer',
    sections: ['adulte'],
    material: 'acetate', bridgeStyle: 'saddle',
    lensWidth: 54, lensHeight: 42, bridge: 17, rim: 3.8,
    lensPath: wayfarerLensPath,
  },
  {
    id: 'clubmaster', label: 'Clubmaster',
    sections: ['femme', 'adulte'],
    material: 'browline', bridgeStyle: 'wire', nosePads: true,
    lensWidth: 51, lensHeight: 42, bridge: 19, rim: 1.2,
    browMm: 4.4,
    lensPath: (w, h) => roundedRectPath(w, h, w * 0.2),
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

function ellipsePart(fill, cx, cy, rx, ry, rotation, extra = {}) {
  return {
    d: ellipsePath(rx * 2, ry * 2),
    transform: `translate(${round(cx)} ${round(cy)}) rotate(${round(rotation)})`,
    fill,
    stroke: 'none',
    ...extra,
  }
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
  const acetate = shape.material === 'acetate'
  const endpiece = (acetate ? Math.max(3.2, shape.rim * 1.15) : Math.max(2.2, shape.rim * 1.3)) * s
  const outer = cx + hw + endpiece
  const lensD = shape.lensPath(lensWidth, lensHeight)
  const right = `translate(${round(cx)} 0)`
  const left = `translate(${round(-cx)} 0) scale(-1 1)`
  const shadowShift = `translate(${round(0.55 * s)} ${round(1.15 * s)}) `
  const hlShift = `translate(${round(-0.28 * s)} ${round(-0.32 * s)}) `

  const shadows = []
  const parts = []
  const addShadowStroke = (d, transform = '', strokeWidth = rim) => {
    shadows.push({
      d, transform: `${shadowShift}${transform}`,
      fill: 'none', stroke: 'shadow', strokeWidth: strokeWidth + 0.35, opacity: 0.18,
    })
  }
  const addRimLayers = (d, transform = '', width = rim, { outline = true, highlight = true } = {}) => {
    if (outline) {
      parts.push({
        d, transform, fill: 'none', stroke: 'dark',
        strokeWidth: width + (acetate ? 0.95 : 0.55),
      })
    }
    parts.push({ d, transform, fill: 'none', stroke: 'rim', strokeWidth: width })
    if (highlight) {
      parts.push({
        d, transform: `${hlShift}${transform}`, fill: 'none', stroke: 'light',
        strokeWidth: width * 0.34, opacity: 0.55,
      })
    }
  }

  // ── Verres + reflets ────────────────────────────────────────────────────────
  parts.push({ d: lensD, transform: right, fill: 'glass', stroke: 'none' })
  parts.push({ d: lensD, transform: left, fill: 'glass', stroke: 'none' })
  for (const side of [-1, 1]) {
    parts.push(ellipsePart('glare', side * (cx - hw * 0.22), -hh * 0.36,
      hw * 0.31, hh * 0.12, -26 * side, { opacity: 0.22 }))
    parts.push(ellipsePart('glare', side * (cx + hw * 0.20), hh * 0.34,
      hw * 0.13, hh * 0.06, -26 * side, { opacity: 0.12 }))
  }

  // ── Branches (reflet + profondeur) ──────────────────────────────────────────
  // Dessinées en retrait (behind: true) : l'overlay les masque derrière le
  // contour du visage, elles semblent donc passer derrière la tempe.
  const armLen = 10 * s
  for (const side of [-1, 1]) {
    const x0 = outer - 0.4 * s
    const y0 = -lensHeight * 0.12
    const x1 = outer + armLen
    const y1 = y0 + lensHeight * 0.07
    const h0 = Math.max(rim * 1.45, 2.4 * s)
    const h1 = h0 * 0.6
    const d = [
      `M ${round(side * x0)} ${round(y0 - h0 / 2)}`,
      `C ${round(side * (x0 + armLen * 0.4))} ${round(y0 - h0 / 2 - 0.2 * s)} ${round(side * (x1 - armLen * 0.25))} ${round(y1 - h1 / 2)} ${round(side * x1)} ${round(y1 - h1 / 2)}`,
      `Q ${round(side * (x1 + 1.4 * s))} ${round(y1)} ${round(side * x1)} ${round(y1 + h1 / 2)}`,
      `C ${round(side * (x1 - armLen * 0.25))} ${round(y1 + h1 / 2)} ${round(side * (x0 + armLen * 0.4))} ${round(y0 + h0 / 2 + 0.2 * s)} ${round(side * x0)} ${round(y0 + h0 / 2)} Z`,
    ].join(' ')
    parts.push({ d, fill: 'arm', stroke: 'none', behind: true })
    // Reflet le long du dessus de la branche (lumière venant du haut).
    const hl = `M ${round(side * (x0 + 1.1 * s))} ${round(y0 - h0 * 0.27)} Q ${round(side * (x0 + armLen * 0.55))} ${round(y0 - h0 * 0.30)} ${round(side * (x1 - 1.2 * s))} ${round(y1 - h1 * 0.28)}`
    parts.push({
      d: hl, fill: 'none', stroke: 'light',
      strokeWidth: Math.max(0.45 * s, rim * 0.3), opacity: 0.5, behind: true,
    })
    // Ombre sur le dessous de la branche.
    const sh = `M ${round(side * (x0 + 1.1 * s))} ${round(y0 + h0 * 0.34)} Q ${round(side * (x0 + armLen * 0.55))} ${round(y0 + h0 * 0.36)} ${round(side * (x1 - 1.2 * s))} ${round(y1 + h1 * 0.30)}`
    parts.push({
      d: sh, fill: 'none', stroke: 'dark',
      strokeWidth: Math.max(0.4 * s, rim * 0.28), opacity: 0.45, behind: true,
    })
  }

  // ── Pont ────────────────────────────────────────────────────────────────────
  if (shape.bridgeStyle === 'saddle') {
    // Pont plein en acétate, avec échancrure « clé de voûte ».
    const e = bridge / 2 + hw * 0.13
    const d = [
      `M ${round(-e)} ${round(-lensHeight * 0.36)}`,
      `Q 0 ${round(-lensHeight * 0.58)} ${round(e)} ${round(-lensHeight * 0.36)}`,
      `L ${round(e)} ${round(-lensHeight * 0.10)}`,
      `Q ${round(e * 0.5)} ${round(-lensHeight * 0.02)} 0 ${round(-lensHeight * 0.16)}`,
      `Q ${round(-e * 0.5)} ${round(-lensHeight * 0.02)} ${round(-e)} ${round(-lensHeight * 0.10)} Z`,
    ].join(' ')
    shadows.push({
      d, transform: shadowShift, fill: 'shadow', stroke: 'none', opacity: 0.16,
    })
    parts.push({ d, fill: 'rim', stroke: 'dark', strokeWidth: 0.6 * s, strokeLinejoin: 'round' })
  } else if (shape.bridgeStyle === 'double') {
    // Aviateur : barre supérieure + pont inférieur.
    const top = `M ${round(-bridge / 2)} ${round(-lensHeight * 0.46)} Q 0 ${round(-lensHeight * 0.54)} ${round(bridge / 2)} ${round(-lensHeight * 0.46)}`
    const low = `M ${round(-bridge / 2)} ${round(-lensHeight * 0.06)} Q 0 ${round(-lensHeight * 0.20)} ${round(bridge / 2)} ${round(-lensHeight * 0.06)}`
    addShadowStroke(top, '', rim * 1.6)
    addShadowStroke(low, '', rim * 1.3)
    addRimLayers(top, '', rim * 1.6, { highlight: false })
    addRimLayers(low, '', rim * 1.3, { highlight: false })
  } else {
    // Pont fil (métal).
    const y = -lensHeight * 0.10
    const d = `M ${round(-bridge / 2)} ${round(y)} Q 0 ${round(y - lensHeight * 0.10)} ${round(bridge / 2)} ${round(y)}`
    addShadowStroke(d, '', rim * 1.25)
    addRimLayers(d, '', rim * 1.25, { highlight: false })
  }

  // ── Plaquettes de nez (montures métal) ──────────────────────────────────────
  if (shape.nosePads) {
    for (const side of [-1, 1]) {
      const px = side * (bridge * 0.34 + 0.9 * s)
      const py = lensHeight * 0.05
      const wire = `M ${round(side * bridge / 2)} ${round(-lensHeight * 0.08)} Q ${round(px + side * 0.8 * s)} ${round(-lensHeight * 0.02)} ${round(px)} ${round(py)}`
      parts.push({
        d: wire, fill: 'none', stroke: 'rim', strokeWidth: Math.max(0.6 * s, rim * 0.55),
      })
      parts.push(ellipsePart('nosepad', px, py, 1.3 * s, 2.8 * s, side * 12, {
        stroke: 'nosepad-edge', strokeWidth: 0.35 * s,
      }))
    }
  }

  // ── Barre supérieure (clubmaster) ───────────────────────────────────────────
  if (shape.browMm) {
    const browW = shape.browMm * s
    const d = `M ${round(-(cx + hw * 0.94))} ${round(-lensHeight * 0.44)} Q 0 ${round(-lensHeight * 0.70)} ${round(cx + hw * 0.94)} ${round(-lensHeight * 0.44)}`
    addShadowStroke(d, '', browW)
    addRimLayers(d, '', browW, { highlight: true })
  }

  // ── Cerclage des verres ─────────────────────────────────────────────────────
  for (const transform of [right, left]) {
    addShadowStroke(lensD, transform, rim)
    addRimLayers(lensD, transform, rim)
  }

  // ── Charnières, embouts et rivets ───────────────────────────────────────────
  for (const side of [-1, 1]) {
    if (acetate) {
      const ex = cx + hw * 0.86
      const d = [
        `M ${round(side * ex)} ${round(-lensHeight * 0.27)}`,
        `L ${round(side * outer)} ${round(-lensHeight * 0.25)}`,
        `Q ${round(side * (outer + 0.6 * s))} ${round(-lensHeight * 0.13)} ${round(side * outer)} ${round(-lensHeight * 0.01)}`,
        `L ${round(side * (cx + hw * 0.88))} ${round(-lensHeight * 0.03)} Z`,
      ].join(' ')
      shadows.push({
        d, transform: shadowShift, fill: 'shadow', stroke: 'none', opacity: 0.16,
      })
      parts.push({ d, fill: 'rim', stroke: 'dark', strokeWidth: 0.7 * s, strokeLinejoin: 'round' })
      parts.push(ellipsePart('rivet', side * (outer - 1.8 * s), -lensHeight * 0.115,
        0.65 * s, 0.65 * s, 0, { stroke: 'dark', strokeWidth: 0.25 * s }))
    } else {
      const d = `M ${round(side * (cx + hw * 0.92))} ${round(-lensHeight * 0.12)} L ${round(side * outer)} ${round(-lensHeight * 0.10)}`
      addShadowStroke(d, '', rim * 1.2)
      addRimLayers(d, '', rim * 1.2, { highlight: false })
      parts.push(ellipsePart('rivet', side * (outer - 0.6 * s), -lensHeight * 0.10,
        0.75 * s, 1.15 * s, side * 8, { stroke: 'dark', strokeWidth: 0.25 * s }))
    }
  }

  const allParts = [...shadows, ...parts]

  const viewW = (outer + 10 * s) * 2 + 6
  const top = -lensHeight * 0.82
  const bottom = lensHeight * 0.64
  const viewH = bottom - top
  const viewBox = `${round(-viewW / 2)} ${round(top)} ${round(viewW)} ${round(viewH)}`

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
    outerMm: outer,
    armLenMm: armLen,
    eyeDropMm: lensHeight * 0.12,
    viewBox,
    widthBox: viewW,
    heightBox: viewH,
    // Tracés des deux verres (repère local, mm) : sert aux calques de
    // simulation de verres (teintes / traitements) sans retoucher `parts`.
    lenses: [
      { d: lensD, transform: right, side: 'right' },
      { d: lensD, transform: left, side: 'left' },
    ],
    parts: allParts,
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

// ── Définitions SVG (dégradés / motif) et rendu des pièces ────────────────────
/** `<defs>` de la monture : dégradé des verres + peinture de la matière. */
export function frameDefsMarkup(geometry, prefix = 'frame') {
  const c = geometry.color
  let out = `<linearGradient id="${prefix}-lens" x1="0" y1="0" x2="0.3" y2="1">`
    + '<stop offset="0%" stop-color="#eaf4ff" stop-opacity="0.42"/>'
    + '<stop offset="45%" stop-color="#bcd4ea" stop-opacity="0.15"/>'
    + '<stop offset="75%" stop-color="#9fbdd9" stop-opacity="0.08"/>'
    + '<stop offset="100%" stop-color="#7d9fbe" stop-opacity="0.22"/>'
    + '</linearGradient>'
  if (c.pattern === 'ecaille') {
    out += `<pattern id="${prefix}-rim" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(28)">`
      + `<rect width="8" height="8" fill="${c.rim}"/>`
      + `<ellipse cx="2" cy="2" rx="2.3" ry="1.4" fill="${c.dark}" opacity="0.85"/>`
      + `<ellipse cx="6" cy="5.4" rx="2.7" ry="1.6" fill="${c.light}" opacity="0.7"/>`
      + `<ellipse cx="4.8" cy="1.2" rx="1.3" ry="0.8" fill="${c.light}" opacity="0.5"/>`
      + `<ellipse cx="1" cy="6.6" rx="1.7" ry="1" fill="${c.dark}" opacity="0.7"/>`
      + '</pattern>'
  } else {
    const stops = (c.stops || []).map(([offset, color, opacity]) =>
      `<stop offset="${offset}" stop-color="${color}"${opacity != null ? ` stop-opacity="${opacity}"` : ''}/>`).join('')
    out += `<linearGradient id="${prefix}-rim" x1="0" y1="0" x2="0.9" y2="1">${stops}</linearGradient>`
  }
  // Branches : fondu vers l'arrière (profondeur), symétrique gauche/droite.
  const halfArm = (geometry.outerMm || geometry.widthMm / 2) + (geometry.armLenMm || 10) + 2
  out += `<linearGradient id="${prefix}-arm" gradientUnits="userSpaceOnUse" x1="${round(-halfArm)}" y1="0" x2="${round(halfArm)}" y2="0">`
    + `<stop offset="0%" stop-color="${c.dark}" stop-opacity="0.25"/>`
    + `<stop offset="12%" stop-color="${c.dark}" stop-opacity="0.85"/>`
    + `<stop offset="24%" stop-color="${c.rim}"/>`
    + `<stop offset="50%" stop-color="${c.rim}"/>`
    + `<stop offset="76%" stop-color="${c.rim}"/>`
    + `<stop offset="88%" stop-color="${c.dark}" stop-opacity="0.85"/>`
    + `<stop offset="100%" stop-color="${c.dark}" stop-opacity="0.25"/>`
    + '</linearGradient>'
  return out
}

/** Attributs SVG d'une pièce, prêts pour React (`<path {...partAttrs(...)} />`). */
export function partAttrs(part, geometry, prefix = 'frame') {
  const c = geometry.color
  const resolve = (token) => {
    switch (token) {
      case 'rim': return `url(#${prefix}-rim)`
      case 'arm': return `url(#${prefix}-arm)`
      case 'glass': return `url(#${prefix}-lens)`
      case 'glare': return '#ffffff'
      case 'dark': return c.dark
      case 'light': return c.light
      case 'shadow': return '#000000'
      case 'temple': return c.dark
      case 'nosepad': return 'rgba(240,244,248,0.55)'
      case 'nosepad-edge': return 'rgba(120,132,148,0.6)'
      case 'rivet': return '#d9dfe7'
      default: return 'none'
    }
  }
  const attrs = {
    fill: resolve(part.fill),
    stroke: resolve(part.stroke),
  }
  if (part.stroke && part.stroke !== 'none') {
    attrs.strokeWidth = round(part.strokeWidth ?? 0.5)
    attrs.strokeLinecap = part.strokeLinecap || 'round'
    attrs.strokeLinejoin = part.strokeLinejoin || 'round'
  }
  if (part.opacity != null) attrs.opacity = part.opacity
  if (part.fillRule) attrs.fillRule = part.fillRule
  return attrs
}

/** Rendu SVG d'une pièce en chaîne (export PNG, vignettes). */
export function partMarkup(part, geometry, prefix = 'frame') {
  const attrs = partAttrs(part, geometry, prefix)
  const attrString = Object.entries(attrs)
    .map(([k, v]) => `${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}="${v}"`)
    .join(' ')
  const transform = part.transform ? ` transform="${part.transform}"` : ''
  return `<path d="${part.d}" ${attrString}${transform}/>`
}

/** Tracés d'un sous-ensemble de pièces (ex. branches seules, masquées). */
export function framePartsMarkup(parts, geometry, prefix = 'frame') {
  return parts.map((part) => partMarkup(part, geometry, prefix)).join('')
}

/** Corps de la monture (repère local en mm), sans les `<defs>`. */
export function frameBodyMarkup(geometry, prefix = 'frame') {
  return framePartsMarkup(geometry.parts, geometry, prefix)
}

/** Polygone SVG (coordonnées image) à partir du contour du visage. */
export function outlinePolygonPath(points) {
  if (!Array.isArray(points) || points.length < 3) return ''
  const parts = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${round(Number(p.x))} ${round(Number(p.y))}`)
  return `${parts.join(' ')} Z`
}

/**
 * Masque SVG « hors visage » : tout est visible (blanc) SAUF le contour du
 * visage (noir, légèrement flouté). Sert à faire passer les branches derrière
 * la tempe pour donner l'effet de profondeur.
 */
export function faceMaskMarkup(outline, { prefix = 'frame', width, height, blur = 4 } = {}) {
  const d = outlinePolygonPath(outline)
  if (!d || !width || !height) return ''
  const b = Math.max(1, Number(blur) || 0)
  return `<filter id="${prefix}-feather" x="-20%" y="-20%" width="140%" height="140%">`
    + `<feGaussianBlur stdDeviation="${round(b)}"/></filter>`
    + `<mask id="${prefix}-facecut" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}">`
    + `<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`
    + `<path d="${d}" fill="#000000" filter="url(#${prefix}-feather)"/>`
    + '</mask>'
}

/** Monture complète (défs + tracés) en chaîne SVG. */
export function frameMarkup(geometry, prefix = 'frame') {
  return `<defs>${frameDefsMarkup(geometry, prefix)}</defs>${frameBodyMarkup(geometry, prefix)}`
}
