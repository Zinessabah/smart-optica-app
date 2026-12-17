# Clip v23.5 — option B : ergots latéraux horizontaux, damier inchangé

## Le principe

L'ergot est solidaire de l'insert. Pour le mettre à l'horizontale sans faire
pivoter le damier, on **découple les deux** :

- le **motif** reste dessiné à 0° dans le repère de l'insert (phase inchangée) ;
- les **ergots** de la variante latérale sont décalés de **90°** *dans la pièce* ;
- les **encoches** des logements latéraux suivent le même décalage.

L'insert se pose donc toujours à 0° dans son logement : ce que voit la caméra
est **rigoureusement identique à la v23.2**. Seule la position des ergots change.

> **Conséquence** : deux références d'insert — **5 faciaux** (ergots à 0/180) et
> **6 latéraux** (ergots à 90/270). Elles ne sont pas interchangeables : un
> insert latéral ne peut pas entrer dans un logement facial, et réciproquement.
> C'est un détrompeur, pas une contrainte.

## Ce qui change par rapport à la v23

| | v23 | **v23.5** |
|---|---|---|
| Ouverture faciale | 4,00 | **5,00** |
| Paroi AR faciale | 2,50 | **3,50** (égale à l'avant) |
| Paroi AV faciale | 3,00 | **3,50** |
| Profondeur faciale (Y) | 9,50 | **12,00** |
| **Descente faciale (Z)** | 6,00 | **12,00** (+6,00) |
| Entrée de la vis faciale | y = −4,50 (arrière) | **y = +8,00 (avant)** |
| Ouverture latérale | 6,00 | **5,00** |
| Paroi extérieure latérale | 2,50 | **3,50** |
| Ergots des inserts | 0/60, 0/90, 0/120, 0/180 | **0/180 (facial) · 90/270 (latéral)** |

> **Repère des ergots.** Les angles ci-dessus sont ceux du STL d'impression de
> l'insert (vue de dessus, depuis +Z). Une fois monté, l'ergot latéral est
> horizontal ; le motif, lui, reste à 0° dans son logement — c'est tout l'objet
> de l'option B.

> La table décrit l'état final v23 → v23.5. Les lignes « ouverture », « parois »
> et « descente » proviennent des v23.1/v23.2 ; la seule évolution propre à la
> v23.5 est le découplage ergots/motif (dernière ligne).

## Cotes relevées sur les STL exportés

| mâchoire | coupe | paroi 1 | ouverture | paroi 2 | total | descente Z |
|---|---|---|---|---|---|---|
| faciale (x = ±25) | x = +25 | **3,50** (AR, y −5,00 → −1,50) | **5,00** | **3,50** (AV, +3,50 → +7,00) | **12,00** | **12,00** |
| latérale (bras) | y = −26,5 | 2,50 (INT) | **5,00** (x 73,0 → 78,0) | **3,50** (EXT, 78,0 → 81,5) | 11,00 | 6,00 |

Barre, mires et écartements **inchangés** : pointes à ±25 mm (z = 34,92 mesuré),
base 100,00 mm, plan facial y = 0.

## Les vis

**M3 plastique autotaraudeuse**, pilote **Ø2,5**, prise de **3,50 mm** des deux
côtés. Longueur conseillée : **M3 × 10**.

- **Faciale** : par l'**AVANT** (entrée y = +8,0), traverse la paroi avant et
  pousse le cerclage contre la paroi arrière (−1,50). Rien côté porteur.
- **Latérale** : par l'**EXTÉRIEUR** (x 81,5 → 82,5), même prise.

## Fichiers

| fichier | volume | à faire |
|---|---|---|
| `01_facial_2bras.stl` | 7,192 cm³ (≈ 8,9 g) | **imprimer** |
| `02_facial_1bras_allege.stl` | 7,048 cm³ (≈ 8,7 g) | alternative 1 rail |
| `03_bras_droit_x1.stl` | 3,038 cm³ (≈ 3,8 g) | **imprimer** |
| `04_bras_gauche_x1.stl` | 3,038 cm³ (≈ 3,8 g) | **imprimer** |
| `05_inserts_blancs.stl` | 1,610 cm³ (≈ 2,0 g) | **imprimer** — 2 rangées : **5 faciaux** (haut) + **6 latéraux** (bas) |
| `06_inserts_noirs.stl` | 0,260 cm³ (≈ 0,3 g) | réutilisable (md5 inchangé depuis la v23) |

Sur la plaque `05`, la rangée du haut (y = 0) porte les **5 inserts faciaux**,
la rangée du bas (y = −18) les **6 latéraux**. Elles se distinguent à l'œil par
l'orientation des ergots.

## Contrôles effectués (mesurés, pas estimés)

- **Maillage** : 0 arête libre, 0 arête non-manifold sur les six pièces ;
- **11 inserts** : 11 coquilles de **0,1463 cm³** — même volume, deux variantes ;
- **ergots, relevés sur le STL de la plaque** : les 5 faciaux à **0/180°**, les
  6 latéraux à **90/270°** ;
- **phase du damier, relevée sur les carreaux en place** : bras droit
  `(−0,716, +0,698)` — **identique à la v23.2**. La caméra voit exactement le
  même motif : la détection latérale n'est pas affectée ;
- trous de vis vérifiés par coupe : à z = −3 la paroi avant est traversée, la
  paroi arrière reste pleine.

## Pourquoi pas une simple rotation de l'insert

Mesuré sur 4 photos réelles de profil : tourner l'insert de 90° (donc le damier
avec lui) fait passer la détection de **2 mires** (scores 0,77–0,84) à **0
mire**. Le gabarit `lateral_checker._gabarit()` attend les quadrants NO/SE
sombres ; une rotation de 90° les met en NE/SO, et les angles balayés ne
couvrent que ±24°.

Ajouter 90° aux angles récupère 3 photos sur 4 (écart 0-1 px) mais crée une
**fausse paire** sur la 4ᵉ (328 et 404 px). C'est pour cela que l'option B
découple les ergots du motif au lieu de tourner l'insert.

## Après impression — ce que je mesure avant de toucher au code

1. **ouverture** : 5,00 attendu ; en FDM elle sort typiquement à 4,85-4,95. Si
   la monture fait 5,00 pile, on passe à 5,20 ;
2. **descente** : 12,00 mm, et vérifier que la mâchoire ne touche pas le verre ;
3. **vis** : la tête ne doit pas dépasser de la paroi avant ;
4. **ergots** : les inserts doivent s'engager sans forcer et se poser à plat
   (jeu de 0,05 mm) ; vérifier qu'un insert latéral **refuse** un logement
   facial (détrompeur).

**Aucune cote v23.5 n'entre dans `clip_geometry.py` avant d'être mesurée sur la
pièce imprimée.**

> **Note de traçabilité (2026-10-25).** Depuis, les cotes v23.5 ont été
> intégrées à `backend/clip_geometry.py` après mesure du kit
> (±25 / z = 34,92). Le présent `LISEZ-MOI.md` reste la notice de la version
> expédiée à l'impression. Le dossier `clip_v23_2_a_imprimer` a été écrasé : il
> contient aujourd'hui une copie octet pour octet du kit v23.5. Le kit v23
> intact reste `clip_v23_a_imprimer`.
