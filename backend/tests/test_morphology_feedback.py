"""Retours opticien sur la morphologie — labels de calibration.

On vérifie trois choses :
- l'écriture est authentifiée ;
- le fichier ne contient que les champs attendus (pas de photo, pas d'identité) ;
- une correction est bien distinguée d'une confirmation.
"""
import json

import main
from .conftest import login, register

PAYLOAD = {
    "source": "ar",
    "detected_shape": "ovale",
    "corrected_shape": "ronde",
    "confidence": "moyenne",
    "stability": 2,
    "ratios": {
        "length_width": 1.25,
        "jaw_cheek": 0.80,
        "forehead_cheek": 1.01,
        "lower_jaw_cheek": 0.58,
        "chin_angle_deg": 113.7,
        "cle_imprevue": "ne doit pas être conservée",
    },
    "pose": {"yaw_deg": 2.0, "pitch_deg": -1.5, "roll_deg": 0.5},
}


def _headers(client):
    register(client, "opticien@example.com", "Opticien")
    token = login(client, "opticien@example.com")
    return {"Authorization": f"Bearer {token}"}


def test_enregistre_une_correction(client, tmp_path, monkeypatch):
    path = tmp_path / "morphology_feedback.jsonl"
    monkeypatch.setattr(main, "FEEDBACK_PATH", str(path))

    r = client.post("/api/morphology-feedback", json=PAYLOAD, headers=_headers(client))
    assert r.status_code == 201

    lines = path.read_text(encoding="utf-8").splitlines()
    assert len(lines) == 1
    rec = json.loads(lines[0])

    assert rec["detected_shape"] == "ovale"
    assert rec["corrected_shape"] == "ronde"
    assert rec["confirmed"] is False
    assert rec["source"] == "ar"
    assert rec["schema_version"] == 1
    assert "photo" not in rec
    assert "patient" not in rec

    # Seuls les ratios attendus sont conservés, arrondis.
    assert rec["ratios"] == {
        "length_width": 1.25,
        "jaw_cheek": 0.80,
        "forehead_cheek": 1.01,
        "lower_jaw_cheek": 0.58,
        "chin_angle_deg": 113.7,
    }
    assert rec["pose"] == {"yaw_deg": 2.0, "pitch_deg": -1.5, "roll_deg": 0.5}


def test_confirmation_est_distinguee_dune_correction(client, tmp_path, monkeypatch):
    path = tmp_path / "morphology_feedback.jsonl"
    monkeypatch.setattr(main, "FEEDBACK_PATH", str(path))

    payload = dict(PAYLOAD, corrected_shape="ovale")
    r = client.post("/api/morphology-feedback", json=payload, headers=_headers(client))
    assert r.status_code == 201

    rec = json.loads(path.read_text(encoding="utf-8").splitlines()[0])
    assert rec["confirmed"] is True


def test_forme_indeterminee_peut_etre_corrigee(client, tmp_path, monkeypatch):
    path = tmp_path / "morphology_feedback.jsonl"
    monkeypatch.setattr(main, "FEEDBACK_PATH", str(path))

    payload = dict(PAYLOAD, detected_shape="indeterminee", corrected_shape="triangle")
    r = client.post("/api/morphology-feedback", json=payload, headers=_headers(client))
    assert r.status_code == 201
    rec = json.loads(path.read_text(encoding="utf-8").splitlines()[0])
    assert rec["detected_shape"] == "indeterminee"
    assert rec["corrected_shape"] == "triangle"


def test_sans_jeton_refuse(client):
    r = client.post("/api/morphology-feedback", json=PAYLOAD)
    assert r.status_code in (401, 403)


def test_forme_inconnue_refusee(client, tmp_path, monkeypatch):
    path = tmp_path / "morphology_feedback.jsonl"
    monkeypatch.setattr(main, "FEEDBACK_PATH", str(path))

    payload = dict(PAYLOAD, corrected_shape="forme-inconnue")
    r = client.post("/api/morphology-feedback", json=payload, headers=_headers(client))
    assert r.status_code == 422


def test_stabilite_hors_plage_refusee(client, tmp_path, monkeypatch):
    path = tmp_path / "morphology_feedback.jsonl"
    monkeypatch.setattr(main, "FEEDBACK_PATH", str(path))

    payload = dict(PAYLOAD, stability=99)
    r = client.post("/api/morphology-feedback", json=payload, headers=_headers(client))
    assert r.status_code == 422
