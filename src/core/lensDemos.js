/**
 * Démonstrations dédiées « Lenses and Coatings » — scènes et verres en SVG pur.
 *
 * Une grande scène illustrée (800 × 450) est vue à travers une monture :
 *   - côté gauche « Sans filtre » : le défaut sans le traitement (reflets de fenêtre,
 *     buée, traces, gouttes, éblouissement…) ;
 *   - côté droit « Avec filtre » : le verre équipé (teinte + traitement).
 * Le comparateur (découpe + poignée) est piloté par `LensDemo.jsx`.
 *
 * Une scène dédiée par traitement/photochromique rend l'effet lisible même
 * sans photo du client. Simulation commerciale indicative : aucune valeur
 * optique, aucun lien avec les mesures.
 */
import { frameDefsMarkup, framePartsMarkup, getFrameGeometry } from './frameStyles'
import {
  normalizeLens, isDefaultLens, lensDefsMarkup, lensOverlayMarkup,
  lensBeforeMarkup, lensClipMarkup,
} from './lensStyles'

export const DEMO_WIDTH = 800
export const DEMO_HEIGHT = 450

const r = (v) => Math.round(v * 100) / 100
const DEMO_FRAME = getFrameGeometry('wayfarer', 'adulte', 'noir')

const COATING_DEMOS = {
  'anti-reflet': {
    scene: 'salon', title: 'Reflets de fenêtre',
    hint: 'Sans anti-reflet, la fenêtre se reflète sur le verre ; avec, la vision reste nette.',
  },
  'anti-buee': {
    scene: 'kitchen', title: 'Buée sur le verre',
    hint: 'Le traitement anti-buée garde le verre clair malgré la vapeur.',
  },
  'anti-lumiere-bleue': {
    scene: 'desk', title: 'Écrans et lumière bleue',
    hint: 'Le filtre atténue le voile bleu émis par les écrans.',
  },
  'anti-rayures': {
    scene: 'car', title: 'Micro-rayures du quotidien',
    hint: 'Le traitement anti-rayures préserve la netteté du verre.',
  },
  'clean-coat': {
    scene: 'salon', title: 'Traces de doigts et de gras',
    hint: 'Clean-Coat repousse les traces et facilite le nettoyage.',
  },
  'hydrophobe': {
    scene: 'rain', title: 'Pluie et gouttes d’eau',
    hint: 'Les gouttes glissent au lieu de rester sur le verre.',
  },
  'polarise': {
    scene: 'beach', title: 'Éblouissement au soleil',
    hint: 'Le verre polarisé coupe les reflets éblouissants de l’eau et du ciel.',
  },
  'miroir-argent': {
    scene: 'sunset', title: 'Effet miroir argent',
    hint: 'Verre miroir réfléchissant et occultant.',
  },
  'miroir-or': {
    scene: 'sunset', title: 'Effet miroir or',
    hint: 'Verre miroir doré réfléchissant et occultant.',
  },
}

const TINT_DEMOS = {
  tint: {
    scene: 'beach', title: 'Teinte du verre',
    hint: 'Glissez pour comparer le verre clair et le verre teinté.',
  },
  photochromique: {
    scene: 'beach', title: 'Transition selon l’exposition UV',
    hint: 'Réglez l’exposition UV pour assombrir le verre comme en plein soleil.',
  },
}

const DEFAULT_DEMO = {
  scene: 'salon', title: 'Aperçu des verres',
  hint: 'Choisissez une teinte ou un traitement pour comparer avant / après.',
}

/** Scène, titre et consigne adaptés au verre sélectionné. */
export function demoInfo(lens) {
  const n = normalizeLens(lens)
  const split = !isDefaultLens(n)
  if (n.coatingId !== 'aucun' && COATING_DEMOS[n.coatingId]) {
    return { ...COATING_DEMOS[n.coatingId], split }
  }
  if (n.tintId === 'photochromique') return { ...TINT_DEMOS.photochromique, split }
  if (n.tintId !== 'clair') return { ...TINT_DEMOS.tint, split }
  return { ...DEFAULT_DEMO, split: false }
}

