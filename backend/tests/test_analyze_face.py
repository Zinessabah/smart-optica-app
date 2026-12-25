"""Endpoint morphologie seule — parcours « Réalité augmentée ».

Le point important : une photo de webcam 1920×1080 doit être ACCEPTÉE par cet
endpoint, alors qu'elle est refusée par /api/analyze (seuil clinique 2000 px).
C'est la cause de l'erreur « Analyse indisponible » constatée en prenant une
photo directement dans l'application.
"""
import cv2
import numpy as np

from .conftest import login, register


def _auth(client):
    register(client, "ar@test.ma", "AR")
    return {"Authorization": f"Bearer {login(client, 'ar@test.ma')}"}


def _jpeg(img: np.ndarray) -> bytes:
    ok, buf = cv2.imencode(".jpg", img)
    assert ok
    return buf.tobytes()


def test_morphologie_refuse_une_vignette(client):
    img = np.zeros((200, 200, 3), np.uint8)
    res = client.post(
        "/api/analyze-face",
        headers=_auth(client),
        files={"file": ("vignette.jpg", _jpeg(img), "image/jpeg")},
    )
    assert res.status_code == 422
    assert "640" in res.json()["detail"]


def test_morphologie_accepte_une_photo_sans_visage(client):
    img = np.full((800, 800, 3), 128, np.uint8)
    res = client.post(
        "/api/analyze-face",
        headers=_auth(client),
        files={"file": ("grise.jpg", _jpeg(img), "image/jpeg")},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["face_detected"] is False
    assert body["face_shape"] is None


def test_endpoint_clinique_garde_son_seuil_2000(client):
    # Une capture webcam 1920×1080 ne doit pas emprunter le chemin clinique :
    # c'est précisément ce qui produisait un 422 masqué par un message générique.
    img = np.full((1080, 1920, 3), 128, np.uint8)
    res = client.post(
        "/api/analyze",
        headers=_auth(client),
        files={"file": ("webcam.jpg", _jpeg(img), "image/jpeg")},
    )
    assert res.status_code == 422
    assert "2000" in res.json()["detail"]
