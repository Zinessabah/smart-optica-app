/**
 * Simulation de verres pour l'essayage virtuel — catalogue et rendu SVG purs
 * (sans React, sans image bitmap).
 *
 * Inspiré des démonstrations « Lenses and Coatings » : chaque traitement est
 * présenté par un avant/après très lisible —
 *   - `lensBeforeMarkup` dessine le défaut sans le traitement (reflets de
 *     fenêtre, buée, éblouissement, gouttes, micro-rayures…) ;
 *   - `lensOverlayMarkup` dessine le verre équipé (teinte + reflet du traitement).
 * Le comparateur lui-même (découpe et poignée) vit dans `TryOnOverlay`.
 *
 * ⚠️ Simulation commerciale indicative : aucune valeur optique, aucun indice
 * ni garantie de rendu réel. Ces calques ne participent à aucune mesure et ne
 * modifient ni la monture ni la photo.
 */

export const LENS_TINTS = [
  {
    id: 'clair', label: 'Clair', color: '#ffffff', opacity: 0,
    swatch: 'linear-gradient(135deg, #ffffff, #dbe4ee)',
  },
  {
    id: 'gris-25', label: 'Gris 25 %', color: '#3f4652', opacity: 0.25,
    swatch: 'rgba(63, 70, 82, 0.35)',
  },
  {
    id: 'gris-50', label: 'Gris 50 %', color: '#3f4652', opacity: 0.5,
    swatch: 'rgba(63, 70, 82, 0.6)',
  },
  {
    id: 'gris-85', label: 'Gris 85 %', color: '#2b303a', opacity: 0.82,
    swatch: 'rgba(43, 48, 58, 0.9)',
  },
  {
    id: 'brun-50', label: 'Brun 50 %', color: '#6b4423', opacity: 0.5,
    swatch: 'rgba(107, 68, 35, 0.65)',
  },
  {
    id: 'vert-g15', label: 'Vert G-15', color: '#2f5d50', opacity: 0.55,
    swatch: 'rgba(47, 93, 80, 0.7)',
  },
  {
    id: 'bleu-50', label: 'Bleu 50 %', color: '#2c4a7c', opacity: 0.5,
    swatch: 'rgba(44, 74, 124, 0.65)',
  },
  {
    // Teinte dynamique : l'opacité suit l'exposition UV (`uvLevel` 0 → 1),
    // comme un verre Transition qui s'assombrit dehors.
    id: 'photochromique', label: 'Photochromique', color: '#3d434d',
    opacity: 0.45, dynamic: true, minOpacity: 0.05, maxOpacity: 0.82,
    swatch: 'linear-gradient(135deg, #e5e7eb 25%, #3d434d 100%)',
  },
]

