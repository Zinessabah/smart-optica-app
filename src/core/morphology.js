/**
 * Affichage de la morphologie du visage.
 *
 * Le backend renvoie `shape`, `label`, `confidence` et `ratios`. Ce module ne
 * contient que les libellés/couleurs de confiance, partagés par la carte
 * « Réalité augmentée » et l'export HTML de secours.
 */

export const MORPHO_CONFIDENCE = Object.freeze({
  haute: { label: 'Haute', color: '#15803d' },
  moyenne: { label: 'Moyenne', color: '#b45309' },
  faible: { label: 'Faible', color: '#dc2626' },
})

/** Libellés des formes, alignés sur `LABELS` côté backend. */
export const FACE_SHAPE_LABELS = Object.freeze({
  ovale: 'Ovale',
  ronde: 'Ronde',
  carree: 'Carrée',
  rectangulaire: 'Rectangulaire',
  coeur: 'Cœur',
  losange: 'Losange',
  triangle: 'Triangle',
  indeterminee: 'Non déterminée',
})

/** Formes proposées à la correction : on ne propose pas « indéterminée ». */
export const FACE_SHAPE_KEYS = Object.freeze([
  'ovale', 'ronde', 'carree', 'rectangulaire', 'coeur', 'losange', 'triangle',
])
