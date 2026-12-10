/**
 * Tracé du contour du visage.
 *
 * Le backend renvoie les points du contour en pixels de la photo. On les
 * transforme ici en chemin SVG lissé (Catmull-Rom → courbes de Bézier), pour
 * éviter l'effet « polygone » d'un simple polyline.
 *
 * Logique pure, sans React : testable.
 */

/**
 * Chemin SVG fermé et lissé à partir de points `{x, y}`.
 * Retourne une chaîne vide si le contour est absent, trop court ou invalide.
 *
 * @param {Array<{x:number,y:number}>} points
 * @returns {string}
 */
export function smoothClosedPath(points) {
  if (!Array.isArray(points) || points.length < 3) return ''
  const valid = points.every((p) => p
    && Number.isFinite(Number(p.x))
    && Number.isFinite(Number(p.y)))
  if (!valid) return ''

  const n = points.length
  const x = (i) => Number(points[(i + n) % n].x)
  const y = (i) => Number(points[(i + n) % n].y)

  let d = `M ${x(0).toFixed(2)} ${y(0).toFixed(2)}`
  for (let i = 0; i < n; i++) {
    // Points voisins : p0 précède p1, p3 suit p2. Le facteur 1/6 est la
    // tension standard de Catmull-Rom ; il ne crée pas de boucles sur un
    // contour de visage déjà dense.
    const p0x = x(i - 1), p0y = y(i - 1)
    const p1x = x(i), p1y = y(i)
    const p2x = x(i + 1), p2y = y(i + 1)
    const p3x = x(i + 2), p3y = y(i + 2)

    const c1x = p1x + (p2x - p0x) / 6
    const c1y = p1y + (p2y - p0y) / 6
    const c2x = p2x - (p3x - p1x) / 6
    const c2y = p2y - (p3y - p1y) / 6

    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)},`
      + ` ${c2x.toFixed(2)} ${c2y.toFixed(2)},`
      + ` ${p2x.toFixed(2)} ${p2y.toFixed(2)}`
  }
  return `${d} Z`
}
