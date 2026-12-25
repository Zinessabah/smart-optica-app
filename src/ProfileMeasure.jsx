import { fetchWithTimeout } from './core/http'
import { useState, useRef, useCallback, useEffect } from 'react'
import { ArrowLeft, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react'
import { computeContainedImageRect, screenPointToImage } from './core/imageGeometry'
import PrecisionLoupe from './components/PrecisionLoupe'
import { calculatePantoscopicAngle, calculatePantoscopicAngleWithBase, isProfileMeasurementReady } from './core/profileGeometry'
import MeasureRuler from './components/MeasureRuler'
import { analyzeProfile } from './services/api'
import { getToken } from './services/auth'
import { seedFromProfile, evalClipTriangle, LATERAL_SPACING_MM } from './core/profileSeed'

// ── Poignée de drag DÉPORTÉE (design validé par Driss) ──
// Le point de mesure exact reste SUR la mire ; la poignée (octogone translucide)
// est ÉLOIGNÉE du point pour ne jamais masquer la visée, et reliée par un segment.
const HANDLE_R = 11.52      // rayon de l'octogone → ~23 px visibles (−20 % sur 14,4)
const HANDLE_HALF = 24      // demi-épaisseur de la zone tactile du point → 48 px
const HANDLE_OFFSET = 46    // distance point → centre de la poignée (px écran)
const HANDLE_GRAB = 22      // rayon de la zone tactile de la poignée → 44 px (inchangé : confort doigt)
const HANDLE_BOX = 140      // largeur de la boîte du marqueur (le point est au centre)
const IVORY = '#f6f4ee'     // fond ivoire (translucide)
const GOLD = '#c9a05a'      // couleur « échelle » du thème (var(--color-gold))
const HANDLE_SHADOW = { filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.6))' }

// Style d'un bouton d'outil — calqué sur l'écran facial (PupilMarker.btnStyle).
// `color` doit être une couleur hexa : on en dérive la teinte de fond à 12 %.
const toolBtnStyle = (isActive, color) => ({
  background: isActive ? `${color}20` : 'var(--color-border)',
  color: isActive ? color : 'var(--color-text-dim)',
  border: isActive ? `1.5px solid ${color}` : '1.5px solid transparent',
})

// Octogone régulier : sommets à 22,5° + k·45° (faces à plat, notre signature)
const octagonPoints = (r) => Array.from({ length: 8 }, (_, k) => {
  const a = ((22.5 + k * 45) * Math.PI) / 180
  return `${(r * Math.cos(a)).toFixed(2)},${(r * Math.sin(a)).toFixed(2)}`
}).join(' ')
const HANDLE_OCTAGON = octagonPoints(HANDLE_R)

// ── Marqueur « lentille de contact » du point CORNÉE (vertex index 0) ──
// UN SEUL ARC (jamais deux) : il suit la courbure de la cornée, son SOMMET est
// exactement sur le point de mesure, et il bombe vers le VERRE (côté verre).
// Rendu en BANDE FINE (Driss : « comme D1, mais l'arc beaucoup plus fin »).
const LENS_SPAN_H = HANDLE_R        // demi-hauteur du marqueur (= HANDLE_R) → marqueur VERTICAL
const LENS_ARC_R  = HANDLE_R * 2.9  // rayon APPARENT de la cornée à l'échelle du marqueur.
                                    // ⚠ CHOIX DE DESSIN uniquement : ce rayon n'entre dans
                                    // AUCUN calcul de mesure (aucun facteur empirique métrologique).
const LENS_ARC_W  = 1.8             // largeur de la bande en px — « beaucoup plus fin »
// Points de l'arc, sommet en (0,0) : x = R·cos φ − R (donc x = 0 au sommet),
// y = R·sin φ → l'arc s'ouvre vers +X, c'est-à-dire vers le verre après rotation.
const LENS_ARC_PTS = (() => {
  const phi = Math.asin(Math.min(1, LENS_SPAN_H / LENS_ARC_R))
  const n = 32
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = -phi + (2 * phi * i) / n
    const x = LENS_ARC_R * Math.cos(a) - LENS_ARC_R
    const y = LENS_ARC_R * Math.sin(a)
    return `${x.toFixed(2)},${y.toFixed(2)}`
  }).join(' ')
})()

// Distance vertex STANDARD (référence clinique des conversions de puissance).
// ⚠ Sert UNIQUEMENT à l'écartement de DÉPART des 2 poignées du vertex : elle n'entre dans
// aucun calcul de mesure — celle-ci reste (distance des 2 points × échelle réelle).
const VERTEX_START_MM = 12

// Hauteur de la LIGNE D'ŒIL sur une photo de profil. Les mires du clip latéral sont montées
// SUR la monture → elles marquent cette ligne ; l'échelle (mires) et le vertex
// (cornée → face arrière du verre) se mesurent tous deux à cette hauteur.
// ⚠ Constante PARTAGÉE par `defaultVerifyPts` et `defaultVertexPts` — une seule source.
const EYE_LINE_Y_RATIO = 0.40
// Un geste DÉLIBÉRÉ de placement, mesuré en pixels CLIENT. Le seuil de drag (3 px image) ne
// convient pas ici : sur une photo de 4032 px affichée dans ~1000 px il ne vaut que 0,74 px
// client, donc un simple frémissement de doigt sur un appui le franchit — et l'app affichait
// alors une échelle tirée des positions de départ (mesuré : 22,16 px/mm au lieu du tiret).
const SEUIL_PLACEMENT_CLIENT_PX = 6

// Délai maximum accordé à la détection des mires du profil (garde-fou CÔTÉ CLIENT).
// Mesuré sur une vraie photo : 0,9 s AVEC `scale_mm_per_px`.
// ⚠ Sans cette contrainte, l'endpoint `/api/analyze-profile` part en recherche exhaustive :
// il ne répond pas (> 60 s mesurées) et il BLOQUE le serveur (le handler fait du calcul
// CPU dans une coroutine, donc la boucle d'événements est immobilisée — `/health` devient
// injoignable). On n'appelle donc JAMAIS sans échelle.
const SEED_TIMEOUT_MS = 8000

// 4 chevrons fins = affordance « déplacer » (notre style, ≠ le ✥ plein d'OptiFest).
// Tracés dans un repère de référence r=18 puis mis à l'échelle → suivent toute
// modification de taille de l'octogone.
const CHEV = HANDLE_R / 18
const chev = (x1, y1, x2, y2, x3, y3) =>
  `M ${(x1 * CHEV).toFixed(2)} ${(y1 * CHEV).toFixed(2)} ` +
  `L ${(x2 * CHEV).toFixed(2)} ${(y2 * CHEV).toFixed(2)} ` +
  `L ${(x3 * CHEV).toFixed(2)} ${(y3 * CHEV).toFixed(2)}`
const HANDLE_CHEVRONS = [
  chev(-3.2, -8.6, 0, -12.2, 3.2, -8.6),
  chev(-3.2, 8.6, 0, 12.2, 3.2, 8.6),
  chev(-8.6, -3.2, -12.2, 0, -8.6, 3.2),
  chev(8.6, -3.2, 12.2, 0, 8.6, 3.2),
]

// Orientation par DÉFAUT des poignées — aucune automatique de positionnement, des
// directions fixes par famille (choix Driss) ; chaque poignée reste pivotable au
// double-tap si besoin.
//   · échelle (mires)   → à DROITE (0°)
//   · vertex            → HORIZONTAL et OPPOSÉ (point de gauche à gauche, l'autre à droite)
//   · sommet de l'angle → VERTICAL vers le haut (270°)
function defaultHandleAngle(type, i, pt, peers) {
  if (type === 'vertex') {
    if (!peers || peers.length < 2) return 0
    const ref = peers.reduce((s, p) => s + p.x, 0) / peers.length
    if (Math.abs(pt.x - ref) < 1e-6) return i % 2 === 0 ? 180 : 0
    return pt.x < ref ? 180 : 0
  }
  if (type === 'angle') return 270
  return 0
}

// Le point de mesure exact : réticule fin (croix + point), jamais masqué.
function pointReticle(color) {
  return (
    <>
      <line x1="-7.5" y1="0" x2="-3.5" y2="0" stroke={color} strokeWidth="1.3" strokeLinecap="round" />
      <line x1="3.5" y1="0" x2="7.5" y2="0" stroke={color} strokeWidth="1.3" strokeLinecap="round" />
      <line x1="0" y1="-7.5" x2="0" y2="-3.5" stroke={color} strokeWidth="1.3" strokeLinecap="round" />
      <line x1="0" y1="3.5" x2="0" y2="7.5" stroke={color} strokeWidth="1.3" strokeLinecap="round" />
      <circle r="1.7" fill={color} />
    </>
  )
}

