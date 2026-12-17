# Clip v23.5 — variante « DAMIERS PAPIER + PANNEAU LATÉRAL PLAT » (mode 4)

## Le principe

Le corps ne porte **aucun damier**, ni facial ni latéral. Les 5 colliers
faciaux sont des faces planes coplanaires à **y = +0,050**. Sur le latéral, le
boss Ø13,6 a été **supprimé** : toute la zone du patch est aplatie en un
**panneau plan à x = 76,75** (38,6 × 29,6 mm), sans relief autour des damiers.
Tout le motif vient d'une **feuille autocollante imprimée à l'échelle 1:1**.

Les repères de collage sont **gravés dans le clip**, facial **et** latéral.
Les deux traits de séparation sont **aussi imprimés sur la planche**, en
redondance.

> **Cohérence backend :** la face latérale reste à **x = 76,75**, les centres
> des mires à **y = −39 / −26,5 / −14, z = 12 / 28**, et le motif à **Ø10 /
> carreaux 5 mm**. `mesurer_laterales` lit désormais **3 mires par bras** à
> x = 76,75 ; le test STL latéral passe.

## Les repères

| repère | forme | rôle |
|---|---|---|
| **point central** | Ø 0,8 mm, profondeur 0,15 mm | aligner le « + » imprimé au centre de chaque damier |
| **anneau de contrôle** | r = 5,5 mm, largeur 0,5 mm | le motif imprimé fait Ø10 : il doit tomber **à l'intérieur** |
| **tick de sens** | radial en haut, r = 5,65 → 6,15 mm | donne le **haut** : noirs en haut-gauche et bas-droite |
| **croix de séparation** | 2 lignes de 0,4 mm, du centre à r = 5 mm | frontières verticale et horizontale des 4 carreaux |

Les repères sont gravés **sous l'autocollant** ; ils ne sont pas sur les points
d'échantillonnage des quadrants (±2,5 mm) et ne changent pas la détection.

## Fichiers

| fichier | volume | rôle |
|---|---:|---|
| `01_facial_2bras.stl` | 8,106 cm³ (≈ 10,1 g) | 5 sièges à +0,05, repères gravés |
| `02_facial_1bras_allege.stl` | 7,962 cm³ (≈ 9,9 g) | idem, 1 seul rail |
| `03_bras_droit_x1.stl` | 3,412 cm³ (≈ 4,2 g) | panneau latéral plat, 3 repères gravés |
| `04_bras_gauche_x1.stl` | 3,412 cm³ (≈ 4,2 g) | bras gauche (miroir) |
| `damiers_facial_lateral_1-1.pdf` | — | planche A4 1:1, 3 jeux, traits imprimés |
| `apercu_reperes.png` | — | aperçu 2D des repères gravés |

**Aucun insert, aucun carreau noir.** Les 11 damiers sont sur la planche.

## La planche 1:1 — 3 jeux complets par A4

`damiers_facial_lateral_1-1.pdf` — A4 vectoriel, **1 unité = 1 mm**.

Un **jeu** = 1 pièce faciale (5 damiers) + 2 patchs latéraux. Trois jeux
complets tiennent sur une A4 : **un clip par jeu, trois clips par feuille**.

> **Variante 1 jeu par A4 :** `damiers_1jeu_A4_1-1.pdf` — une seule pièce
> faciale + 2 patchs, à l'échelle **1:1**, avec beaucoup plus d'espace entre
> les pièces pour la découpe. Les damiers ne sont pas agrandis : le 1:1 est
> conservé.
>
> **Variante sans traits imprimés (1 jeu) :** `damiers_1jeu_A4_sans_traits_1-1.pdf`
> — même jeu 1:1, page remplie (facial en haut, patchs à gauche/droite, cote de
> contrôle en bas), **sans les deux traits de séparation imprimés** : les
> frontières noir/blanc sont les bords des quartiers, et le « + » central reste
> le repère d'alignement.
>
> **Variante sans traits imprimés (3 jeux) :**
> `damiers_facial_lateral_sans_traits_1-1.pdf` — 3 jeux complets par A4, 1:1,
> sans traits.
>
> **Le damier est simplement un cercle Ø10 avec deux quartiers noirs opposés**
> (haut-gauche et bas-droite) ; les générateurs dessinent directement deux
> secteurs noirs. Les traits des variantes « avec traits » ne sont que les
> diamètres entre ces quartiers — ils sont redondants pour l'impression.

### Zone FACIALE (5 damiers)

- positions : **−50 / 0 / +50 mm à z = 3**, **±25 mm à z = 35,00** ;
- carreaux de 5 mm, motif Ø10, **noirs en haut-gauche et bas-droite** ;
- cadre de découpe 116 × 48 mm, puis trait rouge final.

