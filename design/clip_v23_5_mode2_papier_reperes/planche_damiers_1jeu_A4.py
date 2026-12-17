#!/usr/bin/env python3
"""Planche 1:1 — UN SEUL JEU par A4 (facial 5 damiers + 2 patchs latéraux).

Les pièces restent à l'échelle 1:1 : c'est l'espacement qui augmente, pas les
damiers. Une cote de contrôle de 100,00 mm permet de vérifier l'imprimante.
"""
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle, Circle, Polygon
import shapely.geometry as sg
from shapely.ops import unary_union

# ── cotes (mm) ─────────────────────────────────────────────────────────────
FAC = [(-50.0, 3.0), (0.0, 3.0), (50.0, 3.0), (-25.0, 35.0), (25.0, 35.0)]
COLLIER_D, MOTIF_D, CARREAU = 13.6, 10.0, 5.0
BAR_Z0, BAR_Z1, BAR_X = 0.0, 6.0, 56.8
STEM_X, STEM_BASE_D, STEM_TOP_D = 25.0, 4.0, 13.6
LAT = [(-12.5, 12.0), (0.0, 28.0), (12.5, 12.0)]
LAT_U, LAT_V0, LAT_V1 = 19.3, 5.2, 34.8
CHANFREIN = 3.0

W, H = 210.0, 297.0
fig = plt.figure(figsize=(W / 25.4, H / 25.4))
ax = fig.add_axes([0, 0, 1, 1])
ax.set_xlim(0, W); ax.set_ylim(0, H); ax.set_aspect("equal"); ax.axis("off")

COUPE = dict(color="#c62828", lw=0.8, ls=(0, (4, 2)), zorder=4)
CADRE = dict(color="#546e7a", lw=0.6, ls=(0, (1, 1.5)), zorder=3)


def damier(cx, cy):
    """Damier 2×2, noir en haut-gauche et bas-droite, rogné à Ø10."""
    disque = Circle((cx, cy), MOTIF_D / 2, transform=ax.transData)
    for dx, dy in ((-CARREAU / 2, CARREAU / 2), (CARREAU / 2, -CARREAU / 2)):
        r = Rectangle((cx + dx - CARREAU / 2, cy + dy - CARREAU / 2), CARREAU, CARREAU,
                      facecolor="black", edgecolor="none", zorder=2)
        ax.add_patch(r); r.set_clip_path(disque)
    for (x0, y0, x1, y1) in ((cx, cy - MOTIF_D / 2, cx, cy + MOTIF_D / 2),
                             (cx - MOTIF_D / 2, cy, cx + MOTIF_D / 2, cy)):
        ligne, = ax.plot([x0, x1], [y0, y1], color="#9e9e9e", lw=0.22, zorder=4)
        ligne.set_clip_path(disque)
    ax.plot([cx], [cy], marker="+", ms=2.5, color="#9e9e9e", zorder=5)


def jeu_facial(ox, oy):
    """ox = page x de la mire x=0 ; oy = page y de z=0."""
    X = lambda x: ox + x
    Y = lambda z: oy + z
    ax.add_patch(Rectangle((X(-58), Y(-4.5)), 116, 48, fill=False, **CADRE))
    formes = [sg.box(X(-BAR_X), Y(BAR_Z0), X(BAR_X), Y(BAR_Z1))]
    for cx, cz in FAC:
        formes.append(sg.Point(X(cx), Y(cz)).buffer(COLLIER_D / 2, quad_segs=64))
    for sx in (-1, 1):
        xc = sx * STEM_X
        formes.append(sg.Polygon([
            (X(xc - STEM_BASE_D / 2), Y(BAR_Z1)), (X(xc + STEM_BASE_D / 2), Y(BAR_Z1)),
            (X(xc + STEM_TOP_D / 2), Y(35.0)), (X(xc - STEM_TOP_D / 2), Y(35.0))]))
    union = unary_union(formes)
    for geom in getattr(union, "geoms", [union]):
        if geom.geom_type == "Polygon":
            xs, ys = geom.exterior.xy
            ax.plot(xs, ys, **COUPE)
    for cx, cz in FAC:
        damier(X(cx), Y(cz))