export const LENS_COATINGS = [
  {
    id: 'aucun', label: 'Sans traitement', benefit: '',
    opacity: 0, stops: [], before: null,
  },
  {
    id: 'anti-reflet', label: 'Anti-reflet',
    benefit: 'Supprime les reflets gênants (fenêtres, lampes) et laisse passer plus de lumière.',
    opacity: 1, before: 'reflect',
    stops: [
      ['0%', '#ffffff', 0.06],
      ['35%', '#dbeafe', 0.02],
      ['65%', '#c4b5fd', 0.05],
      ['100%', '#ffffff', 0.01],
    ],
  },
  {
    id: 'anti-buee', label: 'Anti-buée',
    benefit: 'Limite la formation de buée et accélère le désembuage.',
    opacity: 1, before: 'fog',
    stops: [
      ['0%', '#ffffff', 0.06],
      ['50%', '#e0f2fe', 0.03],
      ['100%', '#bae6fd', 0.05],
    ],
  },
  {
    id: 'anti-lumiere-bleue', label: 'Anti-lumière bleue',
    benefit: 'Filtre une partie de la lumière bleue (écrans, LED).',
    opacity: 1, before: 'blue',
    stops: [
      ['0%', '#dbeafe', 0.12],
      ['35%', '#93c5fd', 0.08],
      ['65%', '#c4b5fd', 0.12],
      ['100%', '#ffffff', 0.03],
    ],
  },
  {
    id: 'anti-rayures', label: 'Anti-rayures',
    benefit: 'Protège le verre contre les micro-rayures du quotidien.',
    opacity: 1, before: 'scratches',
    stops: [
      ['0%', '#ffffff', 0.05],
      ['50%', '#f8fafc', 0.02],
      ['100%', '#e2e8f0', 0.04],
    ],
  },
  {
    id: 'clean-coat', label: 'Clean-Coat',
    benefit: 'Repousse les traces de doigts et de gras, et facilite le nettoyage.',
    opacity: 1, before: 'smudges',
    stops: [
      ['0%', '#ffffff', 0.07],
      ['45%', '#f1f5f9', 0.03],
      ['100%', '#e2e8f0', 0.05],
    ],
  },
  {
    id: 'hydrophobe', label: 'Hydrophobe',
    benefit: 'Repousse l’eau et les traces : les gouttes glissent sur le verre.',
    opacity: 1, before: 'droplets',
    stops: [
      ['0%', '#ffffff', 0.06],
      ['45%', '#e0f2fe', 0.03],
      ['100%', '#bae6fd', 0.05],
    ],
  },
  {
    id: 'polarise', label: 'Polarisé',
    benefit: 'Réduit les reflets éblouissants (eau, route, neige).',
    opacity: 1, before: 'glare',
    stops: [
      ['0%', '#1f2937', 0.6],
      ['40%', '#111827', 0.7],
      ['70%', '#374151', 0.48],
      ['100%', '#0f172a', 0.64],
    ],
  },
  {
    id: 'miroir-argent', label: 'Miroir argent',
    benefit: 'Effet miroir réfléchissant, occultant.',
    opacity: 1, before: null,
    stops: [
      ['0%', '#ffffff', 0.88],
      ['30%', '#94a3b8', 0.96],
      ['55%', '#f1f5f9', 0.82],
      ['80%', '#475569', 0.94],
      ['100%', '#cbd5e1', 0.88],
    ],
  },
  {
    id: 'miroir-or', label: 'Miroir or',
    benefit: 'Effet miroir doré, occultant.',
    opacity: 1, before: null,
    stops: [
      ['0%', '#fef3c7', 0.88],
      ['32%', '#c8962e', 0.96],
      ['58%', '#fde68a', 0.8],
      ['82%', '#8a5a0c', 0.94],
      ['100%', '#eab308', 0.88],
    ],
  },
]

export const DEFAULT_LENS = { tintId: 'clair', coatingId: 'aucun', uvLevel: 0.75 }

const clamp01 = (v) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0
}
const r3 = (v) => Math.round(v * 1000) / 1000

export function getLensTint(id) {
  return LENS_TINTS.find((t) => t.id === id) || LENS_TINTS[0]
}

export function getLensCoating(id) {
  return LENS_COATINGS.find((c) => c.id === id) || LENS_COATINGS[0]
}

/**
 * Normalise un choix `{ tintId, coatingId, uvLevel }` : ids inconnus → défaut,
 * et opacité effective de la teinte dynamique (photochromique) selon `uvLevel`.
 */
export function normalizeLens(lens) {
  const coating = getLensCoating(lens?.coatingId)
  const baseTint = getLensTint(lens?.tintId)
  let tint = baseTint
  let uvLevel = null
  if (baseTint.dynamic) {
    const raw = lens?.uvLevel
    uvLevel = raw == null || !Number.isFinite(Number(raw)) ? DEFAULT_LENS.uvLevel : clamp01(raw)
    tint = {
      ...baseTint,
      opacity: baseTint.minOpacity + (baseTint.maxOpacity - baseTint.minOpacity) * uvLevel,
    }
  }
  return { tintId: tint.id, coatingId: coating.id, tint, coating, uvLevel }
}

export function isDefaultLens(lens) {
  const n = normalizeLens(lens)
  return n.tintId === DEFAULT_LENS.tintId && n.coatingId === DEFAULT_LENS.coatingId
}

/** Libellé lisible du choix (ex. « Gris 50 % · Anti-reflet »), vide si défaut. */
export function lensLabel(lens) {
  const n = normalizeLens(lens)
  const parts = []
  if (n.tintId !== DEFAULT_LENS.tintId) parts.push(n.tint.label)
  if (n.coatingId !== DEFAULT_LENS.coatingId) parts.push(n.coating.label)
  return parts.join(' · ')
}

// ── Définitions SVG des effets ───────────────────────────────────────────────
function gradientStops(stops) {
  return (stops || [])
    .map(([offset, color, opacity]) =>
      `<stop offset="${offset}" stop-color="${color}"${opacity != null ? ` stop-opacity="${opacity}"` : ''}/>`)
    .join('')
}

