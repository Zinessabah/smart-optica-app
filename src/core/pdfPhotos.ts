/**
 * Sélection des photos à embarquer dans l'export PDF — fonctions pures.
 * Priorise l'image annotée (avec marqueurs) pour le bordereau de centrage.
 */

export interface PdfPhotoSource {
  annotatedImageUrl?: string | null
  imageUrl?: string | null
  profileImageUrl?: string | null
}

export interface PdfPhoto {
  url: string
  label: string
}

/**
 * Choisit la meilleure photo de face : l'annotée si dispo, sinon la brute.
 */
export function selectPdfPhoto(annotatedImageUrl: string | null | undefined, imageUrl: string | null | undefined): string | null {
  if (annotatedImageUrl) return annotatedImageUrl
  if (imageUrl) return imageUrl
  return null
}

/**
 * Construit la liste ordonnée des photos pour le PDF.
 */
export function buildPdfPhotoList(src: PdfPhotoSource): PdfPhoto[] {
  const list: PdfPhoto[] = []
  const faceUrl = selectPdfPhoto(src.annotatedImageUrl, src.imageUrl)
  if (faceUrl) list.push({ url: faceUrl, label: 'Face' })
  if (src.profileImageUrl) list.push({ url: src.profileImageUrl, label: 'Profil D' })
  return list
}

export interface FitBox {
  width: number
  height: number
}

/**
 * Ajuste un rectangle (carte des mesures) dans une zone disponible SANS le déformer.
 *
 * Le ratio est toujours conservé : la largeur et la hauteur sont réduites ensemble.
 * (Avant, la hauteur était rognée seule, ce qui écrasait la carte dans le PDF.)
 */
export function fitMeasureBox({
  aspect,
  maxWidth,
  maxHeight,
}: {
  aspect: number
  maxWidth: number
  maxHeight: number
}): FitBox {
  if (!Number.isFinite(aspect) || aspect <= 0 || maxWidth <= 0 || maxHeight <= 0) {
    return { width: 0, height: 0 }
  }
  let width = maxWidth
  let height = width / aspect
  if (height > maxHeight) {
    height = maxHeight
    width = height * aspect
  }
  return { width, height }
}
