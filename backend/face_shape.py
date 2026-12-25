"""Morphologie du visage à partir des landmarks MediaPipe FaceMesh.

But
---
Classer une forme de visage (ovale, ronde, carrée, rectangulaire, cœur,
losange, triangle) pour proposer ensuite des formes de montures adaptées.

Ce n'est PAS une mesure métrologique : c'est une aide esthétique indicative,
calculée sur des RATIOS de landmarks. Trois garde-fous :

1. la pose de tête est vérifiée — trop tournée ou trop inclinée, on refuse de
   conclure plutôt que d'inventer une forme ;
2. les ratios doivent rester dans une plage anthropométrique plausible ;
3. la réponse porte toujours `indicative: True` et un niveau de confiance.

Tout est local : aucune image ni landmark n'est envoyé à un service externe.

Repères utilisés (indices canoniques MediaPipe, modèle 478 points)
------------------------------------------------------------------
    10   sommet du front          152  bas du menton
    234  joue gauche (zygomatique) 454  joue droite
    172  angle de mâchoire gauche  397  angle de mâchoire droit
    127  tempe gauche              356  tempe droite
    150  bas de mâchoire gauche    379  bas de mâchoire droit

⚠️ Les tempes (127/356) sont utilisées pour la largeur du HAUT du visage, et
non les points 103/332 : mesuré sur photos réelles, 103/332 donne un ratio
d'environ 0,74 des joues, ce qui classait presque tous les visages en losange.
127/356 donne ~1,01, cohérent avec la largeur bitemporale réelle.

Les seuils de classification sont des HEURISTIQUES explicites, regroupées en
haut du module pour être recalées sur un jeu de photos réelles. Ils ne doivent
pas être présentés comme des constantes cliniques.
"""
from __future__ import annotations

import math
from typing import Any, Dict, List, Optional, Sequence

# ── Indices MediaPipe FaceMesh ────────────────────────────────────────────────
FOREHEAD_TOP = 10
CHIN = 152
CHEEK_L = 234
CHEEK_R = 454
JAW_L = 172
JAW_R = 397
FOREHEAD_L = 127
FOREHEAD_R = 356
LOWER_JAW_L = 150
LOWER_JAW_R = 379

# ── Ancrages pour l'essayage virtuel de montures ─────────────────────────────
# Iris (modèle 478 points) ; repli sur le contour des yeux (modèle 468 points).
IRIS_L = 468
IRIS_R = 473
EYE_CONTOUR_L = (33, 133, 159, 145)
EYE_CONTOUR_R = (362, 263, 386, 374)
INNER_EYE_L = 133
INNER_EYE_R = 362
NOSE_BRIDGE = 168

# Contour du visage (face oval MediaPipe), dans l'ordre, pour le tracé overlay.
# Il part du sommet du front (10), descend par la droite du visage, passe par le
# menton (152), remonte par la gauche et se referme. Ce sont les MÊMES points
# que ceux utilisés par la classification — le tracé montre donc bien la forme
# mesurée, pas une silhouette inventée.
FACE_OVAL_INDICES = (
    10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
    397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
    172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
)

MAX_INDEX = max(
    FOREHEAD_TOP, CHIN, CHEEK_L, CHEEK_R, JAW_L, JAW_R,
    FOREHEAD_L, FOREHEAD_R, LOWER_JAW_L, LOWER_JAW_R,
)

# ── Seuils de classification (heuristiques, à recalibrer sur photos réelles) ──
LONG_RATIO = 1.50          # longueur / largeur au-delà duquel le visage est allongé
HEART_FOREHEAD = 1.02      # front plus large que les joues…
HEART_JAW = 0.82           # …et mâchoire nettement plus étroite → cœur
TRIANGLE_JAW = 0.95        # mâchoire plus large que les joues…
TRIANGLE_FOREHEAD = 0.92   # …et front plus étroit → triangle
DIAMOND_WIDTH = 0.88       # joues plus larges que le front ET la mâchoire → losange
SHORT_RATIO = 1.22         # visage court : carré ou rond
SQUARE_JAW = 0.88          # mâchoire large sur visage court → carré
SQUARE_CHIN_DEG = 135.0    # menton large/anguleux → carré
MEDIUM_SQUARE_JAW = 0.90   # visage moyen : mâchoire large…
MEDIUM_SQUARE_CHIN_DEG = 125.0  # …et menton anguleux → carré

# Pose au-delà de laquelle on ne conclut pas (degrés)
MAX_YAW_DEG = 15.0
MAX_PITCH_DEG = 15.0
MAX_ROLL_DEG = 12.0

