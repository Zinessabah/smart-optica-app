"""Tests du contrôle d'ouverture des yeux (landmarks MediaPipe)."""
from eye_state import eye_openness


def _normalized(width, height, x_px, y_px):
    return {"x": x_px / width, "y": y_px / height}


def _landmarks(width=1000, height=1000, open_ratio=0.3):
    """Construit 478 landmarks avec deux yeux synthétiques centrés."""
    pts = [{"x": 0.5, "y": 0.5} for _ in range(478)]

    def eye(corner_a, corner_b, upper, lower, x0):
        # coins horizontaux de largeur 30 px ; paupières séparées de 30 * ratio
        half_h = (30 * open_ratio) / 2
        pts[corner_a] = _normalized(width, height, x0 - 15, 400)
        pts[corner_b] = _normalized(width, height, x0 + 15, 400)
        pts[upper] = _normalized(width, height, x0, 400 - half_h)
        pts[lower] = _normalized(width, height, x0, 400 + half_h)

    eye(33, 133, 159, 145, 400)
    eye(362, 263, 386, 374, 600)
    return pts


def test_yeux_ouverts_ratio_attendu():
    r = eye_openness(_landmarks(open_ratio=0.3), 1000, 1000)
    assert r is not None
    assert abs(r - 0.3) < 1e-6


def test_yeux_fermes_ratio_faible():
    r = eye_openness(_landmarks(open_ratio=0.05), 1000, 1000)
    assert r is not None
    assert r < 0.1


def test_image_non_carree_corrigee_par_dimensions():
    # Mêmes coordonnées normalisées, image 2000x1000 : le ratio vertical doit
    # rester le même qu'une image carrée (x et y remis dans l'unité pixel).
    square = eye_openness(_landmarks(1000, 1000, open_ratio=0.3), 1000, 1000)
    rect = eye_openness(_landmarks(2000, 1000, open_ratio=0.3), 2000, 1000)
    assert square is not None and rect is not None
    assert abs(square - rect) < 1e-6


def test_landmarks_absents_ou_trop_courts_retourne_none():
    assert eye_openness(None, 1000, 1000) is None
    assert eye_openness([], 1000, 1000) is None
    assert eye_openness([{"x": 0.1, "y": 0.1}] * 10, 1000, 1000) is None
    assert eye_openness(_landmarks(), 0, 1000) is None