// ── Scènes illustrées (SVG, 800 × 450) ───────────────────────────────────────
function sceneSalon(p) {
  const defs = `<linearGradient id="${p}-wall" x1="0" y1="0" x2="0" y2="1">`
      + '<stop offset="0%" stop-color="#f3e9dc"/><stop offset="100%" stop-color="#d8c5ae"/></linearGradient>'
    + `<linearGradient id="${p}-win" x1="0" y1="0" x2="0" y2="1">`
      + '<stop offset="0%" stop-color="#ffffff"/><stop offset="55%" stop-color="#dbeafe"/>'
      + '<stop offset="100%" stop-color="#93c5fd"/></linearGradient>'
    + `<linearGradient id="${p}-floor" x1="0" y1="0" x2="0" y2="1">`
      + '<stop offset="0%" stop-color="#a8825f"/><stop offset="100%" stop-color="#6b4f3a"/></linearGradient>'
    + `<radialGradient id="${p}-lamp" cx="50%" cy="50%" r="50%">`
      + '<stop offset="0%" stop-color="#fef3c7" stop-opacity="0.95"/>'
      + '<stop offset="100%" stop-color="#fef3c7" stop-opacity="0"/></radialGradient>'
  const body = `
    <rect width="800" height="360" fill="url(#${p}-wall)"/>
    <rect y="360" width="800" height="90" fill="url(#${p}-floor)"/>
    <rect x="40" y="300" width="250" height="80" rx="18" fill="#64748b"/>
    <rect x="56" y="266" width="90" height="56" rx="14" fill="#94a3b8"/>
    <rect x="160" y="272" width="90" height="50" rx="14" fill="#94a3b8"/>
    <ellipse cx="630" cy="165" rx="170" ry="150" fill="#ffffff" opacity="0.25"/>
    <rect x="500" y="40" width="250" height="250" rx="10" fill="url(#${p}-win)" stroke="#6b7280" stroke-width="12"/>
    <line x1="625" y1="40" x2="625" y2="290" stroke="#6b7280" stroke-width="8"/>
    <line x1="500" y1="165" x2="750" y2="165" stroke="#6b7280" stroke-width="8"/>
    <rect x="466" y="30" width="38" height="276" rx="8" fill="#e7e5e4"/>
    <rect x="492" y="290" width="272" height="16" rx="6" fill="#d6d3d1"/>
    <rect x="100" y="330" width="62" height="60" rx="8" fill="#b45309"/>
    <ellipse cx="131" cy="286" rx="26" ry="58" fill="#15803d"/>
    <ellipse cx="102" cy="300" rx="24" ry="48" fill="#166534" transform="rotate(-24 102 300)"/>
    <ellipse cx="160" cy="300" rx="24" ry="48" fill="#166534" transform="rotate(24 160 300)"/>
    <circle cx="410" cy="82" r="120" fill="url(#${p}-lamp)"/>
    <rect x="402" y="82" width="16" height="88" fill="#78716c"/>
    <path d="M 366 170 Q 410 130 454 170 Z" fill="#fef3c7" stroke="#d6d3d1" stroke-width="3"/>`
  return { defs, body }
}

