/**
 * Photo de face avec la monture superposée (essayage virtuel).
 *
 * Le SVG est en coordonnées PIXELS de l'image, comme FaceShapeOverlay : la
 * monture reste alignée quelle que soit la taille d'affichage. Déplacement
 * au doigt/souris : le composant ne fait que remonter le décalage en pixels
 * image (`onOffsetChange`), le parent garde l'état.
 *
 * Verres : le rendu final est posé sous le cerclage ; quand `compare` est
 * actif et qu'un verre/traitement est choisi, l'aperçu est coupé en deux
 * (« Sans filtre » à gauche / « Avec filtre » à droite) par une poignée ⇄ déplaçable.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { frameTransform, partAttrs, frameDefsMarkup, faceMaskMarkup } from '../core/frameStyles'
import {
  lensDefsMarkup, lensOverlayMarkup, lensBeforeMarkup, lensClipMarkup, isDefaultLens,
} from '../core/lensStyles'

export default function TryOnOverlay({
  imageUrl,
  anchors = null,
  geometry = null,
  outline = null,
  userScale = 1,
  offset = { x: 0, y: 0 },
  onOffsetChange = null,
  editable = true,
  className = '',
  lens = null,
  compare = true,
}) {
  const [size, setSize] = useState(null)
  const [comparePos, setComparePos] = useState(0.5)
  const svgRef = useRef(null)
  const drag = useRef(null)
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const prefix = `frame${uid}`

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

  const lensActive = !isDefaultLens(lens)
  const behindParts = useMemo(
    () => (geometry ? geometry.parts.filter((p) => p.behind) : []),
    [geometry],
  )
  const frontParts = useMemo(
    () => (geometry
      ? geometry.parts.filter((p) => !p.behind && !(lensActive && p.fill === 'glare'))
      : []),
    [geometry, lensActive],
  )
  const maskMarkup = useMemo(() => {
    if (!outline || !size) return ''
    return faceMaskMarkup(outline, {
      prefix, width: size.width, height: size.height,
      blur: Math.max(2, size.width * 0.004),
    })
  }, [outline, size, prefix])

  const compareActive = compare && lensActive && !!size && !!transform
  const cutX = compareActive ? Math.round(size.width * comparePos) : 0

  const defsMarkup = useMemo(() => {
    if (!geometry) return ''
    let out = frameDefsMarkup(geometry, prefix) + lensDefsMarkup(lens, prefix) + maskMarkup
    if (compareActive) {
      out += lensClipMarkup(geometry, prefix)
      out += `<clipPath id="${prefix}-clip-before"><rect x="0" y="0" width="${cutX}" height="${size.height}"/></clipPath>`
      out += `<clipPath id="${prefix}-clip-after"><rect x="${cutX}" y="0" width="${Math.max(0, size.width - cutX)}" height="${size.height}"/></clipPath>`
    }
    return out
  }, [geometry, prefix, maskMarkup, lens, compareActive, cutX, size])

  const lensMarkup = useMemo(() => {
    if (!geometry) return ''
    return lensOverlayMarkup(geometry, lens, prefix)
  }, [geometry, lens, prefix])

  const beforeMarkup = useMemo(() => {
    if (!geometry) return ''
    return lensBeforeMarkup(geometry, lens, prefix)
  }, [geometry, lens, prefix])

  const handleSliderDown = useCallback((e) => {
    if (!size || !svgRef.current) return
    e.stopPropagation()
    const rect = svgRef.current.getBoundingClientRect()
    if (!rect.width) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = {
      mode: 'compare',
      pointerId: e.pointerId,
      left: rect.left,
      kx: size.width / rect.width,
      width: size.width,
    }
  }, [size])

  const handlePointerDown = useCallback((e) => {
    if (!editable || !onOffsetChange || !size || !svgRef.current) return
    if (e.target?.closest?.('[data-compare-handle]')) return
    const rect = svgRef.current.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = {
      mode: 'frame',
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
    if (!d || d.pointerId !== e.pointerId) return
    if (d.mode === 'compare') {
      const xImg = (e.clientX - d.left) * d.kx
      setComparePos(Math.min(0.94, Math.max(0.06, xImg / d.width)))
      return
    }
    if (!onOffsetChange) return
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
          <defs dangerouslySetInnerHTML={{ __html: defsMarkup }} />
          {/* Branches : masquées par le contour du visage → elles passent derrière la tempe. */}
          {behindParts.length > 0 && (
            maskMarkup ? (
              <g mask={`url(#${prefix}-facecut)`}>
                <g transform={transform.transform}>
                  {behindParts.map((part, i) => (
                    <path key={i} d={part.d} transform={part.transform} {...partAttrs(part, geometry, prefix)} />
                  ))}
                </g>
              </g>
            ) : (
              <g transform={transform.transform} data-behind="1">
                {behindParts.map((part, i) => (
                  <path key={i} d={part.d} transform={part.transform} {...partAttrs(part, geometry, prefix)} />
                ))}
              </g>
            )
          )}
          {/* Verres : côté gauche « sans traitement », côté droit « équipé » en mode
              comparaison ; sinon rendu final seulement. Toujours sous le cerclage. */}
          {compareActive && beforeMarkup && (
            <g clipPath={`url(#${prefix}-clip-before)`} data-lens-before="1">
              <g transform={transform.transform}>
                <g clipPath={`url(#${prefix}-lensclip)`}
                  dangerouslySetInnerHTML={{ __html: beforeMarkup }} />
              </g>
            </g>
          )}
          {lensMarkup && (compareActive ? (
            <g clipPath={`url(#${prefix}-clip-after)`} data-lens="1">
              <g transform={transform.transform} dangerouslySetInnerHTML={{ __html: lensMarkup }} />
            </g>
          ) : (
            <g transform={transform.transform} data-lens="1"
              dangerouslySetInnerHTML={{ __html: lensMarkup }} />
          ))}
          <g transform={transform.transform} data-frame={geometry.shapeId} data-color={geometry.colorId}>
            {frontParts.map((part, i) => (
              <path key={i} d={part.d} transform={part.transform} {...partAttrs(part, geometry, prefix)} />
            ))}
          </g>

          {/* Comparateur avant / après (poignée déplaçable sur le visage). */}
          {compareActive && (() => {
            const sw = Math.max(1.5, size.width * 0.0025)
            const handleR = Math.max(14, size.width * 0.024)
            const handleY = size.height * 0.86
            const labelH = Math.max(22, size.height * 0.06)
            const labelW = Math.max(88, size.width * 0.18)
            const labelFont = Math.max(11, size.width * 0.016)
            const labelY = size.height * 0.025
            const leftX = size.width * 0.02
            const rightX = size.width * 0.98 - labelW
            return (
              <>
                <g data-compare="1" pointerEvents="none">
                  <line x1={cutX} y1="0" x2={cutX} y2={size.height}
                    stroke="#111827" strokeOpacity="0.35" strokeWidth={sw * 2.2} />
                  <line x1={cutX} y1="0" x2={cutX} y2={size.height}
                    stroke="#ffffff" strokeOpacity="0.95" strokeWidth={sw} />
                </g>
                <g data-compare-labels="1" pointerEvents="none">
                  <rect x={leftX} y={labelY} width={labelW} height={labelH} rx={labelH / 2}
                    fill="rgba(0,0,0,0.55)" />
                  <text x={leftX + labelW / 2} y={labelY + labelH * 0.66} textAnchor="middle"
                    fontSize={labelFont} fontWeight="600" fill="#ffffff">Sans filtre</text>
                  <rect x={rightX} y={labelY} width={labelW} height={labelH} rx={labelH / 2}
                    fill="rgba(0,0,0,0.55)" />
                  <text x={rightX + labelW / 2} y={labelY + labelH * 0.66} textAnchor="middle"
                    fontSize={labelFont} fontWeight="600" fill="#ffffff">Avec filtre</text>
                </g>
                <g data-compare-handle="1" onPointerDown={handleSliderDown}
                  style={{ cursor: 'ew-resize', touchAction: 'none' }}>
                  <circle cx={cutX} cy={handleY} r={handleR} fill="rgba(0,0,0,0.22)" />
                  <circle cx={cutX} cy={handleY} r={handleR * 0.82} fill="#ffffff"
                    stroke="#d1d5db" strokeWidth={Math.max(1, size.width * 0.002)} />
                  <text x={cutX} y={handleY + handleR * 0.3} textAnchor="middle"
                    fontSize={handleR * 0.85} fill="#374151" style={{ userSelect: 'none' }}>⇄</text>
                </g>
              </>
            )
          })()}
        </svg>
      )}
    </div>
  )
}
