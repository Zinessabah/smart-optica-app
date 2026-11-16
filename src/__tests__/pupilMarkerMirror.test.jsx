/**
 * Côtés OD/OG sur une image retournée (selfie).
 *
 * Le backend lit l'orientation sur les damiers du clip et la transmet dans le
 * calibrage. Sans ce drapeau, l'écran des pupilles appelait « OD » l'œil à
 * gauche de l'image — c'est-à-dire l'œil GAUCHE du patient sur un selfie — et
 * inversait les DP monoculaires.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, waitFor, configure } from '@testing-library/react'
import PupilMarker from '../PupilMarker'

configure({ asyncUtilTimeout: 3000 })

const CW = 400
const CH = 533

// Points fournis par le backend : gauche image, droite image, pont.
const POINTS = {
  initialLeftEye: { x: 300, y: 600 },
  initialRightEye: { x: 700, y: 600 },
  initialBridge: { x: 450, y: 600 },
}
const CALIBRATION = {
  scalePxToMm: 0.25,
  source: 'backend_auto',
  imageMirrored: true,
  nClipMarkers: 5,
}

function stubImageLoad() {
  class FakeImage {
    set src(_v) {
      this.naturalWidth = 1000
      this.naturalHeight = 1333
      setTimeout(() => { if (this.onload) this.onload() }, 0)
    }
  }
  vi.stubGlobal('Image', FakeImage)
}

async function monter(calibration) {
  const utils = render(
    <PupilMarker imageUrl="blob:fake" calibration={calibration}
      {...POINTS} onConfirm={() => {}} onBack={() => {}} />
  )
  await waitFor(() =>
    expect(utils.container.querySelector('#pupil-image-container')).toBeTruthy())
  return utils
}

describe('PupilMarker — image retournée', () => {
  beforeEach(() => {
    stubImageLoad()
    Element.prototype.getBoundingClientRect = function () {
      return { x: 0, y: 0, left: 0, top: 0, right: CW, bottom: CH, width: CW, height: CH, toJSON() {} }
    }
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: CW })
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: CH })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('appelle OG l’œil à gauche de l’image et OD celui de droite', async () => {
    const { container } = await monter(CALIBRATION)

    await waitFor(() => {
      expect(container.querySelector('[data-chip="left"]').textContent.trim()).toMatch(/^OG/)
      expect(container.querySelector('[data-chip="right"]').textContent.trim()).toMatch(/^OD/)
      expect(container.querySelector('[data-markerid="left"]').parentElement.textContent).toContain('OG')
      expect(container.querySelector('[data-markerid="right"]').parentElement.textContent).toContain('OD')
    })
  })

  it('inverse les DP monoculaires mais pas la DP binoculaire', async () => {
    const { container } = await monter(CALIBRATION)
    const panneau = await waitFor(() => {
      const el = container.querySelector('[data-live-panel="1"]')
      expect(el).toBeTruthy()
      return el
    })

    // 400 px à 0,25 mm/px = 100 mm. Le pont est à 150 px de l'œil gauche
    // image (OG, 37,5 mm) et à 250 px de l'œil droit image (OD, 62,5 mm).
    expect(panneau.textContent).toMatch(/DPG \(OG\)\s*37\.5 mm/)
    expect(panneau.textContent).toMatch(/DPD \(OD\)\s*62\.5 mm/)
    expect(panneau.textContent).toMatch(/DP\s*100\.0 mm/)
  })

  it('garde les libellés habituels quand l’image n’est pas retournée', async () => {
    const { container } = await monter({ ...CALIBRATION, imageMirrored: false })

    await waitFor(() => {
      expect(container.querySelector('[data-chip="left"]').textContent.trim()).toMatch(/^OD/)
      expect(container.querySelector('[data-chip="right"]').textContent.trim()).toMatch(/^OG/)
    })
    const panneau = await waitFor(() => {
      const el = container.querySelector('[data-live-panel="1"]')
      expect(el).toBeTruthy()
      return el
    })
    expect(panneau.textContent).toMatch(/DPG \(OG\)\s*62\.5 mm/)
    expect(panneau.textContent).toMatch(/DPD \(OD\)\s*37\.5 mm/)
  })
})
