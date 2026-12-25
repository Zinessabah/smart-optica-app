import { describe, it, expect } from 'vitest'
import { selectPdfPhoto, buildPdfPhotoList, fitMeasureBox } from './pdfPhotos'

describe('selectPdfPhoto', () => {
  it('priorise l\'image annotée quand elle est disponible', () => {
    expect(selectPdfPhoto('data:image/png;base64,ANNOTEE', 'data:image/jpeg;base64,BRUTE')).toBe('data:image/png;base64,ANNOTEE')
  })

  it('retombe sur l\'image brute si l\'annotée est absente', () => {
    expect(selectPdfPhoto(undefined, 'data:image/jpeg;base64,BRUTE')).toBe('data:image/jpeg;base64,BRUTE')
    expect(selectPdfPhoto(null, 'data:image/jpeg;base64,BRUTE')).toBe('data:image/jpeg;base64,BRUTE')
  })

  it('retourne null si aucune image', () => {
    expect(selectPdfPhoto(undefined, null)).toBeNull()
    expect(selectPdfPhoto(null, '')).toBeNull()
  })
})

describe('buildPdfPhotoList', () => {
  it('liste face+profil, face annotée prioritaire', () => {
    const list = buildPdfPhotoList({
      annotatedImageUrl: 'data:image/png;base64,ANNOTEE',
      imageUrl: 'data:image/jpeg;base64,BRUTE',
      profileImageUrl: 'data:image/jpeg;base64,PROFIL',
    })
    expect(list).toHaveLength(2)
    expect(list[0]).toMatchObject({ label: 'Face' })
    expect(list[0].url).toBe('data:image/png;base64,ANNOTEE')
    expect(list[1].label).toBe('Profil D')
  })

  it('sans image annotée, utilise la photo brute pour la face', () => {
    const list = buildPdfPhotoList({
      imageUrl: 'data:image/jpeg;base64,BRUTE',
      profileImageUrl: null,
    })
    expect(list).toHaveLength(1)
    expect(list[0].url).toBe('data:image/jpeg;base64,BRUTE')
  })
})

describe('fitMeasureBox', () => {
  it('remplit la largeur disponible quand la hauteur suffit', () => {
    const box = fitMeasureBox({ aspect: 2, maxWidth: 186, maxHeight: 1000 })
    expect(box.width).toBeCloseTo(186)
    expect(box.height).toBeCloseTo(93)
  })

  it('réduit la largeur proportionnellement quand la hauteur est limitée', () => {
    const box = fitMeasureBox({ aspect: 0.5, maxWidth: 186, maxHeight: 100 })
    expect(box.height).toBeCloseTo(100)
    expect(box.width).toBeCloseTo(50)
    // Ratio préservé : plus d'écrasement vertical.
    expect(box.width / box.height).toBeCloseTo(0.5)
  })

  it('retourne 0×0 sur une entrée invalide', () => {
    expect(fitMeasureBox({ aspect: 0, maxWidth: 186, maxHeight: 100 })).toEqual({ width: 0, height: 0 })
    expect(fitMeasureBox({ aspect: 1, maxWidth: 0, maxHeight: 100 })).toEqual({ width: 0, height: 0 })
  })
})
