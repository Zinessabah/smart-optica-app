"""Porte de qualité des images — un seul endroit pour toutes les règles.

Deux niveaux, volontairement séparés :

1. INTÉGRITÉ (toujours) — le fichier n'est pas vide et son format est reconnu par
   signature (magic bytes), pas par son extension. Sans ce contrôle,
   `_save_upload` écrivait des fichiers de 0 octet dans les uploads.

2. RÉSOLUTION (seuils dérivés) — assez de pixels pour tenir la précision cible.
   Le seuil n'est PAS arbitraire, il vient de la chaîne métrologique.

Origine des seuils (précision cible ±0,5 mm, fixée par Driss) :

    L'erreur relative d'échelle vaut  pointé_mire / écartement_px.

    Avec un pointé de mire à 1 px et un budget d'échelle de 0,3 mm sur une DP de
    65 mm (soit 0,46 %), il faut environ 217 px entre les deux mires.

    · Mires FACIALES  50 mm · champ typique 400 mm → 12,5 % de la largeur
                        → 217 / 0,125 ≈ 1740 px → seuil 2000 px
    · Mires LATÉRALES 25 mm · champ typique 300 mm →  8,3 % de la largeur
                        → 217 / 0,083 ≈ 2600 px → seuil 2600 px

    Le champ typique est une hypothèse EXPLICITE : c'est le cadrage courant. Un
    cadrage plus large reste accepté par le contrôle géométrique des mires, qui
    juge sur les pixels réellement trouvés, pas sur une hypothèse.

On mesure le GRAND côté de l'image : indépendant de l'orientation, donc insensible
à la rotation EXIF (le navigateur et OpenCV ne la présentent pas de la même façon,
mais le grand côté est le même).
"""

import io

from fastapi import HTTPException

# ── Plafonds de robustesse (toujours appliqués) ──────────────────────────────
# Une photo de capteur courant pèse quelques Mo et fait 12 à 48 Mpx (4032×3024
# pour l'iPad, 8000×6000 pour un 48 Mpx). Au-delà, ce n'est plus une photo :
# c'est une bombe de décompression qui ferait allouer des centaines de Mo à
# OpenCV avant même d'être jugée sur sa résolution. Le plafond en pixels est
# vérifié sur l'EN-TÊTE (Pillow) avant tout décodage, puis après décodage en
# filet de sécurité si l'en-tête n'a pas pu être lu.
MAX_IMAGE_BYTES = 40 * 1024 * 1024
MAX_IMAGE_PIXELS = 60_000_000

# ── Seuils de résolution, en pixels sur le grand côté ────────────────────────
MIN_LONG_SIDE_FACE = 2000      # photo faciale : calibrage sur les 3 mires à 50 mm
MIN_LONG_SIDE_PROFILE = 2600   # photo de profil : échelle sur les 2 mires à 25 mm
                               #   (25 mm occupent moins de largeur : plus exigeant)

KIND_FACE = "faciale"
KIND_PROFILE = "latérale"

# Formats acceptés, identifiés par leur signature et non par leur extension
JPEG_SIG = b"\xff\xd8\xff"
PNG_SIG = b"\x89PNG\r\n\x1a\n"


def detect_format(data: bytes) -> str | None:
    """Retourne 'jpeg', 'png', 'webp' ou None. Signature réelle, jamais l'extension."""
    if data[:3] == JPEG_SIG:
        return "jpeg"
    if data[:8] == PNG_SIG:
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


def validate_image_bytes(data: bytes) -> str:
    """Intégrité minimale. Lève une 400 explicite, retourne le format sinon.

    Utilisé par TOUT chemin qui reçoit une image — analyse comme sauvegarde.
    """
    if not data or len(data) < 12:
        raise HTTPException(400, "Fichier vide ou trop court")
    fmt = detect_format(data)
    if fmt is None:
        raise HTTPException(
            400, "Type de fichier non autorisé (JPEG/PNG/WebP uniquement)")
    return fmt


def check_image_bytes(data: bytes, max_bytes: int | None = None) -> None:
    """Lève une 413 si le fichier dépasse le plafond d'octets."""
    if max_bytes is None:
        max_bytes = MAX_IMAGE_BYTES
    if len(data) > max_bytes:
        raise HTTPException(
            413, f"Image trop volumineuse : {len(data)} octets, maximum {max_bytes}.")


def check_image_dimensions(width: int, height: int,
                           max_pixels: int | None = None) -> None:
    """Lève une 413 si l'image dépasse le plafond de pixels (bombe de décompression)."""
    if not width or not height:
        return
    if max_pixels is None:
        max_pixels = MAX_IMAGE_PIXELS
    pixels = width * height
    if pixels > max_pixels:
        raise HTTPException(
            413, f"Image trop grande : {width}×{height} ({pixels} pixels), "
                 f"maximum {max_pixels} pixels.")


def read_image_dimensions(data: bytes) -> tuple[int, int] | None:
    """Lit (largeur, hauteur) depuis l'en-tête sans décoder les pixels.

    Pillow lit l'en-tête en quelques microsecondes et refuse lui-même les images
    au-delà de son propre seuil de bombe. Retourne None si l'en-tête est illisible
    (le décodage tranchera) ; une bombe explicitement détectée lève 413.
    """
    try:
        from PIL import Image
    except ImportError:  # pragma: no cover — Pillow est dans requirements.txt
        return None
    try:
        with Image.open(io.BytesIO(data)) as im:
            return im.size
    except Exception as exc:
        bomb_error = getattr(Image, "DecompressionBombError", None)
        if bomb_error is not None and isinstance(exc, bomb_error):
            raise HTTPException(
                413, "Image trop grande : dimensions au-delà du plafond de sécurité.")
        return None


def validate_image_payload(data: bytes) -> str:
    """Porte complète d'une image reçue : taille, signature, dimensions.

    Retourne le format détecté ('jpeg', 'png', 'webp'). Utilisée par les analyses
    et la sauvegarde des mesures pour que les deux appliquent exactement les mêmes
    plafonds.
    """
    check_image_bytes(data)
    fmt = validate_image_bytes(data)
    dims = read_image_dimensions(data)
    if dims is not None:
        check_image_dimensions(*dims)
    return fmt


def resolution_error(width: int, height: int, kind: str) -> str | None:
    """Message d'erreur si la résolution est insuffisante, None sinon."""
    if not width or not height:
        return "Dimensions de l'image illisibles"
    seuil = MIN_LONG_SIDE_FACE if kind == KIND_FACE else MIN_LONG_SIDE_PROFILE
    grand = max(width, height)
    if grand >= seuil:
        return None
    return (f"Résolution insuffisante pour la photo {kind} : {width}×{height}. "
            f"Le grand côté doit atteindre {seuil} px pour garantir la précision "
            f"de ±0,5 mm — il en fait {grand}.")


def check_resolution(width: int, height: int, kind: str) -> None:
    """Lève une 422 si la résolution ne permet pas la précision cible."""
    message = resolution_error(width, height, kind)
    if message:
        raise HTTPException(422, message)
