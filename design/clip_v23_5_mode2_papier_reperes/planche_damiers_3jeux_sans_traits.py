#!/usr/bin/env python3
"""Planche 1:1 — 3 JEUX COMPLETS par A4 (3 clips par feuille).

Un « jeu » = 1 pièce faciale (5 damiers) + 2 patchs latéraux (un par bras).
Le patch a un coin chanfreiné (détrompeur de sens) et se découpe en 3 disques.

Facial : positions du clip (-50/0/+50 à z=3, ±25 à z=35,00), plan (X,Z).
Latéral : 3 mires par bras, coordonnées relatives à l'axe du triangle
          (u = y + 26,5 ; v = z) → patch identique pour les deux bras.

Échelle 1:1 : 1 unité = 1 mm. Sortie PDF vectoriel + PNG de contrôle.
"""
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle, Circle, Polygon, Wedge
import shapely.geometry as sg
from shapely.ops import unary_union

# ── cotes (mm) ─────────────────────────────────────────────────────────────
FAC = [(-50.0, 3.0), (0.0, 3.0), (50.0, 3.0), (-25.0, 35.0), (25.0, 35.0)]
COLLIER_D, MOTIF_D, CARREAU = 13.6, 10.0, 5.0
BAR_Z0, BAR_Z1, BAR_X = 0.0, 6.0, 56.8
STEM_X, STEM_BASE_D, STEM_TOP_D = 25.0, 4.0, 13.6

LAT = [(-12.5, 12.0), (0.0, 28.0), (12.5, 12.0)]      # u, v relatifs au patch
LAT_U, LAT_V0, LAT_V1 = 19.3, 5.2, 34.8               # 38,6 × 29,6
CHANFREIN = 3.0

W, H = 210.0, 297.0
N_JEUX = 3
FAC_W, FAC_H = 116.0, 48.0
GAP_FP, PATCH_W, PATCH_H, GAP_JEU = 2.0, 38.6, 29.6, 4.0
X0, TOP = 10.0, 268.0

fig = plt.figure(figsize=(W / 25.4, H / 25.4))
ax = fig.add_axes([0, 0, 1, 1])
ax.set_xlim(0, W); ax.set_ylim(0, H); ax.set_aspect("equal"); ax.axis("off")

COUPE = dict(color="#c62828", lw=0.8, ls=(0, (4, 2)), zorder=4)
CADRE = dict(color="#546e7a", lw=0.6, ls=(0, (1, 1.5)), zorder=3)


def damier(cx, cy):
    """Damier 2×2 : deux quartiers noirs opposés du cercle Ø10.
    Haut-gauche (90–180°) et bas-droite (270–360°) ; les autres sont blancs.
    Les frontières noir/blanc sont les diamètres : aucun trait n'est imprimé."""
    ax.add_patch(Wedge((cx, cy), MOTIF_D / 2, 90, 180,
                       facecolor="black", edgecolor="none", zorder=2))
    ax.add_patch(Wedge((cx, cy), MOTIF_D / 2, 270, 360,
                       facecolor="black", edgecolor="none", zorder=2))
    ax.plot([cx], [cy], marker="+", ms=2.5, color="#9e9e9e", zorder=5)


def jeu_facial(ox, oy):
    """ox = page x de la mire x=0 ; oy = page y de z=0."""
    X = lambda x: ox + x
    Y = lambda z: oy + z
    ax.add_patch(Rectangle((X(-58), Y(-4.5)), FAC_W, FAC_H, fill=False, **CADRE))
    # contour de découpe = bord extérieur de l'union : il ne traverse aucun damier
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


# ══════════════ LES 3 JEUX ══════════════
pas = FAC_H + GAP_FP + PATCH_H + GAP_JEU
for i in range(N_JEUX):
    ytop = TOP - i * pas
    jeu_facial(X0 + FAC_W / 2, ytop - FAC_H + 4.5)
    vy0 = ytop - FAC_H - GAP_FP - LAT_V1   # haut du patch = bas du cadre facial - 2 mm
    pair_w = 2 * PATCH_W + 3.0
    left = X0 + FAC_W / 2 - pair_w / 2
    patch_lateral(left + LAT_U, vy0)
    patch_lateral(left + PATCH_W + 3.0 + LAT_U, vy0)
    ax.text(X0 + FAC_W + 4, ytop - 10, f"JEU {i + 1}", fontsize=7,
            fontweight="bold", color="#37474f", va="top")
    ax.text(X0 + FAC_W + 4, ytop - 16, "1 facial\n+ 2 patchs", fontsize=5,
            color="#546e7a", va="top", linespacing=1.3)

# ══════════════ COTE DE CONTRÔLE (verticale, marge droite) ════════════════
gx, gy0, gy1 = 199.0, 96.0, 196.0
ax.plot([gx, gx], [gy0, gy1], color="black", lw=1.0)
for i in range(0, 101, 10):
    y = gy0 + i
    h = 3.0 if i % 50 == 0 else 1.8
    ax.plot([gx - h, gx + h], [y, y], color="black", lw=0.8)
ax.text(gx - 4.6, (gy0 + gy1) / 2, "COTE DE CONTRÔLE — 100,00 mm", rotation=90,
        ha="center", va="center", fontsize=6.2)
ax.text(gx - 8.2, (gy0 + gy1) / 2, "écart > 0,1 mm → corriger l'échelle", rotation=90,
        ha="center", va="center", fontsize=4.4, color="#c62828")

# ══════════════ TEXTES ══════════════
ax.text(W / 2, 290, "Damiers du clip v23.5 — planche 1:1 · 3 jeux par A4 · sans traits imprimés",
        ha="center", fontsize=11.5, fontweight="bold")
ax.text(W / 2, 284,
        "Imprimer à 100 % sur feuille autocollante, FACE NON ADHÉSIVE. Ne pas ajuster à la page.",
        ha="center", fontsize=7)
ax.text(W / 2, 279,
        "Facial : découper le cadre, coller, presser les 5 colliers, puis découper le long du rouge.    "
        "Latéral : découper les patchs, coller 1 par bras, presser, découper les 3 disques.",
        ha="center", fontsize=6)
ax.text(W / 2, 14,
        "Positions faciales : −50 / 0 / +50 mm à z = 3 — ±25 mm à z = 35,00.    "
        "Latérales : triangle isocèle 25,00 / 20,30 / 20,30 mm.",
        ha="center", fontsize=5.4, color="#555")
ax.text(W / 2, 4,
        "Sans traits de séparation imprimés : les frontières noir/blanc sont les bords des quartiers. "
        "Le « + » central reste le repère d'alignement.",
        ha="center", fontsize=5.4, color="#555")
ax.text(W / 2, 8,
        "Un jeu = 1 pièce faciale + 2 patchs (identiques, 1 par bras). "
        "Contour rouge = bord extérieur de la pièce : il ne traverse aucun damier.",
        ha="center", fontsize=5.4, color="#555")

fig.savefig("/home/driss/Documents/clip_v23_5_mode2/damiers_facial_lateral_sans_traits_1-1.pdf")
fig.savefig("/home/driss/Documents/clip_v23_5_mode2/damiers_facial_lateral_sans_traits_1-1.png", dpi=200)
print("ok —", N_JEUX, "jeux,", N_JEUX * 11, "mires")