def patch_lateral(ux0, vy0):
    """ux0 = page x de u=0 ; vy0 = page y de v=0. Coin haut-gauche chanfreiné."""
    U, v0, v1, ch = LAT_U, LAT_V0, LAT_V1, CHANFREIN
    ax.add_patch(Polygon([(ux0 - U + ch, vy0 + v1), (ux0 + U, vy0 + v1),
                          (ux0 + U, vy0 + v0), (ux0 - U, vy0 + v0),
                          (ux0 - U, vy0 + v1 - ch)],
                         closed=True, fill=False, **CADRE))
    ax.text(ux0 - U + ch / 2 - 1.2, vy0 + v1 - 1.6, "haut", fontsize=3.4,
            color="#546e7a", ha="center", va="top", rotation=45)
    for u, v in LAT:
        ax.add_patch(Circle((ux0 + u, vy0 + v), COLLIER_D / 2, fill=False, **COUPE))
        damier(ux0 + u, vy0 + v)


# ── placement : 1 jeu, très espacé ────────────────────────────────────────
# Facial en haut, centré ; deux patchs en dessous, séparés de 25 mm.
jeu_facial(105.0, 208.5)                 # cadre facial de y=204 à y=252
patch_lateral(73.2, 144.2)               # patch gauche, cadre 53,9..92,5
patch_lateral(136.8, 144.2)              # patch droit, cadre 117,5..156,1

# ── cote de contrôle 100 mm (marge droite) ─────────────────────────────────
gx, gy0, gy1 = 195.0, 60.0, 160.0
ax.plot([gx, gx], [gy0, gy1], color="black", lw=1.0)
for i in range(0, 101, 10):
    y = gy0 + i
    h = 3.0 if i % 50 == 0 else 1.8
    ax.plot([gx - h, gx + h], [y, y], color="black", lw=0.8)
ax.text(gx - 4.6, (gy0 + gy1) / 2, "COTE DE CONTRÔLE — 100,00 mm", rotation=90,
        ha="center", va="center", fontsize=6.2)
ax.text(gx - 8.2, (gy0 + gy1) / 2, "écart > 0,1 mm → corriger l'échelle", rotation=90,
        ha="center", va="center", fontsize=4.4, color="#c62828")

# ── textes ─────────────────────────────────────────────────────────────────
ax.text(W / 2, 289, "Damiers du clip v23.5 — planche 1:1 · 1 jeu par A4",
        ha="center", fontsize=13, fontweight="bold")
ax.text(W / 2, 282,
        "Imprimer à 100 % sur feuille autocollante, FACE NON ADHÉSIVE. Ne pas ajuster à la page.",
        ha="center", fontsize=7.5)
ax.text(W / 2, 276,
        "Facial : découper le cadre, coller, presser les 5 colliers, puis découper le long du rouge.    "
        "Latéral : découper les patchs, coller 1 par bras, presser, découper les 3 disques.",
        ha="center", fontsize=6.3)
ax.text(W / 2, 186, "JEU 1 — 1 facial + 2 patchs latéraux", ha="center",
        fontsize=8, fontweight="bold", color="#37474f")
ax.text(W / 2, 180,
        "Les pièces sont à l'échelle 1:1 ; seul l'espacement est augmenté pour faciliter la découpe.",
        ha="center", fontsize=6.2, color="#555")
ax.text(W / 2, 26,
        "Positions faciales : −50 / 0 / +50 mm à z = 3 — ±25 mm à z = 35,00.    "
        "Latérales : triangle isocèle 25,00 / 20,30 / 20,30 mm.",
        ha="center", fontsize=5.6, color="#555")
ax.text(W / 2, 19,
        "Un jeu = 1 pièce faciale + 2 patchs (identiques, 1 par bras). "
        "Contour rouge = bord extérieur de la pièce : il ne traverse aucun damier.",
        ha="center", fontsize=5.6, color="#555")
ax.text(W / 2, 12,
        "Le « + » de chaque damier s'aligne sur le point central gravé dans le collier.",
        ha="center", fontsize=5.6, color="#555")

fig.savefig("/home/driss/Documents/clip_v23_5_mode2/damiers_1jeu_A4_1-1.pdf")
fig.savefig("/home/driss/Documents/clip_v23_5_mode2/damiers_1jeu_A4_1-1.png", dpi=200)
print("ok — 1 jeu, 11 mires")
