"""Tests de la morphologie du visage.

Le classifieur est une aide esthétique, pas une mesure clinique. Les tests
vérifient donc deux choses, et rien de plus :
- chaque forme de référence est bien retrouvée à partir de ratios construits ;
- les garde-fous refusent de conclure (pose, landmarks, ratios aberrants)
  au lieu d'inventer une forme.
"""
from types import SimpleNamespace

import numpy as np
import pytest
from scipy.spatial.transform import Rotation

import face_shape


def _landmarks_visage(width=1000, height=2000):
    """Visage synthétique : longueur 800 px, joues 500 px, mâchoire 400 px.

    Tous les autres landmarks sont posés au centre ; seuls ceux que le module
    utilise sont réellement positionnés.
    """
    pts = [SimpleNamespace(x=0.5, y=0.5, z=0.0) for _ in range(478)]

    def set_pt(idx, x, y):
        pts[idx] = SimpleNamespace(x=x, y=y, z=0.0)

    set_pt(face_shape.FOREHEAD_TOP, 0.50, 0.05)   # y = 100 px
    set_pt(face_shape.CHIN, 0.50, 0.45)            # y = 900 px → longueur 800
    set_pt(face_shape.CHEEK_L, 0.25, 0.28)         # x = 250
    set_pt(face_shape.CHEEK_R, 0.75, 0.28)         # x = 750 → joues 500
    set_pt(face_shape.JAW_L, 0.30, 0.42)           # x = 300
    set_pt(face_shape.JAW_R, 0.70, 0.42)           # x = 700 → mâchoire 400
    set_pt(face_shape.FOREHEAD_L, 0.28, 0.18)      # x = 280
    set_pt(face_shape.FOREHEAD_R, 0.72, 0.18)      # x = 720 → front 440
    set_pt(face_shape.LOWER_JAW_L, 0.40, 0.46)     # x = 400
    set_pt(face_shape.LOWER_JAW_R, 0.60, 0.46)     # x = 600 → bas 200
    return pts


def test_ratios_depuis_landmarks():
    r = face_shape.ratios_from_landmarks(_landmarks_visage(), 1000, 2000)
    assert r["length_width"] == pytest.approx(800 / 500, rel=1e-6)
    assert r["jaw_cheek"] == pytest.approx(400 / 500, rel=1e-6)
    assert r["forehead_cheek"] == pytest.approx(440 / 500, rel=1e-6)
    assert r["lower_jaw_cheek"] == pytest.approx(200 / 500, rel=1e-6)
    # Menton entre les deux angles de mâchoire (300 et 700), presque à la même
    # hauteur : les deux vecteurs sont quasi opposés → angle large (~147°).
    assert 140 < r["chin_angle_deg"] < 155


def test_landmarks_insuffisants_ne_concluent_pas():
    res = face_shape.analyse_face_shape([], 1000, 2000)
    assert res["shape"] == "indeterminee"
    assert res["reason"]
    assert res["outline"] is None


def test_le_trace_suit_les_points_du_contour():
    outline = face_shape.outline_from_landmarks(_landmarks_visage(), 1000, 2000)
    assert outline is not None
    assert len(outline) == len(face_shape.FACE_OVAL_INDICES)
    # Premier point = sommet du front (indice 10), ici x=0,50 · y=0,05
    assert outline[0]["x"] == pytest.approx(500.0, abs=0.2)
    assert outline[0]["y"] == pytest.approx(100.0, abs=0.2)
    assert all("x" in p and "y" in p for p in outline)


def test_le_trace_reste_disponible_si_la_pose_interdit_de_conclure():
    pose = {"yaw_deg": 25.0, "pitch_deg": 0.0, "roll_deg": 0.0}
    res = face_shape.analyse_face_shape(_landmarks_visage(), 1000, 2000, pose=pose)
    assert res["shape"] == "indeterminee"
    assert res["outline"] is not None
    assert len(res["outline"]) == len(face_shape.FACE_OVAL_INDICES)


def test_ratios_aberrants_ne_concluent_pas():
    # Joues confondues avec le menton : largeur nulle → refus explicite
    pts = _landmarks_visage()
    pts[face_shape.CHEEK_R] = SimpleNamespace(x=0.25, y=0.28, z=0.0)
    res = face_shape.analyse_face_shape(pts, 1000, 2000)
    assert res["shape"] == "indeterminee"


