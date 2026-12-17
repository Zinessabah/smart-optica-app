# 🗂️ Versions de Smart Optica

## 🥽 Branche `main` — APPLICATION CLIP 2D (focus actuel)
- **Contenu** : app React/Vite v1 clip — 2 photos (face → profil) → calibration 5 mires faciales (clip v23.5) → PupilMarker → ProfileMeasure → ResultCard
- **Profil Hermes** : `smart-optica` (gateway Telegram)
- Pipeline unique : **2D** (`backend/facial_2d.py`, `backend/lateral_*.py`, `backend/clip_geometry.py`)
- Les prototypes caméra 3D (Orbbec) ont été retirés de `main`.

## 📌 Règles
- Le focus est 100% sur `main` (app clip 2D)
- Toute évolution 3D éventuelle se fait hors de cette ligne ; `main` ne contient que le pipeline 2D.
