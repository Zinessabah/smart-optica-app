/**
 * Stockage de la session Smart Optica.
 *
 * Les photos de travail (face + profil) sont des data URLs de plusieurs Mo :
 * `localStorage` (~5 Mo) déborde dès deux photos haute résolution, et l'échec
 * était avalé silencieusement — la reprise après refresh était perdue.
 *
 * On persiste donc la session complète dans IndexedDB (quota de plusieurs
 * centaines de Mo, stockage structuré sans base64 supplémentaire). Le
 * `localStorage` reste utilisé comme :
 *   - repli si IndexedDB est indisponible (navigation privée, vieux moteur,
 *     environnement de test) ;
 *   - source de migration pour une session existante (`smart-optica:session:v1`).
 */
import {
  SESSION_KEY,
  restoreSession,
  toStoredSession,
  type SessionState,
} from './sessionPersistence'

const DB_NAME = 'smart-optica-session'
const DB_VERSION = 1
const STORE_NAME = 'sessions'
const RECORD_KEY = 'current'

function localStore(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

function hasIndexedDB(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null
  } catch {
    return false
  }
}

function openDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDB()) return Promise.resolve(null)
  return new Promise((resolve) => {
    let settled = false
    const done = (db: IDBDatabase | null) => {
      if (settled) return
      settled = true
      resolve(db)
    }
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME)
        }
      }
      req.onsuccess = () => done(req.result)
      req.onerror = () => done(null)
      req.onblocked = () => done(null)
    } catch {
      done(null)
    }
  })
}

async function idbGet(): Promise<SessionState | null> {
  const db = await openDb()
  if (!db) return null
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).get(RECORD_KEY)
      req.onsuccess = () => {
        db.close()
        const value = req.result as SessionState | undefined
        resolve(value && typeof value.step === 'string' ? value : null)
      }
      req.onerror = () => { db.close(); resolve(null) }
      tx.onabort = () => { db.close(); resolve(null) }
    } catch {
      try { db.close() } catch { /* ignore */ }
      resolve(null)
    }
  })
}

async function idbPut(state: SessionState): Promise<boolean> {
  const db = await openDb()
  if (!db) return false
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      const req = tx.objectStore(STORE_NAME).put(state, RECORD_KEY)
      req.onsuccess = () => { db.close(); resolve(true) }
      req.onerror = () => { db.close(); resolve(false) }
      tx.onabort = () => { db.close(); resolve(false) }
    } catch {
      try { db.close() } catch { /* ignore */ }
      resolve(false)
    }
  })
}

async function idbDelete(): Promise<boolean> {
  const db = await openDb()
  if (!db) return false
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      const req = tx.objectStore(STORE_NAME).delete(RECORD_KEY)
      req.onsuccess = () => { db.close(); resolve(true) }
      req.onerror = () => { db.close(); resolve(false) }
      tx.onabort = () => { db.close(); resolve(false) }
    } catch {
      try { db.close() } catch { /* ignore */ }
      resolve(false)
    }
  })
}

/**
 * Charge la session : IndexedDB d'abord, sinon héritage localStorage.
 * Une session localStorage valide est migrée vers IndexedDB puis retirée de
 * localStorage (elle ne doit pas continuer à occuper le quota).
 */
export async function loadSessionState(): Promise<SessionState | null> {
  const fromIdb = await idbGet()
  if (fromIdb) return fromIdb

  const ls = localStore()
  if (!ls) return null
  let legacy: SessionState | null = null
  try {
    legacy = restoreSession(ls.getItem(SESSION_KEY))
  } catch {
    legacy = null
  }
  if (!legacy) return null

  const migrated = await idbPut(toStoredSession(legacy))
  if (migrated) {
    try { ls.removeItem(SESSION_KEY) } catch { /* ignore */ }
  }
  return legacy
}

/**
 * Enregistre la session complète (images comprises) dans IndexedDB.
 * Si IndexedDB échoue, repli sur localStorage — l'échec de quota reste ignoré
 * sans casser le parcours.
 */
export async function saveSessionState(state: SessionState): Promise<void> {
  const stored = toStoredSession(state)
  const savedInIdb = await idbPut(stored)
  const ls = localStore()

  if (savedInIdb) {
    // Une session héritée ne doit pas rester en double dans localStorage.
    if (ls) {
      try { ls.removeItem(SESSION_KEY) } catch { /* ignore */ }
    }
    return
  }
  if (!ls) return
  try {
    ls.setItem(SESSION_KEY, JSON.stringify(stored))
  } catch {
    /* quota dépassé : IndexedDB était le chemin normal, on n'interrompt pas */
  }
}

export async function clearSessionState(): Promise<void> {
  await idbDelete()
  const ls = localStore()
  if (ls) {
    try { ls.removeItem(SESSION_KEY) } catch { /* ignore */ }
  }
}