@pytest.mark.parametrize("ratios, attendu", [
    # Visage allongé
    ({"length_width": 1.60, "jaw_cheek": 0.80, "forehead_cheek": 0.90,
      "lower_jaw_cheek": 0.60, "chin_angle_deg": 110}, "rectangulaire"),
    # Front large + mâchoire étroite
    ({"length_width": 1.35, "jaw_cheek": 0.78, "forehead_cheek": 1.08,
      "lower_jaw_cheek": 0.60, "chin_angle_deg": 110}, "coeur"),
    # Mâchoire plus large que le front
    ({"length_width": 1.30, "jaw_cheek": 1.05, "forehead_cheek": 0.88,
      "lower_jaw_cheek": 0.70, "chin_angle_deg": 130}, "triangle"),
    # Joues plus larges que le front et la mâchoire
    ({"length_width": 1.30, "jaw_cheek": 0.85, "forehead_cheek": 0.85,
      "lower_jaw_cheek": 0.60, "chin_angle_deg": 115}, "losange"),
    # Visage court + mâchoire large → carré
    ({"length_width": 1.10, "jaw_cheek": 0.90, "forehead_cheek": 0.95,
      "lower_jaw_cheek": 0.65, "chin_angle_deg": 140}, "carree"),
    # Visage court + mâchoire étroite → rond
    ({"length_width": 1.10, "jaw_cheek": 0.80, "forehead_cheek": 0.95,
      "lower_jaw_cheek": 0.60, "chin_angle_deg": 110}, "ronde"),
    # Visage moyen + mâchoire large et menton anguleux → carré
    ({"length_width": 1.30, "jaw_cheek": 0.93, "forehead_cheek": 0.93,
      "lower_jaw_cheek": 0.68, "chin_angle_deg": 130}, "carree"),
    # Visage moyen + mâchoire moyenne → ovale
    ({"length_width": 1.35, "jaw_cheek": 0.82, "forehead_cheek": 0.90,
      "lower_jaw_cheek": 0.60, "chin_angle_deg": 115}, "ovale"),
])
def test_classification_des_formes(ratios, attendu):
    assert face_shape.classify_ratios(ratios) == attendu


def test_pose_trop_tournee_ne_conclut_pas():
    pose = {"yaw_deg": 25.0, "pitch_deg": 0.0, "roll_deg": 0.0}
    res = face_shape.analyse_face_shape(_landmarks_visage(), 1000, 2000, pose=pose)
    assert res["shape"] == "indeterminee"
    assert "tournée" in res["reason"]


def test_pose_correcte_donne_une_confiance_haute():
    pose = {"yaw_deg": 2.0, "pitch_deg": -1.0, "roll_deg": 0.5}
    res = face_shape.analyse_face_shape(_landmarks_visage(), 1000, 2000, pose=pose)
    assert res["shape"] != "indeterminee"
    assert res["confidence"] == "haute"
    assert res["indicative"] is True


def test_pose_absente_reste_prudente():
    res = face_shape.analyse_face_shape(_landmarks_visage(), 1000, 2000, pose=None)
    assert res["shape"] != "indeterminee"
    assert res["confidence"] == "moyenne"


def test_forme_proche_dune_frontiere_perd_en_confiance():
    # Exactement sur le seuil « allongé » : ±5 % suffit à basculer
    ratios = {
        "length_width": 1.50,
        "jaw_cheek": 0.80,
        "forehead_cheek": 0.90,
        "lower_jaw_cheek": 0.60,
        "chin_angle_deg": 110.0,
    }
    assert face_shape.classify_ratios(ratios) == "rectangulaire"
    variations = face_shape._stability_variations(ratios)
    assert variations > 0
    assert face_shape._confidence_from_stability(variations) != "haute"


def test_pose_depuis_matrice():
    R = Rotation.from_euler("yxz", [10.0, 5.0, -3.0], degrees=True).as_matrix()
    M = np.eye(4)
    M[:3, :3] = R
    pose = face_shape.pose_from_matrix(M)
    assert pose["yaw_deg"] == pytest.approx(10.0, abs=0.1)
    assert pose["pitch_deg"] == pytest.approx(5.0, abs=0.1)
    assert pose["roll_deg"] == pytest.approx(-3.0, abs=0.1)