LABELS = {
    "ovale": "Ovale",
    "ronde": "Ronde",
    "carree": "Carrée",
    "rectangulaire": "Rectangulaire",
    "coeur": "Cœur",
    "losange": "Losange",
    "triangle": "Triangle",
    "indeterminee": "Non déterminée",
}


def _xy(landmark: Any, width: int, height: int) -> tuple[float, float]:
    """Coordonnées d'un landmark en PIXELS.

    MediaPipe normalise x par la largeur et y par la hauteur. Utiliser x,y
    normalisés directement fausserait tous les ratios sur une image non carrée.
    """
    if isinstance(landmark, dict):
        return float(landmark["x"]) * width, float(landmark["y"]) * height
    return float(landmark.x) * width, float(landmark.y) * height


def _dist(a: tuple[float, float], b: tuple[float, float]) -> float:
    return math.hypot(a[0] - b[0], a[1] - b[1])


def _angle_deg(a: tuple[float, float], b: tuple[float, float],
               c: tuple[float, float]) -> float:
    """Angle au point b, entre les segments b→a et b→c."""
    v1 = (a[0] - b[0], a[1] - b[1])
    v2 = (c[0] - b[0], c[1] - b[1])
    n1 = math.hypot(*v1)
    n2 = math.hypot(*v2)
    if n1 <= 0 or n2 <= 0:
        return 0.0
    cos = max(-1.0, min(1.0, (v1[0] * v2[0] + v1[1] * v2[1]) / (n1 * n2)))
    return math.degrees(math.acos(cos))


def ratios_from_landmarks(landmarks: Sequence[Any], width: int, height: int) -> Dict[str, float]:
    """Ratios de morphologie, invariants d'échelle.

    Lève ValueError si les landmarks sont absents ou dégénérés : l'appelant
    doit alors rendre « indéterminée », jamais une forme par défaut.
    """
    if not landmarks or width <= 0 or height <= 0:
        raise ValueError("landmarks ou dimensions absents")
    if len(landmarks) <= MAX_INDEX:
        raise ValueError(f"landmarks insuffisants ({len(landmarks)} ≤ {MAX_INDEX})")

    p = {
        "forehead_top": _xy(landmarks[FOREHEAD_TOP], width, height),
        "chin": _xy(landmarks[CHIN], width, height),
        "cheek_l": _xy(landmarks[CHEEK_L], width, height),
        "cheek_r": _xy(landmarks[CHEEK_R], width, height),
        "jaw_l": _xy(landmarks[JAW_L], width, height),
        "jaw_r": _xy(landmarks[JAW_R], width, height),
        "forehead_l": _xy(landmarks[FOREHEAD_L], width, height),
        "forehead_r": _xy(landmarks[FOREHEAD_R], width, height),
        "lower_jaw_l": _xy(landmarks[LOWER_JAW_L], width, height),
        "lower_jaw_r": _xy(landmarks[LOWER_JAW_R], width, height),
    }

    cheek_w = _dist(p["cheek_l"], p["cheek_r"])
    if cheek_w <= 0:
        raise ValueError("largeur des joues nulle")

    return {
        "length_width": _dist(p["forehead_top"], p["chin"]) / cheek_w,
        "jaw_cheek": _dist(p["jaw_l"], p["jaw_r"]) / cheek_w,
        "forehead_cheek": _dist(p["forehead_l"], p["forehead_r"]) / cheek_w,
        "lower_jaw_cheek": _dist(p["lower_jaw_l"], p["lower_jaw_r"]) / cheek_w,
        "chin_angle_deg": _angle_deg(p["jaw_l"], p["chin"], p["jaw_r"]),
    }


def outline_from_landmarks(landmarks: Sequence[Any], width: int, height: int):
    """Contour du visage en PIXELS, prêt à être tracé sur la photo.

    Retourne None si les landmarks sont absents ou trop courts. L'ordre des
    points est celui de `FACE_OVAL_INDICES` ; le tracé se referme tout seul.
    """
    if not landmarks or len(landmarks) <= max(FACE_OVAL_INDICES):
        return None
    points = []
    for idx in FACE_OVAL_INDICES:
        x, y = _xy(landmarks[idx], width, height)
        points.append({"x": round(x, 1), "y": round(y, 1)})
    return points


def _mean_point(landmarks: Sequence[Any], indices: Sequence[int],
                width: int, height: int) -> tuple[float, float]:
    pts = [_xy(landmarks[i], width, height) for i in indices]
    return (sum(p[0] for p in pts) / len(pts),
            sum(p[1] for p in pts) / len(pts))


