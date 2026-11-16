---
name: smart-optica-backend
description: Use when working on the Smart Optica FastAPI backend: MediaPipe FaceLandmarker, OpenCV detection, pose/PnP, clip geometry, image decoding/EXIF, measurements persistence, auth/admin, or pytest. Couvre le venv, le threadpool, les contrats Pydantic et les pièges de détection.
---

# Smart Optica — backend

## Stack et lancement

FastAPI + MediaPipe Tasks (FaceLandmarker) + OpenCV + Pydantic v2 +
SQLAlchemy/PostgreSQL. Le front appelle `/api` via le proxy Vite.

```bash
cd backend
source venv/bin/activate
uvicorn main:app --host 0.0.0.0 --port 8000
```

Le venv du dépôt est `backend/venv` (numpy, cv2, mediapipe, pytest).
Le modèle `face_landmarker.task` est dans `backend/models/` ou téléchargé au
premier démarrage.

## Modules

- `main.py` — endpoints et orchestration :
  `/api/analyze`, `/api/analyze-calibration`, `/api/analyze-profile`,
  `/api/compute-vertex`, mesures, auth, admin.
- `facial_2d.py` — détection affine des mires + `poser_et_identifier`
  (5 mires, IPPE, balayage de focale, RMS max 4 px).
- `clip_geometry.py` — cotes du clip, rôles, `facial_quad_check`,
  homographie, `point_image_vers_plan`.
- `lateral_checker.py` / `lateral_aruco.py` / `lateral.py` — mires latérales,
  garde du triangle isocèle.
- `image_quality.py` — signature réelle du fichier, seuils de résolution.
- `measurements.py` — persistance ; les résultats sont stockés en JSON.
- `captures.py`, `auth.py`, `admin.py` — captures, auth, administration.
- `tools/` — scripts de diagnostic, pas des endpoints de production.

## Règles d'architecture

1. **Analyse lourde hors event loop.** MediaPipe/OpenCV passent par
   `run_in_threadpool` (`ANALYSIS_LOCK` pour les gros calculs). Ne jamais
   exécuter une détection directement dans un handler async.
2. **Les modèles de réponse Pydantic filtrent silencieusement les champs non
   déclarés.** Si un champ calculé n'arrive pas au front, vérifier d'abord le
   `response_model` (ex. `CalibrationResult`), pas le calcul.
3. **Aucune hypothèse d'IPD.** L'échelle se déduit toujours d'un écartement
   connu du clip. Le « 63 mm pour tout le monde » est interdit.
4. **Pose** : `cv2.SOLVEPNP_IPPE`, `K` avec `cx = largeur/2` et
   `cy = largeur × 0,4`. Le balayage de focale va de 0,6 à 6,0 × largeur ;
   il peut saturer sur une borne. La focale physique est plutôt 0,8–1,4 × W.
5. **Le plan du clip n'est pas le plan des pupilles.** `point_image_vers_plan`
   n'est valable que pour des points dans le plan du clip. Les pupilles sont
   ~13 mm derrière ; toute mesure de DP doit en tenir compte.
6. **Ordre des mires** : gauche, centre, droite, haute (+25), haute_gauche (−25).
   Il compte pour la pose et l'homographie.
7. **Miroir** : `image_mirrored` est lu sur les damiers du clip, pas déclaré par
   le client. Il doit être exposé dans le contrat de calibration.

## Images et EXIF

- `decode_image()` valide la signature réelle puis `cv2.imdecode`.
- Sur ce build, `imdecode` applique l'orientation EXIF (vérifié sur les JPEG
  orientation 6 : 4160×3120 → 3120×4160). Le navigateur applique la même ;
  garder ce contrat et vérifier les dimensions avant d'utiliser des coordonnées
  automatiques.
- Ne jamais se fier à l'extension du fichier.

## Tests

```bash
backend/venv/bin/python -I -m pytest backend/tests -q
```

- Les tests backend couvrent clip_geometry, facial_2d, détection faciale,
  latéral, qualité d'image, intégration de pose.
- `-I` isole l'interpréteur : utile pour les scripts de diagnostic dans `/tmp`.
- Les scripts de diagnostic peuvent être lents ; ne pas les mettre dans la suite
  de tests sans raison.

## Pièges

- `cy = hauteur/2` est faux ; c'est `largeur × 0,4`.
- Une pose à 4 mires n'est pas stable ; il en faut 5 pour la reconstruction.
- Une homographie à 4/5 points reproduit les points : elle ne « valide » pas
  l'écartement le long d'une rangée.
- Les valeurs `scale_mm_per_px` et `profondeur_centre` sont locales au plan du
  clip.
- Ne pas committer `backend/.env`, `backend/uploads/`, les secrets, les
  certificats ni les modèles téléchargés.
- Le clip de référence v23.5 est hors dépôt (`~/Documents/clip_v23.5/`) ;
  ne pas supposer qu'il existe sur une autre machine.
