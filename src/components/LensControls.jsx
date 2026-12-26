/**
 * Sélecteur de verres : teinte (dont photochromique avec exposition UV) et
 * traitement, avec le bénéfice du traitement et la mention « simulation ».
 * Partagé par la démonstration dédiée et l'essayage virtuel.
 */
import {
  LENS_TINTS, LENS_COATINGS, lensLabel, getLensCoating,
} from '../core/lensStyles'

export default function LensControls({
  tintId,
  coatingId,
  uvLevel,
  onTintChange,
  onCoatingChange,
  onUvChange,
  children = null,
}) {
  const lens = { tintId, coatingId, uvLevel }
  const activeLabel = lensLabel(lens)
  const activeCoating = getLensCoating(coatingId)

  return (
    <div className="space-y-3" data-lens-controls="1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--color-text-dim)' }}>
          Verres · teinte
        </span>
        <span className="text-[10px] font-medium" data-active-lens="1"
          style={{ color: activeLabel ? '#7c3aed' : 'var(--color-text-dim)' }}>
          {activeLabel || 'Verre clair'}
        </span>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {LENS_TINTS.map((t) => {
          const active = t.id === tintId
          return (
            <button key={t.id} type="button" onClick={() => onTintChange?.(t.id)}
              aria-label={t.label} title={t.label} aria-pressed={active}
              className="w-7 h-7 rounded-full transition-transform hover:scale-110"
              style={{
                background: t.swatch,
                boxShadow: active
                  ? '0 0 0 2px var(--color-card), 0 0 0 4px #7c3aed'
                  : 'inset 0 0 0 1px rgba(0,0,0,0.18)',
              }} />
          )
        })}
      </div>

      {tintId === 'photochromique' && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px]"
            style={{ color: 'var(--color-text-muted)' }}>
            <span>Exposition UV (transition)</span>
            <span data-uv-level="1">{Math.round((Number(uvLevel) || 0) * 100)} %</span>
          </div>
          <input type="range" min="0" max="1" step="0.05"
            value={uvLevel} onChange={(e) => onUvChange?.(Number(e.target.value))}
            className="w-full" aria-label="Exposition UV" />
          <div className="flex justify-between text-[9px]" style={{ color: 'var(--color-text-dim)' }}>
            <span>Intérieur</span>
            <span>Extérieur</span>
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <span className="block text-[10px] uppercase tracking-wide" style={{ color: 'var(--color-text-dim)' }}>
          Traitement
        </span>
        <div className="flex items-center gap-1.5 flex-wrap">
          {LENS_COATINGS.map((c) => {
            const active = c.id === coatingId
            return (
              <button key={c.id} type="button" onClick={() => onCoatingChange?.(c.id)}
                aria-pressed={active}
                className="px-2.5 py-1 rounded-full text-[10px] font-medium transition-colors"
                style={active
                  ? { background: '#7c3aed', color: '#fff' }
                  : { background: 'var(--color-bg)', color: 'var(--color-text-muted)', border: '1px solid var(--color-border)' }}>
                {c.label}
              </button>
            )
          })}
        </div>
        {activeCoating.benefit && (
          <p className="text-[10px] leading-snug" data-coating-benefit="1"
            style={{ color: 'var(--color-text-muted)' }}>
            {activeCoating.benefit}
          </p>
        )}
      </div>

      {children}

      <p className="text-[9px] leading-snug" style={{ color: 'var(--color-text-dim)' }}>
        Simulation indicative des verres — ne remplace pas la démonstration en magasin.
      </p>
    </div>
  )
}