def anchors_from_landmarks(landmarks: Sequence[Any], width: int, height: int
                           ) -> Optional[Dict[str, Any]]:
    """Points d'ancrage de la monture, en PIXELS de l'image.

    Retourne `eye_left` / `eye_right` (côté IMAGE, triés par x), `bridge`
    (haut de l'arête du nez, entre les deux yeux), `face_width_px` (joues),
    `pd_px` (écart entre les centres des yeux) et `roll_deg` (inclinaison de
    la ligne des yeux, positive dans le sens horaire de l'image — convention
    identique au `rotate()` SVG).

    Essai esthétique uniquement : ce sont des coordonnées indicatives, pas
    une mesure clinique. Retourne None si les landmarks sont inexploitables.
    """
    if not landmarks or width <= 0 or height <= 0:
        return None
    if len(landmarks) <= max(CHEEK_L, CHEEK_R, max(EYE_CONTOUR_L), max(EYE_CONTOUR_R)):
        return None

    try:
        if len(landmarks) > IRIS_R:
            a = _xy(landmarks[IRIS_L], width, height)
            b = _xy(landmarks[IRIS_R], width, height)
        else:
            a = _mean_point(landmarks, EYE_CONTOUR_L, width, height)
            b = _mean_point(landmarks, EYE_CONTOUR_R, width, height)

        # Tri par x : gauche/droite au sens de l'IMAGE (photo miroir ou non).
        eye_left, eye_right = (a, b) if a[0] <= b[0] else (b, a)

        if len(landmarks) > NOSE_BRIDGE:
            bridge = _xy(landmarks[NOSE_BRIDGE], width, height)
        elif len(landmarks) > max(INNER_EYE_L, INNER_EYE_R):
            bridge = _mean_point(landmarks, (INNER_EYE_L, INNER_EYE_R), width, height)
        else:
            bridge = ((eye_left[0] + eye_right[0]) / 2,
                      (eye_left[1] + eye_right[1]) / 2)

        cheek_w = _dist(_xy(landmarks[CHEEK_L], width, height),
                        _xy(landmarks[CHEEK_R], width, height))
        pd = _dist(eye_left, eye_right)
        roll = math.degrees(math.atan2(eye_right[1] - eye_left[1],
                                       eye_right[0] - eye_left[0]))
    except Exception:
        return None

    if cheek_w <= 0 or pd <= 0:
        return None

    def _pt(p):
        return {"x": round(float(p[0]), 1), "y": round(float(p[1]), 1)}

    return {
        "eye_left": _pt(eye_left),
        "eye_right": _pt(eye_right),
        "bridge": _pt(bridge),
        "face_width_px": round(float(cheek_w), 1),
        "pd_px": round(float(pd), 1),
        "roll_deg": round(float(roll), 2),
    }


def classify_ratios(r: Dict[str, float]) -> str:
    """Classe une forme à partir des ratios. Ordre des règles volontaire :
    les formes les plus spécifiques (cœur, triangle, losange) sont testées
    avant les formes générales (carrée, ronde, ovale)."""
    lw = float(r["length_width"])
    jc = float(r["jaw_cheek"])
    fc = float(r["forehead_cheek"])
    chin = float(r["chin_angle_deg"])

    if lw >= LONG_RATIO:
        return "rectangulaire"
    if fc >= HEART_FOREHEAD and jc <= HEART_JAW:
        return "coeur"
    if jc >= TRIANGLE_JAW and fc <= TRIANGLE_FOREHEAD:
        return "triangle"
    if fc <= DIAMOND_WIDTH and jc <= DIAMOND_WIDTH:
        return "losange"
    if lw <= SHORT_RATIO:
        if jc >= SQUARE_JAW or chin >= SQUARE_CHIN_DEG:
            return "carree"
        return "ronde"
    if jc >= MEDIUM_SQUARE_JAW and chin >= MEDIUM_SQUARE_CHIN_DEG:
        return "carree"
    return "ovale"


def pose_from_matrix(matrix: Any) -> Optional[Dict[str, float]]:
    """Extrait yaw/pitch/roll (degrés) de la matrice 4×4 MediaPipe.

    La convention de signe n'a pas d'importance ici : seules les valeurs
    absolues servent de porte de qualité. Retourne None si la matrice est
    absente ou inexploitable.
    """
    if matrix is None:
        return None
    try:
        import numpy as np
        from scipy.spatial.transform import Rotation

        R = np.asarray(matrix, dtype=float)[:3, :3]
        if R.shape != (3, 3):
            return None
        yaw, pitch, roll = Rotation.from_matrix(R).as_euler("yxz", degrees=True)
        return {
            "yaw_deg": round(float(yaw), 2),
            "pitch_deg": round(float(pitch), 2),
            "roll_deg": round(float(roll), 2),
        }
    except Exception:
        return None


