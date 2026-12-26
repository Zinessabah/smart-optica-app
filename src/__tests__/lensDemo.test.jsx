import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import LensDemoPage from '../pages/LensDemoPage'

describe('LensDemoPage — démonstrations dédiées', () => {
  beforeEach(() => {
    Element.prototype.getBoundingClientRect = function () {
      return { x: 0, y: 0, left: 0, top: 0, right: 800, bottom: 450, width: 800, height: 450, toJSON() {} }
    }
  })

  it('affiche une scène d’aperçu puis la démo Clean-Coat avec comparateur', () => {
    const { container } = render(<LensDemoPage onBack={vi.fn()} />)
    const svg = screen.getByLabelText(/Démonstration des verres/i)
    expect(svg.getAttribute('data-demo-split')).toBe('0')
    expect(svg.getAttribute('data-demo-scene')).toBe('salon')
    expect(container.querySelector('[data-demo-title="1"]').textContent).toBe('Aperçu des verres')

    fireEvent.click(screen.getByRole('button', { name: 'Clean-Coat' }))
    expect(svg.getAttribute('data-demo-split')).toBe('1')
    expect(container.querySelector('[data-demo-title="1"]').textContent).toBe('Traces de doigts et de gras')
    expect(container.querySelector('[data-demo-before="1"]')).not.toBeNull()
    expect(container.querySelector('[data-demo-after="1"]')).not.toBeNull()
    expect(container.querySelector('svg[data-demo-scene]').innerHTML).toContain('-lens-smudges')
    expect(container.querySelector('[data-coating-benefit="1"]').textContent).toMatch(/traces de doigts/i)
  })

  it('change de scène selon le traitement et affiche l’exposition UV du photochromique', () => {
    const { container } = render(<LensDemoPage onBack={vi.fn()} />)
    const svg = screen.getByLabelText(/Démonstration des verres/i)
    fireEvent.click(screen.getByRole('button', { name: 'Hydrophobe' }))
    expect(svg.getAttribute('data-demo-scene')).toBe('rain')
    fireEvent.click(screen.getByRole('button', { name: 'Anti-buée' }))
    expect(svg.getAttribute('data-demo-scene')).toBe('kitchen')
    fireEvent.click(screen.getByRole('button', { name: 'Anti-lumière bleue' }))
    expect(svg.getAttribute('data-demo-scene')).toBe('desk')
    fireEvent.click(screen.getByRole('button', { name: 'Polarisé' }))
    expect(svg.getAttribute('data-demo-scene')).toBe('beach')

    fireEvent.click(screen.getByRole('button', { name: 'Photochromique' }))
    expect(svg.getAttribute('data-demo-scene')).toBe('beach')
    const slider = screen.getByLabelText('Exposition UV')
    expect(container.querySelector('[data-uv-level="1"]').textContent).toMatch(/75 %/)
    fireEvent.change(slider, { target: { value: '1' } })
    expect(container.querySelector('[data-uv-level="1"]').textContent).toMatch(/100 %/)
    expect(container.querySelector('svg[data-demo-scene]').innerHTML).toContain('stop-opacity="0.672"')
  })

  it('glisser sur la démo déplace la découpe avant / après', () => {
    const { container } = render(<LensDemoPage onBack={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Anti-reflet' }))
    const svg = screen.getByLabelText(/Démonstration des verres/i)
    fireEvent.pointerDown(svg, { pointerId: 1, clientX: 200 })
    expect(container.querySelector('svg[data-demo-scene]').innerHTML).toContain('-clip-after"><rect x="200"')
    fireEvent.pointerMove(svg, { pointerId: 1, clientX: 600 })
    expect(container.querySelector('svg[data-demo-scene]').innerHTML).toContain('-clip-after"><rect x="600"')
    fireEvent.pointerUp(svg, { pointerId: 1 })
  })
})
