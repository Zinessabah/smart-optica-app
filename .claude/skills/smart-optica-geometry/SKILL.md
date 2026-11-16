---
name: smart-optica-geometry
description: Use when touching Smart Optica calibration, clip geometry, mires, pose/PnP, homography, pupillary distance (DP/PD), vertex distance, or measurement math. Couvre le clip v23.5, les conventions de coordonnées, les pièges de signe et les invariants métrologiques.
---

# Smart Optica — géométrie et mesure

## Quand l'utiliser

Dès qu'une modification touche :
- les mires faciales/latérales, la pose, l'échelle px→mm ;
- la DP binoculaire/monoculaire, le pont, le boxing, le vertex ;
- `src/core/optics.js`, `src/core/facialSpans.js`, `backend/clip_geometry.py`,
  `backend/facial_2d.py`, `backend/lateral_*.py`.

## Vérité terrain — clip v23.5

Source unique : `backend/clip_geometry.py`. Ne pas réinventer les cotes.

Mires faciales, plan `y = -0,75` (mm) :

| rôle | x | z |
|---|---:|---:|
| `facial_gauche` | -50,00 | 3,00 |
| `facial_centre` | 0,00 | 3,00 |
| `facial_droite` | +50,00 | 3,00 |
| `facial_haute` | +25,00 | 34,92 |
| `facial_haute_gauche` | -25,00 | 34,92 |

Ordre du contrat backend : **gauche, centre, droite, haute, haute_gauche**.
Étalons : adjacents 50, extrêmes 100, hautes 50, vertical 31,92 mm.

Latérales : plan `x = 76`, base 25,00 mm (z = 12), mire surélevée z = 28 ;
côtés 20,3039 mm. Le triangle est isocèle, rapport base/côté ≈ 1,2313.
Le côté métrologique est **toujours le plus long**.

## Conventions à ne pas inverser

- Repère clip : `x` largeur, `y` profondeur, `z` hauteur.
- `facial_2d._modele_3d()` construit les points objet `[x, -0,75, z]`.
- PnP : `cv2.SOLVEPNP_IPPE`, `K` avec **`cx = largeur/2`, `cy = largeur × 0,4`**
  (surtout pas `hauteur/2` — cette erreur a déjà produit des poses absurdes).
- `scale_mm_per_px = profondeur_centre / focal` : c'est une échelle **locale
  au plan du clip**, pas au plan des pupilles.
- Balayage de focale : `f ∈ [0,6 ; 6,0] × largeur`, avec un pas de 0,08. Il peut **saturer
  sur une borne** ; la focale physique d'une tablette est plutôt 0,8–1,4 × largeur.
  Sur les photos de référence, l'EXIF (29 mm équiv., 4032×3024) donne ≈ 0,81–0,84 × W.

## Pièges métrologiques connus

1. **Les pupilles sont ~13 mm DERRIÈRE le plan du clip** (plan des verres).
   Appliquer `scale_mm_per_px` du clip aux pupilles **sous-estime** la DP de
   `13 / (D + 13)` : ≈ −2 mm à 400 mm, ≈ −3 mm à 250 mm. Le code le documente
   dans `backend/clip_geometry.py` (`point_image_vers_plan`), et
   `backend/tools/diagnostic_gain_mesure.py` le quantifie :
   erreur moyenne 1,93 mm (échelle globale) vs 0,57 mm (reconstruction posée).
   Toute correction doit passer par la pose / le plan des pupilles, pas par un
   facteur empirique.
2. **L'homographie 5 mires ne valide pas l'écartement le long d'une rangée.**
   `src/core/facialSpans.js` rétro-projette dans le plan du clip et corrige
   l'inclinaison, mais un déplacement le long d'une rangée est indiscernable
   d'une rotation du plan. Elle valide la cohérence projective (mire hors
   rangée, mauvais appariement), pas l'espacement absolu.
3. **Miroir** : `image_mirrored` est lu sur les damiers du clip. Sur un selfie,
   le côté gauche de l'image est l'œil **gauche** du patient. Les DP
   monoculaires doivent être échangées ; la binoculaire est inchangée.
4. **DP de près vs DP de loin** : le patient regarde l'objectif à ~300–400 mm,
   donc les yeux convergent. L'écart avec une DP de loin est de l'ordre de
   1,5–3 mm. Ne pas présenter le chiffre comme une DP clinique de loin sans
   protocole de fixation.
5. **Ne jamais supposer un IPD de 63 mm.** Le clip existe précisément pour
   supprimer cette hypothèse.
6. **Ordre des mires** : il compte pour la pose et l'homographie. Le fixture
   d'intégration doit respecter `haute (+25)` puis `haute_gauche (−25)`.

## Carte du code

- `src/core/optics.js` — échelle, DP monoculaires/binoculaire, pont, boxing,
  confiance. Logique pure, testée ; ne pas la dupliquer dans un composant.
- `src/core/facialSpans.js` — contrôle des étalons, DLT normalisée, repli scalaire.
- `src/core/photoChecks.js` — netteté, roulis, alignement, bords.
- `backend/clip_geometry.py` — cotes, rôles, diagnostics quadrilatère, homographie.
- `backend/facial_2d.py` — détection affine + `poser_et_identifier`.
- `backend/tools/diagnostic_gain_mesure.py` — comparaison échelle globale / pose.
- `backend/tools/diagnostic_choix_5e_mire.py` — géométrie et bruit.

## Vérifications

```bash
npm test
npm run test:integration
backend/venv/bin/python -I -m pytest backend/tests -q
```

Pour toute modification géométrique :
- ajouter un cas synthétique à projection connue (pas seulement une photo) ;
- vérifier signes et ordre des rôles ;
- vérifier le comportement en miroir ;
- si la modification touche la pose, rejouer les photos de référence de
  `backend/uploads/` et noter le RMS avant/après.