def _confidence_from_pose(pose: Optional[Dict[str, float]]) -> str:
    if not pose:
        return "moyenne"
    m = max(
        abs(pose.get("yaw_deg") or 0.0),
        abs(pose.get("pitch_deg") or 0.0),
        abs(pose.get("roll_deg") or 0.0),
    )
    if m <= 6.0:
        return "haute"
    if m <= 12.0:
        return "moyenne"
    return "faible"


def _stability_variations(ratios: Dict[str, float], delta: float = 0.05) -> int:
    """Nombre de perturbations à ±5 % qui changent la forme classée.

    Une forme qui bascule dès qu'un ratio bouge de 5 % est proche d'une
    frontière : on ne peut pas la présenter avec la même assurance qu'une forme
    franche. Ce n'est pas une probabilité, seulement un constat de stabilité.
    """
    base = classify_ratios(ratios)
    variations = 0
    for key, value in ratios.items():
        for factor in (1.0 - delta, 1.0 + delta):
            variant = dict(ratios)
            variant[key] = float(value) * factor
            if classify_ratios(variant) != base:
                variations += 1
    return variations


def _confidence_from_stability(variations: int) -> str:
    if variations == 0:
        return "haute"
    if variations <= 2:
        return "moyenne"
    return "faible"


_CONFIDENCE_RANK = {"faible": 0, "moyenne": 1, "haute": 2}


def _min_confidence(*levels: str) -> str:
    """La confiance la plus basse l'emporte : pose ET stabilité doivent tenir."""
    return min(levels, key=lambda level: _CONFIDENCE_RANK.get(level, 0))


def _round_ratios(r: Dict[str, float]) -> Dict[str, float]:
    return {k: round(float(v), 3) for k, v in r.items()}


def _indeterminee(pose: Optional[Dict[str, float]], reason: str,
                  ratios: Optional[Dict[str, float]] = None,
                  outline: Optional[List[Dict[str, float]]] = None,
                  anchors: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    return {
        "shape": "indeterminee",
        "label": LABELS["indeterminee"],
        "confidence": "faible",
        "indicative": True,
        "pose": pose,
        "ratios": _round_ratios(ratios) if ratios else None,
        "outline": outline,
        "anchors": anchors,
        "stability": None,
        "reason": reason,
    }


def analyse_face_shape(landmarks: Sequence[Any], width: int, height: int,
                       pose: Optional[Dict[str, float]] = None) -> Dict[str, Any]:
    """Analyse complète, avec garde-fous. Ne lève jamais : renvoie
    « indéterminée » et une raison explicite en cas de doute."""
    # Le tracé est indépendant de la classification : même si la pose interdit
    # de conclure sur la forme, le contour reste utile à l'affichage.
    try:
        outline = outline_from_landmarks(landmarks, width, height)
    except Exception:
        outline = None

    try:
        anchors = anchors_from_landmarks(landmarks, width, height)
    except Exception:
        anchors = None

    try:
        ratios = ratios_from_landmarks(landmarks, width, height)
    except Exception as exc:
        return _indeterminee(pose, f"Landmarks inexploitables : {exc}",
                             outline=outline, anchors=anchors)

    # Plages anthropométriques larges : on rejette l'aberrant, pas l'atypique.
    if not (0.9 <= ratios["length_width"] <= 2.1):
        return _indeterminee(pose, "Ratio longueur/largeur hors plage",
                             ratios, outline, anchors)
    if not (0.4 <= ratios["jaw_cheek"] <= 1.2):
        return _indeterminee(pose, "Ratio mâchoire/joues hors plage",
                             ratios, outline, anchors)
    if not (0.5 <= ratios["forehead_cheek"] <= 1.3):
        return _indeterminee(pose, "Ratio front/joues hors plage",
                             ratios, outline, anchors)
    if not (0.3 <= ratios["lower_jaw_cheek"] <= 1.0):
        return _indeterminee(pose, "Ratio bas de visage/joues hors plage",
                             ratios, outline, anchors)

    if pose:
        if (abs(pose.get("yaw_deg") or 0.0) > MAX_YAW_DEG
                or abs(pose.get("pitch_deg") or 0.0) > MAX_PITCH_DEG
                or abs(pose.get("roll_deg") or 0.0) > MAX_ROLL_DEG):
            return _indeterminee(
                pose, "Tête trop tournée ou inclinée pour conclure",
                ratios, outline, anchors)

    shape = classify_ratios(ratios)
    variations = _stability_variations(ratios)
    return {
        "shape": shape,
        "label": LABELS[shape],
        "confidence": _min_confidence(
            _confidence_from_pose(pose),
            _confidence_from_stability(variations),
        ),
        "stability": variations,
        "indicative": True,
        "pose": pose,
        "ratios": _round_ratios(ratios),
        "outline": outline,
        "anchors": anchors,
        "reason": None,
    }
