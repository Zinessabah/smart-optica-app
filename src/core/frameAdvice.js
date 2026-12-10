/**
 * Conseils de formes de montures selon la morphologie du visage.
 *
 * Règles GÉNÉRIQUES, volontairement simples et explicables : chaque forme de
 * visage reçoit quelques formes à privilégier, quelques-unes à éviter, et une
 * phrase de justification. Ce n'est ni une prescription ni une vérité
 * clinique : l'essayage reste déterminant.
 *
 * Logique pure, sans React : testable et réutilisable dans le PDF/HTML.
 */

/** Libellés affichés, dans l'ordre de préférence. */
export const FRAME_LABELS = Object.freeze({
  rectangulaire: 'Rectangulaire',
  carree: 'Carrée',
  ronde: 'Ronde',
  ovale: 'Ovale',
  aviateur: 'Aviateur',
  oeil_de_chat: 'Œil-de-chat',
  wayfarer: 'Wayfarer',
  geometrique: 'Géométrique',
  sans_monture: 'Sans monture',
  oversize: 'Oversize',
  pantos: 'Pantos',
  clubmaster: 'Clubmaster',
  papillon: 'Papillon',
})

/**
 * Pour chaque forme de visage :
 *  - `favor` : formes qui équilibrent (ordre = priorité)
 *  - `avoid` : formes qui accentuent le déséquilibre
 *  - `why`   : explication courte, compréhensible par le patient
 */
const ADVICE = Object.freeze({
  ovale: {
    favor: ['rectangulaire', 'wayfarer', 'aviateur', 'geometrique'],
    avoid: [],
    why: "L'équilibre naturel du visage supporte les formes structurées ; éviter seulement les montures trop étroites.",
  },
  ronde: {
    favor: ['rectangulaire', 'carree', 'oeil_de_chat', 'geometrique'],
    avoid: ['ronde'],
    why: 'Les angles créent un contraste avec les courbes du visage et le structurent.',
  },
  carree: {
    favor: ['ronde', 'ovale', 'aviateur', 'sans_monture'],
    avoid: ['carree', 'rectangulaire'],
    why: 'Les courbes adoucissent une mâchoire marquée et allègent le bas du visage.',
  },
  rectangulaire: {
    favor: ['oversize', 'ronde', 'aviateur', 'wayfarer'],
    avoid: ['rectangulaire'],
    why: 'La hauteur de la monture équilibre un visage allongé ; éviter les formes basses et étroites.',
  },
  coeur: {
    favor: ['ovale', 'sans_monture', 'aviateur', 'pantos'],
    avoid: ['oeil_de_chat', 'oversize'],
    why: 'Une base plus présente équilibre un front large et un menton étroit.',
  },
  triangle: {
    favor: ['oeil_de_chat', 'clubmaster', 'oversize', 'papillon'],
    avoid: ['ronde'],
    why: 'Un haut de monture marqué équilibre une mâchoire plus large que le front.',
  },
  losange: {
    favor: ['ovale', 'oeil_de_chat', 'sans_monture', 'ronde'],
    avoid: ['geometrique', 'carree'],
    why: 'Les courbes accompagnent des pommettes saillantes sans les accentuer.',
  },
  indeterminee: {
    favor: [],
    avoid: [],
    why: 'Photo de face nécessaire pour proposer des formes adaptées.',
  },
})

const toItems = (keys) => (keys || []).map((key) => ({ key, label: FRAME_LABELS[key] || key }))

/**
 * Conseils pour une forme donnée. Une forme inconnue retombe sur
 * « indéterminée » : jamais de conseil inventé.
 *
 * @param {string|null|undefined} shape
 * @param {{limit?: number}} [options]
 * @returns {{shape:string, favor:Array<{key:string,label:string}>,
 *            avoid:Array<{key:string,label:string}>, why:string}}
 */
export function getFrameAdvice(shape, { limit = 4 } = {}) {
  const advice = ADVICE[shape] || ADVICE.indeterminee
  const max = Math.max(0, Number.isFinite(limit) ? Math.floor(limit) : 4)
  return {
    shape: ADVICE[shape] ? shape : 'indeterminee',
    favor: toItems(advice.favor).slice(0, max),
    avoid: toItems(advice.avoid),
    why: advice.why,
  }
}