def test_matrice_absente_ne_plante_pas():
    assert face_shape.pose_from_matrix(None) is None
    assert face_shape.pose_from_matrix(np.zeros((4, 4))) is None


# ── Ancrages pour l'essayage virtuel ─────────────────────────────────────────

def _landmarks_ancrages(width=1000, height=1000, roll_deg=0.0):
    """Landmarks avec iris, pont du nez et joues positionnés explicitement."""
    pts = _landmarks_visage(width, height)

    def set_pt(idx, x, y):
        pts[idx] = SimpleNamespace(x=x, y=y, z=0.0)

    # Iris : gauche image (0.40, 0.40), droite image (0.60, 0.40)
    set_pt(face_shape.IRIS_L, 0.40, 0.40)
    set_pt(face_shape.IRIS_R, 0.60, 0.40)
    if roll_deg:
        import math
        rad = math.radians(roll_deg)
        cx, cy, half = 0.50, 0.40, 0.10
        set_pt(face_shape.IRIS_L, cx - half * math.cos(rad), cy - half * math.sin(rad))
        set_pt(face_shape.IRIS_R, cx + half * math.cos(rad), cy + half * math.sin(rad))
    set_pt(face_shape.NOSE_BRIDGE, 0.50, 0.38)
    return pts


def test_ancrages_iris_et_pont():
    a = face_shape.anchors_from_landmarks(_landmarks_ancrages(), 1000, 1000)
    assert a is not None
    assert a["eye_left"] == pytest.approx({"x": 400.0, "y": 400.0})
    assert a["eye_right"] == pytest.approx({"x": 600.0, "y": 400.0})
    assert a["bridge"] == pytest.approx({"x": 500.0, "y": 380.0})
    assert a["pd_px"] == pytest.approx(200.0, abs=0.2)
    assert a["face_width_px"] == pytest.approx(500.0, abs=0.2)
    assert a["roll_deg"] == pytest.approx(0.0, abs=0.1)


def test_ancrages_suivent_la_ligne_des_yeux():
    a = face_shape.anchors_from_landmarks(_landmarks_ancrages(roll_deg=10.0), 1000, 1000)
    assert a["roll_deg"] == pytest.approx(10.0, abs=0.2)


def test_ancrages_sans_iris_utilisent_le_contour_des_yeux():
    pts = [SimpleNamespace(x=0.5, y=0.5, z=0.0) for _ in range(468)]  # modèle 468 sans iris
    for i in face_shape.EYE_CONTOUR_L:
        pts[i] = SimpleNamespace(x=0.40, y=0.40, z=0.0)
    for i in face_shape.EYE_CONTOUR_R:
        pts[i] = SimpleNamespace(x=0.60, y=0.40, z=0.0)
    for i in face_shape.EYE_CONTOUR_L[:2]:
        pts[i] = SimpleNamespace(x=0.38, y=0.42, z=0.0)
    for i in face_shape.EYE_CONTOUR_R[:2]:
        pts[i] = SimpleNamespace(x=0.62, y=0.42, z=0.0)
    pts[face_shape.NOSE_BRIDGE] = SimpleNamespace(x=0.50, y=0.38, z=0.0)
    pts[face_shape.CHEEK_L] = SimpleNamespace(x=0.25, y=0.50, z=0.0)
    pts[face_shape.CHEEK_R] = SimpleNamespace(x=0.75, y=0.50, z=0.0)
    a = face_shape.anchors_from_landmarks(pts, 1000, 1000)
    assert a is not None
    assert a["eye_left"]["x"] == pytest.approx(390.0, abs=0.2)
    assert a["eye_right"]["x"] == pytest.approx(610.0, abs=0.2)


def test_ancrages_disponibles_meme_si_forme_indeterminee():
    pose = {"yaw_deg": 30.0, "pitch_deg": 0.0, "roll_deg": 0.0}
    res = face_shape.analyse_face_shape(
        _landmarks_ancrages(), 1000, 1000, pose=pose)
    assert res["shape"] == "indeterminee"
    assert res["anchors"] is not None
    assert res["anchors"]["pd_px"] == pytest.approx(200.0, abs=0.2)


def test_ancrages_absents_si_landmarks_vides():
    assert face_shape.anchors_from_landmarks([], 1000, 1000) is None
    res = face_shape.analyse_face_shape([], 1000, 1000)
    assert res["anchors"] is None
