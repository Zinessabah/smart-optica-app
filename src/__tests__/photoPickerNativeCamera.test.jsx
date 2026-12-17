import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'

const state = vi.hoisted(() => ({ ios: true }))

vi.mock('../core/cameraCapture', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, isIOSDevice: () => state.ios }
})

import PhotoPicker from '../PhotoPicker'

describe('PhotoPicker — caméra native iPad', () => {
  afterEach(() => {
    cleanup()
    state.ios = true
  })

  function renderPicker(props = {}) {
    return render(
      <PhotoPicker initialMode="camera" kind="face"
        onCapture={() => {}} onCancel={() => {}} {...props} />
    )
  }

  it('sur iPad, ouvre l’appareil photo natif avec capture="environment"', () => {
    const { container } = renderPicker()
    expect(screen.getByText(/Appareil photo de l’iPad|Appareil photo de l'iPad/)).toBeTruthy()
    const input = container.querySelector('input[type="file"]')
    expect(input).toBeTruthy()
    expect(input.getAttribute('capture')).toBe('environment')
    expect(input.getAttribute('accept')).toBe('image/*')
    expect(screen.getByText(/Ouvrir l'appareil photo/)).toBeTruthy()
  })

  it('conserve le repli « Caméra avec guide visuel »', () => {
    renderPicker()
    fireEvent.click(screen.getByText(/Caméra avec guide visuel/))
    expect(screen.getByText(/Activer la caméra/)).toBeTruthy()
  })

  it('hors iPad, le comportement existant (Webcam) est inchangé', () => {
    state.ios = false
    renderPicker()
    expect(screen.getByText(/Activer la caméra/)).toBeTruthy()
    expect(screen.queryByText(/Appareil photo de l’iPad|Appareil photo de l'iPad/)).toBeNull()
  })
})