// Poignée déportée dans N'IMPORTE QUELLE DIRECTION + segment de liaison.
// `dx`/`dy` = vecteur point → poignée (0,0 = octogone POSÉ SUR le point, sans segment).
// `angle` = orientation courante (deg), exposée en data-attribut pour la rotation.
function handleShape(color, isDragging, dx, dy, angle) {
  const onPoint = dx === 0 && dy === 0
  const len = Math.hypot(dx, dy)
  const ux = len ? dx / len : 0
  const uy = len ? dy / len : 0
  const segFrom = 9.5                        // juste après le réticule du point
  const segTo = len - HANDLE_R + 2           // jusqu'au bord de l'octogone
  return (
    <>
      {/* segment de liaison — seulement si la poignée est écartée */}
      {!onPoint && (
        <line x1={(ux * segFrom).toFixed(2)} y1={(uy * segFrom).toFixed(2)}
          x2={(ux * segTo).toFixed(2)} y2={(uy * segTo).toFixed(2)}
          stroke={color} strokeWidth="1.4" opacity="0.75" strokeLinecap="round" />
      )}
      {/* poignée : octogone translucide + chevrons (double-tap = rotation par 45°) */}
      <g transform={`translate(${dx} ${dy})`}
        {...(onPoint ? {} : { 'data-handle-rot': '1', 'data-handle-angle': String(angle) })}>
        {/* zone tactile de la poignée */}
        <circle r={HANDLE_GRAB} fill="none" pointerEvents="all" />
        <polygon points={HANDLE_OCTAGON} fill={IVORY} fillOpacity={isDragging ? 0.5 : 0.3}
          stroke={color} strokeWidth="2" strokeLinejoin="round" style={HANDLE_SHADOW} />
        {HANDLE_CHEVRONS.map((d, n) => (
          <path key={n} d={d} fill="none" stroke={color} strokeWidth="1.5"
            strokeLinecap="round" strokeLinejoin="round" />
        ))}
        <circle r="1.7" fill={color} />
      </g>
      {/* zone tactile du point (48 px) — le marqueur visuel est rendu séparément */}
      <rect x={-HANDLE_HALF} y={-HANDLE_HALF} width={2 * HANDLE_HALF} height={2 * HANDLE_HALF}
        fill="none" pointerEvents="all" />
    </>
  )
}

// Marqueur « cornée » — affiché AU POINT DE MESURE (vertex index 0), pas sur la poignée.
// UN SEUL ARC fin qui suit la courbure cornéenne ; son sommet est sur le point et il
// bombe vers le VERRE. `thetaDeg` oriente le marqueur sur l'axe du segment vertex
// (cornée → verre) : la cornée étant sur le plan vertical, l'arc se présente vertical.
function contactLensAtPoint(color, thetaDeg = 0) {
  return (
    <g transform={`rotate(${thetaDeg})`}>
      {/* trait principal TRÈS FIN + ombre portée (lisible sur photo claire) */}
      <polyline points={LENS_ARC_PTS} fill="none" stroke={color}
        strokeWidth={LENS_ARC_W} strokeLinecap="round" style={HANDLE_SHADOW} />
      {/* cœur clair : aspect « section de lentille » sans épaissir la bande */}
      <polyline points={LENS_ARC_PTS} fill="none" stroke={IVORY} strokeOpacity="0.5"
        strokeWidth={LENS_ARC_W * 0.5} strokeLinecap="round" />
      {/* point de mesure exact, au sommet de l'arc */}
      <circle r="1.7" fill={color} />
    </g>
  )
}

/**
 * Mesures latérales (profil D) — étape séparée après la capture de la photo.
 * Calibrage : 2 points cyan sur les mires latérales (25mm fixe) → échelle mm/px.
 * Angle pantoscopique : 2 segments reliés par un sommet dragable
 *   (🟠 extrémité branche — 🟡 SOMMET — 🔵 extrémité plan verre).
 * Vertex : segment vert cornée ↔ face arrière du verre.
 *
 * ⚠️ INDÉPENDANCE DE LA PHOTO FACIALE (décision Driss, 29/09/2026) : ce composant ne reçoit
 * AUCUNE échelle de la photo de face. L'échelle des mesures latérales est celle des mires du
 * clip (25,00 mm entre les 2 poignées cyan), et rien d'autre : les deux clichés sont pris à des
 * distances différentes, donc une échelle faciale ne peut pas valoir ici. La détection des mires
 * (`/api/analyze-profile`) est elle aussi indépendante : elle n'a pas besoin qu'on lui donne une
 * échelle pour fonctionner.
 */
