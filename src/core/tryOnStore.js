/**
 * « Mes essayages » — sauvegarde locale des essayages de montures.
 *
 * Chaque essai est enregistré avec sa vignette JPEG (data URL) et les
 * paramètres de la monture. Aucune photo n'est envoyée à l'extérieur : tout
 * reste dans le localStorage du navigateur. La taille est bornée (nombre
 * d'essais + vignette compressée) pour ne pas saturer le quota (~5 Mo).
 */

export const STORE_KEY = 'smart-optica:essayages:v1'
export const MAX_TRYONS = 12

function defaultStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

function safeParse(raw) {
  if (!raw) return []
  try {
    const data = JSON.parse(raw)
    if (!data || !Array.isArray(data.items)) return []
    return data.items.filter((item) => item && typeof item.id === 'string')
  } catch {
    return []
  }
}

export function loadTryOns(storage = defaultStorage()) {
  if (!storage) return []
  try {
    return safeParse(storage.getItem(STORE_KEY))
  } catch {
    return []
  }
}

/** Écrit la liste ; renvoie false si le quota est dépassé même après élagage. */
export function saveTryOns(items, storage = defaultStorage()) {
  if (!storage) return false
  let list = items.slice(0, MAX_TRYONS)
  while (list.length >= 0) {
    try {
      storage.setItem(STORE_KEY, JSON.stringify({ version: 1, items: list }))
      return true
    } catch {
      // Quota dépassé : on retire le plus ancien essai NON choisi.
      const idx = [...list].reverse().findIndex((it) => !it.chosen)
      if (idx === -1) {
        if (list.length === 0) return false
        list = list.slice(0, -1)
      } else {
        const realIdx = list.length - 1 - idx
        list = list.filter((_, i) => i !== realIdx)
      }
    }
  }
  return false
}

export function makeTryOnId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `essai-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

/**
 * Ajoute un essai en tête de liste (le choix unique est conservé).
 * Renvoie la nouvelle liste.
 */
export function addTryOn(item, storage = defaultStorage()) {
  const current = loadTryOns(storage)
  const entry = {
    id: item.id || makeTryOnId(),
    createdAt: item.createdAt || new Date().toISOString(),
    frameId: item.frameId,
    frameLabel: item.frameLabel || '',
    colorId: item.colorId || 'noir',
    colorLabel: item.colorLabel || '',
    sectionId: item.sectionId || 'adulte',
    sectionLabel: item.sectionLabel || '',
    userScale: Number.isFinite(item.userScale) ? item.userScale : 1,
    offsetX: Number.isFinite(item.offsetX) ? item.offsetX : 0,
    offsetY: Number.isFinite(item.offsetY) ? item.offsetY : 0,
    lensTintId: item.lensTintId || 'clair',
    lensCoatingId: item.lensCoatingId || 'aucun',
    image: item.image || '',
    chosen: Boolean(item.chosen),
  }
  const next = [entry, ...current.filter((it) => it.id !== entry.id)].slice(0, MAX_TRYONS)
  saveTryOns(next, storage)
  return next
}

export function removeTryOn(id, storage = defaultStorage()) {
  const next = loadTryOns(storage).filter((it) => it.id !== id)
  saveTryOns(next, storage)
  return next
}

/** Un seul essai choisi à la fois ; `null` retire le choix. */
export function setChosenTryOn(id, storage = defaultStorage()) {
  const next = loadTryOns(storage).map((it) => ({ ...it, chosen: it.id === id ? !it.chosen : false }))
  saveTryOns(next, storage)
  return next
}

export function clearTryOns(storage = defaultStorage()) {
  if (!storage) return
  try { storage.removeItem(STORE_KEY) } catch { /* stockage indisponible */ }
}
