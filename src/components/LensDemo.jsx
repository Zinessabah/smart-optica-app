/**
 * Démonstration dédiée « verres & traitements » : grande scène SVG avec
 * curseur avant / après (toute la surface est glissable, comme sur une tablette
 * en magasin). La scène et les effets viennent de `core/lensDemos.js`.
 */
import { useCallback, useId, useMemo, useRef, useState } from 'react'
import { DEMO_WIDTH, DEMO_HEIGHT, demoInfo, lensDemoMarkup } from '../core/lensDemos'

export default function LensDemo({ lens = null, className = '' }) {
  const [cut, setCut] = useState(0.5)
  const svgRef = useRef(null)
  const drag = useRef(null)
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const prefix = `ld${uid}`
  const info = demoInfo(lens)

  const markup = useMemo(
    () => lensDemoMarkup({ lens, cut, width: DEMO_WIDTH, height: DEMO_HEIGHT, prefix }),
    [lens, cut, prefix],
  )

  const updateFromEvent = useCallback((clientX) => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect?.width) return
    setCut(Math.min(0.95, Math.max(0.05, (clientX - rect.left) / rect.width)))
  }, [])

  const handleDown = useCallback((e) => {
    if (!info.split) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = e.pointerId
    updateFromEvent(e.clientX)
  }, [info.split, updateFromEvent])

  const handleMove = useCallback((e) => {
    if (drag.current !== e.pointerId) return
    updateFromEvent(e.clientX)
  }, [updateFromEvent])

  const handleUp = useCallback((e) => {
    if (drag.current === e.pointerId) drag.current = null
  }, [])

  return (
    <div className={`rounded-2xl overflow-hidden border ${className}`}
      style={{ background: '#08080a', borderColor: 'var(--color-border)' }}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${DEMO_WIDTH} ${DEMO_HEIGHT}`}
        role="img"
        aria-label={`Démonstration des verres — ${info.title}`}
        data-demo-scene={info.scene}
        data-demo-split={info.split ? '1' : '0'}
        style={{
          display: 'block', width: '100%', height: 'auto',
          touchAction: info.split ? 'none' : 'auto',
          cursor: info.split ? 'ew-resize' : 'default',
          userSelect: 'none',
        }}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}>
        <g dangerouslySetInnerHTML={{ __html: markup }} />
      </svg>
    </div>
  )
}
