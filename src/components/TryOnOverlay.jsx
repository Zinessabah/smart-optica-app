/**
 * Photo de face avec la monture superposée (essayage virtuel).
 *
 * Le SVG est en coordonnées PIXELS de l'image, comme FaceShapeOverlay : la
 * monture reste alignée quelle que soit la taille d'affichage. Déplacement
 * au doigt/souris : le composant ne fait que remonter le décalage en pixels
 * image (`onOffsetChange`), le parent garde l'état.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { frameTransform, partAttrs } from '../core/frameStyles'

export default function TryOnOverlay({
  imageUrl,
  anchors = null,
  geometry = null,
  userScale = 1,
  offset = { x: 0, y: 0 },
  onOffsetChange = null,
  editable = true,
  className = '',
}) {
  const [size, setSize] = useState(null)
  const svgRef = useRef(null)
  const drag = useRef(null)

  useEffect(() => {
    if (!imageUrl) { setSize(null); return }
    let cancelled = false
    const img = new Image()
    img.onload = () => {
      if (!cancelled) setSize({ width: img.naturalWidth, height: img.naturalHeight })
    }
    img.onerror = () => { if (!cancelled) setSize(null) }
    img.src = imageUrl
    return () => { cancelled = true }
  }, [imageUrl])

  const transform = size && geometry && anchors
    ? frameTransform(anchors, geometry, {
        scale: userScale,
        offsetX: offset?.x || 0,
        offsetY: offset?.y || 0,
      })
    : null

  const handlePointerDown = useCallback((e) => {
    if (!editable || !onOffsetChange || !size || !svgRef.current) return
    const rect = svgRef.current.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startOffset: { x: offset?.x || 0, y: offset?.y || 0 },
      kx: size.width / rect.width,
      ky: size.height / rect.height,
    }
  }, [editable, onOffsetChange, size, offset])

  const handlePointerMove = useCallback((e) => {
    const d = drag.current
    if (!d || d.pointerId !== e.pointerId || !onOffsetChange) return
    onOffsetChange({
      x: Math.round(d.startOffset.x + (e.clientX - d.startX) * d.kx),
      y: Math.round(d.startOffset.y + (e.clientY - d.startY) * d.ky),
    })
  }, [onOffsetChange])

  const handlePointerUp = useCallback((e) => {
    if (drag.current?.pointerId === e.pointerId) drag.current = null
  }, [])

  if (!imageUrl) return null

  return (
    <div className={`relative overflow-hidden rounded-2xl border ${className}`}
      style={{ background: '#08080a', borderColor: 'var(--color-border)' }}>
      <img src={imageUrl} alt="Visage pour essayage"
        draggable={false} style={{ display: 'block', width: '100%', height: 'auto', userSelect: 'none' }} />

      {size && transform && (
        <svg
          ref={svgRef}
          viewBox={`0 0 ${size.width} ${size.height}`}
          preserveAspectRatio="none"
          aria-label="Monture superposée"
          style={{
            position: 'absolute', inset: 0, width: '100%', height: '100%',
            touchAction: 'none', cursor: editable ? 'grab' : 'default',
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}>
          <g transform={transform.transform} data-frame={geometry.shapeId} data-color={geometry.colorId}>
            {geometry.parts.map((part, i) => (
              <path key={i} d={part.d} transform={part.transform} {...partAttrs(part, geometry)} />
            ))}
            {/* Reflet discret sur le cerclage et la barre supérieure. */}
            {geometry.parts.filter((p) => p.kind === 'rim' || p.kind === 'brow').map((part, i) => (
              <path key={`hl-${i}`} d={part.d} transform={part.transform}
                fill="none" stroke={geometry.color.highlight} strokeOpacity={0.3}
                strokeWidth={part.strokeWidth * 0.3} strokeLinecap="round" strokeLinejoin="round" />
            ))}
          </g>
        </svg>
      )}
    </div>
  )
}
