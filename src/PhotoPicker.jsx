import { useState, useRef, useCallback } from 'react'
import { Camera, Upload, ArrowLeft, AlertTriangle } from 'lucide-react'
import Webcam from './Webcam'
import { scoreSharpness, scoreExposure, decidePhotoQuality, photoQualityMessage } from './core/photoQuality'
import { resolutionError, readImageSize } from './core/photoChecks'
import {
  isIOSDevice,
  isImageFile,
  needsJpegNormalization,
  normalizeImageToJpegDataUrl,
} from './core/cameraCapture'

// Analyse la qualité d'une image dataURL → 'good' | 'blurry' | 'too_dark' | 'too_bright'
function analyzeDataUrlQuality(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const w = Math.min(img.naturalWidth || 1, 600)
      const h = Math.min(img.naturalHeight || 1, 600)
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0, w, h)
      const d = ctx.getImageData(0, 0, w, h).data
      const gray = []
      for (let i = 0; i < d.length; i += 4) {
        gray.push(Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]))
      }
      resolve(decidePhotoQuality({ sharpness: scoreSharpness(gray), ...scoreExposure(gray) }))
    }
    img.onerror = () => resolve('good')
    img.src = dataUrl
  })
}

export default function PhotoPicker({ onCapture, onCancel, initialMode, kind = 'face', hint = null, minLongSide = null }) {
  const [mode, setMode] = useState(initialMode || null) // null=sélection, 'camera', 'upload'
  const [error, setError] = useState(null)
  const [useWebcamFallback, setUseWebcamFallback] = useState(false)
  const fileInputRef = useRef(null)
  const nativeInputRef = useRef(null)

  const readFile = useCallback((file) => {
    return new Promise((resolve, reject) => {
      if (!isImageFile(file)) return reject(new Error('Fichier non valide'))
      const reader = new FileReader()
      reader.onload = (ev) => resolve(ev.target.result)
      reader.onerror = () => reject(new Error('Lecture impossible'))
      reader.readAsDataURL(file)
    })
  }, [])

  const handleFileSelected = useCallback(async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setError(null)
    try {
      const rawDataUrl = await readFile(file)

      // Normalisation en JPEG des formats que le backend refuse (HEIC/HEIF de
      // l'appareil photo iPad, type inconnu). Résolution et orientation d'origine
      // sont conservées.
      let dataUrl = rawDataUrl
      let width, height
      if (needsJpegNormalization(file)) {
        const converted = await normalizeImageToJpegDataUrl(rawDataUrl)
        dataUrl = converted.dataUrl
        width = converted.width
        height = converted.height
      } else {
        ({ width, height } = await readImageSize(rawDataUrl))
      }

      // Résolution AVANT tout le reste : inutile d'analyser le flou d'une photo qui
      // ne pourra jamais tenir la précision demandée. Le serveur applique la même
      // règle sur les octets reçus — c'est lui qui fait foi.
      // `minLongSide` sert au parcours « Réalité augmentée », qui n'est pas
      // métrologique : 640 px suffisent à MediaPipe, alors que le centrage
      // clinique exige 2000 px (photo faciale) ou 2600 px (profil).
      const tropPetite = minLongSide
        ? (Math.max(width || 0, height || 0) < minLongSide
            ? `Résolution insuffisante : ${width}×${height}. Le grand côté doit faire au moins ${minLongSide} px.`
            : null)
        : resolutionError(width, height, kind)
      if (tropPetite) {
        setError(tropPetite)
        return
      }

      // Contrôle qualité (flou / exposition) avant acceptation
      const verdict = await analyzeDataUrlQuality(dataUrl)
      if (verdict !== 'good') {
        setError(photoQualityMessage(verdict).replace(/[✅🌫🌑☀]\uFE0F?/gu, '').trim() + '. Choisissez une autre photo.')
        return
      }
      onCapture(dataUrl)
    } catch (err) {
      setError(err.message)
    } finally {
      // Permet de reprendre exactement la même photo après un rejet ou une erreur.
      e.target.value = ''
    }
  }, [onCapture, readFile, kind, minLongSide])

  // Caméra native d'iPadOS : ouvre l'appareil photo système via <input capture>.
  // La photo revient directement dans l'application, sans passer par Photos.
  if (mode === 'camera' && isIOSDevice() && !useWebcamFallback) {
    const openNativeCamera = () => {
      setError(null)
      nativeInputRef.current?.click()
    }
    return (
      <div className="rounded-2xl border overflow-hidden animate-fade-in" style={{ background: 'var(--color-card)', borderColor: 'var(--color-border)' }}>
        <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4" style={{ background: 'var(--color-gold-bg)' }}>
            <Camera size={28} style={{ color: 'var(--color-gold)' }} />
          </div>
          <p className="text-base font-medium mb-1" style={{ color: 'var(--color-text)' }}>
            Appareil photo de l'iPad
          </p>
          <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
            {kind === 'profile'
              ? 'Photo de profil (côté droit) — la photo revient directement dans l’application.'
              : 'Photo de face — la photo revient directement dans l’application.'}
          </p>

          {error && (
            <div className="rounded-xl px-3 py-2 mt-3 flex items-start gap-2 text-xs w-full max-w-sm text-left"
              style={{ background: 'var(--color-red-bg)', color: 'var(--color-red)', borderColor: 'rgba(255,107,107,0.25)' }}>
              <AlertTriangle size={12} className="shrink-0 mt-0.5" /><span>{error}</span>
            </div>
          )}

          <input
            ref={nativeInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleFileSelected}
          />

          <button onClick={openNativeCamera}
            className="mt-5 inline-flex items-center gap-2 px-6 py-2.5 rounded-full font-medium text-sm transition-all hover:opacity-90 cursor-pointer"
            style={{ background: 'var(--color-gold)', color: 'var(--color-bg)' }}>
            <Camera size={16} /> {error ? 'Réessayer' : "Ouvrir l'appareil photo"}
          </button>

          <button onClick={() => setUseWebcamFallback(true)}
            className="mt-3 px-4 py-2 rounded-full font-medium text-xs transition-all hover:opacity-80"
            style={{ background: 'var(--color-border)', color: 'var(--color-text-muted)' }}>
            Caméra avec guide visuel
          </button>

          <button onClick={onCancel || (() => setMode(null))}
            className="mt-3 flex items-center gap-1.5 text-xs font-medium transition-opacity hover:opacity-70"
            style={{ color: 'var(--color-text-muted)' }}>
            <ArrowLeft size={14} /> Retour
          </button>
        </div>
      </div>
    )
  }

  // Webcam (ou repli si la caméra native n'est pas souhaitée)
  if (mode === 'camera') {
    return <Webcam onCapture={(url) => onCapture(url)} onCancel={onCancel || (() => setMode(null))} />
  }

  // Upload depuis fichiers
  if (mode === 'upload') {
    return (
      <div className="rounded-2xl border overflow-hidden animate-fade-in" style={{ background: 'var(--color-card)', borderColor: 'var(--color-border)' }}>
        <div className="flex flex-col items-center justify-center py-16 px-6 cursor-pointer select-none" style={{ minHeight: 240 }}
          onClick={() => fileInputRef.current?.click()}>
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4" style={{ background: 'var(--color-gold-bg)' }}>
            <Upload size={28} style={{ color: 'var(--color-gold)' }} />
          </div>
          <p className="text-base font-medium mb-1" style={{ color: 'var(--color-text)' }}>Télécharger une photo</p>
          <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
            {hint || 'Photo du visage avec la monture de référence'}
          </p>
          {error && (
            <div className="rounded-xl px-3 py-2 mt-3 flex items-start gap-2 text-xs w-full max-w-sm"
              style={{ background: 'var(--color-red-bg)', color: 'var(--color-red)', borderColor: 'rgba(255,107,107,0.25)' }}>
              <AlertTriangle size={12} className="shrink-0 mt-0.5" /><span>{error}</span>
            </div>
          )}
          <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileSelected} />
          <button className="mt-5 px-6 py-2.5 rounded-full font-medium text-sm transition-all hover:opacity-90 cursor-pointer"
            style={{ background: 'var(--color-gold)', color: 'var(--color-bg)' }}
            onClick={(e) => { e.stopPropagation(); setError(null); fileInputRef.current?.click() }}>
            {error ? 'Réessayer' : 'Choisir une image'}
          </button>
        </div>
        <div className="px-4 py-3 flex justify-center border-t" style={{ borderColor: 'var(--color-border)' }}>
          <button onClick={() => setMode(null)} className="flex items-center gap-1.5 px-4 py-2 rounded-full font-medium text-sm transition-all hover:opacity-80"
            style={{ background: 'var(--color-border)', color: 'var(--color-text-muted)' }}>
            <ArrowLeft size={14} /> Retour
          </button>
        </div>
      </div>
    )
  }

  // Écran de sélection (mode = null)
  return (
    <div className="space-y-4 animate-fade-in">
      <div className="rounded-2xl border overflow-hidden cursor-pointer select-none transition-all hover:border-[var(--color-gold)]"
        style={{ background: 'var(--color-card)', borderColor: 'var(--color-border)' }}
        onClick={() => setMode('camera')}>
        <div className="flex flex-col items-center py-12 px-6" style={{ minHeight: 180 }}>
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4" style={{ background: 'var(--color-gold-bg)' }}>
            <Camera size={28} style={{ color: 'var(--color-gold)' }} />
          </div>
          <p className="text-base font-medium" style={{ color: 'var(--color-text)' }}>Prendre une photo</p>
          <p className="text-xs mt-1" style={{ color: 'var(--color-text-muted)' }}>Caméra avec guide visuel</p>
        </div>
      </div>
      <div className="rounded-2xl border overflow-hidden cursor-pointer select-none transition-all hover:border-[var(--color-gold)]"
        style={{ background: 'var(--color-card)', borderColor: 'var(--color-border)' }}
        onClick={() => setMode('upload')}>
        <div className="flex flex-col items-center py-12 px-6" style={{ minHeight: 180 }}>
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4" style={{ background: 'var(--color-gold-bg)' }}>
            <Upload size={28} style={{ color: 'var(--color-gold)' }} />
          </div>
          <p className="text-base font-medium" style={{ color: 'var(--color-text)' }}>Télécharger une photo</p>
          <p className="text-xs mt-1" style={{ color: 'var(--color-text-muted)' }}>Depuis la galerie ou les fichiers</p>
        </div>
      </div>
    </div>
  )
}