function sceneKitchen(p) {
  const defs = `<linearGradient id="${p}-wall" x1="0" y1="0" x2="0" y2="1">`
      + '<stop offset="0%" stop-color="#fef9c3"/><stop offset="100%" stop-color="#fde68a"/></linearGradient>'
    + `<linearGradient id="${p}-win" x1="0" y1="0" x2="0" y2="1">`
      + '<stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#bae6fd"/></linearGradient>'
    + `<linearGradient id="${p}-counter" x1="0" y1="0" x2="0" y2="1">`
      + '<stop offset="0%" stop-color="#b45309"/><stop offset="100%" stop-color="#78350f"/></linearGradient>'
    + `<linearGradient id="${p}-pot" x1="0" y1="0" x2="1" y2="0">`
      + '<stop offset="0%" stop-color="#64748b"/><stop offset="50%" stop-color="#e2e8f0"/>'
      + '<stop offset="100%" stop-color="#475569"/></linearGradient>'
  const body = `
    <rect width="800" height="330" fill="url(#${p}-wall)"/>
    <g stroke="#fbbf24" stroke-opacity="0.35" stroke-width="2">
      <line x1="0" y1="90" x2="800" y2="90"/><line x1="0" y1="170" x2="800" y2="170"/>
      <line x1="0" y1="250" x2="800" y2="250"/>
      <line x1="200" y1="0" x2="200" y2="170"/><line x1="400" y1="0" x2="400" y2="170"/>
      <line x1="600" y1="0" x2="600" y2="170"/>
    </g>
    <rect y="330" width="800" height="120" fill="url(#${p}-counter)"/>
    <rect x="60" y="50" width="180" height="170" rx="8" fill="url(#${p}-win)" stroke="#94a3b8" stroke-width="10"/>
    <line x1="150" y1="50" x2="150" y2="220" stroke="#94a3b8" stroke-width="7"/>
    <line x1="60" y1="135" x2="240" y2="135" stroke="#94a3b8" stroke-width="7"/>
    <circle cx="660" cy="80" r="95" fill="#fef08a" opacity="0.45"/>
    <path d="M 610 120 Q 660 60 710 120" fill="none" stroke="#d97706" stroke-width="6"/>
    <ellipse cx="475" cy="330" rx="130" ry="18" fill="#000000" opacity="0.18"/>
    <rect x="390" y="215" width="170" height="110" rx="18" fill="url(#${p}-pot)" stroke="#334155" stroke-width="4"/>
    <ellipse cx="475" cy="215" rx="92" ry="16" fill="#cbd5e1" stroke="#475569" stroke-width="4"/>
    <ellipse cx="475" cy="196" rx="18" ry="10" fill="#475569"/>
    <g fill="none" stroke="#ffffff" stroke-linecap="round">
      <path d="M 425 195 C 400 155 450 135 425 82" stroke-width="14" stroke-opacity="0.65"/>
      <path d="M 475 185 C 450 140 500 118 475 62" stroke-width="16" stroke-opacity="0.7"/>
      <path d="M 525 195 C 500 155 550 135 525 86" stroke-width="13" stroke-opacity="0.6"/>
    </g>
    <rect x="290" y="282" width="60" height="48" rx="8" fill="#f8fafc" stroke="#94a3b8" stroke-width="4"/>`
  return { defs, body }
}

function sceneDesk(p) {
  const defs = `<linearGradient id="${p}-room" x1="0" y1="0" x2="0" y2="1">`
      + '<stop offset="0%" stop-color="#0f172a"/><stop offset="100%" stop-color="#1e293b"/></linearGradient>'
    + `<linearGradient id="${p}-screen" x1="0" y1="0" x2="1" y2="1">`
      + '<stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#818cf8"/></linearGradient>'
    + `<radialGradient id="${p}-glow" cx="50%" cy="50%" r="50%">`
      + '<stop offset="0%" stop-color="#60a5fa" stop-opacity="0.75"/>'
      + '<stop offset="100%" stop-color="#60a5fa" stop-opacity="0"/></radialGradient>'
  const body = `
    <rect width="800" height="450" fill="url(#${p}-room)"/>
    <circle cx="565" cy="182" r="215" fill="url(#${p}-glow)"/>
    <polygon points="430,130 240,80 240,210" fill="#60a5fa" opacity="0.18"/>
    <polygon points="430,240 240,200 240,300" fill="#818cf8" opacity="0.14"/>
    <rect y="345" width="800" height="105" fill="#334155"/>
    <rect x="430" y="95" width="270" height="175" rx="12" fill="url(#${p}-screen)" stroke="#0b1220" stroke-width="10"/>
    <rect x="455" y="120" width="120" height="10" rx="5" fill="#e0f2fe" opacity="0.85"/>
    <rect x="455" y="142" width="190" height="8" rx="4" fill="#e0f2fe" opacity="0.6"/>
    <rect x="455" y="160" width="160" height="8" rx="4" fill="#e0f2fe" opacity="0.5"/>
    <rect x="455" y="180" width="205" height="8" rx="4" fill="#e0f2fe" opacity="0.45"/>
    <rect x="545" y="270" width="40" height="76" fill="#1e293b"/>
    <rect x="490" y="340" width="150" height="14" rx="5" fill="#0f172a"/>
    <rect x="250" y="225" width="72" height="126" rx="12" fill="url(#${p}-screen)" stroke="#0b1220" stroke-width="7"/>
    <rect x="262" y="240" width="48" height="6" rx="3" fill="#e0f2fe" opacity="0.7"/>
    <rect x="262" y="254" width="36" height="6" rx="3" fill="#e0f2fe" opacity="0.45"/>
    <rect x="300" y="328" width="175" height="18" rx="5" fill="#475569"/>
    <g stroke="#94a3b8" stroke-width="2" stroke-opacity="0.5">
      <line x1="315" y1="333" x2="315" y2="341"/><line x1="345" y1="333" x2="345" y2="341"/>
      <line x1="375" y1="333" x2="375" y2="341"/><line x1="405" y1="333" x2="405" y2="341"/>
      <line x1="435" y1="333" x2="435" y2="341"/>
    </g>`
  return { defs, body }
}

