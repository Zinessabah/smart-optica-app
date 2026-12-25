"""Sécurité des routes d'analyse et intégrité du stockage des mesures.

Couvre :
- les routes d'analyse (CPU/MediaPipe) et le calcul vertex exigent un JWT ;
- les uploads ont un plafond d'octets ET un plafond de pixels ;
- `create_measurement` est tout-ou-rien (pas de ligne DB ni de fichier orphelin) ;
- l'extension d'une photo vient du format détecté, jamais du nom client ;
- la suppression d'un utilisateur nettoie ses lignes liées et son dossier disque.
"""
import os

import cv2
import numpy as np

from .conftest import login, register


def _auth(client, email="sec@test.ma", name="Sec"):
    register(client, email, name)
    token = login(client, email)
    assert token
    return {"Authorization": f"Bearer {token}"}


def _jpeg(img: np.ndarray) -> bytes:
    ok, buf = cv2.imencode(".jpg", img)
    assert ok
    return buf.tobytes()


def _png(img: np.ndarray) -> bytes:
    ok, buf = cv2.imencode(".png", img)
    assert ok
    return buf.tobytes()


# ── Auth ────────────────────────────────────────────────────────────────────────
def test_les_routes_d_analyse_exigent_un_jwt(client):
    img = _jpeg(np.zeros((32, 32, 3), np.uint8))
    files = {"file": ("photo.jpg", img, "image/jpeg")}
    for path in ("/api/analyze", "/api/analyze-calibration",
                 "/api/analyze-face", "/api/analyze-profile"):
        r = client.post(path, files=files)
        assert r.status_code == 401, f"{path} accessible sans JWT ({r.status_code})"
    r = client.post("/api/compute-vertex", json={
        "cornea_x": 1, "cornea_y": 1, "lens_back_x": 10, "lens_back_y": 1,
        "scale_mm_per_px": 0.1,
    })
    assert r.status_code == 401


# ── Plafonds d'image ────────────────────────────────────────────────────────────
def test_un_upload_trop_volumineux_est_refuse_413(client, monkeypatch):
    import main
    monkeypatch.setattr(main, "MAX_IMAGE_BYTES", 64)
    h = _auth(client)
    img = _jpeg(np.zeros((32, 32, 3), np.uint8))
    assert len(img) > 64
    r = client.post("/api/analyze-face", headers=h,
                    files={"file": ("gros.jpg", img, "image/jpeg")})
    assert r.status_code == 413, r.text


def test_une_image_trop_grande_en_pixels_est_refusee_413(client, monkeypatch):
    import image_quality
    monkeypatch.setattr(image_quality, "MAX_IMAGE_PIXELS", 100)
    h = _auth(client)
    img = _jpeg(np.zeros((32, 32, 3), np.uint8))  # 1024 px > 100
    r = client.post("/api/analyze-face", headers=h,
                    files={"file": ("grande.jpg", img, "image/jpeg")})
    assert r.status_code == 413, r.text


# ── Mesures : transaction et format ─────────────────────────────────────────────
def test_mesure_tout_ou_rien_si_une_photo_est_invalide(client, tmp_path, monkeypatch):
    import measurements
    monkeypatch.setattr(measurements, "UPLOAD_ROOT", str(tmp_path))
    h = _auth(client, "atom@test.ma", "Atom")

    r = client.post("/api/measurements", headers=h,
                    data={"results": '{"pd": 63}'},
                    files={"face_image": ("f.jpg", b"pas une image du tout", "image/jpeg")})
    assert r.status_code == 400, r.text
    assert client.get("/api/measurements", headers=h).json() == []
    assert [p for p in tmp_path.rglob("*") if p.is_file()] == []


def test_mesure_supprime_la_premiere_photo_si_la_seconde_est_invalide(
        client, tmp_path, monkeypatch):
    import measurements
    monkeypatch.setattr(measurements, "UPLOAD_ROOT", str(tmp_path))
    h = _auth(client, "atom2@test.ma", "Atom2")

    r = client.post("/api/measurements", headers=h,
                    data={"results": '{"pd": 63}'},
                    files={
                        "face_image": ("face.png", _png(np.zeros((2, 2, 3), np.uint8)),
                                       "image/png"),
                        "profile_image": ("p.jpg", b"vraiment pas une image", "image/jpeg"),
                    })
    assert r.status_code == 400, r.text
    assert client.get("/api/measurements", headers=h).json() == []
    assert [p for p in tmp_path.rglob("*") if p.is_file()] == []


def test_l_extension_suit_le_format_detecte_pas_le_nom_client(client, tmp_path, monkeypatch):
    import measurements
    monkeypatch.setattr(measurements, "UPLOAD_ROOT", str(tmp_path))
    h = _auth(client, "ext@test.ma", "Ext")

    png = _png(np.zeros((2, 2, 3), np.uint8))
    r = client.post("/api/measurements", headers=h,
                    data={"results": '{"pd": 63}'},
                    files={"face_image": ("trompeur.jpg", png, "image/jpeg")})
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["has_face_image"] is True
    assert body["face_image_url"].endswith("/face-image")
    fichiers = [p for p in tmp_path.rglob("*") if p.is_file()]
    assert len(fichiers) == 1
    assert fichiers[0].suffix == ".png"
    # Le fichier est bien servi avec le bon contenu.
    img = client.get(body["face_image_url"], headers=h)
    assert img.status_code == 200
    assert img.content[:8] == b"\x89PNG\r\n\x1a\n"


# ── Suppression admin ───────────────────────────────────────────────────────────
def test_supprimer_un_utilisateur_nettoie_lignes_et_fichiers(client, tmp_path, monkeypatch):
    import measurements
    from auth import SessionLocal, User
    from measurements import Measurement

    monkeypatch.setattr(measurements, "UPLOAD_ROOT", str(tmp_path))

    target = _auth(client, "cible@test.ma", "Cible")
    target_id = client.get("/api/auth/me", headers=target).json()["id"]
    png = _png(np.zeros((2, 2, 3), np.uint8))
    r = client.post("/api/measurements", headers=target,
                    data={"results": '{"pd": 63}'},
                    files={"face_image": ("face.png", png, "image/png")})
    assert r.status_code == 201, r.text
    dossier = tmp_path / target_id
    assert dossier.is_dir() and any(dossier.iterdir())

    admin_h = _auth(client, "admin@test.ma", "Admin")
    db = SessionLocal()
    try:
        u = db.query(User).filter(User.email == "admin@test.ma").first()
        u.role = "admin"
        db.commit()
    finally:
        db.close()
    admin_h = {"Authorization": f"Bearer {login(client, 'admin@test.ma')}"}

    r = client.delete(f"/api/admin/users/{target_id}", headers=admin_h)
    assert r.status_code == 204, r.text

    db = SessionLocal()
    try:
        assert db.query(User).filter(User.id == target_id).first() is None
        assert db.query(Measurement).filter(Measurement.user_id == target_id).count() == 0
    finally:
        db.close()
    assert not dossier.exists()
