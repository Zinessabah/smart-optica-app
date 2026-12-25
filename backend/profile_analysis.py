"""Analyse de la photo de profil — helpers purs OpenCV / MediaPipe.

Extrait de main.py pour alléger le routeur. Aucune dépendance FastAPI : les
fonctions reçoivent ce dont elles ont besoin (landmarker, landmarks déjà
détectés) et restent testables isolément.
"""
from typing import Optional

import cv2
import numpy as np


def detect_temple_angle(image: np.ndarray, roi_x0: int, roi_x1: int, roi_y0: int, roi_y1: int) -> Optional[float]:
    """
    Détecte l'angle de la branche (temple) dans la photo de profil.
    
    La branche est une ligne quasi-horizontale allant de la charnière vers l'oreille.
    On utilise Canny + HoughLines dans la ROI de la tempe droite.
    
    Retourne l'angle en degrés par rapport à l'horizontale (0° = horizontale, >0 = descend vers la droite).
    """
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    roi = gray[roi_y0:roi_y1, roi_x0:roi_x1]
    
    # Edge detection adaptatif
    blurred = cv2.GaussianBlur(roi, (5, 5), 0)
    edges = cv2.Canny(blurred, 30, 100)
    
    # HoughLines — chercher des lignes dans la ROI
    lines = cv2.HoughLines(edges, 1, np.pi / 180, threshold=40)
    
    if lines is None:
        return None
    
    # Filtrer les lignes quasi-horizontales (0° ± 25°)
    angles = []
    for line in lines:
        rho, theta = line[0]
        angle_deg = np.degrees(theta) - 90  # theta est l'angle normal, on veut l'angle de la ligne
        # Normaliser entre -90 et 90
        if angle_deg < -90:
            angle_deg += 180
        elif angle_deg > 90:
            angle_deg -= 180
        
        # Garder les lignes proches de l'horizontale
        if abs(angle_deg) < 25:
            angles.append(angle_deg)
    
    if not angles:
        return None
    
    # Médiane pour robustesse
    return float(np.median(angles))


def compute_pantoscopic_angle(markers_px: list, scale_known: Optional[float] = None, temple_angle_deg: Optional[float] = None) -> float:
    """
    Calcule l'angle pantoscopique par l'angle RELATIF entre :
    - La droite des 2 marqueurs latéraux (plan du verre)
    - La branche (temple)
    
    Cette méthode est insensible à l'angle de prise de vue.
    
    Si temple_angle_deg est None, utilise la méthode absolue (par rapport à la verticale).
    """
    if len(markers_px) < 2:
        return 0.0

    dx_px = markers_px[1][0] - markers_px[0][0]
    dy_px = markers_px[1][1] - markers_px[0][1]
    
    if dy_px == 0:
        return 0.0
    
    # Angle du plan du verre par rapport à l'HORIZONTALE
    # arctan2(dy, dx) → 90° si vertical pur, 0° si horizontal pur
    lens_angle_from_horiz = abs(np.degrees(np.arctan2(dy_px, dx_px)))
    
    if temple_angle_deg is not None:
        # Méthode relative : pantoscopic = 90° - |lens_horiz - temple_horiz|
        # Temple est quasi-horizontal (0°), lens est quasi-vertical (90°)
        # Si lens penche en avant, son angle horizontal diminue
        relative = 90.0 - abs(lens_angle_from_horiz - abs(temple_angle_deg))
        return round(max(0.0, min(relative, 30.0)), 1)
    else:
        # Méthode absolue : pantoscopic = 90° - lens_angle_from_horiz
        return round(max(0.0, 90.0 - lens_angle_from_horiz), 1)


LANDMARKS_NOT_PROVIDED = object()


def detect_profile_landmarks(image: np.ndarray, landmarker):
    """Une seule inférence MediaPipe FaceLandmarker (appelée dans le threadpool)."""
    import mediapipe as mp
    rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
    result = landmarker.detect(mp_img)
    return result.face_landmarks or []


def estimate_vertex_distance(image: np.ndarray, markers: list, scale_mm_per_px: float,
                             face_landmarks=LANDMARKS_NOT_PROVIDED,
                             landmarker=None) -> Optional[float]:
    """
    Estime la distance vertex (D'L) à partir de la photo de profil
    et des landmarks MediaPipe.

    `face_landmarks` peut être fourni par l'appelant pour réutiliser une détection
    déjà faite (analyze_profile ne lance qu'UNE inférence pour le vertex ET le
    drapeau face_detected). S'il est omis, la détection est faite ici.

    Retourne la distance en mm, ou None si le visage n'est pas détecté.
    """
    h, w, _ = image.shape

    if face_landmarks is LANDMARKS_NOT_PROVIDED:
        if landmarker is None:
            return None
        face_landmarks = detect_profile_landmarks(image, landmarker)

    if not face_landmarks:
        return None

    landmarks = face_landmarks[0]
    count = len(landmarks)

    # Position de la cornée (iris) en coordonnées relatives
    # 468 = iris gauche, 473 = iris droit
    # En photo de profil droit, on voit surtout l'œil droit
    if count > 473:
        cornea = landmarks[473]  # œil droit (visible de profil)
    elif count > 468:
        cornea = landmarks[468]  # œil gauche (peut-être partiellement visible)
    else:
        return None

    # Position de la tempe / bord du visage
    # 234 = tempe gauche, 454 = tempe droite
    temple_idx = 454 if count > 454 else 234
    temple = landmarks[temple_idx]

    # En photo de profil, l'axe de PROFONDEUR (cornée → plan du verre) est porté
    # par la droite des deux mires latérales métrologiques : elles ont la même
    # hauteur (z = 12 mm) et ne diffèrent que par y (profondeur). La projection
    # se fait donc SUR cette direction, pas sur l'axe x de l'image : si la photo
    # est inclinée (roulis), la droite des mires tourne avec l'image et la
    # projection reste l'écart de profondeur réel (une simple différence de x
    # serait majorée de 1/cos(roulis)).
    cornea_px = np.array([cornea.x * w, cornea.y * h], dtype=float)
    markers_arr = np.asarray(markers[:2], dtype=float)
    marker_mid = markers_arr.mean(axis=0)
    pair_vec = markers_arr[1] - markers_arr[0]
    pair_len = float(np.linalg.norm(pair_vec))

    delta = cornea_px - marker_mid
    if pair_len > 1e-6:
        axe_profondeur = pair_vec / pair_len
        depth_px = abs(float(np.dot(delta, axe_profondeur)))
    else:
        # Repli si les 2 mires sont confondues (détection dégradée) : ancien calcul.
        depth_px = abs(float(delta[0]))

    # Distance géométrique brute iris → plan des mires, sans correction empirique.
    # NB : l'iris MediaPipe approxime le plan cornée — c'est une estimation d'image,
    # pas une mesure optique corrigée.
    vertex_mm = depth_px * scale_mm_per_px

    return round(max(vertex_mm, 0.0), 1)
