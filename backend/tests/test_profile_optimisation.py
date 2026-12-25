"""Analyse de profil : une seule inférence MediaPipe, temple hors event loop."""
from types import SimpleNamespace

import cv2
import numpy as np

import main
from .conftest import login, register


def _auth(client):
    register(client, "profil@test.ma", "Profil")
    return {"Authorization": f"Bearer {login(client, 'profil@test.ma')}"}


def test_analyze_profile_ne_lance_qu_une_inference_mediapipe(client, monkeypatch):
    markers = [[100, 50], [200, 50]]
    diag = SimpleNamespace(path="test", spacing_mm_detected=25.0, roi_used=None)

    monkeypatch.setattr(
        main, "_detect_lateral",
        lambda *args, **kwargs: ([list(m) for m in markers], diag),
    )

    landmarks = [SimpleNamespace(x=0.5, y=0.5) for _ in range(478)]
    calls = {"detect": 0}

    class FakeLandmarker:
        def detect(self, _mp_img):
            calls["detect"] += 1
            return SimpleNamespace(face_landmarks=[landmarks])

    monkeypatch.setattr(main, "landmarker", FakeLandmarker())

    temple_calls = {"n": 0}

    def fake_temple(*args, **kwargs):
        temple_calls["n"] += 1
        return 3.0

    monkeypatch.setattr(main, "detect_temple_angle", fake_temple)

    img = np.zeros((100, 2600, 3), np.uint8)
    ok, buf = cv2.imencode(".jpg", img)
    assert ok
    r = client.post(
        "/api/analyze-profile",
        headers=_auth(client),
        files={"file": ("profil.jpg", buf.tobytes(), "image/jpeg")},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["face_detected"] is True
    assert body["vertex_distance"] is not None
    assert calls["detect"] == 1, "MediaPipe ne doit être lancé qu'une fois"
    assert temple_calls["n"] == 1


def test_estimate_vertex_distance_réutilise_les_landmarks_fournis(monkeypatch):
    class LandmarkerInterdit:
        def detect(self, _mp_img):
            raise AssertionError("détection MediaPipe redondante")

    monkeypatch.setattr(main, "landmarker", LandmarkerInterdit())
    landmarks = [SimpleNamespace(x=0.5, y=0.5) for _ in range(478)]
    img = np.zeros((100, 1000, 3), np.uint8)
    markers = [[100, 50], [200, 50]]

    mm = main.estimate_vertex_distance(
        img, markers, 0.25, face_landmarks=[landmarks])

    # cornea x = 500 px, centre des mires = 150 px → 350 px × 0,25 = 87,5 mm
    assert mm == 87.5


def _landmarks_with_cornea(cornea_x_px: float, cornea_y_px: float, w: int, h: int):
    landmarks = [SimpleNamespace(x=0.5, y=0.5) for _ in range(478)]
    landmarks[473] = SimpleNamespace(x=cornea_x_px / w, y=cornea_y_px / h)
    return [landmarks]


def test_vertex_est_insensible_au_roulis_de_la_photo(monkeypatch):
    """La projection se fait sur l'axe des mires : un roulis ne change pas la mesure."""
    import math

    class LandmarkerInterdit:
        def detect(self, _mp_img):
            raise AssertionError("détection MediaPipe redondante")

    monkeypatch.setattr(main, "landmarker", LandmarkerInterdit())
    w = h = 1000
    img = np.zeros((h, w, 3), np.uint8)
    scale = 0.25  # mm/px

    # Photo d'aplomb : mires horizontales (30 cm de profondeur = 350 px entre cornée et milieu)
    mid = np.array([400.0, 500.0])
    niveau = main.estimate_vertex_distance(
        img, [[300.0, 500.0], [500.0, 500.0]], scale,
        face_landmarks=_landmarks_with_cornea(750.0, 500.0, w, h))
    assert niveau == 87.5  # 350 px × 0,25

    # Même scène tournée de 30° (roulis) : la paire de mires et le vecteur cornée tournent ensemble.
    theta = math.radians(30)
    rot = np.array([[math.cos(theta), -math.sin(theta)],
                    [math.sin(theta), math.cos(theta)]])
    m0 = mid + rot @ np.array([-100.0, 0.0])
    m1 = mid + rot @ np.array([100.0, 0.0])
    cornea = mid + rot @ np.array([350.0, 0.0])
    incline = main.estimate_vertex_distance(
        img, [m0.tolist(), m1.tolist()], scale,
        face_landmarks=_landmarks_with_cornea(cornea[0], cornea[1], w, h))
    assert incline == niveau

    # Un décalage vertical de la cornée (même profondeur) ne change rien non plus.
    decale = main.estimate_vertex_distance(
        img, [[300.0, 500.0], [500.0, 500.0]], scale,
        face_landmarks=_landmarks_with_cornea(750.0, 620.0, w, h))
    assert decale == niveau

    # L'ordre des deux mires ne change pas la valeur (valeur absolue).
    inverse = main.estimate_vertex_distance(
        img, [[500.0, 500.0], [300.0, 500.0]], scale,
        face_landmarks=_landmarks_with_cornea(750.0, 500.0, w, h))
    assert inverse == niveau