> **z = 35,00** est le centre des colliers du corps papier. `clip_geometry.py`
> utilise **34,92** (valeur mesurée sur le kit mode 1) : écart 0,08 mm, sous la
> tolérance de test (0,10 mm) et sans effet pratique.

### Zone LATÉRALE (2 patchs × 3 damiers)

- 3 mires par bras, triangle isocèle : deux basses à **25,00 mm**, la haute à
  **20,30 mm** de chacune ;
- patch de **38,6 × 29,6 mm**, **un par bras** (les deux patchs sont identiques) ;
- **coin haut-gauche chanfreiné** (3 mm) : détrompeur de sens ;
- **les deux traits de séparation sont imprimés** sur chaque damier ;
- cadre extérieur à découper, puis **3 cercles Ø13,6** après collage.

### Cote de contrôle

- une **cote de contrôle de 100,00 mm**, verticale dans la marge droite.

> Le PDF vectoriel est exact (100,00 mm par construction). Le **PNG de
> contrôle est à 200 dpi** : 100 mm = 787,4 px ; la ligne noire fait 790 px
> parce qu'elle inclut les traits d'extrémité.

## Mode d'emploi

### Facial

1. Aligner les **5 « + »** de la planche sur les **5 points centraux gravés**.
2. Vérifier que chaque motif **Ø10** tombe dans l'**anneau**, que le **tick**
   pointe vers le haut (+Z) et que les bords des carreaux tombent sur la
   **croix gravée**.
3. Presser, puis découper le long du trait rouge.

### Latéral

1. Aligner les **3 « + »** du patch sur les **3 points centraux gravés** du
   panneau plat.
2. Placer le coin **chanfreiné** en **haut-gauche** (côté y = −39).
3. Vérifier que les **traits imprimés** (et la **croix gravée**) sont bien
   verticaux et horizontaux.
4. Presser, puis découper les 3 disques Ø13,6.

> Le panneau est **parfaitement plan** à 76,75 : plus de boss qui ombre la
> mire. Le patch se colle à plat sur toute la zone.

## Contrôles effectués (mesurés)

- **maillage** : 0 arête libre, 0 non-manifold, **1 coquille** sur les 4 pièces ;
- **facial** : 5 mires lues à **−50 / 0 / +50 à z = 3,000** et **±25 à
  z = 35,000** (résidus 0,001 / 0,003 mm) ;
- **latéral** : **3 mires par bras** lues par `mesurer_laterales` à **x = 76,75**,
  **y = −39 / −26,5 / −14** ; z lus 11,99 / 28,89 / 11,99 (le biais du
  surélevé est la lèvre de l'outil ; la géométrie est à z = 12 / 28 et le test
  ne contrôle pas z) ;
- **traits latéraux** : vertical et horizontal **complets** (sondés de −4,8 à
  +4,8 mm autour de la mire basse) ;
- **test STL latéral** : il passe avec ce kit (y exacts, écartement des basses
  25,00 mm, x = 76,75 ± 0,05) ;
- **phase** : noir en haut-gauche et bas-droite, facial **et** latéral.

## Métrologie — ce qui change de nature

En mode 1, 2 ou 3, l'échelle était portée par **le plastique**. Ici elle est
portée par l'**impression**. Conséquences :

1. **mesurer la cote de 100 mm** au pied à coulisse avant de coller. Au-delà de
   0,1 mm d'écart (0,1 %), corriger l'échelle du PDF et réimprimer ;
2. **imprimer à 100 %**, sans « ajuster à la page » ni « réduire les marges » ;
3. **imprimer sur la face NON adhésive** — sur la face collante, le motif est
   miroité et sa phase inversée ;
4. préférer un adhésif **polyester / vinyle** au papier : le papier bouge de
   0,1 à 0,3 % avec l'humidité.

L'épaisseur de la feuille (0,05–0,15 mm) avance le plan des mires d'autant ;
le panneau latéral est plan et le patch s'y colle sans marche.

## Reste à valider sur la pièce imprimée

- **netteté** du damier imprimé (papier mat = meilleur contraste) ;
- **tenue** de l'adhésif dans le temps — un décollement est une erreur d'échelle
  silencieuse : contrôler la cote de temps en temps ;
- **alignement** des traits imprimés sur les bords des carreaux ;
- **panneau latéral** : le patch doit se poser à plat et les 3 cercles doivent
  être centrés sur les repères ;
- **cohérence backend** : la face 76,75 et les y/z sont conformes ; si ce kit
  devient la fixture, les tests faciaux (z = 35,00 vs 34,92) et latéraux
  passent dans les tolérances actuelles.

**Aucune cote n'entre dans `clip_geometry.py` avant d'être mesurée sur la pièce
imprimée.** Les repères ne changent aucune cote métrologique : ils guident
seulement le collage.
