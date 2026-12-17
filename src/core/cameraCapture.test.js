import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  isIOSDevice,
  isImageFile,
  isHeicFile,
  needsJpegNormalization,
  normalizeImageToJpegDataUrl,
} from './cameraCapture'

describe('isIOSDevice', () => {
  it('reconnaît iPad, iPhone et iPod', () => {
    expect(isIOSDevice({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)' })).toBe(true)
    expect(isIOSDevice({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' })).toBe(true)
    expect(isIOSDevice({ userAgent: 'Mozilla/5.0 (iPod touch; CPU iPhone OS 15_0 like Mac OS X)' })).toBe(true)
  })

  it('reconnaît iPadOS 13+ qui se présente comme MacIntel tactile', () => {
    expect(isIOSDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 5 })).toBe(true)
  })

  it('ne confond pas un Mac de bureau, Android ou null', () => {
    expect(isIOSDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 0 })).toBe(false)
    expect(isIOSDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36' })).toBe(false)
    expect(isIOSDevice(null)).toBe(false)
  })
})

describe('isImageFile', () => {
  it('accepte un MIME image/* ou une extension connue', () => {
    expect(isImageFile({ type: 'image/jpeg', name: 'photo.jpg' })).toBe(true)
    expect(isImageFile({ type: '', name: 'IMG_0001.HEIC' })).toBe(true)
    expect(isImageFile({ type: 'application/octet-stream', name: 'photo.heif' })).toBe(true)
  })

  it('refuse un fichier non image', () => {
    expect(isImageFile({ type: 'application/pdf', name: 'doc.pdf' })).toBe(false)
    expect(isImageFile(null)).toBe(false)
  })
})

describe('isHeicFile / needsJpegNormalization', () => {
  it('identifie HEIC/HEIF par MIME ou extension', () => {
    expect(isHeicFile({ type: 'image/heic', name: 'IMG.HEIC' })).toBe(true)
    expect(isHeicFile({ type: '', name: 'IMG_0001.HEIF' })).toBe(true)
    expect(isHeicFile({ type: 'image/jpeg', name: 'photo.jpg' })).toBe(false)
  })

  it('normalise HEIC, type inconnu ou vide ; garde JPEG/PNG/WebP tels quels', () => {
    expect(needsJpegNormalization({ type: 'image/heic', name: 'IMG.HEIC' })).toBe(true)
    expect(needsJpegNormalization({ type: '', name: 'photo.jpg' })).toBe(true)
    expect(needsJpegNormalization({ type: 'image/gif', name: 'anim.gif' })).toBe(true)
    expect(needsJpegNormalization({ type: 'image/jpeg', name: 'photo.jpg' })).toBe(false)
    expect(needsJpegNormalization({ type: 'image/png', name: 'photo.png' })).toBe(false)
    expect(needsJpegNormalization({ type: 'image/webp', name: 'photo.webp' })).toBe(false)
    expect(needsJpegNormalization(null)).toBe(false)
  })
})

describe('normalizeImageToJpegDataUrl', () => {
  afterEach(() => vi.unstubAllGlobals())

  function stubDom({ width = 4032, height = 3024, fail = false } = {}) {
    const drawImage = vi.fn()
    const toDataURL = vi.fn(() => 'data:image/jpeg;base64,AAAA')
    class FakeImage {
      constructor() {
        this.naturalWidth = width
        this.naturalHeight = height
      }
      set src(_v) {
        setTimeout(() => {
          if (fail) this.onerror?.()
          else this.onload?.()
        }, 0)
      }
    }
    const canvas = { width: 0, height: 0, getContext: () => ({ drawImage }), toDataURL }
    vi.stubGlobal('Image', FakeImage)
    vi.stubGlobal('document', { createElement: () => canvas })
    return { drawImage, toDataURL, canvas }
  }

  it('convertit en JPEG en conservant la résolution d’origine', async () => {
    const { drawImage, canvas } = stubDom()
    const out = await normalizeImageToJpegDataUrl('data:image/heic;base64,AAAA')
    expect(out).toEqual({ dataUrl: 'data:image/jpeg;base64,AAAA', width: 4032, height: 3024 })
    expect(canvas.width).toBe(4032)
    expect(canvas.height).toBe(3024)
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 4032, 3024)
  })

  it('rejette une image indécodable ou trop grande', async () => {
    stubDom({ fail: true })
    await expect(normalizeImageToJpegDataUrl('data:image/heic;base64,AAAA'))
      .rejects.toThrow(/Photos|illisible/i)

    stubDom({ width: 5000, height: 4000 }) // 20 Mpx > limite canvas iPadOS
    await expect(normalizeImageToJpegDataUrl('data:image/heic;base64,AAAA'))
      .rejects.toThrow(/trop grande/i)
  })
})