function sceneCar(p) {
  const defs = `<linearGradient id="${p}-sky" x1="0" y1="0" x2="0" y2="1">`
      + '<stop offset="0%" stop-color="#60a5fa"/><stop offset="100%" stop-color="#e0f2fe"/></linearGradient>'
    + `<linearGradient id="${p}-road" x1="0" y1="0" x2="0" y2="1">`
      + '<stop offset="0%" stop-color="#64748b"/><stop offset="100%" stop-color="#334155"/></linearGradient>'
    + `<linearGradient id="${p}-car" x1="0" y1="0" x2="0" y2="1">`
      + '<stop offset="0%" stop-color="#f87171"/><stop offset="100%" stop-color="#b91c1c"/></linearGradient>'
  const body = `
    <rect width="800" height="340" fill="url(#${p}-sky)"/>
    <rect x="40" y="150" width="110" height="190" fill="#94a3b8"/>
    <rect x="170" y="100" width="90" height="240" fill="#cbd5e1"/>
    <rect x="620" y="130" width="120" height="210" fill="#94a3b8"/>
    <g fill="#e0f2fe" opacity="0.7">
      <rect x="58" y="172" width="22" height="26"/><rect x="100" y="172" width="22" height="26"/>
      <rect x="188" y="130" width="24" height="30"/><rect x="224" y="130" width="24" height="30"/>
      <rect x="640" y="160" width="26" height="30"/><rect x="690" y="160" width="26" height="30"/>
    </g>
    <rect y="340" width="800" height="110" fill="url(#${p}-road)"/>
    <line x1="0" y1="418" x2="800" y2="418" stroke="#f8fafc" stroke-width="7" stroke-dasharray="48 34" opacity="0.85"/>
    <ellipse cx="410" cy="332" rx="215" ry="22" fill="#000000" opacity="0.25"/>
    <rect x="220" y="195" width="380" height="112" rx="42" fill="url(#${p}-car)"/>
    <rect x="312" y="136" width="198" height="92" rx="38" fill="#b91c1c"/>
    <path d="M 336 216 Q 346 162 392 152 L 392 216 Z" fill="#bfdbfe"/>
    <path d="M 402 152 Q 456 152 484 216 L 402 216 Z" fill="#bfdbfe"/>
    <circle cx="315" cy="310" r="42" fill="#111827"/>
    <circle cx="315" cy="310" r="19" fill="#9ca3af"/>
    <circle cx="520" cy="310" r="42" fill="#111827"/>
    <circle cx="520" cy="310" r="19" fill="#9ca3af"/>
    <ellipse cx="596" cy="236" rx="15" ry="10" fill="#fef08a"/>
    <rect x="598" y="262" width="14" height="18" rx="4" fill="#fca5a5"/>
    <line x1="402" y1="218" x2="402" y2="300" stroke="#7f1d1d" stroke-width="4"/>`
  return { defs, body }
}