export default function ProfileMeasure({ imageUrl, onCapture, onSkip, onBack }) {
  const [imageSize, setImageSize] = useState(null)
  const [error, setError] = useState(null)
  // Interrupteurs d'outils (Driss) : « les boutons doivent activer ET désactiver
  // les outils de mesures ». Au début des mesures latérales, SEULE l'Échelle est
  // active ; réglette, angle et vertex s'activent à la demande.
  const [toolOn, setToolOn] = useState({ scale: true, ruler: false, angle: false, vertex: false })

  // ── Calibrage 25mm (2 points sur les mires latérales) ──
  const [verifyLine, setVerifyLine] = useState([])
  // Les 2 poignées sont posées d'emblée à des positions PROVISOIRES (proportionnelles), le temps
  // que la détection réponde ou que l'utilisateur les ajuste. Tant que ni l'une ni l'autre n'a eu
  // lieu, leur écartement ne mesure RIEN : afficher une échelle serait un nombre inventé.
  // Mesuré sur une photo de 4032 px de large : poignées de départ à 0,43 et 0,57 de la largeur
  // → 564 px → « 22,56 px/mm » annoncés, contre 16,11 px/mm pour les vraies mires (403 px) :
  // un facteur 1,40 d'écart, et aucune indication que le nombre ne valait rien.
  const [verifyMeasured, setVerifyMeasured] = useState(false)   // le backend a posé les marqueurs
  // Index des marqueurs que l'utilisateur a VRAIMENT déplacés (geste délibéré, cf. seuil ci-dessus).
  // Il en faut TROIS : le placement manuel consiste à amener les 3 marqueurs sur les 3 mires du
  // triangle, donc un frémissement sur un seul ne peut pas produire une figure qui vaille le clip.
  const [placed, setPlaced] = useState([])
  // Index des points d'ANGLE réellement posés (geste délibéré). Tant qu'ils ne le sont pas, l'app
  // affiche le tiret : les positions de départ ne mesurent rien — même règle que l'échelle.
  const [anglePlaces, setAnglePlaces] = useState([])
  // ── Les 3 mires du clip forment un triangle ISOCÈLE (base 25,00 mm, pattes 20,3039 mm) ──
  // La BASE est le côté le plus long — 25,00 > 20,30 par construction — donc c'est la GÉOMÉTRIE
  // qui décide quel couple porte la métrologie, jamais l'ordre de pose : l'utilisateur peut poser
  // ses 3 marqueurs dans n'importe quel ordre.
  // L'écart du rapport au triangle théorique (1,2313) VÉRIFIE que les 3 marqueurs sont bien sur
  // les mires — c'est exactement ce que 2 points ne peuvent pas faire, tout écartement valant
  // 25 mm par définition. Tolérance et définition identiques à celles du détecteur.
  const triangle = evalClipTriangle(verifyLine)
  const verifyResult = (() => {
    if (verifyLine.length < 2) return null
    const basePx = triangle
      ? triangle.basePx
      : Math.hypot(verifyLine[1].x - verifyLine[0].x, verifyLine[1].y - verifyLine[0].y)
    if (!(basePx > 0)) return null
    return { px: Math.round(basePx), impliedScale: LATERAL_SPACING_MM / basePx }
  })()
  // L'échelle latérale vient des mires latérales, UNIQUEMENT, et seulement quand elles ont été
  // MESURÉES : soit posées par le détecteur (il a vérifié le triangle), soit les 3 marqueurs placés
  // par l'utilisateur ET formant un triangle conforme. Aucun repli sur une échelle de la photo de
  // face, ni sur un écartement provisoire : ce serait une échelle fausse de 20 à 50 % sans signal.
  const handlesMeasured = verifyMeasured
    || (placed.length >= 3 && triangle !== null && triangle.coherent)
  const effectiveScale = handlesMeasured && verifyResult ? verifyResult.impliedScale : null

  // ── Référence MESURÉE de la branche : la droite des 2 mires BASSES ──
  // Les mires du clip sont montées dans l'axe avant-arrière de la branche : cette droite EST donc
  // la branche, mesurée sur la photo. Elle ne vaut que si les marqueurs ont été MESURÉS — la même
  // porte que l'échelle : une direction provisoire donnerait un angle pantoscopique inventé.
  const baseMesuree = (() => {
    if (!handlesMeasured) return null
    if (triangle && verifyLine.length >= 3) {
      return [verifyLine[triangle.baseIndexes[0]], verifyLine[triangle.baseIndexes[1]]]
    }
    return verifyLine.length === 2 ? [verifyLine[0], verifyLine[1]] : null
  })()
  // Points demandés à l'outil d'angle : 2 (la ligne du verre seule) quand la branche est mesurée,
  // 3 (branche + sommet + verre) sinon — le repli reste exactement l'ancien outil.
  const anglePtsRequis = baseMesuree ? 2 : 3

  // ── Angle pantoscopique : 3 points (extrémité A, SOMMET, extrémité B) ──
  const [anglePts, setAnglePts] = useState([])   // [{x,y} ×3]
  // ── Vertex : cornée ↔ face arrière verre ──
  const [vertexLine, setVertexLine] = useState([])

  const dragRef = useRef(null)
  const lastDragEndRef = useRef(0)
  // Double-tap sur un octogone : { key, time } du dernier tap (rotation 45°)
  const lastTapRef = useRef({ key: null, time: 0 })
  const containerRef = useRef(null)
  const [vertexNeedsCompute, setVertexNeedsCompute] = useState(false)
  // Poignée en cours de déplacement → pastille plus opaque (repère visuel)
  const [draggingPt, setDraggingPt] = useState(null)
  // Orientation choisie par l'utilisateur, par poignée : { 'vertex-0': 135, ... }
  // Absent = sens automatique (horizontal, opposé pour les couples, bascule aux bords).
  const [handleAngles, setHandleAngles] = useState({})

  const getDisplayRect = useCallback(() => {
    if (!containerRef.current || !imageSize) return null
    return computeContainedImageRect(
      containerRef.current.clientWidth,
      containerRef.current.clientHeight,
      imageSize.width,
      imageSize.height,
    )
  }, [imageSize])

  // ── Dispositions par défaut des poignées créées par les boutons d'outil ──
  // (Driss : « en appuyant sur le bouton tu actives toutes les poignées au lieu
  // d'une par une »). Elles apparaissent groupées puis se déplacent au doigt.
  const defaultAnglePts = useCallback(() => {
    if (!imageSize) return []
    const { width: w, height: h } = imageSize
    // Branche MESURÉE : la ligne du verre part PERPENDICULAIRE à la base mesurée et centrée sur
    // elle — c'est la géométrie attendue (pantoscopie nulle), donc le meilleur point de départ
    // pour l'ajuster du doigt. Ce n'est PAS une mesure : tant que les points n'ont pas été posés,
    // l'app affiche le tiret (règle : jamais un nombre qui n'en est pas une).
    if (baseMesuree) {
      const [b0, b1] = baseMesuree
      const mx = (b0.x + b1.x) / 2
      const my = (b0.y + b1.y) / 2
      const n = Math.hypot(b1.x - b0.x, b1.y - b0.y) || 1
      const ux = -(b1.y - b0.y) / n          // perpendiculaire à la base
      const uy = (b1.x - b0.x) / n
      const demi = Math.max(60, n * 0.5)     // longueur visible, proportionnelle à la base
      return [
        { x: Math.round(mx - ux * demi), y: Math.round(my - uy * demi) },
        { x: Math.round(mx + ux * demi), y: Math.round(my + uy * demi) },
      ]
    }
    return [
      { x: Math.round(w * 0.62), y: Math.round(h * 0.42) },  // 🟠 extrémité sur la branche
      { x: Math.round(w * 0.50), y: Math.round(h * 0.42) },  // 🟣 sommet (charnière)
      { x: Math.round(w * 0.50), y: Math.round(h * 0.55) },  // 🔵 extrémité sur le plan du verre
    ]
  }, [imageSize, baseMesuree])

  // ── Amorçage depuis le BACKEND ──
  // Les 2 mires du clip latéral sont détectées dans la photo de profil : on pose les 2
  // poignées de l'échelle DESSUS (l'échelle est juste d'emblée, plus rien à tirer), et leur
  // hauteur moyenne donne la LIGNE D'ŒIL du vertex (les mires sont montées sur la monture).
  const [seedStatus, setSeedStatus] = useState('idle')  // idle | loading | done | failed
  const [seed, setSeed] = useState(null)   // { markers, eyeLine, centerX } — état : les défauts en dépendent
  const seedTriedRef = useRef(false)       // un seul essai par photo
  const poseManuelleRef = useRef(false)   // l'utilisateur a posé ses marqueurs lui-même → aucun automatisme
  // ── DIAGNOSTIC, sur demande seulement (`?diag=1`) ──
  // Il existe parce que quatre correctifs successifs n'ont rien changé à l'écran de Driss : devant
  // « la mesure est bonne mais l'écran dit autre chose », il faut VOIR la chaîne complète telle que
  // la voit l'appareil — version servie, espace de coordonnées de la photo, réponse du service,
  // verdict d'amorçage, positions réelles des marqueurs, valeur affichée. Sur un iPad il n'y a pas
  // de console : sans cette ligne, tout diagnostic se fait à l'aveugle. Invisible par défaut.
  const SHOW_DIAG = typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).has('diag')
  const [diag, setDiag] = useState({ tag: 'd5', etape: 'départ' })

  // ── Écartement de DÉPART des 2 poignées du vertex ──
  // Ce n'est PAS une mesure : l'utilisateur pose ensuite les 2 points sur la cornée puis
  // sur la face arrière du verre. Ancien défaut : `w/2 ± 30` en pixels IMAGE → sur une
  // photo de 4032 px les 2 repères n'étaient écartés que d'une douzaine de px à l'écran,
  // donc CONFONDUS (on ne distinguait pas les 2 points).
  //   • échelle connue  → distance vertex STANDARD (12 mm) convertie par l'échelle RÉELLE :
  //     la valeur affichée au départ est donc plausible, et les 2 repères sont distincts ;
  //   • échelle inconnue → repli proportionnel : 14 % de la largeur, la convention des
  //     2 poignées de l'échelle (0,43 / 0,57).
  const vertexStartHalfPx = useCallback(() => {
    if (!imageSize) return 0
    const half = effectiveScale && effectiveScale > 0
      ? VERTEX_START_MM / effectiveScale / 2
      : imageSize.width * 0.07
    // borne : les 2 points restent dans le cadre
    return Math.round(Math.min(half, imageSize.width * 0.40))
  }, [imageSize, effectiveScale])

  const defaultVertexPts = useCallback(() => {
    if (!imageSize) return []
    const w = imageSize.width, h = imageSize.height
    const half = vertexStartHalfPx()
    // Hauteur : LIGNE D'ŒIL réelle (mires détectées par le backend) si on l'a, sinon le
    // repli proportionnel. Abscisse : centrée sur le clip, donc sur l'œil, si détecté.
    const y = seed ? seed.eyeLine : Math.round(h * EYE_LINE_Y_RATIO)
    const cx = seed ? seed.centerX : w / 2
    return [
      { x: Math.round(cx - half), y },
      { x: Math.round(cx + half), y },
    ]
  }, [imageSize, vertexStartHalfPx, seed])

  // Les 3 marqueurs du clip (les 3 mires d'un côté) : c'est leur figure qui donne l'échelle.
  // Positions de départ à amener sur les 3 mires — le triangle provisoire a la FORME du clip
  // (base 25 mm, surélevée à 16/25 de la base au-dessus de son milieu) mais son écartement ne
  // mesure rien tant que les 3 n'ont pas été placés (cf. `handlesMeasured`).
  const defaultVerifyPts = useCallback(() => {
    if (!imageSize) return []
    const { width: w, height: h } = imageSize
    const y = Math.round(h * EYE_LINE_Y_RATIO)
    const base = Math.round(w * 0.14)
    const x0 = Math.round(w * 0.43)
    return [
      { x: x0, y },
      { x: x0 + base, y },
      { x: Math.round(x0 + base / 2), y: y - Math.round((base * 16) / 25) },
    ]
  }, [imageSize])

  // Marqueurs déduits d'un amorçage : la base (25 mm) + la surélevée quand le détecteur l'a
  // établie. Sans elle, on garde 2 marqueurs — utilisable, mais sans contrôle possible.
  const markersFromSeed = useCallback((s) => (
    s?.raised ? [...s.markers, s.raised] : (s?.markers || [])
  ), [])

  const toImageCoords = useCallback((clientX, clientY) => {
    if (!containerRef.current || !imageSize) return null
    return screenPointToImage(
      clientX,
      clientY,
      containerRef.current.getBoundingClientRect(),
      getDisplayRect(),
      imageSize,
    )
  }, [getDisplayRect, imageSize])

  // ── Chargement de l'image ──
  useEffect(() => {
    const img = new Image()
    img.onload = () => setImageSize({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => setError('Image de profil illisible')
    img.src = imageUrl
  }, [imageUrl])

  const allAngleDone = anglePts.length >= anglePtsRequis

  // ── Les marqueurs de l'échelle : la DÉTECTION d'abord, le provisoire seulement à défaut ──
  // Règle explicite, sans comparaison de tableaux : tant que l'utilisateur n'a pas posé ses
  // marqueurs lui-même, l'automatisme place la DÉTECTION quand elle existe et les positions
  // provisoires sinon. Un provisoire ne peut donc jamais écraser une détection.
  // (Avant, un `autoVerifyRef` comparait des tableaux sérialisés : l'effet de remise à zéro —
  // déclaré APRÈS celui-ci, et rejoué deux fois par StrictMode en dev — repassait avec `seed` à
  // null et replaçait le provisoire sur une détection réussie. Mesure : marqueurs à 1734/2298 px
  // (0,43 et 0,57 × 4032 → 22,56 px/mm) alors que le service avait rendu les mires.)
  useEffect(() => {
    if (!toolOn.scale || !imageSize || verifyLine.length > 0 || poseManuelleRef.current) return
    setVerifyLine(seed ? markersFromSeed(seed) : defaultVerifyPts())
  }, [toolOn.scale, verifyLine.length, imageSize, defaultVerifyPts, seed, markersFromSeed])

  // ── Détection des mires du clip (une seule fois par photo) ──
  // L'endpoint est INDÉPENDANT de la photo faciale : il mesure l'échelle sur les mires
  // latérales, et tient en ~1 s sans qu'on lui donne quoi que ce soit (le garde-fou
  // SEED_TIMEOUT_MS reste là par prudence, il ne devait protéger que de l'ancien endpoint qui
  // pouvait bloquer > 60 s).
  useEffect(() => {
    if (!imageUrl || !imageSize || seedTriedRef.current) return
    seedTriedRef.current = true
    setSeedStatus('loading')
    setDiag(d => ({ ...d, etape: 'requête' }))
    let alive = true
    const timer = setTimeout(() => { if (alive) setSeedStatus('failed') }, SEED_TIMEOUT_MS)

    ;(async () => {
      try {
        const blob = await (await fetchWithTimeout(imageUrl)).blob()
        const result = await analyzeProfile(blob)
        if (!alive) return
        setDiag(d => ({
          ...d, etape: 'réponse',
          rep: `${result.width}x${result.height}`,
          mires: (result.lateral_markers || []).length,
          sur: result.lateral_raised ? 'oui' : 'non',
          echelle: result.scale_mm_per_px,
        }))
        const found = seedFromProfile(result, imageSize)
        if (!found.ok) {
          setDiag(d => ({ ...d, verdict: found.reason }))
          setSeedStatus('failed'); return
        }
        setDiag(d => ({
          ...d, verdict: 'ok',
          deplacement: poseManuelleRef.current ? 'utilisateur (conservé)' : 'appliqué',
        }))
        setSeed(found)
        // Les marqueurs vont sur les mires DÉTECTÉES : l'écartement devient une mesure.
        setVerifyMeasured(true)
        setSeedStatus('done')
        // …sauf si l'utilisateur a déjà posé les siens : son geste est une mesure, il prime.
        setVerifyLine(prev => (poseManuelleRef.current ? prev : markersFromSeed(found)))
      } catch (err) {
        // Le motif exact compte : « échec réseau » ne dit pas si le service a répondu 500, renvoyé
        // du HTML (mauvais proxy) ou si rien n'est parti. L'API lève le détail du serveur
        // (ou « Analyse du profil : <statut> » à défaut), avec err.status renseigné.
        if (alive) {
          setDiag(d => ({ ...d, etape: `échec — ${(err && err.message) || err}` }))
          setSeedStatus('failed')
        }
      } finally {
        clearTimeout(timer)
      }
    })()

    return () => { alive = false; clearTimeout(timer) }
  }, [imageUrl, imageSize, markersFromSeed])

  // ── Vertex auto-placé quand l'angle est fait ──
  useEffect(() => {
    if (allAngleDone && vertexLine.length === 0 && imageSize) {
      setVertexLine(defaultVertexPts())
      setVertexNeedsCompute(true)
    }
  }, [allAngleDone, vertexLine.length, imageSize, defaultVertexPts])

  // ── Vertex → API backend (distance pure, sans correction) ──
  const [vertexMm, setVertexMm] = useState(null)
  const [vertexLoading, setVertexLoading] = useState(false)
  const [vertexError, setVertexError] = useState(null)
  const [vertexAdjusted, setVertexAdjusted] = useState(false)
  const vertexRequestRef = useRef(0)

  const computeVertexFromAPI = useCallback(async () => {
    if (vertexLine.length < 2 || !effectiveScale) return
    const requestId = ++vertexRequestRef.current
    setVertexLoading(true)
    setVertexError(null)
    setVertexMm(null)
    try {
      const token = typeof localStorage !== 'undefined' ? getToken() : null
      const res = await fetchWithTimeout('/api/compute-vertex', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          cornea_x: vertexLine[0].x, cornea_y: vertexLine[0].y,
          lens_back_x: vertexLine[1].x, lens_back_y: vertexLine[1].y,
          scale_mm_per_px: effectiveScale,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || `Erreur vertex HTTP ${res.status}`)
      if (requestId === vertexRequestRef.current) setVertexMm(data.vertex_distance_mm)
    } catch (error) {
      if (requestId === vertexRequestRef.current) setVertexError(error.message || 'Calcul vertex impossible')
    } finally {
      if (requestId === vertexRequestRef.current) setVertexLoading(false)
    }
  }, [vertexLine, effectiveScale])

  useEffect(() => {
    if (vertexLine.length === 2 && vertexNeedsCompute) {
      setVertexNeedsCompute(false)
      computeVertexFromAPI()
    }
  }, [vertexLine, vertexNeedsCompute, computeVertexFromAPI])

  // ── Loupe de précision pendant le glissement d'une poignée ──
  // Elle se centre sur LE POINT MESURÉ, jamais sur le doigt : pour le sommet de l'angle,
  // l'octogone est DÉPORTÉ (HANDLE_OFFSET) — le doigt tient l'octogone et le point est
  // ailleurs. Centrer sur le doigt montrerait à côté de la mesure.
  const ANGLE_COLORS = ['#f59e0b', '#a78bfa', '#3b9eff']   // branche · sommet · plan du verre
  const ANGLE_LABELS = ['Branche', 'Sommet', 'Plan verre']   // courts : la bulle les tronque sinon
  const loupeSrc = draggingPt
    ? ({ verify: verifyLine, angle: anglePts, vertex: vertexLine }[draggingPt.type] || [])[draggingPt.i]
    : null
  const loupeColor = draggingPt
    ? (draggingPt.type === 'angle'
      ? ANGLE_COLORS[draggingPt.i]
      : draggingPt.type === 'verify' ? '#22d3ee' : '#10b981')
    : null
  const loupeLabel = draggingPt
    ? (draggingPt.type === 'angle' ? ANGLE_LABELS[draggingPt.i]
      : draggingPt.type === 'verify' ? 'Échelle' : 'Vertex')
    : null

  const allDone = isProfileMeasurementReady(anglePts, vertexLine, vertexMm, vertexLoading, vertexAdjusted, anglePtsRequis)

  // ── Drag & drop des poignées (data-pt-type + data-pt-index) ──
  const handlePointerDown = useCallback((e) => {
    const ep = e.target.closest('[data-pt-type]')
    if (!ep || !imageSize) return
    e.preventDefault()
    e.stopPropagation()
    const ptType = ep.dataset.ptType
    const index = parseInt(ep.dataset.ptIndex)
    // Rotation : un double-tap sur l'octogone le fait pivoter de 45°, poignée par poignée
    const rotEl = e.target.closest('[data-handle-rot]')
    const rotKey = rotEl ? `${ptType}-${index}` : null
    const rotFrom = rotEl ? Number(rotEl.dataset.handleAngle || 0) : 0
    let moved = false
    const setter = { verify: setVerifyLine, angle: setAnglePts, vertex: setVertexLine }[ptType]
    if (!setter) return
    if (ptType === 'vertex') {
      vertexRequestRef.current += 1
      setVertexLoading(false)
      setVertexMm(null)
      setVertexError(null)
      setVertexAdjusted(false)
    }
    const startImg = toImageCoords(e.clientX, e.clientY)
    if (!startImg) return

    setDraggingPt({ type: ptType, i: index })
    setter(prev => {
      const orig = prev[index]; if (!orig) return prev
      dragRef.current = { setter, index, startImg, oX: orig.x, oY: orig.y,
                          startClient: { x: e.clientX, y: e.clientY } }
      return prev
    })
    const onMove = (ev) => {
      const d = dragRef.current; if (!d) return
      const currentImg = toImageCoords(ev.clientX, ev.clientY)
      if (!currentImg) return
      const dx = currentImg.x - d.startImg.x
      const dy = currentImg.y - d.startImg.y
      // Seuil de 3 px (image) : au-delà on considère que c'est un vrai drag
      if (Math.hypot(dx, dy) > 3) { d.moved = true; moved = true }
      // Une poignée de l'échelle DÉLIBÉRÉMENT déplacée devient une mesure de l'utilisateur — et il
      // en faut deux (les 2 mires). Le geste se juge en pixels CLIENT : le seuil ci-dessus (3 px
      // image) vaut moins d'un pixel client sur une photo de 4032 px, donc un frémissement de doigt
      // le franchissait et l'app affichait une échelle tirée des positions de départ.
      if (d.setter === setVerifyLine && d.startClient &&
          Math.hypot(ev.clientX - d.startClient.x, ev.clientY - d.startClient.y)
          > SEUIL_PLACEMENT_CLIENT_PX) {
        poseManuelleRef.current = true   // geste délibéré : l'automatisme ne touchera plus à ses marqueurs
        setPlaced(p => (p.includes(d.index) ? p : [...p, d.index]))
      }
      // Un point d'ANGLE délibérément déplacé : la ligne du verre devient une mesure de l'utilisateur.
      if (d.setter === setAnglePts && d.startClient &&
          Math.hypot(ev.clientX - d.startClient.x, ev.clientY - d.startClient.y)
          > SEUIL_PLACEMENT_CLIENT_PX) {
        setAnglePlaces(p => (p.includes(d.index) ? p : [...p, d.index]))
      }
      const nx = Math.round(Math.max(0, Math.min(imageSize.width, d.oX + dx)))
      const ny = Math.round(Math.max(0, Math.min(imageSize.height, d.oY + dy)))
      d.setter(prev => { const n = [...prev]; n[d.index] = { x: nx, y: ny }; return n })
    }
    const onUp = () => {
      const wasVertex = dragRef.current?.setter === setVertexLine
      // Si un vrai déplacement a eu lieu, marquer l'instant pour neutraliser le clic suivant
      if (moved) lastDragEndRef.current = Date.now()
      // Double-tap sur l'octogone sans déplacement → rotation de 45° (par poignée)
      if (rotKey && !moved) {
        const now = Date.now()
        const prev = lastTapRef.current
        if (prev.key === rotKey && now - prev.time < 400) {
          lastTapRef.current = { key: null, time: 0 }
          setHandleAngles(a => ({ ...a, [rotKey]: (rotFrom + 45) % 360 }))
        } else {
          lastTapRef.current = { key: rotKey, time: now }
        }
      }
      dragRef.current = null
      setDraggingPt(null)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      if (wasVertex) {
        setVertexAdjusted(true)
        setVertexNeedsCompute(true)
      }
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }, [imageSize, toImageCoords])

  // ── Barre d'outils : chaque bouton ACTIVE / DÉSACTIVE son outil de mesure ──
  // Activer l'angle ou le vertex crée ses poignées d'un coup si elles n'existent
  // pas encore (Driss) ; les mesures déjà calculées sont conservées quand on
  // masque un outil, seul l'affichage change.
  const toggleTool = useCallback((tool) => {
    const turningOn = !toolOn[tool]
    setToolOn(prev => ({ ...prev, [tool]: !prev[tool] }))
    if (!turningOn) return
    // À l'activation, chaque outil crée TOUTES ses poignées d'un coup (Driss)
    // Activer l'outil repose les marqueurs : ceux de la DÉTECTION quand elle existe, le provisoire sinon.
    if (tool === 'scale' && verifyLine.length === 0) {
      setVerifyLine(seed ? markersFromSeed(seed) : defaultVerifyPts())
    }
    if (tool === 'angle' && anglePts.length === 0) setAnglePts(defaultAnglePts())
    if (tool === 'vertex' && vertexLine.length === 0) {
      setVertexLine(defaultVertexPts())
      setVertexNeedsCompute(true)
    }
  }, [toolOn, verifyLine.length, anglePts.length, vertexLine.length, defaultVerifyPts, defaultAnglePts, defaultVertexPts, seed, markersFromSeed])

  // ── Clic sur l'image : pose un point pour le 1er outil ACTIF encore incomplet ──
  const handleImageClick = useCallback((e) => {
    if (!imageSize) return
    // Un drag vient de se terminer (< 300 ms) : le relâchement ne doit pas ajouter un point
    if (Date.now() - lastDragEndRef.current < 300) return
    if (e.target.closest('[data-pt-type]')) return
    const mapped = toImageCoords(e.clientX, e.clientY)
    if (!mapped) return
    const pt = { x: Math.round(mapped.x), y: Math.round(mapped.y) }
    if (toolOn.scale && verifyLine.length < 3) {
      poseManuelleRef.current = true   // marqueur posé à la main
      setVerifyLine(prev => [...prev, pt])
      return
    }
    if (toolOn.angle && anglePts.length < anglePtsRequis) {
      setAnglePlaces(p => [...p, anglePts.length])   // point posé à la main
      setAnglePts(prev => [...prev, pt])
      return
    }
    if (toolOn.vertex && vertexLine.length < 2) {
      setVertexLine(prev => [...prev, pt])
      setVertexAdjusted(true)
      setVertexNeedsCompute(true)
    }
  }, [imageSize, toolOn, verifyLine.length, anglePts.length, anglePtsRequis, vertexLine.length, toImageCoords])

  // ── Angle pantoscopique : écart à 90° de l'angle entre les 2 segments ──
  // Le plan du verre est perpendiculaire à la branche → angle brut ≈ 90°.
  // La pantoscopie est la DÉVIATION par rapport à cette perpendiculaire.
  // Pantoscopie : la référence est la branche MESURÉE quand elle existe (droite des 2 mires
  // basses), sinon les 3 points posés à la main. Et elle n'est affichée que si les points ont été
  // POSÉS — les positions par défaut ne mesurent rien (même règle que l'échelle).
  const pantoscopicBrut = baseMesuree
    ? calculatePantoscopicAngleWithBase(anglePts, baseMesuree)
    : calculatePantoscopicAngle(anglePts)
  const pantoscopic = anglePlaces.length >= anglePtsRequis ? pantoscopicBrut : null

  // ── Changement de MODE de l'outil d'angle ──
  // Dès que la détection arrive, la branche devient MESURÉE : l'outil passe de 3 points
  // (branche + sommet + verre) à 2 (verre seul). Les points en place ne veulent plus dire la même
  // chose — on les repose dans le nouveau mode plutôt que de les réinterpréter.
  const modeAngleRef = useRef(null)
  useEffect(() => {
    if (modeAngleRef.current === null) { modeAngleRef.current = anglePtsRequis; return }
    if (modeAngleRef.current === anglePtsRequis) return
    modeAngleRef.current = anglePtsRequis
    setAnglePts(defaultAnglePts())
    setAnglePlaces([])
  }, [anglePtsRequis, defaultAnglePts])

  // ── Remise à zéro d'une mesure (poignées, gestes, vertex) ──
  // `detectionRetenue` = la détection qui reste valable : ses marqueurs vont être REPOSÉS sur les
  // mires détectées, donc l'échelle reste légitime ; sans elle, elle retombe au tiret.
  const resetMesure = useCallback((detectionRetenue) => {
    vertexRequestRef.current += 1
    setVertexLoading(false)
    setVerifyLine([]); setAnglePts([]); setVertexLine([]); setHandleAngles({})
    setVertexMm(null); setVertexError(null); setVertexAdjusted(false)
    setVerifyMeasured(!!detectionRetenue); setPlaced([]); setAnglePlaces([])
    poseManuelleRef.current = false   // « Refaire » réarme les automatismes (détection comprise)
    setToolOn({ scale: true, ruler: false, angle: false, vertex: false })
  }, [])
  const resetMeasure = useCallback(() => resetMesure(seed), [resetMesure, seed])

  // ── NOUVELLE photo : tout repart de ZÉRO, détection comprise ──
  // Sans ça, l'état de la photo précédente survivait au changement de cliché ET `seedTriedRef`
  // restait vrai : la nouvelle photo n'était JAMAIS analysée. On voyait donc les marqueurs de
  // l'ancienne (à côté des mires) et une échelle qui ne mesurait plus rien — les 22,56 px/mm
  // constatés par Driss. Reproduit par un test : la 2e photo ne déclenchait aucun appel.
  useEffect(() => {
    seedTriedRef.current = false
    setSeed(null)
    setSeedStatus('idle')
    resetMesure(null)
  }, [imageUrl, resetMesure])

  // ── Validation ──
  const confirm = useCallback(() => {
    onCapture({
      width: imageSize?.width || 0, height: imageSize?.height || 0,
      lateral_markers: verifyLine.length >= 2 ? verifyLine.map((p) => [p.x, p.y]) : null,
      // La BRANCHE : la référence MESURÉE quand elle existe (droite des 2 mires basses), sinon la
      // branche posée à la main (points 0 et 1 du mode 3 points).
      temple_markers: baseMesuree
        ? [[baseMesuree[0].x, baseMesuree[0].y], [baseMesuree[1].x, baseMesuree[1].y]]
        : (anglePts.length >= 3 ? [[anglePts[0].x, anglePts[0].y], [anglePts[1].x, anglePts[1].y]] : null),
      vertex_markers: vertexLine.length === 2 ? [[vertexLine[0].x, vertexLine[0].y], [vertexLine[1].x, vertexLine[1].y]] : null,
      // Rien plutôt qu'un zéro : un 0° ferait passer une position par défaut pour une mesure.
      pantoscopic_angle: pantoscopic,
      vertex_distance: vertexMm,
      manual: true, face_detected: false,
      scale_mm_per_px: effectiveScale || 0,
    })
  }, [imageSize, verifyLine, anglePts, baseMesuree, vertexLine, pantoscopic, vertexMm, effectiveScale, onCapture])

  // ── Rendu SVG ──
  const toPct = (v, d) => `${(v / d) * 100}%`

  const renderLines = () => {
    if (!imageSize) return null
    return (
      <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 10 }}>
        {/* Ligne de calibrage cyan — fine, tirets longs (outil « échelle ») */}
        {toolOn.scale && verifyLine.length >= 2 && (
          <>
            {/* La BASE (25,00 mm) est tracée plus franchement : c'est elle qui porte la métrologie,
                et la couleur le dit sans avoir à poser la question. */}
            {(() => {
              const [bi, bj] = triangle ? triangle.baseIndexes : [0, 1]
              return (
                <line x1={toPct(verifyLine[bi].x, imageSize.width)} y1={toPct(verifyLine[bi].y, imageSize.height)}
                  x2={toPct(verifyLine[bj].x, imageSize.width)} y2={toPct(verifyLine[bj].y, imageSize.height)}
                  stroke="#22d3ee" strokeWidth="1.8" strokeLinecap="round" opacity="0.9" />
              )
            })()}
            {/* Les 2 autres côtés du triangle (mire surélevée ↔ les deux basses) : tracés dès que
                le 3e marqueur existe, ils sont le contrôle visuel du placement. */}
            {triangle && [[0, 1], [0, 2], [1, 2]]
              .filter(([i, j]) => !triangle.baseIndexes.includes(i) || !triangle.baseIndexes.includes(j))
              .map(([i, j]) => (
                <line key={`arete-${i}-${j}`}
                  x1={toPct(verifyLine[i].x, imageSize.width)} y1={toPct(verifyLine[i].y, imageSize.height)}
                  x2={toPct(verifyLine[j].x, imageSize.width)} y2={toPct(verifyLine[j].y, imageSize.height)}
                  stroke="#c084fc" strokeWidth="1.4" strokeLinecap="round" opacity="0.75"
                  strokeDasharray="6 4" />
              ))}
          </>
        )}
        {/* Angle. Deux modes :
            · branche POSÉE (3 points) → segment orange (branche) puis bleu (verre) au sommet ;
            · branche MESURÉE (2 points) → LA LIGNE DU VERRE en bleu, et la branche tracée en
              orange POINTILLÉ depuis les mires : elle n'est pas posée, elle est mesurée. */}
        {toolOn.angle && anglePts.length >= 2 && (
          <>
            {anglePts.length >= 3 ? (
              <>
                <line x1={toPct(anglePts[0].x, imageSize.width)} y1={toPct(anglePts[0].y, imageSize.height)}
                  x2={toPct(anglePts[1].x, imageSize.width)} y2={toPct(anglePts[1].y, imageSize.height)}
                  stroke="#f59e0b" strokeWidth="1.8" strokeLinecap="round" opacity="0.85" />
                <line x1={toPct(anglePts[1].x, imageSize.width)} y1={toPct(anglePts[1].y, imageSize.height)}
                  x2={toPct(anglePts[2].x, imageSize.width)} y2={toPct(anglePts[2].y, imageSize.height)}
                  stroke="#3b9eff" strokeWidth="1.8" strokeLinecap="round" opacity="0.85" />
              </>
            ) : (
              <>
                <line x1={toPct(anglePts[0].x, imageSize.width)} y1={toPct(anglePts[0].y, imageSize.height)}
                  x2={toPct(anglePts[1].x, imageSize.width)} y2={toPct(anglePts[1].y, imageSize.height)}
                  stroke="#3b9eff" strokeWidth="1.8" strokeLinecap="round" opacity="0.9" />
                {baseMesuree && (() => {
                  const [b0, b1] = baseMesuree
                  const dx = b1.x - b0.x
                  const dy = b1.y - b0.y
                  const n = Math.hypot(dx, dy) || 1
                  const ext = Math.max(imageSize.width, imageSize.height)
                  const ux = dx / n
                  const uy = dy / n
                  return (
                    <line
                      x1={toPct(b0.x - ux * ext, imageSize.width)} y1={toPct(b0.y - uy * ext, imageSize.height)}
                      x2={toPct(b1.x + ux * ext, imageSize.width)} y2={toPct(b1.y + uy * ext, imageSize.height)}
                      stroke="#f59e0b" strokeWidth="1.6" strokeLinecap="round" opacity="0.7"
                      strokeDasharray="10 6" />
                  )
                })()}
                {/* Valeur, au milieu de la ligne du verre */}
                {pantoscopic !== null && (
                  <text
                    x={toPct((anglePts[0].x + anglePts[1].x) / 2, imageSize.width)}
                    y={toPct((anglePts[0].y + anglePts[1].y) / 2, imageSize.height)}
                    textAnchor="middle" dominantBaseline="middle"
                    fontSize="16" fontWeight="700" fill="#3b9eff"
                    style={{ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.8))' }}>{pantoscopic}°</text>
                )}
              </>
            )}
          </>
        )}
        {/* Arc d'angle + valeur — mode 3 points (branche posée). En mode à branche mesurée, il n'y a
            pas de sommet : la valeur s'affiche sur la ligne du verre, ci-dessus. */}
        {toolOn.angle && pantoscopic !== null && anglePts.length >= 3 && (() => {
          const [a, v, b] = anglePts
          const r = 34
          const a1 = Math.atan2(a.y - v.y, a.x - v.x)
          const a2 = Math.atan2(b.y - v.y, b.x - v.x)
          // Arc du premier vers le second angle (sens court)
          let delta = a2 - a1
          while (delta > Math.PI) delta -= 2 * Math.PI
          while (delta < -Math.PI) delta += 2 * Math.PI
          const steps = 24
          const arcPts = []
          for (let i = 0; i <= steps; i++) {
            const t = a1 + (delta * i) / steps
            arcPts.push(`${v.x + r * Math.cos(t)},${v.y + r * Math.sin(t)}`)
          }
          const labelA = a1 + delta * 0.5
          return (
            <>
              <polyline points={arcPts.map(p => `${toPct(parseFloat(p.split(',')[0]), imageSize.width)},${toPct(parseFloat(p.split(',')[1]), imageSize.height)}`).join(' ')}
                fill="none" stroke="#a78bfa" strokeWidth="1.5" opacity="0.8" />
              <text x={toPct(v.x + (r + 16) * Math.cos(labelA), imageSize.width)}
                y={toPct(v.y + (r + 16) * Math.sin(labelA), imageSize.height)}
                fontSize="12" fill="#a78bfa" fontWeight="700" textAnchor="middle" dominantBaseline="middle"
                style={{ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.8))' }}>{pantoscopic}°</text>
            </>
          )
        })()}
        {/* Segment vertex */}
        {toolOn.vertex && vertexLine.length >= 2 && (
          <line x1={toPct(vertexLine[0].x, imageSize.width)} y1={toPct(vertexLine[0].y, imageSize.height)}
            x2={toPct(vertexLine[1].x, imageSize.width)} y2={toPct(vertexLine[1].y, imageSize.height)}
            stroke="#10b981" strokeWidth="1.5" strokeLinecap="round" opacity="0.8" strokeDasharray="6 3" />
        )}
      </svg>
    )
  }

  // ── Poignées de drag : octogone (notre signature) ──
  // Le point de mesure exact est matérialisé par un réticule fin, TOUJOURS visible.
  const renderEndpoints = () => {
    if (!imageSize) return null
    // Groupes de points d'un même couple (sert au sens d'écartement opposé).
    // Les groupes restent complets même masqués : seule la VISIBILITÉ suit les boutons.
    const groups = { verify: verifyLine, angle: anglePts, vertex: vertexLine }
    const items = []
    if (toolOn.scale) verifyLine.forEach((pt, i) => items.push({ pt, color: '#22d3ee', type: 'verify', i }))
    if (toolOn.angle) anglePts.forEach((pt, i) => items.push({
      pt,
      color: i === 1 ? '#a78bfa' : i === 0 ? '#f59e0b' : '#3b9eff',
      type: 'angle', i,
    }))
    if (toolOn.vertex) vertexLine.forEach((pt, i) => items.push({ pt, color: '#10b981', type: 'vertex', i }))

    const lastPlaced = (() => {
      if (toolOn.scale && verifyLine.length === 1) return { type: 'verify', i: 0 }
      if (toolOn.angle && anglePts.length > 0 && anglePts.length < 3) {
        return { type: 'angle', i: anglePts.length - 1 }
      }
      return null
    })()

    // Angle de l'axe CORNÉE → VERRE : oriente le marqueur « lentille » du point cornée.
    // La cornée étant sur le plan vertical, l'arc se présente vertical quand cet axe
    // est horizontal — et il suit toujours la photo si le profil est incliné.
    const corneaTheta = (() => {
      if (vertexLine.length < 2) return 0
      const [c, v] = vertexLine
      return Math.round((Math.atan2(v.y - c.y, v.x - c.x) * 180) / Math.PI * 10) / 10
    })()

    return items.map(({ pt, color, type, i }, k) => {
      const isLast = lastPlaced && lastPlaced.type === type && lastPlaced.i === i
      const isDragging = !!draggingPt && draggingPt.type === type && draggingPt.i === i
      // Angle pantoscopique : les 2 extrémités (branche 🟠 et plan du verre 🔵) ont
      // l'octogone POSÉ SUR le point — ni écartement, ni segment. Le sommet 🟣 est
      // écarté verticalement. Directions par défaut fixes (cf. defaultHandleAngle),
      // aucune automatique ; chaque poignée reste pivotable (double-tap → 45°).
      const onPoint = type === 'angle' && i !== 1
      const key = `${type}-${i}`
      const deg = handleAngles[key] ?? defaultHandleAngle(type, i, pt, groups[type])
      const rad = (deg * Math.PI) / 180
      const r2 = (v) => { const n = Math.round(v * 100) / 100; return n === 0 ? 0 : n }
      const dx = onPoint ? 0 : r2(HANDLE_OFFSET * Math.cos(rad))
      const dy = onPoint ? 0 : r2(HANDLE_OFFSET * Math.sin(rad))
      // Vertex index 0 = cornée → lentille DE CONTACT AU POINT (marqueur visuel)
// + poignée octogone déportée pour le drag (identique à index 1)
      const isCornea = type === 'vertex' && i === 0
      return (
        <div key={`${type}${k}`} data-pt-type={type} data-pt-index={i} style={{
          position: 'absolute', left: toPct(pt.x, imageSize.width), top: toPct(pt.y, imageSize.height),
          transform: 'translate(-50%,-50%)',
          width: HANDLE_BOX, height: HANDLE_BOX,
          // Le conteneur est transparent aux events : seuls la poignée et le point sont saisissables
          pointerEvents: 'none', touchAction: 'none',
          cursor: isDragging ? 'grabbing' : 'grab', zIndex: 15,
          WebkitTouchCallout: 'none', WebkitUserSelect: 'none',
        }}>
          <svg width={HANDLE_BOX} height={HANDLE_BOX}
            viewBox={`-${HANDLE_BOX / 2} -${HANDLE_BOX / 2} ${HANDLE_BOX} ${HANDLE_BOX}`}>
            {/* Halo pulsant — dernier point placé, centré sur le POINT (guidage) */}
            {isLast && (
              <circle r="13" fill="none" stroke={color} strokeWidth="1" opacity="0.5"
                style={{ animation: 'reticle-pulse 1.6s ease-out infinite' }} />
            )}
            {/* Marqueur visuel AU POINT : lentille de contact pour la cornée, réticule pour les autres */}
            {isCornea ? contactLensAtPoint(color, corneaTheta) : pointReticle(color)}
            {/* Poignée de drag (toujours octogone) — déportée si angle != 0° sur le point */}
            {handleShape(color, isDragging, dx, dy, deg)}
          </svg>
        </div>
      )
    })
  }

  // ════════════════════════════════════
  // RENDU
  // ════════════════════════════════════

  if (error) {
    return (
      <div className="space-y-4 animate-fade-in">
        <div className="rounded-2xl p-8 border text-center" style={{ background: 'var(--color-card)', borderColor: 'var(--color-border)' }}>
          <AlertTriangle size={32} style={{ color: 'var(--color-red)', margin: '0 auto 12px' }} />
          <p className="text-sm mb-4" style={{ color: 'var(--color-text-muted)' }}>{error}</p>
          <button onClick={onBack} className="px-6 py-2.5 rounded-full font-medium text-sm"
            style={{ background: 'var(--color-gold)', color: 'var(--color-bg)' }}>Retour</button>
        </div>
      </div>
    )
  }

  if (!imageSize) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 size={24} className="animate-spin" style={{ color: 'var(--color-purple)' }} />
        <span className="text-sm ml-3" style={{ color: 'var(--color-text-muted)' }}>Chargement...</span>
      </div>
    )
  }

  // Aide contextuelle : le message suit l'outil le plus « avancé » qui est actif
  const hint = (() => {
    if (toolOn.angle) {
      return {
        text: baseMesuree
          ? (pantoscopic !== null
            ? <>∠ <strong>{pantoscopic}°</strong> — ligne du verre posée · branche <strong>mesurée</strong> sur les mires</>
            : <>∠ <strong>—</strong> — posez la <strong>ligne du verre</strong> ({anglePlaces.length}/{anglePtsRequis}) · la branche est <strong>mesurée</strong> sur les mires (pointillés orange)</>)
          : <>∠ <strong>{pantoscopic !== null ? `${pantoscopic}°` : '—'}</strong> — ajustez les 3 poignées : 🟠 branche, 🟣 sommet (charnière), 🔵 plan du verre</>,
        color: '#a78bfa', bg: 'rgba(167,139,250,0.08)', border: 'rgba(167,139,250,0.25)',
      }
    }
    if (toolOn.vertex) {
      return {
        text: <>↔ <strong>{vertexLoading ? '…' : vertexMm ? `${vertexMm} mm` : '—'}</strong> — ajustez les 2 poignées : cornée et plan arrière du verre</>,
        color: 'var(--color-green)', bg: 'var(--color-green-bg)', border: 'rgba(16,185,129,0.25)',
      }
    }
    if (toolOn.scale) {
      // État de la détection automatique des mires — UNE seule ligne, et surtout un repli
      // jamais annoncé comme une réussite (règle des contrôles objectifs).
      const detect = seedStatus === 'loading' ? 'détection des mires…'
        : seedStatus === 'done' ? 'mires détectées'
          : seedStatus === 'failed' ? 'mires non détectées' : null
      // Ce qui manque encore pour que l'échelle vaille quelque chose. Le triangle CONTRÔLE le
      // placement : s'il s'écarte du triangle du clip, les 3 marqueurs ne sont pas sur les mires
      // et on l'écrit — un écart mesuré, pas un conseil.
      const manque = triangle && !triangle.coherent
        ? <> · triangle à <strong>{triangle.errPct.toFixed(1)} %</strong> du clip — posez les 3 marqueurs sur les mires</>
        : handlesMeasured
          ? (detect ? <> · {detect}</> : null)
          : <>{detect ? <> · {detect}</> : null} — posez les 3 marqueurs sur les <strong>3 mires</strong> ({verifyLine.length}/3)</>
      return {
        text: <>🔷 Échelle <strong>{effectiveScale ? `${(1 / effectiveScale).toFixed(2)} px/mm` : '—'}</strong>{manque}</>,
        color: GOLD, bg: 'var(--color-gold-bg)', border: 'rgba(201,160,90,0.3)',
      }
    }
    if (toolOn.ruler) {
      return {
        text: <>📐 Réglette affichée — elle se dessine dès que l'échelle est mesurée (3 marqueurs sur les mires).</>,
        color: '#22d3ee', bg: 'rgba(34,211,238,0.08)', border: 'rgba(34,211,238,0.3)',
      }
    }
    return {
      text: <>Tous les outils sont masqués — appuyez sur un bouton pour en activer un.</>,
      color: 'var(--color-text-muted)', bg: 'var(--color-card)', border: 'var(--color-border)',
    }
  })()
  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-1 h-8 rounded-full" style={{ background: 'linear-gradient(var(--color-purple), var(--color-purple-light))' }} />
        <div>
          <h2 className="text-lg font-semibold" style={{ color: 'var(--color-text)', fontFamily: "'Playfair Display', Georgia, serif" }}>
            Mesures latérales
          </h2>
          <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Angle pantoscopique & distance vertex</p>
        </div>
      </div>

      {/* Barre d'outils — 4 interrupteurs (Driss) : chaque bouton ACTIVE et
          DÉSACTIVE son outil de mesure. Les valeurs restent affichées même
          quand l'outil est masqué. */}
      <div className="flex items-stretch gap-1.5 flex-wrap">
        <button type="button" onClick={() => toggleTool('scale')}
          className="flex-1 min-w-[132px] py-2 rounded-xl text-xs font-medium transition-all flex items-center justify-center gap-1.5"
          style={toolBtnStyle(toolOn.scale, GOLD)}>
          📏 Échelle · {effectiveScale ? `${(1 / effectiveScale).toFixed(2)} px/mm` : '—'}
        </button>

        <button type="button" onClick={() => toggleTool('ruler')}
          className="flex-1 min-w-[100px] py-2 rounded-xl text-xs font-medium transition-all flex items-center justify-center gap-1.5"
          style={toolBtnStyle(toolOn.ruler, '#22d3ee')}>
          📐 Réglette
        </button>

        <button type="button" onClick={() => toggleTool('vertex')}
          className="flex-1 min-w-[138px] py-2 rounded-xl text-xs font-medium transition-all flex items-center justify-center gap-1.5"
          style={toolBtnStyle(toolOn.vertex, '#10b981')}>
          ↔ Vertex · {vertexMm ? `${vertexMm} mm` : vertexLoading ? '…' : '—'}
        </button>

        <button type="button" onClick={() => toggleTool('angle')}
          className="flex-1 min-w-[152px] py-2 rounded-xl text-xs font-medium transition-all flex items-center justify-center gap-1.5"
          style={toolBtnStyle(toolOn.angle, '#a78bfa')}>
          ∠ Angle pantoscopique · {pantoscopic !== null ? `${pantoscopic}°` : '—'}
        </button>
      </div>

      <div className="rounded-2xl border overflow-hidden relative" style={{ background: 'var(--color-card)', borderColor: 'var(--color-border)' }}>
        <div ref={containerRef} className="relative select-none aspect-[3/4]" style={{ touchAction: 'none' }}
          onPointerDown={handlePointerDown} onClick={handleImageClick}>
          <img src={imageUrl} alt="Profil" className="absolute inset-0 w-full h-full object-contain pointer-events-none" />
          {getDisplayRect() && (() => {
            const dr = getDisplayRect()
            return (
              <div className="absolute" style={{ left: dr.left, top: dr.top, width: dr.width, height: dr.height }}>
                {renderLines()}
                {renderEndpoints()}
                {/* Loupe partagée — la même que sur les repères et le calibrage. Elle est
                    centrée sur LE POINT MESURÉ (loupeSrc), pas sur la poignée : au sommet
                    de l'angle l'octogone est déporté et le doigt n'est pas sur la mesure. */}
                {loupeSrc && (
                  <PrecisionLoupe dr={dr} imageSize={imageSize} imageUrl={imageUrl} pos={loupeSrc}
                    color={loupeColor} label={loupeLabel}
                    mmPerPx={effectiveScale || null}
                    spanMm={8}
                    reticle={
                      <svg width={22} height={22} viewBox="-11 -11 22 22">{pointReticle(loupeColor)}</svg>
                    }
                    reticleSize={22} />
                )}
                <MeasureRuler variant="ruler" scaleMmPerPx={effectiveScale} imageSize={imageSize} displayRect={dr} visible={toolOn.ruler} onToggle={() => toggleTool('ruler')} />
              </div>
            )
          })()}
        </div>
      </div>

      <div className="rounded-xl px-4 py-3 text-xs" style={{
        background: hint.bg, color: hint.color,
        borderWidth: 1, borderStyle: 'solid', borderColor: hint.border,
      }}>
        {hint.text}
        <div className="mt-1.5 opacity-75">
          ↻ Double-tap sur un octogone pour le faire pivoter par pas de 45°
          {Object.keys(handleAngles).length > 0
            && ` · ${Object.keys(handleAngles).length} pivotée${Object.keys(handleAngles).length > 1 ? 's' : ''} à la main`}
        </div>
      </div>

      {vertexError && (
        <div className="rounded-xl px-3 py-2 text-xs flex items-center justify-between gap-3"
          style={{ background: 'var(--color-red-bg)', color: 'var(--color-red)', border: '1px solid rgba(255,107,107,0.25)' }}>
          <span>{vertexError}</span>
          <button onClick={computeVertexFromAPI} className="px-3 py-1.5 rounded-lg font-medium shrink-0"
            style={{ background: 'var(--color-red)', color: '#fff' }}>Réessayer</button>
        </div>
      )}

      {allAngleDone && !allDone && !vertexError && (
        <div className="text-center text-xs" style={{ color: 'var(--color-gold)' }}>
          {vertexLoading ? 'Calcul de la distance vertex…' : vertexAdjusted ? 'Calcul vertex en attente.' : 'Placez précisément les deux points sur la cornée et le vrai plan arrière du verre.'}
        </div>
      )}

      <div className="flex gap-2">
        <button onClick={onBack} className="flex items-center justify-center gap-1.5 flex-1 py-2.5 rounded-full text-sm font-medium"
          style={{ background: 'var(--color-border)', color: 'var(--color-text-muted)' }}>
          <ArrowLeft size={14} /> Retour
        </button>
        <button onClick={resetMeasure} className="flex-1 py-2.5 rounded-full text-sm font-medium"
          style={{ background: 'var(--color-border)', color: verifyLine.length > 0 ? 'var(--color-text-muted)' : 'var(--color-text-dim)', opacity: verifyLine.length > 0 ? 1 : 0.5 }}
          disabled={verifyLine.length === 0}>Refaire</button>
        {allDone && (
          <button onClick={confirm} className="flex-1 py-2.5 rounded-full text-sm font-medium text-white"
            style={{ background: 'var(--color-gold)' }}>
            <CheckCircle2 size={14} className="inline mr-1" /> Valider
          </button>
        )}
      </div>

      <button onClick={onSkip} className="w-full py-2 rounded-full text-xs"
        style={{ background: 'transparent', color: 'var(--color-text-dim)' }}>Passer cette étape</button>

      {/* ── DIAGNOSTIC, sur demande : `?diag=1` dans l'adresse ── */}
      {SHOW_DIAG && (
        <div data-diag className="w-full mt-1 px-2 py-1 rounded text-[9px] font-mono"
          style={{ background: 'rgba(0,0,0,0.78)', color: '#a3e635', lineHeight: 1.35, wordBreak: 'break-all' }}>
          {diag.tag} · étape {diag.etape}
          {' · photo '}{imageSize ? `${imageSize.width}x${imageSize.height}` : '—'}
          {' · rép '}{diag.rep || '—'} · mires {diag.mires ?? '—'} · surél {diag.sur || '—'}
          {' · verdict '}{diag.verdict || '…'}{diag.deplacement ? ` (${diag.deplacement})` : ''}
          {' · μ '}{diag.echelle ? diag.echelle.toFixed(5) : '—'}
          {' · pts '}{verifyLine.map(p => `${p.x},${p.y}`).join(' ')}
          {' · aff '}{effectiveScale ? (1 / effectiveScale).toFixed(2) : '—'}
          {' · mesuré '}{String(handlesMeasured)}
        </div>
      )}
    </div>
  )
}
