---
name: smart-optica-frontend
description: Use when working on the Smart Optica React/Vite frontend: CalibrationOverlay, PupilMarker, ProfileMeasure, ResultCard, coordinate overlays, OD/OG mirroring, confidence display, or Vitest unit/integration tests. Couvre les espaces de coordonnées, les conventions de test et les pièges UI.
---

# Smart Optica — frontend

## Stack et flux

React 19 + Vite 8 + Tailwind 4, lucide-react, face-api.js, html2canvas, jsPDF.
Flux dans `src/App.jsx` :

`photo` → `photo-lateral` → `calibrate` → `pupils` → `profile-measure` → `result`

Écrans clés :
- `CalibrationOverlay.jsx` — mires, pose, échelle, contrôle des étalons.
- `PupilMarker.jsx` — pupilles, pont, boxing, Ø verre, panneau live.
- `ProfileMeasure.jsx` — angle pantoscopique, vertex.
- `ResultCard.jsx` — résultat, confiance, export HTML/PDF, sauvegarde.
- `BoxingRect.jsx`, `PrecisionLoupe.jsx`, `MeasureRuler.jsx`.

## Espaces de coordonnées

Règle d'or : **un point métier est stocké en pixels de l'image naturelle**
(réponse backend), jamais en pixels écran.

- `imageSize = { width: naturalWidth, height: naturalHeight }` (orientation EXIF
  déjà appliquée par le navigateur).
- L'affichage passe par `getImageDisplayRect()` / `toImageCoords()` dans
  `PupilMarker` : letterboxing, `clientWidth/clientHeight`, pas de mélange
  client/image.
- Les repères sont rendus en pourcentages de `imageSize` (`left: x/width*100%`).
- Ne pas confondre coordonnées canvas, coordonnées client et coordonnées image.

## Règles métier côté UI

- La logique de mesure vit dans `src/core/optics.js` et `src/core/photoChecks.js`.
  Un composant ne doit pas recalculer une échelle ou une DP à sa façon.
- **Miroir** : `calibration.imageMirrored` vient du clip. Si vrai, l'œil à gauche
  de l'image est OG, celui de droite est OD.
  - libellés, pastilles, loupe et repères doivent suivre ;
  - `calculateMonocularPD(..., { mirrored })` ;
  - `calculateBoxingDimensions(..., { mirrored })` ;
  - la DP binoculaire ne change pas.
- **Confiance** : `resolveConfidence()` (dans `optics.js`) est la seule source.
  Ne jamais réécrire « Précision clinique » en dur dans un écran ou un export.
- **Placement manuel** : les repères absents se posent dans l'ordre
  Pont → OD → OG ; un repère posé se règle au drag, avec la loupe.
- **Validation** : `isFrontMeasurementReady()` exige calibration, 2 pupilles,
  pont et 2 boîtes. Ne pas contourner ce garde-fou.
- **Repli monoculaire** (sans pont) = moitié de la binoculaire : l'afficher
  comme une estimation (`monoEstimation`), pas comme une mesure.

## Design

- Utiliser les tokens `var(--color-…)` de `src/index.css` ; ne pas inventer de
  couleurs, sauf pour les marqueurs de mesure qui ont une couleur propre.
- Les attributs `data-*` (`data-markerid`, `data-chip`, `data-live-panel`,
  `data-span`, `data-quality`, `data-detect`) sont utilisés par les tests :
  les conserver lors des refontes.
- Textes et commentaires en français.

## Tests

Deux configurations, à ne pas mélanger :

```bash
npm test                  # src/core/**/*.test.* — environnement node, logique pure
npm run test:integration  # src/__tests__/** — jsdom (vitest.integration.config.js)
npm run lint
npm run typecheck
npm run build
```

Patterns d'intégration :
- `configure({ asyncUtilTimeout: 3000 })` ;
- stub `Image` (naturalWidth/Height + `onload`) ;
- stub `Element.prototype.getBoundingClientRect` et `clientWidth/clientHeight` ;
- mocker `../core/faceDetection` pour un placement manuel déterministe ;
- jsdom n'implémente pas `canvas.getContext()` : les avertissements canvas sont
  attendus, ne pas les traiter comme des échecs ;
- utiliser `waitFor`, pas de `sleep`.

## Pièges connus

- `src/PupilMarker.jsx` est en **CRLF** dans le dépôt : ne pas normaliser les
  fins de ligne (le diff deviendrait énorme).
- Le README contient des compteurs de tests obsolètes : se fier à la sortie de
  Vitest, pas aux nombres du README.
- L'export HTML/PDF de `ResultCard` a déjà contenu une confiance codée en dur ;
  toute nouvelle mention doit venir de `measurements.confiance`.
- Les fixtures d'intégration doivent respecter l'ordre backend des mires hautes.
- Ne pas committer sans demande explicite ; le working tree peut contenir des
  travaux en cours non liés.
