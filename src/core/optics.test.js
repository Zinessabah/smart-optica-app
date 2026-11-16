import { describe, it, expect } from 'vitest'
import {
  calculateScale,
  calculateMonocularPD,
  calculatePont,
  calculateBoxingDimensions,
  getDefaultBoxSize,
  mirrorBox,
  computeAllMeasurements,
  resolveConfidence
} from './optics'
import { validateMeasurements } from './validation'

describe('Optics Core Functions', () => {
  // --- calculateScale ---
  describe('calculateScale', () => {
    it('calcule correctement l\'échelle pour 3 points alignés horizontalement', () => {
      const points = [
        { x: 0, y: 0 },     // Gauche
        { x: 100, y: 0 },   // Centre
        { x: 200, y: 0 }    // Droite
      ]
      // Distance G-D = 200px = 100mm → scale = 0.5 mm/px
      const result = calculateScale(points, 50)
      expect(result.scalePxToMm).toBeCloseTo(0.5, 5)
      expect(result.totalSpanMm).toBe(100)
    })

    it('calcule correctement l\'échelle pour 3 points avec inclinaison', () => {
      const points = [
        { x: 0, y: 0 },
        { x: 100, y: 10 },
        { x: 200, y: 0 }
      ]
      // Distance G-D = sqrt(200² + 0²) = 200px
      const result = calculateScale(points, 50)
      expect(result.scalePxToMm).toBeCloseTo(0.5, 5)
    })

    it('détecte la symétrie parfaite (rotation 0%)', () => {
      const points = [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 200, y: 0 }
      ]
      const result = calculateScale(points, 50)
      expect(result.headRotation).toBe(0)
      expect(result.poseAssessment).toBe('Excellente (Centrage 100%)')
    })

    it('détecte légère inclinaison', () => {
      // d1 = 100, d2 = 110 → ratio = 10/105 ≈ 9.5%
      const points = [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 210, y: 0 }
      ]
      const result = calculateScale(points, 50)
      expect(result.headRotation).toBeGreaterThan(4)
      expect(result.poseAssessment).toContain('Légère inclinaison')
    })

    it('reflète l\'incertitude d\'échelle réelle (des mires déséquilibrées réduisent la confiance)', () => {
      // Mires parfaitement régulières → 0% d'incertitude
      const symmetric = calculateScale([
        { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 200, y: 0 }
      ], 50)
      expect(symmetric.scaleVariation).toBe(0)

      // Mires déséquilibrées (d1=100, d2=150) → incertitude non nulle
      const imbalanced = calculateScale([
        { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 250, y: 0 }
      ], 50)
      expect(imbalanced.scaleVariation).toBeGreaterThan(0)
      // ratio = |100-150| / 125 = 40% → scaleVariation = 40 (pas 0 figé)
      expect(imbalanced.scaleVariation).toBeCloseTo(40, 0)
    })

    it('détecte forte inclinaison', () => {
      // d1 = 100, d2 = 150 → ratio = 50/125 = 40%
      const points = [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 250, y: 0 }
      ]
      const result = calculateScale(points, 50)
      expect(result.headRotation).toBeGreaterThan(10)
      expect(result.poseAssessment).toContain('Correction requise')
    })

    it('lève une erreur si pas exactement 3 points', () => {
      expect(() => calculateScale([{x:0,y:0}], 50)).toThrow()
      expect(() => calculateScale([{x:0,y:0},{x:1,y:1}], 50)).toThrow()
      expect(() => calculateScale([{x:0,y:0},{x:1,y:1},{x:2,y:2},{x:3,y:3}], 50)).toThrow()
      expect(() => calculateScale(null, 50)).toThrow()
    })
  })

  // --- calculateMonocularPD ---
  describe('calculateMonocularPD', () => {
    it('retourne null si données manquantes', () => {
      expect(calculateMonocularPD(null, {x:1,y:1}, {x:0,y:0}, 0.5)).toEqual({pdOD:null, pdOG:null, pdBinoc:null})
      expect(calculateMonocularPD({x:1,y:1}, null, {x:0,y:0}, 0.5)).toEqual({pdOD:null, pdOG:null, pdBinoc:null})
      expect(calculateMonocularPD({x:1,y:1}, {x:1,y:1}, null, 0.5)).toEqual({pdOD:null, pdOG:null, pdBinoc:null})
      expect(calculateMonocularPD({x:1,y:1}, {x:1,y:1}, {x:0,y:0}, null)).toEqual({pdOD:null, pdOG:null, pdBinoc:null})
    })

    it('calcule correctement les DP monoculaires', () => {
      // leftEye (gauche image) = patient OD à x=50
      // rightEye (droite image) = patient OG à x=150
      // bridge (centre nez) à x=100
      // Échelle 0.5 mm/px
      const leftEye = { x: 50, y: 0 }
      const rightEye = { x: 150, y: 0 }
      const bridge = { x: 100, y: 0 }
      const scale = 0.5

      const result = calculateMonocularPD(leftEye, rightEye, bridge, scale)
      
      // PD OD = |50-100| * 0.5 = 25mm
      // PD OG = |150-100| * 0.5 = 25mm
      // PD Binoc = |150-50| * 0.5 = 50mm
      expect(result.pdOD).toBe(25)
      expect(result.pdOG).toBe(25)
      expect(result.pdBinoc).toBe(50)
    })

    it('projette le repère nasal sur l\'axe interpupillaire (décalages verticaux ignorés)', () => {
      const leftEye = { x: 50, y: 10 }
      const rightEye = { x: 150, y: 10 }
      const bridge = { x: 100, y: 0 }
      const scale = 0.5

      const result = calculateMonocularPD(leftEye, rightEye, bridge, scale)

      // Projection axiale : le décalage vertical du nez (y=0) est neutralisé.
      // Le bridge se projette à 50px du leftEye → pdOD = pdOG = 25mm, pdBinoc = 50mm
      expect(result.pdOD).toBeCloseTo(25, 1)
      expect(result.pdOG).toBeCloseTo(25, 1)
      expect(result.pdBinoc).toBeCloseTo(50, 1)
    })

    it('inverse OD/OG sur une image miroir, sans changer la DP binoculaire', () => {
      // Image gauche = patient OG, image droite = patient OD.
      const leftEye = { x: 300, y: 600 }
      const rightEye = { x: 700, y: 600 }
      const bridge = { x: 450, y: 600 }
      const scale = 0.25

      const normal = calculateMonocularPD(leftEye, rightEye, bridge, scale)
      const miroir = calculateMonocularPD(leftEye, rightEye, bridge, scale, { mirrored: true })

      // Normal : OD = 150 px, OG = 250 px. Miroir : l'inverse.
      expect(normal.pdOD).toBe(37.5)
      expect(normal.pdOG).toBe(62.5)
      expect(miroir.pdOD).toBe(62.5)
      expect(miroir.pdOG).toBe(37.5)
      expect(miroir.pdBinoc).toBe(normal.pdBinoc)
      expect(miroir.pdBinoc).toBe(100)
    })
  })

  // --- calculatePont ---
  describe('calculatePont', () => {
    it('retourne null si données manquantes', () => {
      expect(calculatePont(null, {x:0,y:0,w:10,h:10}, 0.5)).toBeNull()
      expect(calculatePont({x:0,y:0,w:10,h:10}, null, 0.5)).toBeNull()
      expect(calculatePont({x:0,y:0,w:10,h:10}, {x:0,y:0,w:10,h:10}, null)).toBeNull()
    })

    it('retourne null si largeur invalide', () => {
      expect(calculatePont({x:0,y:0,width:0,height:10}, {x:0,y:0,width:10,height:10}, 0.5)).toBeNull()
      expect(calculatePont({x:0,y:0,width:-1,height:10}, {x:0,y:0,width:10,height:10}, 0.5)).toBeNull()
    })

    it('calcule le pont correctement (boxOG gauche, boxOD droite)', () => {
      // boxOG (gauche image) = verre OD, x=0, width=100 → nasalOD = 100
      // boxOD (droite image) = verre OG, x=120 → nasalOG = 120
      // gap = 20px, scale 0.5 → 10mm
      const boxOG = { x: 0, y: 0, width: 100, height: 50 }
      const boxOD = { x: 120, y: 0, width: 100, height: 50 }
      const scale = 0.5

      const pont = calculatePont(boxOG, boxOD, scale)
      expect(pont).toBe(10)
    })

    it('rejette l\'ordre inversé des boxes (géométrie croisée = mesure invalide)', () => {
      // boxOG à droite, boxOD à gauche → bords nasaux croisés
      const boxOG = { x: 120, y: 0, width: 100, height: 50 }
      const boxOD = { x: 0, y: 0, width: 100, height: 50 }
      const scale = 0.5

      const pont = calculatePont(boxOG, boxOD, scale)
      expect(pont).toBeNull()
    })
  })

  // --- calculateBoxingDimensions ---
  describe('calculateBoxingDimensions', () => {
    it('retourne tout null si pas d\'échelle', () => {
      const result = calculateBoxingDimensions(
        { x: 0, y: 0, width: 100, height: 50 },
        { x: 120, y: 0, width: 100, height: 50 },
        { x: 50, y: 0 }, { x: 150, y: 0 },
        null
      )
      expect(result.largeurOD).toBeNull()
      expect(result.largeurOG).toBeNull()
      expect(result.hauteurCalibre).toBeNull()
      expect(result.hauteurMontageOG).toBeNull()
      expect(result.hauteurMontageOD).toBeNull()
    })

    it('calcule les dimensions complètes avec deux boxes', () => {
      const boxOG = { x: 0, y: 0, width: 100, height: 60 }   // verre OD
      const boxOD = { x: 120, y: 0, width: 100, height: 60 } // verre OG
      const leftEye = { x: 50, y: 0 }
      const rightEye = { x: 170, y: 0 }
      const scale = 0.5

      const result = calculateBoxingDimensions(boxOG, boxOD, leftEye, rightEye, scale)

      expect(result.largeurOD).toBe(50)   // 100 * 0.5
      expect(result.largeurOG).toBe(50)   // 100 * 0.5
      expect(result.hauteurCalibre).toBe(30) // (60+60)/2 * 0.5
      expect(result.hauteurMontageOG).toBe(15) // |30-0| * 0.5
      expect(result.hauteurMontageOD).toBe(15) // |30-0| * 0.5
    })

    it('calcule avec une seule box', () => {
      const boxOG = { x: 0, y: 0, width: 100, height: 60 }
      const leftEye = { x: 50, y: 0 }
      const scale = 0.5

      const result = calculateBoxingDimensions(boxOG, null, leftEye, null, scale)

      expect(result.largeurOD).toBe(50)
      expect(result.largeurOG).toBeNull()
      expect(result.hauteurCalibre).toBe(30)
      expect(result.hauteurMontageOG).toBe(15)
      expect(result.hauteurMontageOD).toBeNull()
    })

    it('échange les côtés patient sur une image miroir', () => {
      const boxOG = { x: 0, y: 0, width: 100, height: 60 }    // image gauche
      const boxOD = { x: 150, y: 10, width: 120, height: 80 } // image droite
      const leftEye = { x: 50, y: 0 }
      const rightEye = { x: 170, y: 40 }
      const scale = 0.5

      const normal = calculateBoxingDimensions(boxOG, boxOD, leftEye, rightEye, scale)
      const miroir = calculateBoxingDimensions(
        boxOG, boxOD, leftEye, rightEye, scale, { mirrored: true })

      expect(normal.largeurOD).toBe(50)
      expect(normal.largeurOG).toBe(60)
      expect(normal.hauteurMontageOG).toBe(15)
      expect(normal.hauteurMontageOD).toBe(5)

      expect(miroir.largeurOD).toBe(normal.largeurOG)
      expect(miroir.largeurOG).toBe(normal.largeurOD)
      expect(miroir.hauteurMontageOG).toBe(normal.hauteurMontageOD)
      expect(miroir.hauteurMontageOD).toBe(normal.hauteurMontageOG)
      expect(miroir.hauteurCalibre).toBe(normal.hauteurCalibre)
    })
  })

  // --- getDefaultBoxSize ---
  describe('getDefaultBoxSize', () => {
    it('retourne fallback si pas d\'échelle', () => {
      expect(getDefaultBoxSize(null)).toEqual({ width: 72, height: 56 })
      expect(getDefaultBoxSize(0)).toEqual({ width: 72, height: 56 })
    })

    it('calcule taille en pixels selon échelle', () => {
      // scale = 0.5 mm/px → 45mm = 90px, 35mm = 70px
      expect(getDefaultBoxSize(0.5)).toEqual({ width: 90, height: 70 })
    })
  })

  // --- mirrorBox ---
  describe('mirrorBox', () => {
    it('retourne null si sourceBox manquant', () => {
      expect(mirrorBox({x:100,y:0}, null)).toBeNull()
    })

    it('miroire correctement par rapport au bridge', () => {
      const bridge = { x: 100, y: 0 }
      const sourceBox = { x: 50, y: 10, width: 100, height: 60 }
      
      const mirrored = mirrorBox(bridge, sourceBox)
      
      // offset = 50 - 100 = -50
      // mirrorX = 100 - (-50) = 150
      expect(mirrored.x).toBe(150)
      expect(mirrored.y).toBe(10)
      expect(mirrored.width).toBe(100)
      expect(mirrored.height).toBe(60)
    })

    it('utilise centre de la box source si pas de bridge', () => {
      const sourceBox = { x: 50, y: 10, width: 100, height: 60 }
      
      const mirrored = mirrorBox(null, sourceBox)
      
      // bridgeCenterX = sourceBox.x = 50
      // offset = 50 - 50 = 0
      // mirrorX = 50 - 0 = 50 (même position)
      expect(mirrored.x).toBe(50)
    })
  })

  // --- resolveConfidence ---
  describe('resolveConfidence', () => {
    const calibration = {
      scalePxToMm: 0.25,
      source: 'backend_auto',
      imageMirrored: false,
      nClipMarkers: 5,
      scaleVariation: 0,
      backendConfidence: 1,
    }
    const qualiteSaine = [{ level: 'ok' }, { level: 'ok' }]

    it('non calibrée sans échelle', () => {
      expect(resolveConfidence({ calibration: null })).toBe('non_calibree')
      expect(resolveConfidence({ calibration: { source: 'backend_auto' } })).toBe('non_calibree')
    })

    it('haute : pose serveur, iris, 5 mires, photo saine, orientation connue', () => {
      expect(resolveConfidence({
        calibration,
        pupilSource: 'iris',
        quality: qualiteSaine,
        markerCount: 5,
      })).toBe('haute')
    })

    it('moyenne : calibration manuelle ou points de contour', () => {
      expect(resolveConfidence({
        calibration: { ...calibration, source: 'manual_validation' },
        pupilSource: 'iris',
        quality: qualiteSaine,
        markerCount: 5,
      })).toBe('moyenne')
      expect(resolveConfidence({
        calibration,
        pupilSource: 'contour',
        quality: qualiteSaine,
        markerCount: 5,
      })).toBe('moyenne')
    })

    it('moyenne : moins de 5 mires, variation > 1 %, ou contrôle en attente', () => {
      expect(resolveConfidence({
        calibration, pupilSource: 'iris', quality: qualiteSaine, markerCount: 3,
      })).toBe('moyenne')
      expect(resolveConfidence({
        calibration: { ...calibration, scaleVariation: 1.5 },
        pupilSource: 'iris', quality: qualiteSaine, markerCount: 5,
      })).toBe('moyenne')
      expect(resolveConfidence({
        calibration, pupilSource: 'iris',
        quality: [{ level: 'warn' }], markerCount: 5,
      })).toBe('moyenne')
    })

    it('moyenne : orientation inconnue (OD/OG incertains)', () => {
      expect(resolveConfidence({
        calibration: { ...calibration, imageMirrored: null },
        pupilSource: 'iris',
        quality: qualiteSaine,
        markerCount: 5,
      })).toBe('moyenne')
    })

    it('faible : source estimée, contrôle en défaut ou variation > 2,5 %', () => {
      expect(resolveConfidence({
        calibration, pupilSource: 'estimated', quality: qualiteSaine, markerCount: 5,
      })).toBe('faible')
      expect(resolveConfidence({
        calibration, pupilSource: 'iris',
        quality: [{ level: 'bad' }], markerCount: 5,
      })).toBe('faible')
      expect(resolveConfidence({
        calibration: { ...calibration, scaleVariation: 3 },
        pupilSource: 'iris', quality: qualiteSaine, markerCount: 5,
      })).toBe('faible')
    })
  })

  // --- computeAllMeasurements ---
  describe('computeAllMeasurements', () => {
    const mockState = {
      imageSize: { width: 2000, height: 1500 },
      calibration: {
        scalePxToMm: 0.5, scaleVariation: 0, source: 'backend_auto',
        imageMirrored: false, nClipMarkers: 5, backendConfidence: 1,
      },
      pupilSource: 'iris',
      photoQuality: [],
      markerCount: 5,
      imageMirrored: false,
      bridge: { x: 1000, y: 600 },
      leftEye: { x: 800, y: 550 },
      rightEye: { x: 1200, y: 550 },
      boxOG: { x: 700, y: 500, width: 200, height: 150 },
      boxOD: { x: 1100, y: 500, width: 200, height: 150 }
    }

    it('calcule toutes les mesures', () => {
      const result = computeAllMeasurements(mockState)

      expect(result.pd).toBe(200) // |1200-800| * 0.5
      // Projection axiale : axe interpupillaire horizontal (dy=0), bridge à x=1000.
      // Le bridge se projette à 200px du leftEye → pdOD = 200*0.5 = 100, pdOG = (400-200)*0.5 = 100
      expect(result.pdMonoculaireGauche).toBeCloseTo(100, 1) // patient OG (côté droit image)
      expect(result.pdMonoculaireDroit).toBeCloseTo(100, 1)  // patient OD (côté gauche image)
      expect(result.pont).toBe(100) // |(700+200) - 1100| * 0.5
      expect(result.largeurOD).toBe(100) // 200 * 0.5
      expect(result.largeurOG).toBe(100)
      expect(result.hauteurCalibre).toBe(75) // (150+150)/2 * 0.5
      expect(result.confiance).toBe('haute')
      expect(result.methode).toBe('calibration_monture_reference')
      expect(result.validation).toBeDefined()
    })

    it('ne remplace pas une DP non mesurée par zéro', () => {
      const result = computeAllMeasurements({ ...mockState, bridge: null })
      expect(result.pd).toBeNull()
      expect(result.pdMonoculaireGauche).toBeNull()
      expect(result.pdMonoculaireDroit).toBeNull()
      expect(result.validation.issues.some(i => i.code === 'PD_BINOC_LOW')).toBe(false)
    })

    it('transmet le miroir au calcul et aux dimensions', () => {
      const asymetrique = { ...mockState, bridge: { x: 900, y: 600 } }
      const normal = computeAllMeasurements(asymetrique)
      const miroir = computeAllMeasurements({ ...asymetrique, imageMirrored: true })

      // Normal : OD (image gauche) = 50 mm, OG (image droite) = 150 mm.
      expect(normal.pdMonoculaireDroit).toBeCloseTo(50, 1)
      expect(normal.pdMonoculaireGauche).toBeCloseTo(150, 1)
      // Miroir : les côtés patient s'inversent, la binoculaire ne bouge pas.
      expect(miroir.pdMonoculaireDroit).toBeCloseTo(150, 1)
      expect(miroir.pdMonoculaireGauche).toBeCloseTo(50, 1)
      expect(miroir.pd).toBe(normal.pd)
      expect(miroir.imageMirrored).toBe(true)
    })

    it('ne produit aucune valeur millimétrique sans calibration physique', () => {
      const stateNoCal = { ...mockState, calibration: null }
      const result = computeAllMeasurements(stateNoCal)
      expect(result.pd).toBeNull()
      expect(result.pdMonoculaireGauche).toBeNull()
      expect(result.pdMonoculaireDroit).toBeNull()
      expect(result.pont).toBeNull()
      expect(result.methode).toBe('non_calibree')
      expect(result.validation.valid).toBe(false)
      expect(result.validation.issues[0].code).toBe('CALIBRATION_REQUIRED')
    })

    it('retourne null si pas d\'imageSize', () => {
      expect(computeAllMeasurements({ ...mockState, imageSize: null })).toBeNull()
    })

    it('inclut validation', () => {
      const result = computeAllMeasurements(mockState)
      expect(result.validation).toHaveProperty('valid')
      expect(result.validation).toHaveProperty('issues')
      expect(result.validation).toHaveProperty('level')
    })
  })

  // --- validateMeasurements ---
  describe('validateMeasurements', () => {
    it('valide des mesures normales', () => {
      const result = validateMeasurements({
        pd: 62,
        pdMonoculaireGauche: 31,
        pdMonoculaireDroit: 31,
        pont: 20
      })
      expect(result.valid).toBe(true)
      expect(result.level).toBe('ok')
    })

    it('rejette DP trop basse', () => {
      const result = validateMeasurements({ pd: 45 })
      expect(result.valid).toBe(false)
      expect(result.level).toBe('error')
      expect(result.issues.some(i => i.code === 'PD_BINOC_LOW')).toBe(true)
    })

    it('rejette DP trop haute', () => {
      const result = validateMeasurements({ pd: 80 })
      expect(result.valid).toBe(false)
      expect(result.level).toBe('error')
      expect(result.issues.some(i => i.code === 'PD_BINOC_HIGH')).toBe(true)
    })

    it('ne signale pas une prétendue incohérence de somme (tautologique)', () => {
      // Les DP monoculaires sont calculées sur le même axe que la binoculaire :
      // leur somme vaut la binoculaire par construction. Un écart ne peut venir
      // que de l'arrondi, jamais d'un défaut de mesure.
      const result = validateMeasurements({
        pd: 62,
        pdMonoculaireGauche: 35,
        pdMonoculaireDroit: 35
      })
      expect(result.valid).toBe(true)
      expect(result.level).toBe('ok')
      expect(result.issues.some(i => i.code === 'PD_SUM_MISMATCH')).toBe(false)
    })

    it('rejette pont hors norme', () => {
      const result = validateMeasurements({ pont: 3 })
      expect(result.valid).toBe(false)
      expect(result.level).toBe('error')
      expect(result.issues.some(i => i.code === 'PONT_OUT_OF_RANGE')).toBe(true)
    })

    it('accepte pont dans la norme', () => {
      const result = validateMeasurements({ pont: 20 })
      expect(result.valid).toBe(true)
    })

    it('gère seuils personnalisés', () => {
      const custom = { PD_BINOC_MIN: 40, PD_BINOC_MAX: 80, PONT_MIN: 1, PONT_MAX: 50 }
      const result = validateMeasurements({ pd: 45 }, custom)
      expect(result.valid).toBe(true)
    })
  })
})