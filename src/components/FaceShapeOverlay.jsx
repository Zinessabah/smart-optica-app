/**
 * Photo du visage avec le contour calculé superposé.
 *
 * Le tracé vient des landmarks MediaPipe (backend), pas d'une silhouette
 * dessinée à main levée : il montre la forme réellement mesurée. Composant
 * d'AFFICHAGE seul — aucune coordonnée de mesure n'est lue ici.
 */
import { useEffect, useMemo, useState } from 'react'
import { smoothClosedPath } from '../core/faceOutline'
import { MORPHO_CONFIDENCE } from '../core/morphology'

// Couleurs lisibles sur le fond sombre de la pastille d'étiquette.
const CONF_ON_DARK = { haute: '#86efac', moyenne: '#fcd34d', faible: '#fca5a5' }

export default function FaceShapeOverlay({
  imageUrl,
  outline = null,
  label = null,
  confidence = null,
  className = '',
}) {
  const [size, setSize] = useState(null)

  useEffect(() => {
    if (!imageUrl) { setSize(null); return }
    let cancelled = false
    const img = new Image()
    img.onload = () => {
      if (!cancelled) setSize({ width: img.naturalWidth, height: img.naturalHeight })
    }
    img.onerror = () => {
      if (!cancelled) setSize(null)
    }
    img.src = imageUrl
    return () => { cancelled = true }
  }, [imageUrl])

  const path = useMemo(
    () => (size && outline?.length >= 3 ? smoothClosedPath(outline) : ''),
    [size, outline],
  )
  const conf = MORPHO_CONFIDENCE[confidence] || MORPHO_CONFIDENCE.faible

  if (!imageUrl) return null

  return (
    <div className={`relative overflow-hidden rounded-2xl border ${className}`}
      style={{ background: '#08080a', borderColor: 'var(--color-border)' }}>
      <img src={imageUrl} alt="Visage analysé" style={{ display: 'block', width: '100%', height: 'auto' }} />

      {size && path && (
        <svg
          viewBox={`0 0 ${size.width} ${size.height}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
          {/* Liseré clair sous le trait violet : le contour reste lisible sur
              une peau claire comme sur un fond sombre. */}
          <path d={path} fill="rgba(124,58,237,0.10)" stroke="rgba(255,255,255,0.55)"
            strokeWidth={5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <path d={path} fill="none" stroke="#7c3aed" strokeWidth={2.5}
            strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
      )}

      {label && (
        <div style={{
          position: 'absolute', left: 10, top: 10,
          display: 'flex', alignItems: 'center', gap: 6,
          padding: '4px 9px', borderRadius: 999,
          background: 'rgba(17,24,39,0.72)',
          WebkitBackdropFilter: 'blur(4px)', backdropFilter: 'blur(4px)',
          border: '1px solid rgba(255,255,255,0.18)',
        }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: '#fff' }}>{label}</span>
          <span style={{ fontSize: 9, fontWeight: 600, color: CONF_ON_DARK[confidence] || CONF_ON_DARK.faible }}>
            {conf.label}
          </span>
        </div>
      )}
    </div>
  )
}
