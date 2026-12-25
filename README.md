# Smart Optica — Centrage digital de précision

Application pour opticien : à partir de **2 photos** (face + profil droit) d'un patient
portant un **clip de calibration** (mires espacées de 50 mm), elle calcule :

- **DP binoculaire & monoculaires** (OD/OG)
- **Pont** (écart inter-verres EIV)
- **Dimensions boxing** (largeur/hauteur calibre, hauteurs de montage)
- **Angle pantoscopique** et **distance vertex (D'L)** depuis la photo de profil
- Export **PDF** du résultat (fallback export HTML)

## Architecture

| Couche | Techno | Emplacement |
|---|---|---|
| Frontend | React 19 · Vite 8 · Tailwind 4 · face-api.js | `src/` |
| Logique métier pure | JS pur, testé (vitest) | `src/core/` |
| Backend API | FastAPI · MediaPipe FaceLandmarker · OpenCV | `backend/main.py` |
| Scripts de diagnostic (archives) | un-shot expérimentaux | `backend/experiments/` |
| Clip de calibration | STL v23.5 (impression) | `design/` |

Le frontend appelle le backend via le proxy Vite (`/api` → `http://localhost:8000`).
Sans backend, l'app reste utilisable : détection native/face-api.js en local, calibration
et mesures manuelles.

## Installation (script automatique)

Un seul script installe et démarre l'ensemble — backend FastAPI, front, interface
d'administration, PostgreSQL, certificats HTTPS et services systemd :

```bash
./install.sh                # installation complète (front servi en build figé)
./install.sh --dev          # développement : serveurs Vite avec rechargement à chaud (HMR)
./install.sh --help         # toutes les options
```

| Étape | Ce que le script fait |
|---|---|
| Paquets système | `apt-get install` (postgresql, mkcert, python3-venv, build-essential…) — `--no-apt` pour ne pas y toucher |
| Dépendances JS | `npm ci` (versions verrouillées par `package-lock.json`, repli `npm install`) |
| Dépendances Python | venv + `backend/requirements.txt` (versions épinglées) |
| Base de données | rôle + base PostgreSQL et mot de passe **aléatoire** ; ou `--db-url` (base existante, ou SQLite) |
| Secrets | `backend/.env` généré en mode 600 (JWT_SECRET 256 bits) — **jamais réécrit** s'il existe déjà |
| Certificats | CA mkcert + certificat couvrant **toutes les IP détectées** de la machine |
| Services | unités systemd utilisateur + démarrage automatique sans session ouverte (`linger`) |
| Compte administrateur | créé (ou promu) pendant l'installation |
| Contrôle final | les 3 services en HTTP 200, SAN du certificat vérifié, URL récapitulées |

Le script est **idempotent** : le relancer ne casse rien et ne réécrit aucun secret.

> **Sur chaque iPad, une seule fois** : ouvrir `certs/rootCA.pem` (AirDrop ou navigateur),
> puis Réglages → Général → VPN et gestion de l'appareil → approuver. Sans cette étape,
> Safari refuse le certificat et la caméra reste bloquée.

**Deux installations sur la même machine** (recette, démonstration) :
`./install.sh --instance test` crée des services, journaux et base distincts
(`smart-optica-test-*`, `smartoptica_test`) **sans toucher** à l'installation principale.

### Désinstaller

```bash
./uninstall.sh              # retire les services, CONSERVE toutes les données
./uninstall.sh --purge      # supprime en plus base, photos, secrets, venv et node_modules
```

## Comptes et inscription

En production (`APP_ENV=production` dans `backend/.env`), l'inscription publique
(`POST /api/auth/register`) est **désactivée par défaut** et l'onglet « Inscription »
est masqué : les comptes sont créés par un administrateur dans l'interface d'admin
(`/api/admin/users`). Pour la réouvrir explicitement (recette, cas particulier),
ajouter `ALLOW_PUBLIC_REGISTER=1` dans `backend/.env` puis redémarrer le backend.
En développement/test, elle reste ouverte.

## Démarrage normal — services systemd

L'application tourne en trois **services utilisateur**, activés au démarrage de la machine :

| Service | Rôle | Port |
|---|---|---|
| `smart-optica-backend` | API FastAPI (uvicorn) | 8000 |
| `smart-optica-frontend` | Application de centrage — sert le **build figé** de `dist/` | 5173 |
| `smart-optica-admin` | Interface d'administration (serveur de dev Vite) | 5174 |

```bash
systemctl --user status smart-optica-backend smart-optica-frontend smart-optica-admin
systemctl --user restart smart-optica-frontend       # après un build
journalctl --user -u smart-optica-backend -n 50      # journal du service
```

### Lancer ou redémarrer en une commande

```bash
./start.sh              # construit dist/ puis (re)démarre backend + front + admin
./start.sh --no-build   # redémarre sans reconstruire le front
./start.sh --stop       # arrête les trois services
./start.sh --status     # état des services + test des URLs
```

Le script active les trois services systemd utilisateur, libère au passage les
ports 8000/5173/5174 si un serveur `npm run dev` ou `uvicorn` y tourne encore
depuis ce dépôt, puis vérifie que chaque URL répond.

> ⚠️ **Le front sert `dist/`, pas `src/`.** Après une modification du code, il faut
> **reconstruire puis redémarrer** :
> ```bash
> npm run build && systemctl --user restart smart-optica-frontend
> ```
> Les fichiers du build portent une empreinte dans leur nom, ce qui évite le cache d'iPad
> qui servait une version périmée.
>
> Journaux : `~/smart-optica-backend.log`, `~/smart-optica-admin.log`,
> `~/smart-optica-frontend.log`.

## Développement manuel (sans les services)

> Ces commandes ne peuvent pas tourner **en même temps** que les services : arrêtez d'abord
> celui qui occupe le port (`systemctl --user stop smart-optica-frontend`).

### 1. Frontend

```bash
npm install
npm run dev        # https://localhost:5173 — HTTPS par certificat mkcert (certs/), requis pour getUserMedia
```

> Si `~/.npm` n'est pas accessible en écriture : `npm install --cache /tmp/npm-cache`.

### 2. Backend (optionnel, requis pour la détection auto des mires)

```bash
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt      # versions épinglées (fastapi, mediapipe, opencv, python-jose…)
uvicorn main:app --host 0.0.0.0 --port 8000
```

Le modèle `face_landmarker.task` (~3,7 Mo) est téléchargé automatiquement au premier
démarrage (ou placé dans `backend/models/`).

### 3. Tests & lint

```bash
npm test           # vitest — 276 tests unitaires (26 fichiers)
npm run test:integration   # 151 tests d'intégration (15 fichiers)
npm run lint       # oxlint
npm run build      # bundle de production
```

## Workflow de mesure

1. **Photo de face** — patient de face avec le clip frontal — 5 mires damier 2×2 (clip v23.5) :
   trois mires basses équidistantes à 50 mm et deux mires hautes à ±25 mm (z = 34,92 mm).
2. **Photo de profil droit** — pour l'angle pantoscopique et le vertex.
3. **Calibration** — détection auto des 5 mires faciales (backend) ou placement manuel ; repli sur
   les repères estimés par `/api/analyze` si la détection échoue.
4. **Centrage & monture** — pupilles, centre du nez, rectangles boxing (avec verrouillage
   et miroir), panneau de mesures en temps réel.
5. **Mesures latérales** — branche 🟠, plan du verre 🟣, segment vertex 🟢. Les 3 segments
   sont **pré-placés automatiquement** par `/api/analyze-profile` (mires latérales → plan
   du verre, Hough → branche, MediaPipe → cornée), puis ajustables à la main (« ↻ Relancer »).
   Un bouton **« 🔍 Vérifier le calibrage 25 mm »** permet de poser une droite sur les
   6 mires latérales pour contrôler que la distance mesurée vaut bien 25 mm
   (écart affiché + échelle impliquée par le placement).
6. **Résultat** — validation clinique (seuils dans `src/core/validation.js`), export PDF.

## Références

- `VERSIONS.md` — historique des versions de l'application clip 2D.
- `design/` — kit d'impression du clip de référence **v23.5** (6 STL + `LISEZ-MOI.md`).
  Variante **papier** (damiers autocollants + repères gravés) dans
  `design/clip_v23_5_mode2_papier_reperes/` (STL, planches A4 1:1, `LISEZ-MOI.md`).
  Les anciennes versions de clip (v3, v4, v8) ont été retirées du dépôt.