function sceneRain(p) {
  const defs = `<linearGradient id="${p}-forest" x1="0" y1="0" x2="0" y2="1">`
      + '<stop offset="0%" stop-color="#14532d"/><stop offset="100%" stop-color="#166534"/></linearGradient>'
    + `<linearGradient id="${p}-fall" x1="0" y1="0" x2="0" y2="1">`
      + '<stop offset="0%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#bae6fd"/></linearGradient>'
    + `<linearGradient id="${p}-water" x1="0" y1="0" x2="0" y2="1">`
      + '<stop offset="0%" stop-color="#0d9488"/><stop offset="100%" stop-color="#115e59"/></linearGradient>'
  let rain = ''
  for (let i = 0; i < 20; i++) {
    const x = (i * 43 + 24) % 800
    const y = (i * 71 + 10) % 380
    rain += `<line x1="${x}" y1="${y}" x2="${x - 14}" y2="${y + 48}" stroke="#e0f2fe" stroke-opacity="0.4" stroke-width="2.5"/>`
  }
  const body = `
    <rect width="800" height="300" fill="url(#${p}-forest)"/>
    <g fill="#166534">
      <ellipse cx="80" cy="110" rx="120" ry="95"/><ellipse cx="230" cy="70" rx="130" ry="85"/>
      <ellipse cx="700" cy="95" rx="140" ry="100"/>
    </g>
    <g fill="#15803d" opacity="0.9">
      <ellipse cx="140" cy="180" rx="100" ry="70"/><ellipse cx="60" cy="230" rx="110" ry="60"/>
      <ellipse cx="670" cy="200" rx="120" ry="70"/>
    </g>
    <rect x="330" y="30" width="125" height="285" fill="url(#${p}-fall)"/>
    <g stroke="#ffffff" stroke-opacity="0.75" stroke-width="4" stroke-linecap="round">
      <line x1="352" y1="50" x2="352" y2="290"/><line x1="382" y1="40" x2="382" y2="300"/>
      <line x1="414" y1="55" x2="414" y2="295"/><line x1="440" y1="70" x2="440" y2="280"/>
    </g>
    <rect y="300" width="800" height="150" fill="url(#${p}-water)"/>
    <g fill="#99f6e4" opacity="0.45">
      <ellipse cx="392" cy="340" rx="120" ry="14"/><ellipse cx="392" cy="375" rx="170" ry="16"/>
      <ellipse cx="250" cy="405" rx="110" ry="12"/><ellipse cx="560" cy="412" rx="130" ry="12"/>
    </g>
    <g fill="#1e3a3a">
      <ellipse cx="120" cy="330" rx="85" ry="34"/><ellipse cx="700" cy="345" rx="90" ry="38"/>
    </g>
    ${rain}`
  return { defs, body }
}

function sceneBeach(p) {
  const defs = `<linearGradient id="${p}-sky" x1="0" y1="0" x2="0" y2="1">`
      + '<stop offset="0%" stop-color="#38bdf8"/><stop offset="65%" stop-color="#bae6fd"/>'
      + '<stop offset="100%" stop-color="#fef9c3"/></linearGradient>'
    + `<linearGradient id="${p}-sea" x1="0" y1="0" x2="0" y2="1">`
      + '<stop offset="0%" stop-color="#0ea5e9"/><stop offset="100%" stop-color="#0369a1"/></linearGradient>'
    + `<linearGradient id="${p}-sand" x1="0" y1="0" x2="0" y2="1">`
      + '<stop offset="0%" stop-color="#fde68a"/><stop offset="100%" stop-color="#d97706"/></linearGradient>'
    + `<radialGradient id="${p}-sun" cx="50%" cy="50%" r="50%">`
      + '<stop offset="0%" stop-color="#fef08a" stop-opacity="0.95"/>'
      + '<stop offset="100%" stop-color="#fef08a" stop-opacity="0"/></radialGradient>'
  const body = `
    <rect width="800" height="230" fill="url(#${p}-sky)"/>
    <circle cx="645" cy="88" r="105" fill="url(#${p}-sun)"/>
    <circle cx="645" cy="88" r="42" fill="#fef08a"/>
    <g fill="#ffffff" opacity="0.85">
      <ellipse cx="170" cy="80" rx="70" ry="18"/><ellipse cx="230" cy="70" rx="55" ry="16"/>
      <ellipse cx="420" cy="55" rx="60" ry="15"/>
    </g>
    <rect y="230" width="800" height="120" fill="url(#${p}-sea)"/>
    <g fill="#ffffff" opacity="0.6">
      <ellipse cx="590" cy="250" rx="52" ry="5"/><ellipse cx="640" cy="272" rx="36" ry="4"/>
      <ellipse cx="150" cy="266" rx="46" ry="4"/><ellipse cx="470" cy="292" rx="58" ry="5"/>
    </g>
    <rect y="350" width="800" height="100" fill="url(#${p}-sand)"/>
    <path d="M 280 322 L 430 322 L 405 350 L 305 350 Z" fill="#7c2d12"/>
    <line x1="355" y1="232" x2="355" y2="322" stroke="#7c2d12" stroke-width="5"/>
    <polygon points="355,238 355,315 292,315" fill="#ffffff"/>
    <polygon points="362,250 362,315 420,315" fill="#fca5a5"/>
    <ellipse cx="640" cy="392" rx="95" ry="16" fill="#b45309" opacity="0.35"/>
    <circle cx="640" cy="370" r="26" fill="#f87171"/>
    <path d="M 618 356 Q 640 370 662 356" fill="none" stroke="#fef3c7" stroke-width="5"/>`
  return { defs, body }
}

