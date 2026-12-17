"""Ouverture des yeux à partir des landmarks MediaPipe FaceMesh (478 points).

Sert uniquement au contrôle QUALITATIF de la photo (« yeux fermés / clignement »).
Ce n'est pas une mesure métrologique et aucune coordonnée n'est modifiée.

Indices canoniques FaceMesh :
  œil image gauche : coins 33 / 133, paupières haute / basse 159 / 145
  œil image droit  : coins 362 / 263, paupières haute / basse 386 / 374

Les coordonnées MediaPipe sont normalisées (x par la largeur, y par la hauteur) :
on les remet dans l'unité de l'image avant de calculer le ratio, sinon une image
non carrée fausserait le rapport vertical / horizontal.
"""
from __future__ import annotations

from typing import Any, Optional, Sequence

_EYE_LEFT_IMG = {"corner_a": 33, "corner_b": 133, "upper": 159, "lower": 145}
_EYE_RIGHT_IMG = {"corner_a": 362, "corner_b": 263, "upper": 386, "lower": 374}
_MAX_INDEX = max(
    max(spec.values()) for spec in (_EYE_LEFT_IMG, _EYE_RIGHT_IMG)
)


def _xy(landmark: Any, width: int, height: int) -> tuple[float, float]:
    if isinstance(landmark, dict):
        return float(landmark["x"]) * width, float(landmark["y"]) * height
    return float(landmark.x) * width, float(landmark.y) * height


def _dist(a: tuple[float, float], b: tuple[float, float]) -> float:
    return ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5


def _eye_ratio(landmarks: Sequence[Any], spec: dict, width: int, height: int) -> Optional[float]:
    corners_a = _xy(landmarks[spec["corner_a"]], width, height)
    corners_b = _xy(landmarks[spec["corner_b"]], width, height)
    horizontal = _dist(corners_a, corners_b)
    if horizontal <= 0:
        return None
    upper = _xy(landmarks[spec["upper"]], width, height)
    lower = _xy(landmarks[spec["lower"]], width, height)
    return _dist(upper, lower) / horizontal


def eye_openness(landmarks: Sequence[Any], width: int, height: int) -> Optional[float]:
    """Ratio moyen d'ouverture des deux yeux (vertical / horizontal).

    Retourne None si les landmarks sont absents, trop courts ou dégénérés :
    l'appelant doit alors dire « non analysé », jamais supposer « yeux ouverts ».
    """
    if not landmarks or width <= 0 or height <= 0:
        return None
    if len(landmarks) <= _MAX_INDEX:
        return None
    try:
        ratios = [
            _eye_ratio(landmarks, _EYE_LEFT_IMG, width, height),
            _eye_ratio(landmarks, _EYE_RIGHT_IMG, width, height),
        ]
    except (AttributeError, KeyError, TypeError, ValueError):
        return None
    valid = [r for r in ratios if r is not None]
    if not valid:
        return None
    return sum(valid) / len(valid)
