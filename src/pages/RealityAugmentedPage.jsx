/**
 * Écran autonome « Réalité augmentée ».
 *
 * Parcours court, indépendant du centrage : une seule photo de face →
 * morphologie + formes de montures conseillées. Aucune mesure clinique,
 * aucune sauvegarde d'historique, aucune photo envoyée à l'extérieur.
 */
import { useCallback, useState } from 'react'
import { ArrowLeft, Loader2, AlertTriangle, Camera, ScanFace, Home } from 'lucide-react'
import PhotoPicker from '../PhotoPicker'
import RealityAugmented from '../components/RealityAugmented'
import { analyzeImage } from '../services/api'

export default function RealityAugmentedPage({ onBack }) {
  const [imageUrl, setImageUrl] = useState(null)
  const [morphology, setMorphology] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const analyse = useCallback(async (url) => {
    setLoading(true)
    setError(null)
    setMorphology(null)
    try {
      const blob = await (await fetch(url)).blob()
      const result = await analyzeImage(blob)
      if (!result?.face_detected) {
        setError("Aucun visage détecté. Reprends la photo de face, tête droite, sans masque.")
        return
      }
      if (!result.face_shape) {
        setError("La morphologie n'a pas pu être calculée. Reprends la photo de face, tête droite.")
        return
      }
      setMorphology(result.face_shape)
    } catch {
      setError("Analyse indisponible. Vérifie que le serveur est joignable, puis réessaie.")
    } finally {
      setLoading(false)
    }
  }, [])

  const handleCapture = useCallback((url) => {
    setImageUrl(url)
    analyse(url)
  }, [analyse])

  const resetPhoto = () => {
    setImageUrl(null)
    setMorphology(null)
    setError(null)
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <button onClick={onBack} className="flex items-center gap-1.5 text-xs font-medium transition-opacity hover:opacity-70"
        style={{ color: 'var(--color-text-muted)' }}>
        <ArrowLeft size={15} /> Retour à l'accueil
      </button>

      <div className="text-center">
        <h2 className="text-lg font-semibold" style={{ color: 'var(--color-text)', fontFamily: "'Playfair Display', Georgia, serif" }}>
          Réalité augmentée
        </h2>
        <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
          Morphologie du visage & formes de montures
        </p>
      </div>

      {!imageUrl && (
        <>
          <div className="rounded-2xl px-4 py-3 text-xs flex items-start gap-2"
            style={{ background: 'rgba(124,58,237,0.08)', color: '#6b7280', border: '1px solid #e9d5ff' }}>
            <ScanFace size={16} className="shrink-0 mt-0.5" style={{ color: '#7c3aed' }} />
            <span>
              Prends ou importe une photo de face, tête droite et sans masque.
              L'analyse reste locale : aucune photo n'est envoyée à un service externe.
            </span>
          </div>
          <PhotoPicker
            onCapture={handleCapture}
            onCancel={onBack}
            kind="face"
            hint="Photo de face, tête droite, sans masque"
          />
        </>
      )}

      {imageUrl && (
        <>
          <div className="rounded-2xl border overflow-hidden" style={{ background: 'var(--color-card)', borderColor: 'var(--color-border)' }}>
            <img src={imageUrl} alt="Photo analysée" className="w-full max-h-72 object-contain" />
            <div className="text-[9px] text-center py-1" style={{ color: 'var(--color-text-dim)', background: 'var(--color-bg)' }}>
              📸 Photo analysée
            </div>
          </div>

          {loading && (
            <div className="flex items-center justify-center gap-2 py-4 text-xs"
              style={{ color: 'var(--color-gold)' }}>
              <Loader2 size={16} className="animate-spin" /> Analyse du visage…
            </div>
          )}

          {!loading && error && (
            <div className="rounded-xl px-4 py-3 flex items-start gap-2 text-xs"
              style={{ background: 'var(--color-red-bg)', color: 'var(--color-red)', border: '1px solid rgba(255,107,107,0.25)' }}>
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              <div className="space-y-2">
                <div>{error}</div>
                <button onClick={() => analyse(imageUrl)}
                  className="px-3 py-1.5 rounded-lg font-medium transition-opacity hover:opacity-80"
                  style={{ background: 'var(--color-red)', color: '#fff' }}>
                  Réessayer
                </button>
              </div>
            </div>
          )}

          {!loading && morphology && <RealityAugmented morphology={morphology} />}

          <div className="flex gap-3">
            <button onClick={resetPhoto}
              className="flex-1 flex items-center justify-center gap-1.5 py-3 rounded-full font-medium text-sm transition-opacity hover:opacity-90"
              style={{ background: 'var(--color-gold)', color: 'var(--color-bg)' }}>
              <Camera size={15} /> Autre photo
            </button>
            <button onClick={onBack}
              className="flex-1 flex items-center justify-center gap-1.5 py-3 rounded-full font-medium text-sm transition-opacity hover:opacity-90"
              style={{ background: 'var(--color-border)', color: 'var(--color-text)' }}>
              <Home size={15} /> Accueil
            </button>
          </div>
        </>
      )}
    </div>
  )
}
