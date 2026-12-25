import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { SESSION_KEY, restoreSession } from './sessionPersistence'
import { loadSessionState, saveSessionState, clearSessionState } from './sessionStore'

function makeStorage() {
  const store = new Map()
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)) },
    removeItem: (k) => { store.delete(k) },
    clear: () => store.clear(),
  }
}

/** Faux IndexedDB minimal (un seul magasin clé/valeur) pour tester le chemin nominal. */
function installFakeIndexedDB() {
  const data = new Map()
  const makeReq = (fn) => {
    const req = {}
    queueMicrotask(() => {
      try {
        req.result = fn()
        req.onsuccess?.()
      } catch {
        req.onerror?.()
      }
    })
    return req
  }
  const db = {
    objectStoreNames: { contains: () => true },
    createObjectStore: () => {},
    close: () => {},
    transaction: () => ({
      objectStore: () => ({
        get: (key) => makeReq(() => data.get(key)),
        put: (value, key) => makeReq(() => { data.set(key, value) }),
        delete: (key) => makeReq(() => { data.delete(key) }),
      }),
      onabort: null,
    }),
  }
  global.indexedDB = {
    open: () => {
      const req = { result: db, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null }
      queueMicrotask(() => req.onsuccess?.())
      return req
    },
  }
  return data
}

const bigSession = (step = 'pupils') => ({
  step,
  photoSource: 'upload',
  imageData: 'data:image/jpeg;base64,' + 'A'.repeat(20_000),
  profileImageUrl: 'data:image/jpeg;base64,' + 'B'.repeat(20_000),
  calibration: { scalePxToMm: 0.42 },
  measurements: { pd: 63.5 },
  faceData: { face_detected: true },
})

describe('sessionStore — repli localStorage sans IndexedDB', () => {
  beforeEach(() => {
    delete global.indexedDB
    global.localStorage = makeStorage()
  })
  afterEach(() => {
    delete global.localStorage
    delete global.indexedDB
  })

  it('sauvegarde, recharge et efface la session', async () => {
    await saveSessionState(bigSession())
    expect(global.localStorage.getItem(SESSION_KEY)).toContain('data:image/jpeg')

    const loaded = await loadSessionState()
    expect(loaded.step).toBe('pupils')
    expect(loaded.imageData).toContain('base64,AAAA')
    expect(loaded.measurements.pd).toBe(63.5)

    await clearSessionState()
    expect(await loadSessionState()).toBeNull()
    expect(global.localStorage.getItem(SESSION_KEY)).toBeNull()
  })

  it('tolère un localStorage qui dépasse son quota', async () => {
    global.localStorage = {
      getItem: () => null,
      setItem: () => { throw new Error('QuotaExceededError') },
      removeItem: () => {},
    }
    await expect(saveSessionState(bigSession())).resolves.toBeUndefined()
  })
})

describe('sessionStore — IndexedDB', () => {
  beforeEach(() => {
    global.localStorage = makeStorage()
  })
  afterEach(() => {
    delete global.localStorage
    delete global.indexedDB
  })

  it('stocke les photos dans IndexedDB et libère localStorage', async () => {
    const data = installFakeIndexedDB()
    await saveSessionState(bigSession('result'))

    expect(data.size).toBe(1)
    // La copie localStorage (limitée à ~5 Mo) ne contient plus les images.
    expect(global.localStorage.getItem(SESSION_KEY)).toBeNull()

    const loaded = await loadSessionState()
    expect(loaded.step).toBe('result')
    expect(loaded.imageData).toHaveLength('data:image/jpeg;base64,'.length + 20_000)

    await clearSessionState()
    expect(await loadSessionState()).toBeNull()
    expect(data.size).toBe(0)
  })

  it('migre une session héritée de localStorage vers IndexedDB', async () => {
    const data = installFakeIndexedDB()
    const legacy = {
      step: 'calibrate',
      photoSource: 'upload',
      imageData: 'data:image/jpeg;base64,AAAA',
      profileImageUrl: null,
      calibration: null,
      measurements: null,
      faceData: { face_detected: true },
    }
    global.localStorage.setItem(SESSION_KEY, JSON.stringify(legacy))

    const loaded = await loadSessionState()
    expect(loaded.step).toBe('calibrate')
    expect(data.size).toBe(1)
    expect(global.localStorage.getItem(SESSION_KEY)).toBeNull()

    // La copie migrée est bien restaurable et relue depuis IndexedDB.
    const again = await loadSessionState()
    expect(restoreSession(JSON.stringify(again)).imageData).toContain('AAAA')
  })
})