function sceneSunset(p) {
  const defs = `<linearGradient id="${p}-sky" x1="0" y1="0" x2="0" y2="1">`
      + '<stop offset="0%" stop-color="#312e81"/><stop offset="48%" stop-color="#c2410c"/>'
      + '<stop offset="100%" stop-color="#fbbf24"/></linearGradient>'
    + `<linearGradient id="${p}-water" x1="0" y1="0" x2="0" y2="1">`
      + '<stop offset="0%" stop-color="#9a3412"/><stop offset="100%" stop-color="#1e1b4b"/></linearGradient>'
    + `<radialGradient id="${p}-glow" cx="50%" cy="50%" r="50%">`
      + '<stop offset="0%" stop-color="#fdba74" stop-opacity="0.8"/>'
      + '<stop offset="100%" stop-color="#fdba74" stop-opacity="0"/></radialGradient>'
  const body = `
    <rect width="800" height="325" fill="url(#${p}-sky)"/>
    <circle cx="400" cy="285" r="135" fill="url(#${p}-glow)"/>
    <circle cx="400" cy="285" r="58" fill="#fed7aa"/>
    <g fill="#c084fc" opacity="0.45">
      <ellipse cx="190" cy="110" rx="95" ry="20"/><ellipse cx="260" cy="98" rx="70" ry="16"/>
      <ellipse cx="600" cy="140" rx="85" ry="18"/>
    </g>
    <g fill="#fb923c" opacity="0.6">
      <ellipse cx="520" cy="205" rx="110" ry="16"/><ellipse cx="220" cy="225" rx="80" ry="14"/>
    </g>
    <path d="M 0 325 Q 120 280 230 315 Q 320 290 400 318 Q 510 288 620 315 Q 720 292 800 320 L 800 340 L 0 340 Z" fill="#1e1b4b"/>
    <rect y="325" width="800" height="125" fill="url(#${p}-water)"/>
    <g fill="#fdba74" opacity="0.65">
      <ellipse cx="400" cy="345" rx="85" ry="6"/><ellipse cx="400" cy="368" rx="120" ry="7"/>
      <ellipse cx="400" cy="395" rx="160" ry="7"/><ellipse cx="400" cy="425" rx="190" ry="8"/>
    </g>
    <g fill="none" stroke="#1e1b4b" stroke-width="4" stroke-linecap="round">
      <path d="M 130 95 Q 142 80 154 95"/><path d="M 168 112 Q 178 100 188 112"/>
    </g>`
  return { defs, body }
}

const SCENES = {
  salon: sceneSalon,
  kitchen: sceneKitchen,
  desk: sceneDesk,
  car: sceneCar,
  rain: sceneRain,
  beach: sceneBeach,
  sunset: sceneSunset,
}

/**
 * Contenu SVG d'une démonstration dédiée (à placer dans un `<svg viewBox="0 0 800 450">`).
 * @param {{ lens?: object, cut?: number, width?: number, height?: number, prefix?: string }} opts
 */
