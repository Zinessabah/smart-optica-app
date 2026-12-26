import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import App from '../App'

function makeStorage() {
  let store = {}
  return {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => { store[k] = String(v) },
    removeItem: (k) => { delete store[k] },
    clear: () => { store = {} },
  }
}

vi.mock('../services/api', () => ({
  analyzeImage: vi.fn(() => ({ face_detected: false })),
  analyzeFaceShape: vi.fn(() => Promise.resolve({ face_detected: false })),
  checkHealth: vi.fn(() => Promise.resolve(true)),
}))
vi.mock('../services/auth', () => ({
  getToken: vi.fn(() => 'fake-token'),
  fetchMe: vi.fn(() => Promise.resolve({ id: '1', name: 'Test', email: 't@t.ma' })),
  clearSession: vi.fn(),
}))

describe('Accueil — Réalité augmentée : Verres & traitements', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Object.defineProperty(window, 'localStorage', { value: makeStorage(), writable: true })
  })

  it('place la carte Verres & traitements dans la section Réalité augmentée', async () => {
    render(<App />)
    await screen.findByText(/Prendre 2 photos/)
    expect(screen.getByText('Réalité augmentée')).toBeTruthy()
    expect(screen.getByText('Morphologie du visage')).toBeTruthy()
    expect(screen.getByText('Essayage virtuel')).toBeTruthy()
    expect(screen.getByText('Verres & traitements')).toBeTruthy()
  })

  it('ouvre la démonstration dédiée Verres & traitements (sans photo)', async () => {
    render(<App />)
    await screen.findByText(/Prendre 2 photos/)
    fireEvent.click(screen.getByRole('button', { name: /Verres & traitements/i }))
    expect(await screen.findByText(/Démonstration dédiée/i)).toBeTruthy()
    expect(screen.getByText('Aperçu des verres')).toBeTruthy()
    expect(screen.getByLabelText(/Démonstration des verres/i)).toBeTruthy()
    expect(screen.queryByText(/Prends ou importe une photo de face/i)).toBeNull()
  })
})