function dropletsPatternDef(prefix) {
  // Gouttes d'eau : petites ellipses avec reflet ponctuel.
  return `<pattern id="${prefix}-lens-drops" width="9" height="9" patternUnits="userSpaceOnUse">`
    + '<ellipse cx="2" cy="2.4" rx="1.1" ry="1.45" fill="#ffffff" fill-opacity="0.55"/>'
    + '<ellipse cx="1.65" cy="2" rx="0.4" ry="0.55" fill="#ffffff" fill-opacity="0.95"/>'
    + '<ellipse cx="6.2" cy="6.4" rx="0.85" ry="1.15" fill="#e0f2fe" fill-opacity="0.5"/>'
    + '<ellipse cx="5.95" cy="6" rx="0.3" ry="0.42" fill="#ffffff" fill-opacity="0.9"/>'
    + '<ellipse cx="7" cy="1.5" rx="0.5" ry="0.65" fill="#ffffff" fill-opacity="0.4"/>'
    + '</pattern>'
}

function coatingBeforeDefs(coating, prefix) {
  switch (coating.before) {
    case 'reflect':
      // Reflet de fenêtre à la verticale (stores / montants), comme sur la démo.
      return `<pattern id="${prefix}-lens-reflect" width="24" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(-7)">`
        + '<rect x="2" y="0" width="3.2" height="16" fill="#ffffff" fill-opacity="0.58"/>'
        + '<rect x="7.2" y="0" width="1.5" height="16" fill="#dbeafe" fill-opacity="0.45"/>'
        + '<rect x="13" y="0" width="4.2" height="16" fill="#ffffff" fill-opacity="0.4"/>'
        + '<rect x="19.5" y="0" width="1.2" height="16" fill="#bfdbfe" fill-opacity="0.35"/>'
        + '<rect x="0" y="10" width="24" height="1.5" fill="#e0f2fe" fill-opacity="0.3"/>'
        + '</pattern>'
    case 'fog':
      return `<radialGradient id="${prefix}-lens-fog" cx="40%" cy="35%" r="78%">`
        + '<stop offset="0%" stop-color="#f8fafc" stop-opacity="0.55"/>'
        + '<stop offset="55%" stop-color="#e2e8f0" stop-opacity="0.74"/>'
        + '<stop offset="100%" stop-color="#cbd5e1" stop-opacity="0.9"/>'
        + '</radialGradient>' + dropletsPatternDef(prefix)
    case 'blue':
      return `<linearGradient id="${prefix}-lens-blue" x1="0.1" y1="0" x2="0.9" y2="1">`
        + '<stop offset="0%" stop-color="#60a5fa" stop-opacity="0.55"/>'
        + '<stop offset="45%" stop-color="#818cf8" stop-opacity="0.42"/>'
        + '<stop offset="100%" stop-color="#c084fc" stop-opacity="0.55"/>'
        + '</linearGradient>'
    case 'glare':
      return `<radialGradient id="${prefix}-lens-glare" cx="32%" cy="26%" r="82%">`
        + '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.88"/>'
        + '<stop offset="42%" stop-color="#dbeafe" stop-opacity="0.4"/>'
        + '<stop offset="100%" stop-color="#93c5fd" stop-opacity="0.16"/>'
        + '</radialGradient>'
    case 'droplets':
      return dropletsPatternDef(prefix)
    case 'smudges':
      // Traces de doigts / voile gras (Clean-Coat).
      return `<pattern id="${prefix}-lens-smudges" width="28" height="19" patternUnits="userSpaceOnUse" patternTransform="rotate(-12)">`
        + '<ellipse cx="7" cy="8" rx="5.2" ry="6.8" fill="#cbd5e1" fill-opacity="0.38"/>'
        + '<ellipse cx="6.4" cy="7.4" rx="3.4" ry="4.4" fill="#f8fafc" fill-opacity="0.32"/>'
        + '<path d="M 3.4 5 Q 6.6 1.8 9.8 5" stroke="#ffffff" stroke-opacity="0.55" stroke-width="0.55" fill="none"/>'
        + '<path d="M 3.1 8.2 Q 6.6 5 10.1 8.2" stroke="#ffffff" stroke-opacity="0.45" stroke-width="0.5" fill="none"/>'
        + '<ellipse cx="20" cy="13.5" rx="3.6" ry="4.6" fill="#e2e8f0" fill-opacity="0.34"/>'
        + '<path d="M 17.6 11.6 Q 20 9.4 22.4 11.6" stroke="#ffffff" stroke-opacity="0.5" stroke-width="0.45" fill="none"/>'
        + '</pattern>'
    case 'scratches':
      return `<pattern id="${prefix}-lens-scratches" width="20" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(14)">`
        + '<path d="M 2 1 L 9 7" stroke="#ffffff" stroke-opacity="0.7" stroke-width="0.3" fill="none"/>'
        + '<path d="M 12 2 L 6 10" stroke="#ffffff" stroke-opacity="0.55" stroke-width="0.24" fill="none"/>'
        + '<path d="M 15 9 L 19 14" stroke="#e2e8f0" stroke-opacity="0.65" stroke-width="0.26" fill="none"/>'
        + '<path d="M 3 13 L 8 12" stroke="#ffffff" stroke-opacity="0.5" stroke-width="0.22" fill="none"/>'
        + '</pattern>'
    default:
      return ''
  }
}

