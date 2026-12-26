import { describe, it, expect, beforeEach } from 'vitest'
import {
  STORE_KEY, MAX_TRYONS, loadTryOns, addTryOn, removeTryOn, setChosenTryOn, clearTryOns,
} from './tryOnStore'
import { frameLayerDataUrl } from './tryOnExport'
import { getFrameGeometry, frameTransform } from './frameStyles'

function memStorage(initial = {}) {
  const data = { ...initial }
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v) },
    removeItem: (k) => { delete data[k] },
    _data: data,
  }
}

const item = (id, extra = {}) => ({
  id,
  frameId: 'ronde', frameLabel: 'Ronde', colorId: 'noir', colorLabel: 'Noir',
  sectionId: 'adulte', sectionLabel: 'Adulte', image: 'data:image/jpeg;base64,AAAA',
  ...extra,
})

describe('stockage local « Mes essayages »', () => {
  let storage
  beforeEach(() => { storage = memStorage() })

  it('ajoute un essai et le relit', () => {
    addTryOn(item('a'), storage)
    const list = loadTryOns(storage)
    expect(list).toHaveLength(1)
    expect(list[0].id).toBe('a')
    expect(list[0].chosen).toBe(false)
    expect(list[0].lensTintId).toBe('clair')
    expect(list[0].lensCoatingId).toBe('aucun')
    expect(JSON.parse(storage.getItem(STORE_KEY)).version).toBe(1)
  })

  it('conserve la teinte et le traitement choisis avec l’essai', () => {
    addTryOn(item('b', { lensTintId: 'gris-50', lensCoatingId: 'miroir-or' }), storage)
    const saved = loadTryOns(storage)[0]
    expect(saved.lensTintId).toBe('gris-50')
    expect(saved.lensCoatingId).toBe('miroir-or')
  })

  it('garde le plus récent en tête et plafonne la liste', () => {
    for (let i = 0; i < MAX_TRYONS + 3; i++) addTryOn(item(`e${i}`), storage)
    const list = loadTryOns(storage)
    expect(list).toHaveLength(MAX_TRYONS)
    expect(list[0].id).toBe(`e${MAX_TRYONS + 2}`)
  })

  it('un seul choix à la fois, cliquer à nouveau retire le choix', () => {
    addTryOn(item('a'), storage)
    addTryOn(item('b'), storage)
    setChosenTryOn('a', storage)
    expect(loadTryOns(storage).find((i) => i.id === 'a').chosen).toBe(true)
    setChosenTryOn('b', storage)
    expect(loadTryOns(storage).filter((i) => i.chosen).map((i) => i.id)).toEqual(['b'])
    setChosenTryOn('b', storage)
    expect(loadTryOns(storage).filter((i) => i.chosen)).toHaveLength(0)
  })

  it('supprime un essai et vide la liste', () => {
    addTryOn(item('a'), storage)
    addTryOn(item('b'), storage)
    removeTryOn('a', storage)
    expect(loadTryOns(storage).map((i) => i.id)).toEqual(['b'])
    clearTryOns(storage)
    expect(loadTryOns(storage)).toEqual([])
  })

  it('tolère un stockage corrompu', () => {
    storage.setItem(STORE_KEY, '{pas du json')
    expect(loadTryOns(storage)).toEqual([])
    storage.setItem(STORE_KEY, JSON.stringify({ items: 'x' }))
    expect(loadTryOns(storage)).toEqual([])
  })
})

describe('export de la monture', () => {
  it('génère une couche SVG aux dimensions de sortie', () => {
    const geo = getFrameGeometry('ronde', 'adulte', 'dore')
    const anchors = {
      eye_left: { x: 400, y: 400 }, eye_right: { x: 600, y: 400 },
      face_width_px: 500, roll_deg: 0,
    }
    const t = frameTransform(anchors, geo)
    const url = frameLayerDataUrl({
      imageWidth: 1000, imageHeight: 800, outputWidth: 500, outputHeight: 400,
      geometry: geo, transform: t.transform,
    })
    expect(url.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true)
    const svg = decodeURIComponent(url.split(',')[1])
    expect(svg).toContain('width="500"')
    expect(svg).toContain('height="400"')
    expect(svg).toContain('viewBox="0 0 1000 800"')
    expect(svg).toContain(t.transform)
    expect(svg).toContain('#f7e08e')  // dégradé métallique doré
    expect(svg).toContain('<defs>')
    expect(svg).not.toContain('facecut')
  })

  it('masque les branches derrière le contour du visage à l’export', () => {
    const geo = getFrameGeometry('carree', 'adulte', 'noir')
    const anchors = {
      eye_left: { x: 400, y: 400 }, eye_right: { x: 600, y: 400 },
      face_width_px: 500, roll_deg: 0,
    }
    const t = frameTransform(anchors, geo)
    const outline = [{ x: 300, y: 250 }, { x: 700, y: 250 }, { x: 700, y: 650 }, { x: 300, y: 650 }]
    const url = frameLayerDataUrl({
      imageWidth: 1000, imageHeight: 800, outputWidth: 1000, outputHeight: 800,
      geometry: geo, transform: t.transform, outline,
    })
    const svg = decodeURIComponent(url.split(',')[1])
    expect(svg).toContain('id="frame-facecut"')
    expect(svg).toContain('mask="url(#frame-facecut)"')
    // Les branches sont dans le groupe masqué, avant la face avant.
    const maskedIdx = svg.indexOf('mask="url(#frame-facecut)"')
    const frontIdx = svg.indexOf('<g transform="' + t.transform + '">', maskedIdx)
    expect(maskedIdx).toBeGreaterThan(-1)
    expect(frontIdx).toBeGreaterThan(maskedIdx)
  })

  it('inclut les verres simulés (teinte + traitement) dans la couche exportée', () => {
    const geo = getFrameGeometry('ronde', 'adulte', 'noir')
    const anchors = {
      eye_left: { x: 400, y: 400 }, eye_right: { x: 600, y: 400 },
      face_width_px: 500, roll_deg: 0,
    }
    const t = frameTransform(anchors, geo)
    const url = frameLayerDataUrl({
      imageWidth: 1000, imageHeight: 800, outputWidth: 500, outputHeight: 400,
      geometry: geo, transform: t.transform,
      lens: { tintId: 'gris-50', coatingId: 'anti-reflet' },
    })
    const svg = decodeURIComponent(url.split(',')[1])
    expect(svg).toContain('id="frame-lens-coat"')
    expect((svg.match(/data-lens-tint="gris-50"/g) || [])).toHaveLength(2)
    expect((svg.match(/data-lens-coating="anti-reflet"/g) || [])).toHaveLength(2)
    // Les calques de verres précèdent la monture dans le groupe de face avant.
    const groupStart = svg.indexOf('<g transform="' + t.transform + '">')
    const lensIdx = svg.indexOf('data-lens-tint')
    const rimIdx = svg.indexOf('stroke="url(#frame-rim)"', groupStart)
    expect(groupStart).toBeGreaterThan(-1)
    expect(lensIdx).toBeGreaterThan(groupStart)
    expect(rimIdx).toBeGreaterThan(lensIdx)
  })
})
