/**
 * Capture photo via la caméra native d'iPadOS et normalisation du format.
 *
 * Sur iPad, un `<input type="file" capture="environment">` ouvre l'appareil
 * photo système et renvoie la photo directement à la page — sans passer par
 * l'app Photos. La photo peut arriver en HEIC (format par défaut d'iPadOS),
 * que le backend refuse (JPEG/PNG/WebP uniquement) : elle est alors convertie
 * en JPEG via un canvas, à la résolution d'origine et orientation appliquée.
 */

const IMAGE_EXT_RE = /\.(jpe?g|png|webp|heic|heif)$/i
const ACCEPTED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp'])

/**
 * Détecte un appareil iOS/iPadOS.
 * iPadOS 13+ se présente comme un MacIntel avec écran tactile.
 */
export function isIOSDevice(nav = typeof navigator !== 'undefined' ? navigator : null) {
  if (!nav) return false
  const ua = String(nav.userAgent || '')
  if (/iPad|iPhone|iPod/i.test(ua)) return true
  return nav.platform === 'MacIntel' && Number(nav.maxTouchPoints) > 1
}

/** Fichier image utilisable (MIME image/* ou extension connue, y compris HEIC). */
export function isImageFile(file) {
  if (!file) return false
  const type = String(file.type || '').toLowerCase()
  if (type.startsWith('image/')) return true
  return IMAGE_EXT_RE.test(String(file.name || ''))
}

/** Fichier HEIC/HEIF (MIME ou extension). */
export function isHeicFile(file) {
  if (!file) return false
  const type = String(file.type || '').toLowerCase()
  if (type === 'image/heic' || type === 'image/heif') return true
  const name = String(file.name || '').toLowerCase()
  return name.endsWith('.heic') || name.endsWith('.heif')
}

/** Faut-il convertir le fichier en JPEG avant l'analyse ? */
export function needsJpegNormalization(file) {
  if (!file) return false
  const type = String(file.type || '').toLowerCase()
  if (!type) return true // type inconnu : conversion plutôt qu'envoi d'un format refusé
  if (isHeicFile(file)) return true
  return !ACCEPTED_MIME.has(type)
}

/**
 * Convertit une image (data URL) en JPEG via canvas, à sa résolution d'origine.
 * Le navigateur applique l'orientation EXIF au décodage ; le canvas la fige
 * dans les pixels, ce qui évite toute ambiguïté côté backend.
 * @returns {Promise<{dataUrl:string, width:number, height:number}>}
 */
export function normalizeImageToJpegDataUrl(dataUrl, { quality = 0.95, maxPixels = 16_000_000 } = {}) {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      reject(new Error('Conversion JPEG indisponible dans ce contexte'))
      return
    }
    const img = new Image()
    img.onload = () => {
      try {
        const width = img.naturalWidth || img.width
        const height = img.naturalHeight || img.height
        if (!width || !height) throw new Error('Dimensions de la photo illisibles')
        // Limite de canvas d'iPadOS (~16,7 Mpx) : une photo 12 Mpx passe.
        if (width * height > maxPixels) {
          throw new Error('Photo trop grande pour être convertie — réduire la résolution')
        }
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Conversion JPEG indisponible')
        ctx.drawImage(img, 0, 0, width, height)
        const out = canvas.toDataURL('image/jpeg', quality)
        if (!out || !out.startsWith('data:image/jpeg')) {
          throw new Error('Conversion JPEG échouée')
        }
        resolve({ dataUrl: out, width, height })
      } catch (err) {
        reject(err)
      }
    }
    img.onerror = () => reject(new Error(
      'Photo illisible ou format non décodable par le navigateur. '
      + 'Sur iPad : Réglages → Appareil photo → Formats → Le plus compatible.'))
    img.src = dataUrl
  })
}
