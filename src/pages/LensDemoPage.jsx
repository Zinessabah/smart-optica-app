/**
 * Écran « Verres & traitements » — démonstrations dédiées (scène + verres +
 * comparateur avant/après), sans photo du client. Accessible depuis la carte
 * de la section « Réalité augmentée ».
 */
import { useMemo, useState } from 'react'
import { ArrowLeft, Glasses } from 'lucide-react'
import LensDemo from '../components/LensDemo'
import LensControls from '../components/LensControls'
import { DEFAULT_LENS, lensLabel, getLensCoating } from '../core/lensStyles'
import { demoInfo } from '../core/lensDemos'

export default function LensDemoPage({ onBack, onTryOnPhoto = null }) {
  const [tintId, setTintId] = useState(DEFAULT_LENS.tintId)
  const [coatingId, setCoatingId] = useState(DEFAULT_LENS.coatingId)
  const [uvLevel, setUvLevel] = useState(DEFAULT_LENS.uvLevel)

  const lens = useMemo(() => ({ tintId, coatingId, uvLevel }), [tintId, coatingId, uvLevel])
  const info = demoInfo(lens)
  const activeLabel = lensLabel(lens)
  const activeCoating = getLensCoating(coatingId)

  return (
    <div className="space-y-4 animate-fade-in">
      <button onClick={onBack} className="flex items-center gap-1.5 text-xs font-medium transition-opacity hover:opacity-70"
        style={{ color: 'var(--color-text-muted)' }}>
        <ArrowLeft size={15} /> Retour à l'accueil
      </button>

      <div className="text-center">
        <h2 className="text-lg font-semibold" style={{ color: 'var(--color-text)', fontFamily: "'Playfair Display', Georgia, serif" }}>
          Verres & traitements
        </h2>
        <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
          Démonstration dédiée : avant / après sur une scène adaptée
        </p>
      </div>

      <div className="rounded-2xl p-3 space-y-2"
        style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)' }}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold" style={{ color: 'var(--color-text)' }} data-demo-title="1">
            {info.title}
          </span>
          <span className="text-[10px] font-medium" data-active-lens="1"
            style={{ color: activeLabel ? '#7c3aed' : 'var(--color-text-dim)' }}>
            {activeLabel || 'Verre clair'}
          </span>
        </div>

        <LensDemo lens={lens} />

        <p className="text-[11px] leading-snug" style={{ color: 'var(--color-text-muted)' }} data-demo-hint="1">
          {info.hint}
        </p>
        {info.split && (
          <p className="text-[10px] text-center leading-snug" style={{ color: 'var(--color-text-dim)' }}>
            Glissez sur l’image ou sur la poignée ⇄ pour comparer « Sans filtre » et « Avec filtre ».
          </p>
        )}
        {activeCoating.benefit && (
          <p className="text-[10px] leading-snug" style={{ color: 'var(--color-text-muted)' }}>
            {activeCoating.benefit}
          </p>
        )}
      </div>

      <div className="rounded-2xl p-3" style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)' }}>
        <LensControls
          tintId={tintId} coatingId={coatingId} uvLevel={uvLevel}
          onTintChange={setTintId} onCoatingChange={setCoatingId} onUvChange={setUvLevel}
        />
      </div>

      {onTryOnPhoto && (
        <button onClick={onTryOnPhoto}
          className="w-full flex items-center justify-center gap-1.5 py-3 rounded-full font-medium text-sm transition-opacity hover:opacity-90"
          style={{ background: 'var(--color-border)', color: 'var(--color-text)' }}>
          <Glasses size={15} /> Voir sur une photo (essayage virtuel)
        </button>
      )}
    </div>
  )
}