/** `<defs>` des verres : teinte, reflet du traitement et effet « sans traitement ». */
export function lensDefsMarkup(lens, prefix = 'frame') {
  const n = normalizeLens(lens)
  let out = ''
  if (n.tint.opacity > 0) {
    const mid = r3(Math.min(1, n.tint.opacity * 0.82))
    const edge = r3(Math.min(1, n.tint.opacity * 1.05))
    out += `<radialGradient id="${prefix}-lens-tint" cx="42%" cy="38%" r="72%">`
      + `<stop offset="0%" stop-color="${n.tint.color}" stop-opacity="${mid}"/>`
      + `<stop offset="62%" stop-color="${n.tint.color}" stop-opacity="${r3(Math.min(1, n.tint.opacity * 0.95))}"/>`
      + `<stop offset="100%" stop-color="${n.tint.color}" stop-opacity="${edge}"/>`
      + '</radialGradient>'
  }
  if (n.coating.stops?.length) {
    out += `<linearGradient id="${prefix}-lens-coat" x1="0.08" y1="0" x2="0.92" y2="1">${gradientStops(n.coating.stops)}</linearGradient>`
  }
  out += coatingBeforeDefs(n.coating, prefix)
  return out
}

/** Découpe des deux verres (repère local de la monture) pour les effets pleins cadre. */
export function lensClipMarkup(geometry, prefix = 'frame') {
  const lenses = geometry?.lenses || []
  if (!lenses.length) return ''
  return `<clipPath id="${prefix}-lensclip">`
    + lenses.map((l) => `<path d="${l.d}" transform="${l.transform}"/>`).join('')
    + '</clipPath>'
}

function fullLensRect(fill) {
  return `<rect x="-100" y="-80" width="200" height="160" fill="${fill}"/>`
}

/**
 * Effet « sans traitement » (côté gauche du comparateur) : reflets de fenêtre,
 * buée, lumière bleue, éblouissement, gouttes, micro-rayures. À appliquer dans
 * un groupe découpé par `lensClipMarkup`, dans le repère local de la monture.
 */
export function lensBeforeMarkup(geometry, lens, prefix = 'frame') {
  const n = normalizeLens(lens)
  const lenses = geometry?.lenses || []
  if (!lenses.length) return ''
  switch (n.coating.before) {
    case 'reflect': return fullLensRect(`url(#${prefix}-lens-reflect)`)
    case 'fog': return fullLensRect(`url(#${prefix}-lens-fog)`) + fullLensRect(`url(#${prefix}-lens-drops)`)
    case 'blue': return fullLensRect(`url(#${prefix}-lens-blue)`)
    case 'glare': return fullLensRect(`url(#${prefix}-lens-glare)`)
    case 'droplets': return fullLensRect(`url(#${prefix}-lens-drops)`)
    case 'smudges': return fullLensRect(`url(#${prefix}-lens-smudges)`)
    case 'scratches': return fullLensRect(`url(#${prefix}-lens-scratches)`)
    default: return ''
  }
}

/**
 * Rendu final du verre équipé : teinte (dégradé plus dense sur le bord, comme
 * l'épaisseur du verre) puis reflet du traitement. Chaîne vide si choix neutre.
 * Réutilisé par React (`TryOnOverlay`) et par l'export canvas (`tryOnExport`).
 */
export function lensOverlayMarkup(geometry, lens, prefix = 'frame') {
  const n = normalizeLens(lens)
  const lenses = geometry?.lenses || []
  if (!lenses.length || isDefaultLens(n)) return ''
  let out = ''
  if (n.tint.opacity > 0) {
    out += lenses.map((l) =>
      `<path d="${l.d}" transform="${l.transform}" fill="url(#${prefix}-lens-tint)" data-lens-tint="${n.tint.id}"/>`).join('')
  }
  if (n.coating.opacity > 0 && n.coating.stops.length > 0) {
    out += lenses.map((l) =>
      `<path d="${l.d}" transform="${l.transform}" fill="url(#${prefix}-lens-coat)" data-lens-coating="${n.coating.id}"/>`).join('')
  }
  return out
}