export function lensDemoMarkup({ lens = null, cut = 0.5, width = DEMO_WIDTH, height = DEMO_HEIGHT, prefix = 'demo' } = {}) {
  const n = normalizeLens(lens)
  const split = !isDefaultLens(n)
  const info = demoInfo(n)
  const scene = SCENES[info.scene] || sceneSalon
  const { defs: sceneDefs, body: sceneBody } = scene(prefix)
  const geo = DEMO_FRAME
  const cutX = Math.round(width * Math.min(0.95, Math.max(0.05, Number(cut) || 0.5)))
  const scale = (width * 0.78) / geo.widthMm
  const transform = `translate(${r(width / 2)} ${r(height * 0.47)}) scale(${r(scale)})`

  let defs = sceneDefs + frameDefsMarkup(geo, prefix) + lensDefsMarkup(n, prefix)
  let layers = ''
  if (split) {
    defs += lensClipMarkup(geo, prefix)
    defs += `<clipPath id="${prefix}-clip-before"><rect x="0" y="0" width="${cutX}" height="${height}"/></clipPath>`
    defs += `<clipPath id="${prefix}-clip-after"><rect x="${cutX}" y="0" width="${Math.max(0, width - cutX)}" height="${height}"/></clipPath>`

    const before = lensBeforeMarkup(geo, n, prefix)
    const after = lensOverlayMarkup(geo, n, prefix)
    if (before) {
      layers += `<g clip-path="url(#${prefix}-clip-before)" data-demo-before="1">`
        + `<g transform="${transform}"><g clip-path="url(#${prefix}-lensclip)">${before}</g></g></g>`
    }
    if (after) {
      layers += `<g clip-path="url(#${prefix}-clip-after)" data-demo-after="1">`
        + `<g transform="${transform}"><g clip-path="url(#${prefix}-lensclip)">${after}</g></g></g>`
    }
  }

  // Verre équipé : les reflets génériques de la monture sont retirés pour que
  // le côté « Avec filtre » reste net (surtout pour l'anti-reflet).
  const frontParts = geo.parts.filter((part) => !part.behind && !(split && part.fill === 'glare'))
  const frame = `<g transform="${transform}" data-demo-frame="1">${framePartsMarkup(frontParts, geo, prefix)}</g>`

  let slider = ''
  if (split) {
    const sw = 2.4
    const handleR = 24
    const handleY = height * 0.86
    const labelH = 34
    const labelW = 148
    const labelFont = 15
    const labelY = 16
    const leftX = 18
    const rightX = width - 18 - labelW
    slider = `
      <g data-demo-compare="1" pointer-events="none">
        <line x1="${cutX}" y1="0" x2="${cutX}" y2="${height}" stroke="#111827" stroke-opacity="0.35" stroke-width="${sw * 2.2}"/>
        <line x1="${cutX}" y1="0" x2="${cutX}" y2="${height}" stroke="#ffffff" stroke-opacity="0.95" stroke-width="${sw}"/>
        <rect x="${leftX}" y="${labelY}" width="${labelW}" height="${labelH}" rx="${labelH / 2}" fill="rgba(0,0,0,0.58)"/>
        <text x="${leftX + labelW / 2}" y="${labelY + labelH * 0.68}" text-anchor="middle" font-size="${labelFont}" font-weight="600" fill="#ffffff" font-family="system-ui, sans-serif">Sans filtre</text>
        <rect x="${rightX}" y="${labelY}" width="${labelW}" height="${labelH}" rx="${labelH / 2}" fill="rgba(0,0,0,0.58)"/>
        <text x="${rightX + labelW / 2}" y="${labelY + labelH * 0.68}" text-anchor="middle" font-size="${labelFont}" font-weight="600" fill="#ffffff" font-family="system-ui, sans-serif">Avec filtre</text>
        <circle cx="${cutX}" cy="${handleY}" r="${handleR}" fill="rgba(0,0,0,0.22)"/>
        <circle cx="${cutX}" cy="${handleY}" r="${handleR * 0.78}" fill="#ffffff" stroke="#d1d5db" stroke-width="2"/>
        <text x="${cutX}" y="${handleY + handleR * 0.28}" text-anchor="middle" font-size="${handleR * 0.8}" fill="#374151" font-family="system-ui, sans-serif">⇄</text>
      </g>`
  }

  return `<defs>${defs}</defs>${sceneBody}${layers}${frame}${slider}`
}
