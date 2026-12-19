/**
 * Calibrage automatique — contrat avec le backend du clip v19.5.
 *
 * Le clip v19.5 porte une QUATRIÈME mire faciale (surélevée) : le backend renvoie
 * donc 4 repères, et non 3. L'overlay exigeait `markers.length === 3` et rejetait
 * une détection pourtant RÉUSSIE — la détection serveur passait pour un échec.
 *
 * Le calibrage lui-même n'a besoin que de la rangée (gauche / centre / droite) ;
 * la 4ᵉ mire sert à l'auto-contrôle des étalons et à la mesure du roll du clip.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, waitFor, configure, fireEvent } from '@testing-library/react'
import CalibrationOverlay from '../CalibrationOverlay'

configure({ asyncUtilTimeout: 3000 })

const { reponse } = vi.hoisted(() => ({ reponse: { value: null } }))

vi.mock('../services/api', () => ({
  analyzeCalibration: vi.fn(async () => reponse.value),
}))

const CW = 520, CH = 693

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

function detection(nbMires, quadCheck = null) {
  const base = [
    { x: 299, y: 700 }, { x: 499, y: 700 }, { x: 699, y: 700 },
  ]
  // v22.1/v23.5 : les DEUX mires hautes (miroir), à ±25 mm de l'axe, soit
  // 100 px de chaque côté à l'échelle 0,25 mm/px → 200 px = 50 mm entre elles.
  // Ordre du backend : `facial_haute` (+25 mm) puis son miroir (−25 mm), donc
  // x = 599 puis x = 399. L'ordre compte pour la rétro-projection.
  const hautes = [{ x: 599, y: 644 }, { x: 399, y: 644 }]
  const markers = nbMires >= 5
    ? [...base, ...hautes]
    : nbMires === 4 ? [...base, { x: 620, y: 644 }] : base
  return {
    markers,
    scale_mm_per_px: 0.25,
    spacing_px: 200,
    detection_confidence: 0.96,
    face_used: true,
    width: 1000,
    height: 1333,
    facial_quad_check: quadCheck,
  }
}

describe('CalibrationOverlay — clip v19.5 à 4 mires', () => {
  beforeEach(() => {
    stubImageLoad()
    // jsdom n'implémente pas fetch('blob:...') : sans ce stub, l'overlay part en
    // repli AVANT même d'appeler l'analyse mockée, et le test ne prouverait rien.
    vi.stubGlobal('fetch', vi.fn(async () => ({ blob: async () => new Blob(['x']) })))
    Element.prototype.getBoundingClientRect = function () {
      return { x: 0, y: 0, left: 0, top: 0, right: CW, bottom: CH, width: CW, height: CH, toJSON() {} }
    }
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: CW })
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: CH })
  })
  afterEach(() => vi.unstubAllGlobals())

  function monter() {
    return render(
      <CalibrationOverlay imageUrl="blob:fake" onCalibrated={() => {}} onSkip={() => {}} />
    )
  }

  it('accepte 4 mires : la détection réussie ne doit pas passer pour un échec', async () => {
    reponse.value = detection(4, { n_points: 4, roll_deg: 0.11, roll_consistent: true })
    const { container } = monter()
    const indicateur = await waitFor(() => {
      const el = container.querySelector('[data-detect="method"]')
      expect(el).toBeTruthy()
      expect(el.textContent).toMatch(/Détection serveur/)
      return el
    })
    expect(indicateur.textContent).not.toMatch(/infructueuse/)
  })

  it('transmet le miroir détecté au calibrage validé', async () => {
    // Le clip seul sait que la prise de vue est retournée ; l'écran des
    // pupilles doit le recevoir pour ne pas inverser OD et OG.
    reponse.value = {
      ...detection(5),
      image_mirrored: true,
      orientation_prise_de_vue: 'miroir',
    }
    const onCalibrated = vi.fn()
    const { container } = render(
      <CalibrationOverlay imageUrl="blob:fake" onCalibrated={onCalibrated} onSkip={() => {}} />
    )
    await waitFor(() =>
      expect(container.querySelector('[data-detect="method"]')?.textContent)
        .toMatch(/selfie/))

    const valider = [...container.querySelectorAll('button')]
      .find((b) => /Valider la calibration/.test(b.textContent))
    expect(valider).toBeTruthy()
    fireEvent.click(valider)

    expect(onCalibrated).toHaveBeenCalledTimes(1)
    const payload = onCalibrated.mock.calls[0][0]
    expect(payload.imageMirrored).toBe(true)
    expect(payload.nClipMarkers).toBe(5)
    expect(payload.source).toBe('backend_auto')
  })

  it('ne pose que les 3 mires de la rangée (la 4e n’est pas un repère de calibrage)', async () => {
    reponse.value = detection(4, { n_points: 4, roll_deg: 0.11, roll_consistent: true })
    const { container } = monter()
    await waitFor(() =>
      expect(container.querySelectorAll('[data-markerid]').length).toBe(3))
    expect(container.querySelector('[data-markerid="3"]')).toBeNull()
    // les libellés de la rangée restent alignés (un 4e point les décalerait)
    expect(container.textContent).toMatch(/Gauche/)
    expect(container.textContent).toMatch(/Droite/)
  })

  it('signale la 4e mire et le roll mesuré sur le clip', async () => {
    reponse.value = detection(4, { n_points: 4, roll_deg: 0.11, roll_consistent: true })
    const { container } = monter()
    const el = await waitFor(() => {
      const e = container.querySelector('[data-detect="method"]')
      expect(e.textContent).toMatch(/4 mires/)
      return e
    })
    expect(el.textContent).toMatch(/clip \+0\.1°/)
  })

  it('affiche le roll négatif avec son signe', async () => {
    reponse.value = detection(4, { n_points: 4, roll_deg: -3.42, roll_consistent: true })
    const { container } = monter()
    const el = await waitFor(() => {
      const e = container.querySelector('[data-detect="method"]')
      expect(e.textContent).toMatch(/clip/)
      return e
    })
    expect(el.textContent).toMatch(/clip -3\.4°/)
  })

  it('un désaccord entre les deux références de roll passe en alerte', async () => {
    reponse.value = detection(4, { n_points: 4, roll_deg: -5.9, roll_consistent: false })
    const { container } = monter()
    const el = await waitFor(() => {
      const e = container.querySelector('[data-detect="method"]')
      expect(e.textContent).toMatch(/clip/)
      return e
    })
    // couleur d'alerte, pas le vert de validation
    expect(el.querySelector('p').style.color).toMatch(/red/)
  })

  it('accepte toujours un clip à 3 mires (rétro-compatible)', async () => {
    reponse.value = detection(3)
    const { container } = monter()
    const el = await waitFor(() => {
      const e = container.querySelector('[data-detect="method"]')
      expect(e.textContent).toMatch(/Détection serveur/)
      return e
    })
    expect(el.textContent).not.toMatch(/4 mires/)
    await waitFor(() =>
      expect(container.querySelectorAll('[data-markerid]').length).toBe(3))
  })

  it('sans diagnostic du quadrilatère, aucun roll n’est inventé', async () => {
    reponse.value = detection(3, null)
    const { container } = monter()
    const el = await waitFor(() => {
      const e = container.querySelector('[data-detect="method"]')
      expect(e.textContent).toMatch(/Détection serveur/)
      return e
    })
    expect(el.textContent).not.toMatch(/clip/)
  })

  it('4e mire vue mais REJETÉE : l’app le dit, et n’invente pas de roll', async () => {
    // Cas de la photo réelle : le détecteur voit une 4ᵉ mire dont la géométrie ne
    // colle pas (dispersion 50 %) → le backend ne publie que la rangée, sans roll.
    reponse.value = {
      ...detection(3),
      facial_quad_check: {
        n_points: 4, quad_valid: false, roll_deg: null,
        roll_consistent: null, ratio_spread: 0.5,
      },
    }
    const { container } = monter()
    const el = await waitFor(() => {
      const e = container.querySelector('[data-detect="method"]')
      expect(e.textContent).toMatch(/4e mire écartée/)
      return e
    })
    expect(el.textContent).not.toMatch(/clip \+|clip -/)
    expect(container.querySelectorAll('[data-markerid]').length).toBe(3)
  })

  it('2 mires seulement ne suffisent pas : pointage manuel', async () => {
    reponse.value = { ...detection(3), markers: [{ x: 1, y: 2 }, { x: 3, y: 4 }] }
    const { container } = monter()
    await waitFor(() => {
      const el = container.querySelector('[data-detect="method"]')
      expect(el.textContent).toMatch(/infructueuse/)
    })
    expect(container.querySelectorAll('[data-markerid]').length).toBe(0)
  })

  // ── Contrôle automatique des étalons ──────────────────────────────────────
  // Il mesure les segments connus du clip sur les mires DÉTECTÉES : aucun
  // doigt, donc aucune erreur de placement. À 5 mires, les points sont
  // rétro-projetés dans le plan du clip, ce qui neutralise l'inclinaison de
  // la prise de vue. C'est ce que la réglette ne peut pas faire (1 mm ≈ 2 px
  // d'écran).

  it('contrôle les quatre étalons du clip à 5 mires, sans aucun pointage', async () => {
    reponse.value = detection(5)
    const { container } = monter()
    const bloc = await waitFor(() => {
      const el = container.querySelector('[data-mire-check]')
      expect(el).toBeTruthy()
      return el
    })
    const cellules = [...bloc.querySelectorAll('[data-span]')]
    expect(cellules.map((c) => c.getAttribute('data-span')))
      .toEqual(['gauche_centre', 'centre_droite', 'gauche_droite', 'hautes'])
    // Projection exacte du plan du clip : 50 / 50 / 100 / 50 mm.
    expect(bloc.textContent).toMatch(/50\.00 mm/)
    expect(bloc.textContent).toMatch(/100\.00 mm/)
    expect(bloc.textContent).toMatch(/Étalons conformes/)
    for (const c of cellules) expect(c.textContent).toMatch(/[+-]0\.00 %/)
  })

  it('transmet l’homographie du plan et la pose 3D au calibrage validé', async () => {
    const pose = {
      rvec: [0.1, -0.2, 0.3],
      tvec: [0, 0, 700],
      focal_px: 3200,
      width: 1000,
      height: 1333,
    }
    reponse.value = { ...detection(5), pose }
    const onCalibrated = vi.fn()
    const { container } = render(
      <CalibrationOverlay imageUrl="blob:fake" onCalibrated={onCalibrated} onSkip={() => {}} />
    )
    await waitFor(() =>
      expect(container.querySelector('[data-detect="method"]')?.textContent)
        .toMatch(/Détection serveur/))
    const valider = [...container.querySelectorAll('button')]
      .find((b) => /Valider la calibration/.test(b.textContent))
    fireEvent.click(valider)

    const payload = onCalibrated.mock.calls[0][0]
    expect(Array.isArray(payload.clipHomography)).toBe(true)
    expect(payload.clipHomography).toHaveLength(9)
    expect(payload.clipPose).toEqual(pose)
  })

  it('à 4 mires (pas de plan déterminé), clipHomography reste null', async () => {
    const onCalibrated = vi.fn()
    reponse.value = detection(4, { n_points: 4, roll_deg: 0.1, roll_consistent: true })
    const { container } = render(
      <CalibrationOverlay imageUrl="blob:fake" onCalibrated={onCalibrated} onSkip={() => {}} />
    )
    await waitFor(() =>
      expect(container.querySelector('[data-detect="method"]')?.textContent)
        .toMatch(/Détection serveur/))
    const valider = [...container.querySelectorAll('button')]
      .find((b) => /Valider la calibration/.test(b.textContent))
    fireEvent.click(valider)
    expect(onCalibrated.mock.calls[0][0].clipHomography).toBeNull()
  })

  it('ne dépend plus de l’échelle scalaire quand le plan est déterminé', async () => {
    // Mêmes mires, échelle 0,2645 (+5,8 %) : la mesure dans le plan du clip
    // ne la consulte pas. L'échelle reste le rôle du damier ; ce contrôle-ci
    // valide la géométrie de la détection.
    reponse.value = { ...detection(5), scale_mm_per_px: 0.2645 }
    const { container } = monter()
    const bloc = await waitFor(() => {
      const el = container.querySelector('[data-mire-check]')
      expect(el).toBeTruthy()
      return el
    })
    expect(bloc.textContent).toMatch(/Étalons conformes/)
    const haut = bloc.querySelector('[data-span="hautes"]')
    expect(haut.textContent).toMatch(/50\.00 mm/)
    expect(haut.getAttribute('title')).toMatch(/attendu 50\.00 mm/)
  })

  it('passe en rouge quand une mire est détectée hors de sa rangée', async () => {
    // Le centre est détecté 30 px trop bas : aucune pose du plan ne peut
    // expliquer cet écart. La correction perspective le traduit en +3,92 %
    // sur les deux demi-portées.
    const detectionFausse = detection(5)
    detectionFausse.markers[1] = { x: 499, y: 730 }
    reponse.value = detectionFausse
    const { container } = monter()
    const bloc = await waitFor(() => {
      const el = container.querySelector('[data-mire-check]')
      expect(el).toBeTruthy()
      return el
    })
    expect(bloc.textContent).toMatch(/Écart max 3\.92 %/)
    const centre = bloc.querySelector('[data-span="gauche_centre"]')
    expect(centre.textContent).toMatch(/51\.96 mm/)
    expect(centre.textContent).toMatch(/\+3\.92 %/)
    // Le rouge est porté par la valeur d'écart, pas par le bloc entier.
    expect(centre.querySelector('div:last-child').getAttribute('style')).toMatch(/red/)
  })

  it('un clip à 3 mires ne contrôle que la rangée (pas d’étalon inventé)', async () => {
    reponse.value = detection(3)
    const { container } = monter()
    const bloc = await waitFor(() => {
      const el = container.querySelector('[data-mire-check]')
      expect(el).toBeTruthy()
      return el
    })
    expect(bloc.querySelectorAll('[data-span]')).toHaveLength(3)
    expect(bloc.querySelector('[data-span="hautes"]')).toBeNull()
  })
})
