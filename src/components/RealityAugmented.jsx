/**
 * « Réalité augmentée » — morphologie du visage et conseils de montures.
 *
 * Composant PARTAGÉ : il s'affiche à la fois
 *  - en tête de l'écran de résultat, avant les mesures cliniques ;
 *  - sur l'écran autonome ouvert depuis la carte d'accueil.
 *
 * Il ne calcule rien : la morphologie vient du backend (`face_shape`), les
 * conseils de `core/frameAdvice`. Il ne modifie aucune mesure.
 */
import { useState } from 'react'
import { ScanFace, Glasses } from 'lucide-react'
import { getFrameAdvice } from '../core/frameAdvice'
import { FACE_SHAPE_KEYS, FACE_SHAPE_LABELS, MORPHO_CONFIDENCE } from '../core/morphology'
import FaceShapeOverlay from './FaceShapeOverlay'
import { sendMorphologyFeedback } from '../services/api'

export default function RealityAugmented({
  morphology = null,
  imageUrl = null,
  className = '',
  source = 'ar',
}) {
  const conf = MORPHO_CONFIDENCE[morphology?.confidence] || MORPHO_CONFIDENCE.faible
  const ratios = morphology?.ratios || null
  const advice = getFrameAdvice(morphology?.shape)
  const determined = Boolean(morphology && morphology.shape !== 'indeterminee')

  // Retour opticien : confirmer la forme détectée ou en choisir une autre.
  // Seuls ratios/pose/forme sont envoyés — jamais la photo.
  const [feedback, setFeedback] = useState('idle') // idle | sending | sent | error
  const [feedbackShape, setFeedbackShape] = useState(null)
  const [feedbackError, setFeedbackError] = useState(null)

  const submitFeedback = async (shape) => {
    if (!morphology || feedback === 'sending' || feedback === 'sent') return
    setFeedback('sending')
    setFeedbackShape(shape)
    setFeedbackError(null)
    try {
      await sendMorphologyFeedback({
        source,
        detected_shape: morphology.shape || 'indeterminee',
        corrected_shape: shape,
        confidence: morphology.confidence || null,
        stability: Number.isFinite(morphology.stability) ? morphology.stability : null,
        ratios: morphology.ratios || null,
        pose: morphology.pose || null,
      })
      setFeedback('sent')
    } catch (error) {
      setFeedback('error')
      setFeedbackError(error?.message || null)
    }
  }

  return (
    <div className={`rounded-2xl px-4 py-4 ${className}`} data-ar-section="1"
      style={{ background: 'linear-gradient(135deg, #faf5ff 0%, #eff6ff 100%)', border: '1px solid #e9d5ff' }}>
      <div className="flex items-center gap-2 mb-3">
        <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
          style={{ background: '#f3e8ff' }}>
          <ScanFace size={16} style={{ color: '#7c3aed' }} />
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider font-bold" style={{ color: '#7c3aed' }}>
            Réalité augmentée
          </div>
          <div className="text-[10px]" style={{ color: '#6b7280' }}>
            Morphologie du visage — lecture indicative
          </div>
        </div>
      </div>

      {imageUrl && (
        <FaceShapeOverlay
          imageUrl={imageUrl}
          outline={morphology?.outline}
          label={morphology?.label}
          confidence={morphology?.confidence}
          className="mb-3 max-w-xs mx-auto"
        />
      )}

      {determined ? (
        <>
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="text-[9px] uppercase tracking-wide" style={{ color: '#9ca3af' }}>
                Forme détectée
              </div>
              <div className="text-2xl font-bold" style={{ color: '#111827' }}>
                {morphology.label}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[9px] uppercase tracking-wide" style={{ color: '#9ca3af' }}>
                Confiance
              </div>
              <div className="text-xs font-semibold" style={{ color: conf.color }}>
                {conf.label}
              </div>
            </div>
          </div>

          {ratios && (
            <div className="mt-2 text-[10px]" style={{ color: '#6b7280' }}>
              Longueur/largeur {Number(ratios.length_width).toFixed(2)}
              {' · '}Mâchoire/joues {Number(ratios.jaw_cheek).toFixed(2)}
              {' · '}Front/joues {Number(ratios.forehead_cheek).toFixed(2)}
            </div>
          )}

          {advice.favor.length > 0 && (
            <div className="mt-3 pt-3" style={{ borderTop: '1px solid #e9d5ff' }}>
              <div className="flex items-center gap-1.5 mb-1.5">
                <Glasses size={12} style={{ color: '#7c3aed' }} />
                <span className="text-[9px] uppercase tracking-wide font-bold" style={{ color: '#7c3aed' }}>
                  Formes de montures conseillées
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {advice.favor.map((item) => (
                  <span key={item.key} className="px-2 py-1 rounded-full text-[10px] font-medium"
                    style={{ background: '#f3e8ff', color: '#6d28d9', border: '1px solid #e9d5ff' }}>
                    {item.label}
                  </span>
                ))}
              </div>
              {advice.avoid.length > 0 && (
                <div className="mt-2 text-[10px]" style={{ color: '#9ca3af' }}>
                  À éviter : {advice.avoid.map((i) => i.label).join(' · ')}
                </div>
              )}
              <div className="mt-1 text-[10px] italic" style={{ color: '#6b7280' }}>
                {advice.why}
              </div>
            </div>
          )}

          <div className="mt-2 text-[9px]" style={{ color: '#9ca3af' }}>
            Indicatif — ne remplace pas l'essayage. Aucune mesure clinique n'est modifiée.
          </div>
        </>
      ) : (
        <div className="text-xs" style={{ color: '#6b7280' }}>
          {morphology?.reason || 'Morphologie non déterminée — reprendre la photo de face, tête droite.'}
        </div>
      )}

      {morphology && (
        <div className="mt-3 pt-3" style={{ borderTop: '1px solid #e9d5ff' }} data-morphology-feedback="1">
          <div className="text-[9px] uppercase tracking-wide font-bold" style={{ color: '#7c3aed' }}>
            Confirmer ou corriger la forme
          </div>
          <div className="flex flex-wrap gap-1.5 mt-1.5">
            {FACE_SHAPE_KEYS.map((key) => {
              const detected = key === morphology.shape
              const selected = feedbackShape === key
              return (
                <button key={key} type="button" onClick={() => submitFeedback(key)}
                  disabled={feedback === 'sending' || feedback === 'sent'}
                  className="px-2 py-1 rounded-full text-[10px] font-medium transition-all disabled:opacity-60"
                  style={{
                    background: detected ? '#7c3aed' : '#f3e8ff',
                    color: detected ? '#fff' : '#6d28d9',
                    border: `1px solid ${detected ? '#7c3aed' : '#e9d5ff'}`,
                  }}>
                  {FACE_SHAPE_LABELS[key]}{selected && feedback === 'sending' ? ' …' : ''}
                </button>
              )
            })}
          </div>
          <div className="mt-1.5 text-[9px]"
            style={{ color: feedback === 'error' ? '#dc2626' : '#9ca3af' }}>
            {feedback === 'sent' && (
              `Enregistré : ${FACE_SHAPE_LABELS[feedbackShape] || ''}. Merci — seuls les ratios et la correction sont conservés, pas la photo.`
            )}
            {feedback === 'error' && (feedbackError || 'Non enregistré. Vérifie la connexion, puis réessaie.')}
            {feedback === 'sending' && 'Enregistrement…'}
            {feedback === 'idle' && (determined
              ? 'Un tap suffit : la forme détectée est surlignée. Seuls les ratios et la correction sont conservés, pas la photo.'
              : 'Choisis la forme observée. Seuls les ratios et la correction sont conservés, pas la photo.')}
          </div>
        </div>
      )}
    </div>
  )
}
