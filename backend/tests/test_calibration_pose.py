"""Contrat de pose caméra exposé par /api/analyze-calibration."""
import main
from main import CalibrationResult, _calibration_pose_payload


def _resultat_pose():
    # Forme réelle de detect_facial_par_pose : le solveur PnP est imbriqué.
    return {
        "markers": [{"x": 10.0, "y": 20.0}],
        "scale_mm_per_px": 0.1,
        "pose": {
            "focal_px": 3200.0,
            "rms_px": 0.55,
            "scale_mm_per_px": 0.1,
            "pose": {
                "rvec": [0.1, -0.2, 0.3],
                "tvec": [0.0, 0.0, 700.0],
                "profondeur_centre_mm": 700.5,
            },
        },
    }


def test_extrait_la_pose_du_chemin_pose_2d():
    p = _calibration_pose_payload(_resultat_pose(), 4032, 3024)
    assert p is not None
    assert p["rvec"] == [0.1, -0.2, 0.3]
    assert p["tvec"] == [0.0, 0.0, 700.0]
    assert p["focal_px"] == 3200.0
    assert p["profondeur_centre_mm"] == 700.5
    assert p["width"] == 4032 and p["height"] == 3024


def test_retourne_none_sans_pose_ou_avec_valeurs_invalides():
    assert _calibration_pose_payload({"markers": []}, 4032, 3024) is None
    mauvais = _resultat_pose()
    mauvais["pose"]["focal_px"] = 0
    assert _calibration_pose_payload(mauvais, 4032, 3024) is None
    court = _resultat_pose()
    court["pose"]["pose"]["tvec"] = [0.0, 0.0]
    assert _calibration_pose_payload(court, 4032, 3024) is None
    assert _calibration_pose_payload({"pose": None}, 4032, 3024) is None


def test_le_contrat_de_reponse_declare_le_champ_pose():
    # Un champ absent de CalibrationResult serait filtré silencieusement par
    # Pydantic et n'atteindrait jamais le front.
    result = _resultat_pose()
    p = _calibration_pose_payload(result, 4032, 3024)
    r = CalibrationResult(
        width=4032, height=3024, markers=[], scale_mm_per_px=0.1,
        pose=p,
    )
    assert r.pose is not None and r.pose["focal_px"] == 3200.0


def test_endpoint_expose_la_pose_dans_la_reponse(client, monkeypatch):
    """La pose doit traverser tout le contrat HTTP, pas seulement le helper."""
    import cv2
    import numpy as np
    import main

    result = _resultat_pose()
    result["markers"] = [
        {"x": 100.0, "y": 100.0}, {"x": 300.0, "y": 100.0},
        {"x": 500.0, "y": 100.0}, {"x": 400.0, "y": 60.0},
        {"x": 200.0, "y": 60.0},
    ]
    monkeypatch.setattr(main, "detect_calibration_markers", lambda _img: result)
    img = np.zeros((2000, 2000, 3), np.uint8)
    ok, buf = cv2.imencode(".jpg", img)
    assert ok
    from .conftest import login, register
    register(client, "pose@test.ma", "Pose")
    headers = {"Authorization": f"Bearer {login(client, 'pose@test.ma')}"}
    res = client.post(
        "/api/analyze-calibration",
        headers=headers,
        files={"file": ("clip.jpg", buf.tobytes(), "image/jpeg")},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["pose"] is not None
    assert body["pose"]["focal_px"] == 3200.0
    assert body["pose"]["rvec"] == [0.1, -0.2, 0.3]
    assert body["pose"]["width"] == 2000
