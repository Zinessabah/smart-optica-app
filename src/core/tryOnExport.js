/**
 * Export d'un essayage en image (PNG plein format ou vignette JPEG).
 *
 * La photo et la monture (SVG vectoriel) sont composées sur un canvas :
 *  - la photo est dessinée telle quelle ;
 *  - la monture est rasterisée à part depuis son SVG (data URL, sans requête
 *    externe) puis posée par-dessus.
 * Aucun envoi réseau : tout se fait dans le navigateur.
 */
import { frameDefsMarkup, framePartsMarkup, faceMaskMarkup } from './frameStyles'
import { lensDefsMarkup, lensOverlayMarkup } from './lensStyles'

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Image illisible'))
    img.src = src
  })
}

/** Couche SVG de la monture seule, aux dimensions de sortie, en data URL. */
export function frameLayerDataUrl({ imageWidth, imageHeight, outputWidth, outputHeight, geometry, transform, outline = null, lens = null }) {
  const prefix = 'frame'
  const mask = faceMaskMarkup(outline, {
    prefix, width: imageWidth, height: imageHeight,
    blur: Math.max(2, imageWidth * 0.004),
  })
  const behind = geometry.parts.filter((p) => p.behind)
  const front = geometry.parts.filter((p) => !p.behind)
  const behindInner = behind.length
    ? `<g transform="${transform}">${framePartsMarkup(behind, geometry, prefix)}</g>`
    : ''
  const behindGroup = behindInner && mask
    ? `<g mask="url(#${prefix}-facecut)">${behindInner}</g>`
    : behindInner
  const lensLayer = lensOverlayMarkup(geometry, lens, prefix)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${outputWidth}" height="${outputHeight}" viewBox="0 0 ${imageWidth} ${imageHeight}">`
    + `<defs>${frameDefsMarkup(geometry, prefix)}${lensDefsMarkup(lens, prefix)}${mask}</defs>`
    + behindGroup
    + `<g transform="${transform}">${lensLayer}${framePartsMarkup(front, geometry, prefix)}</g></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/**
 * Compose photo + monture et renvoie un Blob image.
 * `maxSide` réduit la sortie (vignette) sans déformer ; sinon résolution d'origine.
 */
export async function renderTryOnBlob({
  imageUrl,
  imageWidth,
  imageHeight,
  geometry,
  transform,
  outline = null,
  maxSide = null,
  mime = 'image/png',
  quality = 0.92,
  lens = null,
}) {
  if (!imageUrl || !geometry || !transform || !imageWidth || !imageHeight) {
    throw new Error('Paramètres d’export incomplets')
  }
  const longSide = Math.max(imageWidth, imageHeight)
  const ratio = maxSide && longSide > maxSide ? maxSide / longSide : 1
  const outW = Math.max(1, Math.round(imageWidth * ratio))
  const outH = Math.max(1, Math.round(imageHeight * ratio))

  const [photo, layer] = await Promise.all([
    loadImage(imageUrl),
    loadImage(frameLayerDataUrl({
      imageWidth, imageHeight, outputWidth: outW, outputHeight: outH, geometry, transform, outline, lens,
    })),
  ])

  const canvas = document.createElement('canvas')
  canvas.width = outW
  canvas.height = outH
  const ctx = canvas.getContext('2d')
  ctx.drawImage(photo, 0, 0, outW, outH)
  ctx.drawImage(layer, 0, 0, outW, outH)

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('Export impossible'))
    }, mime, quality)
  })
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('Lecture impossible'))
    reader.readAsDataURL(blob)
  })
}

export function dataUrlToBlob(dataUrl) {
  const [head, body] = String(dataUrl).split(',')
  const mime = /data:([^;]+)/.exec(head || '')?.[1] || 'image/jpeg'
  const bin = atob(body || '')
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadDataUrl(dataUrl, filename) {
  downloadBlob(dataUrlToBlob(dataUrl), filename)
}
