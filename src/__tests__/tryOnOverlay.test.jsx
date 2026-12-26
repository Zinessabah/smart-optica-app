import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, fireEvent, waitFor } from '@testing-library/react'
import TryOnOverlay from '../components/TryOnOverlay'
import { getFrameGeometry, frameTransform } from '../core/frameStyles'

const IW = 1000
const IH = 800
const DW = 500
const DH = 400

function stubImageLoad() {
  class FakeImage {
    set src(_v) {
      this.naturalWidth = IW
      this.naturalHeight = IH
      setTimeout(() => { if (this.onload) this.onload() }, 0)
    }
  }
  vi.stubGlobal('Image', FakeImage)
}

const anchors = {
  eye_left: { x: 400, y: 400 },
  eye_right: { x: 600, y: 400 },
  bridge: { x: 500, y: 380 },
  face_width_px: 500,
  pd_px: 200,
  roll_deg: 0,
}

describe('TryOnOverlay — monture sur la photo', () => {
  beforeEach(() => {
    stubImageLoad()
    Element.prototype.getBoundingClientRect = function () {
      return { x: 0, y: 0, left: 0, top: 0, right: DW, bottom: DH, width: DW, height: DH, toJSON() {} }
    }
  })
  afterEach(() => vi.unstubAllGlobals())

  it('superpose la monture aux coordonnées du visage', async () => {
    const geometry = getFrameGeometry('ronde', 'femme', 'dore')
    const { container } = render(
      <TryOnOverlay imageUrl="blob:fake" anchors={anchors} geometry={geometry} />,
    )
    await waitFor(() => {
      expect(container.querySelector('svg g[data-frame="ronde"]')).not.toBeNull()
    })
    const g = container.querySelector('svg g[data-frame="ronde"]')
    const t = frameTransform(anchors, geometry)
    expect(g.getAttribute('transform')).toBe(t.transform)
    expect(g.getAttribute('data-color')).toBe('dore')
    // Verres, reflets, cerclages, pont, charnières : nombreux tracés valides.
    const paths = [...g.querySelectorAll('path')]
    expect(paths.length).toBeGreaterThanOrEqual(10)
    expect(paths.every((p) => (p.getAttribute('d') || '').length > 10)).toBe(true)
    expect(paths.some((p) => (p.getAttribute('fill') || '').includes('-lens)'))).toBe(true)
    expect(paths.some((p) => (p.getAttribute('stroke') || '').includes('-rim)'))).toBe(true)
    // Les définitions (dégradé doré) sont présentes dans le SVG.
    const defs = container.querySelector('svg defs')
    expect(defs).not.toBeNull()
    expect(defs.innerHTML).toContain('#f7e08e')
  })

  it('masque les branches derrière le contour du visage quand il est fourni', async () => {
    const geometry = getFrameGeometry('carree', 'adulte')
    const outline = [{ x: 300, y: 250 }, { x: 700, y: 250 }, { x: 700, y: 650 }, { x: 300, y: 650 }]
    const { container } = render(
      <TryOnOverlay imageUrl="blob:fake" anchors={anchors} geometry={geometry} outline={outline} />,
    )
    await waitFor(() => {
      expect(container.querySelector('svg g[data-frame="carree"]')).not.toBeNull()
    })
    const masked = container.querySelector('svg g[mask]')
    expect(masked).not.toBeNull()
    expect(masked.getAttribute('mask')).toMatch(/-facecut\)$/)
    expect(masked.querySelectorAll('path').length).toBe(6)
    expect(container.querySelector('svg defs').innerHTML).toContain('-facecut')
  })

  it('superpose les calques de verres et le comparateur avant / après', async () => {
    const geometry = getFrameGeometry('ronde', 'adulte')
    const { container, rerender } = render(
      <TryOnOverlay imageUrl="blob:fake" anchors={anchors} geometry={geometry}
        lens={{ tintId: 'gris-50', coatingId: 'anti-reflet' }} />,
    )
    await waitFor(() => {
      expect(container.querySelector('svg g[data-lens="1"]')).not.toBeNull()
    })
    const lensGroup = container.querySelector('svg g[data-lens="1"]')
    expect(lensGroup.querySelectorAll('path[data-lens-tint="gris-50"]')).toHaveLength(2)
    expect(lensGroup.querySelectorAll('path[data-lens-coating="anti-reflet"]')).toHaveLength(2)
    expect(container.querySelector('svg defs').innerHTML).toContain('-lens-coat')
    // Comparateur sur le visage : côté « sans » (reflets de fenêtre) + poignée.
    const beforeGroup = container.querySelector('svg g[data-lens-before="1"]')
    expect(beforeGroup).not.toBeNull()
    expect(beforeGroup.getAttribute('clip-path')).toMatch(/-clip-before\)$/)
    expect(lensGroup.getAttribute('clip-path')).toMatch(/-clip-after\)$/)
    expect(container.querySelector('svg g[data-compare-handle="1"]')).not.toBeNull()
    expect(container.querySelector('svg defs').innerHTML).toContain('-lensclip')
    // Ordre : calques des verres avant le groupe de la monture (cerclage au-dessus).
    const frameGroup = container.querySelector('svg g[data-frame="ronde"]')
    expect(beforeGroup.compareDocumentPosition(lensGroup) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(lensGroup.compareDocumentPosition(frameGroup) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    // Verre clair sans traitement : aucun calque ni comparateur.
    rerender(
      <TryOnOverlay imageUrl="blob:fake" anchors={anchors} geometry={geometry}
        lens={{ tintId: 'clair', coatingId: 'aucun' }} />,
    )
    expect(container.querySelector('svg g[data-lens="1"]')).toBeNull()
    expect(container.querySelector('svg g[data-lens-before="1"]')).toBeNull()
    expect(container.querySelector('svg g[data-compare-handle="1"]')).toBeNull()
    expect(container.querySelector('svg defs').innerHTML).not.toContain('-lens-coat')

    // Comparateur désactivé explicitement : rendu final seulement.
    rerender(
      <TryOnOverlay imageUrl="blob:fake" anchors={anchors} geometry={geometry}
        lens={{ tintId: 'gris-50', coatingId: 'anti-reflet' }} compare={false} />,
    )
    const plain = container.querySelector('svg g[data-lens="1"]')
    expect(plain).not.toBeNull()
    expect(plain.getAttribute('clip-path')).toBeNull()
    expect(container.querySelector('svg g[data-lens-before="1"]')).toBeNull()
    expect(container.querySelector('svg g[data-compare-handle="1"]')).toBeNull()
  })

  it('la poignée du comparateur déplace la découpe avant / après', async () => {
    const geometry = getFrameGeometry('ronde', 'adulte')
    const { container } = render(
      <TryOnOverlay imageUrl="blob:fake" anchors={anchors} geometry={geometry}
        lens={{ tintId: 'gris-50', coatingId: 'aucun' }} />,
    )
    const handle = await waitFor(() => {
      const el = container.querySelector('svg g[data-compare-handle="1"]')
      expect(el).not.toBeNull()
      return el
    })
    // Affichage 500 px pour une image 1000 px → 1 px écran = 2 px image.
    // Départ à 50 % (x = 500) ; glisser vers clientX=300 → 600 px image → 60 %.
    fireEvent.pointerDown(handle, { pointerId: 1, clientX: 250 })
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 300 })
    const defs = container.querySelector('svg defs').innerHTML
    expect(defs).toContain('-clip-after"><rect x="600"')
    fireEvent.pointerUp(handle, { pointerId: 1 })
  })

  it('remonte le déplacement en pixels image pendant le glissement', async () => {
    const geometry = getFrameGeometry('ronde', 'adulte')
    const onOffsetChange = vi.fn()
    const { container } = render(
      <TryOnOverlay imageUrl="blob:fake" anchors={anchors} geometry={geometry}
        offset={{ x: 0, y: 0 }} onOffsetChange={onOffsetChange} />,
    )
    const svg = await waitFor(() => {
      const el = container.querySelector('svg')
      expect(el).not.toBeNull()
      return el
    })
    // Affichage 500 px pour une image 1000 px → 1 px écran = 2 px image.
    fireEvent.pointerDown(svg, { clientX: 100, clientY: 100 })
    fireEvent.pointerMove(svg, { clientX: 120, clientY: 110 })
    expect(onOffsetChange).toHaveBeenCalledWith({ x: 40, y: 20 })
    fireEvent.pointerUp(svg)
    onOffsetChange.mockClear()
    fireEvent.pointerMove(svg, { clientX: 200, clientY: 200 })
    expect(onOffsetChange).not.toHaveBeenCalled()
  })
})
