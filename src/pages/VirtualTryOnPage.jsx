/**
 * Écran « Essayage virtuel » — superpose une monture vectorielle sur une
 * photo de face statique.
 *
 * Parcours : photo de face → analyse (ancrages visage, backend morphologie)
 * → choix section / forme / coloris → ajustement (glisser + taille) →
 * « Enregistrer » (sauvegarde locale, plusieurs essais) → choix final et
 * export de l'image. Aucune mesure clinique, aucune photo envoyée hors du
 * serveur local habituel ; les essais restent dans le navigateur.
 */
import { useCallback, useId, useMemo, useState } from 'react'
import {
  ArrowLeft, Loader2, AlertTriangle, Camera, Home, Glasses, Bookmark,
  BookmarkCheck, Download, Trash2, Check, RotateCcw, Images,
} from 'lucide-react'
import PhotoPicker from '../PhotoPicker'
import TryOnOverlay from '../components/TryOnOverlay'
import { analyzeFaceShape } from '../services/api'
import {
  SECTIONS, FRAME_COLORS, framesForSection, getFrameGeometry,
  frameTransform, partAttrs, frameDefsMarkup,
} from '../core/frameStyles'
import { DEFAULT_LENS, lensLabel, isDefaultLens } from '../core/lensStyles'
import LensControls from '../components/LensControls'
import {
  loadTryOns, addTryOn, removeTryOn, setChosenTryOn, clearTryOns,
  makeTryOnId,
} from '../core/tryOnStore'
import {
  renderTryOnBlob, blobToDataUrl, downloadBlob, downloadDataUrl,
} from '../core/tryOnExport'

const MIN_SCALE = 0.8
const MAX_SCALE = 1.25

function slugify(text) {
  return String(text || 'monture')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase()
}

function FrameThumb({ shapeId, sectionId, colorId, size = 'md' }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const prefix = `thumb${uid}`
  const geo = getFrameGeometry(shapeId, sectionId, colorId)
  if (!geo) return null
  return (
    <svg viewBox={geo.viewBox} preserveAspectRatio="xMidYMid meet" aria-hidden="true"
      className={size === 'sm' ? 'w-16 h-10' : 'w-24 h-14'}>
      <defs dangerouslySetInnerHTML={{ __html: frameDefsMarkup(geo, prefix) }} />
      {geo.parts.map((part, i) => (
        <path key={i} d={part.d} transform={part.transform}
          {...partAttrs(part, geo, prefix)} />
      ))}
    </svg>
  )
}

export default function VirtualTryOnPage({ onBack, onOpenLensDemo = null }) {
  const [imageUrl, setImageUrl] = useState(null)
  const [imageSize, setImageSize] = useState(null)
  const [anchors, setAnchors] = useState(null)
  const [outline, setOutline] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const [sectionId, setSectionId] = useState(SECTIONS[0].id)
  const [shapeId, setShapeId] = useState(() => framesForSection(SECTIONS[0].id)[0].id)
  const [colorId, setColorId] = useState(FRAME_COLORS[0].id)
  const [lensTintId, setLensTintId] = useState(DEFAULT_LENS.tintId)
  const [lensCoatingId, setLensCoatingId] = useState(DEFAULT_LENS.coatingId)
  const [lensUvLevel, setLensUvLevel] = useState(DEFAULT_LENS.uvLevel)
  const [compareLenses, setCompareLenses] = useState(true)
  const [userScale, setUserScale] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })

  const [saved, setSaved] = useState(() => loadTryOns())
  const [trayOpen, setTrayOpen] = useState(false)
  const [busy, setBusy] = useState(null)
  const [notice, setNotice] = useState(null)

  const section = SECTIONS.find((s) => s.id === sectionId) || SECTIONS[0]
  const geometry = useMemo(
    () => getFrameGeometry(shapeId, sectionId, colorId),
    [shapeId, sectionId, colorId],
  )
  const lens = useMemo(
    () => ({ tintId: lensTintId, coatingId: lensCoatingId, uvLevel: lensUvLevel }),
    [lensTintId, lensCoatingId, lensUvLevel],
  )
  const activeLensLabel = lensLabel(lens)
  const lensHasEffect = !isDefaultLens(lens)
  const itemLensLabel = (item) => lensLabel({ tintId: item.lensTintId, coatingId: item.lensCoatingId })
  const sectionFrames = useMemo(() => framesForSection(sectionId), [sectionId])
  const chosen = saved.find((it) => it.chosen) || null

  const analyse = useCallback(async (url) => {
    setLoading(true)
    setError(null)
    setAnchors(null)
    setOutline(null)
    setImageSize(null)
    try {
      const blob = await (await fetch(url)).blob()
      const result = await analyzeFaceShape(blob)
      if (!result?.face_detected) {
        setError("Aucun visage détecté. Reprends la photo de face, tête droite, sans masque.")
        return
      }
      const a = result.face_shape?.anchors
      if (!a) {
        setError("Les repères du visage n'ont pas pu être calculés. Reprends la photo de face, tête droite.")
        return
      }
      setAnchors(a)
      setOutline(Array.isArray(result.face_shape?.outline) ? result.face_shape.outline : null)
      setImageSize({ width: result.width, height: result.height })
      setOffset({ x: 0, y: 0 })
      setUserScale(1)
    } catch (e) {
      const serveur = e?.status || e?.name === 'RequestTimeoutError'
      setError(serveur
        ? e.message
        : "Analyse indisponible. Vérifie que le serveur est joignable, puis réessaie.")
    } finally {
      setLoading(false)
    }
  }, [])

  const handleCapture = useCallback((url) => {
    setImageUrl(url)
    setNotice(null)
    analyse(url)
  }, [analyse])

  const resetPhoto = () => {
    setImageUrl(null)
    setImageSize(null)
    setAnchors(null)
    setOutline(null)
    setError(null)
    setNotice(null)
  }

  const selectSection = (id) => {
    setSectionId(id)
    const frames = framesForSection(id)
    if (!frames.some((f) => f.id === shapeId)) setShapeId(frames[0].id)
  }

  const recenter = () => {
    setUserScale(1)
    setOffset({ x: 0, y: 0 })
  }

  const currentTransform = () => {
    if (!anchors || !geometry) return null
    return frameTransform(anchors, geometry, {
      scale: userScale, offsetX: offset.x, offsetY: offset.y,
    })
  }

  const handleSave = async () => {
    const t = currentTransform()
    if (!t || busy) return
    setBusy('save')
    setNotice(null)
    try {
      const blob = await renderTryOnBlob({
        imageUrl,
        imageWidth: imageSize.width,
        imageHeight: imageSize.height,
        geometry,
        transform: t.transform,
        outline,
        lens,
        maxSide: 720,
        mime: 'image/jpeg',
        quality: 0.8,
      })
      const dataUrl = await blobToDataUrl(blob)
      const id = makeTryOnId()
      const next = addTryOn({
        id,
        frameId: geometry.shapeId,
        frameLabel: geometry.shapeLabel,
        colorId: geometry.colorId,
        colorLabel: geometry.color.label,
        sectionId: geometry.sectionId,
        sectionLabel: section.label,
        lensTintId: lensTintId,
        lensCoatingId: lensCoatingId,
        userScale,
        offsetX: offset.x,
        offsetY: offset.y,
        image: dataUrl,
      })
      setSaved(next)
      const persisted = loadTryOns().some((it) => it.id === id)
      const lensText = activeLensLabel ? ` · ${activeLensLabel}` : ''
      setNotice(persisted
        ? { type: 'ok', text: `« ${geometry.shapeLabel} · ${geometry.color.label}${lensText} » enregistré dans Mes essayages.` }
        : { type: 'err', text: "Stockage local plein : l'essai n'a pas pu être sauvegardé." })
    } catch (e) {
      setNotice({ type: 'err', text: e?.message || "Enregistrement impossible." })
    } finally {
      setBusy(null)
    }
  }

  const handleExportCurrent = async () => {
    const t = currentTransform()
    if (!t || busy) return
    setBusy('export')
    setNotice(null)
    try {
      const blob = await renderTryOnBlob({
        imageUrl,
        imageWidth: imageSize.width,
        imageHeight: imageSize.height,
        geometry,
        transform: t.transform,
        outline,
        lens,
        mime: 'image/png',
      })
      const lensSuffix = activeLensLabel ? `-${slugify(activeLensLabel)}` : ''
      downloadBlob(blob, `essayage-${slugify(geometry.shapeLabel)}-${slugify(geometry.color.label)}${lensSuffix}.png`)
      setNotice({ type: 'ok', text: 'Image de l’essai exportée.' })
    } catch (e) {
      setNotice({ type: 'err', text: e?.message || "Export impossible." })
    } finally {
      setBusy(null)
    }
  }

  const handleChoose = (id) => {
    setSaved(setChosenTryOn(id))
  }

  const handleRemove = (id) => {
    setSaved(removeTryOn(id))
  }

  const handleExportSaved = (item) => {
    if (!item?.image) return
    downloadDataUrl(item.image, `essayage-${slugify(item.frameLabel)}-${slugify(item.colorLabel)}.jpg`)
    setNotice({ type: 'ok', text: 'Essai exporté.' })
  }

  const handleClear = () => {
    clearTryOns()
    setSaved([])
    setNotice({ type: 'ok', text: 'Mes essayages vidés.' })
  }

  const btnBase = 'flex items-center justify-center gap-1.5 rounded-full font-medium text-sm transition-opacity hover:opacity-90 disabled:opacity-50'

  // Panneau « Verres » : sélecteur partagé + accès à la démonstration dédiée.
  const lensPanel = (
    <div id="lens-section" data-lens-panel="1" className="rounded-2xl p-3 space-y-3"
      style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)' }}>
      <LensControls
        tintId={lensTintId} coatingId={lensCoatingId} uvLevel={lensUvLevel}
        onTintChange={setLensTintId} onCoatingChange={setLensCoatingId} onUvChange={setLensUvLevel}
      />
      {lensHasEffect && (
        <div className="space-y-1">
          <button type="button" onClick={() => setCompareLenses((v) => !v)}
            aria-pressed={compareLenses}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-medium transition-opacity hover:opacity-80"
            style={compareLenses
              ? { background: 'rgba(124,58,237,0.12)', color: '#7c3aed', border: '1px solid #c4b5fd' }
              : { background: 'var(--color-bg)', color: 'var(--color-text-muted)', border: '1px solid var(--color-border)' }}>
            ⇄ {compareLenses ? 'Comparaison avant / après sur le visage' : 'Afficher la comparaison avant / après'}
          </button>
          {compareLenses && (
            <p className="text-[9px] leading-snug text-center" style={{ color: 'var(--color-text-dim)' }}>
              Glisse la poignée ⇄ sur l’aperçu : à gauche sans filtre, à droite avec filtre.
            </p>
          )}
        </div>
      )}
      {onOpenLensDemo && (
        <button type="button" onClick={onOpenLensDemo}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-medium transition-opacity hover:opacity-80"
          style={{ background: 'rgba(124,58,237,0.12)', color: '#7c3aed', border: '1px solid #c4b5fd' }}>
          <Glasses size={12} /> Voir la démonstration dédiée (avant / après)
        </button>
      )}
    </div>
  )

  return (
    <div className="space-y-4 animate-fade-in">
      <button onClick={onBack} className="flex items-center gap-1.5 text-xs font-medium transition-opacity hover:opacity-70"
        style={{ color: 'var(--color-text-muted)' }}>
        <ArrowLeft size={15} /> Retour à l'accueil
      </button>

      <div className="text-center">
        <h2 className="text-lg font-semibold" style={{ color: 'var(--color-text)', fontFamily: "'Playfair Display', Georgia, serif" }}>
          Essayage virtuel
        </h2>
        <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
          Essaie des montures sur une photo de face
        </p>
      </div>

      {!imageUrl && (
        <>
          <div className="rounded-2xl px-4 py-3 text-xs flex items-start gap-2"
            style={{ background: 'rgba(124,58,237,0.08)', color: '#6b7280', border: '1px solid #e9d5ff' }}>
            <Glasses size={16} className="shrink-0 mt-0.5" style={{ color: '#7c3aed' }} />
            <span>
              Prends ou importe une photo de face, tête droite, sans masque ni lunettes.
              L'essayage est indicatif et reste sur cet appareil.
            </span>
          </div>
          <PhotoPicker
            onCapture={handleCapture}
            onCancel={onBack}
            kind="face"
            minLongSide={640}
            hint="Photo de face, tête droite, sans lunettes"
          />
        </>
      )}

      {imageUrl && (
        <>
          {loading && (
            <div className="flex items-center justify-center gap-2 py-8 text-xs"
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

          {!loading && anchors && geometry && (
            <>
              <TryOnOverlay
                imageUrl={imageUrl}
                anchors={anchors}
                geometry={geometry}
                outline={outline}
                userScale={userScale}
                offset={offset}
                onOffsetChange={setOffset}
                lens={lens}
                compare={compareLenses}
              />
              <div className="text-[10px] text-center leading-relaxed" style={{ color: 'var(--color-text-dim)' }}>
                Glisse la monture pour la repositionner · Essayage indicatif, ne remplace pas l'essayage réel
              </div>

              {/* Sections : Femme / Homme / Enfant */}
              <div className="grid grid-cols-3 gap-1.5 rounded-full p-1"
                style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)' }}>
                {SECTIONS.map((s) => (
                  <button key={s.id} onClick={() => selectSection(s.id)}
                    className="py-2 rounded-full text-xs font-medium transition-colors"
                    style={s.id === sectionId
                      ? { background: '#7c3aed', color: '#fff' }
                      : { color: 'var(--color-text-muted)' }}>
                    {s.label}
                  </button>
                ))}
              </div>

              {/* Formes de montures */}
              <div className="flex gap-2 overflow-x-auto pb-1">
                {sectionFrames.map((frame) => {
                  const active = frame.id === shapeId
                  return (
                    <button key={frame.id} onClick={() => setShapeId(frame.id)}
                      className="shrink-0 flex flex-col items-center gap-1 rounded-xl px-3 py-2 transition-all"
                      style={{
                        border: active ? '2px solid #7c3aed' : '1px solid var(--color-border)',
                        background: active ? 'rgba(124,58,237,0.08)' : 'var(--color-card)',
                      }}>
                      <FrameThumb shapeId={frame.id} sectionId={sectionId} colorId={colorId} />
                      <span className="text-[10px] font-medium"
                        style={{ color: active ? '#7c3aed' : 'var(--color-text-muted)' }}>
                        {frame.label}
                      </span>
                    </button>
                  )
                })}
              </div>

              {/* Coloris */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--color-text-dim)' }}>
                  Coloris
                </span>
                {FRAME_COLORS.map((c) => (
                  <button key={c.id} onClick={() => setColorId(c.id)}
                    aria-label={c.label} title={c.label}
                    className="w-7 h-7 rounded-full transition-transform hover:scale-110"
                    style={{
                      background: c.rim,
                      boxShadow: c.id === colorId ? '0 0 0 2px var(--color-bg), 0 0 0 4px #7c3aed' : 'inset 0 0 0 1px rgba(0,0,0,0.15)',
                    }} />
                ))}
              </div>

              {lensPanel}

              {/* Taille + recentrage */}
              <div className="flex items-center gap-3">
                <span className="text-[10px] uppercase tracking-wide shrink-0" style={{ color: 'var(--color-text-dim)' }}>
                  Taille
                </span>
                <input type="range" min={MIN_SCALE} max={MAX_SCALE} step={0.01}
                  value={userScale} onChange={(e) => setUserScale(Number(e.target.value))}
                  className="flex-1" aria-label="Taille de la monture" />
                <button onClick={recenter}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-medium"
                  style={{ border: '1px solid var(--color-border)', color: 'var(--color-text-muted)' }}>
                  <RotateCcw size={12} /> Recentrer
                </button>
              </div>

              {notice && (
                <div className="rounded-xl px-3 py-2 text-xs"
                  style={notice.type === 'ok'
                    ? { background: 'rgba(34,197,94,0.1)', color: '#15803d', border: '1px solid rgba(34,197,94,0.3)' }
                    : { background: 'var(--color-red-bg)', color: 'var(--color-red)', border: '1px solid rgba(255,107,107,0.25)' }}>
                  {notice.text}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <button onClick={handleSave} disabled={busy !== null}
                  className={`${btnBase} py-3`}
                  style={{ background: 'var(--color-gold)', color: 'var(--color-bg)' }}>
                  {busy === 'save' ? <Loader2 size={15} className="animate-spin" /> : <Bookmark size={15} />}
                  Enregistrer
                </button>
                <button onClick={handleExportCurrent} disabled={busy !== null}
                  className={`${btnBase} py-3`}
                  style={{ background: 'var(--color-border)', color: 'var(--color-text)' }}>
                  {busy === 'export' ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
                  Exporter
                </button>
              </div>

              <button onClick={() => setTrayOpen((v) => !v)}
                className={`${btnBase} w-full py-3`}
                style={{ background: 'rgba(124,58,237,0.1)', color: '#7c3aed', border: '1px solid #e9d5ff' }}>
                {trayOpen ? <BookmarkCheck size={15} /> : <Images size={15} />}
                Mes essayages ({saved.length})
              </button>

              {trayOpen && (
                <div className="rounded-2xl p-3 space-y-3"
                  style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)' }}>
                  {saved.length === 0 ? (
                    <div className="text-xs text-center py-4" style={{ color: 'var(--color-text-muted)' }}>
                      Aucun essayage enregistré. Essaie une monture puis appuie sur « Enregistrer ».
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--color-text-dim)' }}>
                          {chosen
                            ? `Choix : ${chosen.frameLabel} · ${chosen.colorLabel}${itemLensLabel(chosen) ? ` · ${itemLensLabel(chosen)}` : ''}`
                            : 'Choisis ta monture préférée'}
                        </span>
                        <button onClick={handleClear}
                          className="flex items-center gap-1 text-[10px] font-medium"
                          style={{ color: 'var(--color-text-muted)' }}>
                          <Trash2 size={11} /> Vider
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {saved.map((item) => {
                          const isChosen = item.chosen
                          return (
                            <div key={item.id} className="rounded-xl overflow-hidden"
                              style={{
                                border: isChosen ? '2px solid #7c3aed' : '1px solid var(--color-border)',
                                background: 'var(--color-bg)',
                              }}>
                              {item.image && (
                                <img src={item.image} alt={`${item.frameLabel} ${item.colorLabel}`}
                                  style={{ display: 'block', width: '100%', height: 'auto' }} />
                              )}
                              <div className="p-2 space-y-1.5">
                                <div className="text-[11px] font-semibold truncate" style={{ color: 'var(--color-text)' }}>
                                  {item.frameLabel} · {item.colorLabel}
                                </div>
                                <div className="text-[9px]" style={{ color: 'var(--color-text-dim)' }}>
                                  {item.sectionLabel}
                                </div>
                                {itemLensLabel(item) && (
                                  <div className="text-[9px] truncate" style={{ color: '#7c3aed' }}>
                                    {itemLensLabel(item)}
                                  </div>
                                )}
                                <div className="flex gap-1.5">
                                  <button onClick={() => handleChoose(item.id)}
                                    className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-[10px] font-medium"
                                    style={isChosen
                                      ? { background: '#7c3aed', color: '#fff' }
                                      : { background: 'var(--color-border)', color: 'var(--color-text)' }}>
                                    <Check size={11} /> {isChosen ? 'Choisi' : 'Choisir'}
                                  </button>
                                  <button onClick={() => handleExportSaved(item)}
                                    aria-label="Exporter cet essai" title="Exporter"
                                    className="px-2 py-1.5 rounded-lg"
                                    style={{ background: 'var(--color-border)', color: 'var(--color-text)' }}>
                                    <Download size={11} />
                                  </button>
                                  <button onClick={() => handleRemove(item.id)}
                                    aria-label="Supprimer cet essai" title="Supprimer"
                                    className="px-2 py-1.5 rounded-lg"
                                    style={{ background: 'var(--color-red-bg)', color: 'var(--color-red)' }}>
                                    <Trash2 size={11} />
                                  </button>
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>

                      {chosen && (
                        <button onClick={() => handleExportSaved(chosen)}
                          className={`${btnBase} w-full py-3`}
                          style={{ background: '#7c3aed', color: '#fff' }}>
                          <Download size={15} /> Exporter mon choix
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}

              <div className="flex gap-3">
                <button onClick={resetPhoto}
                  className={`${btnBase} flex-1 py-3`}
                  style={{ background: 'var(--color-border)', color: 'var(--color-text)' }}>
                  <Camera size={15} /> Autre photo
                </button>
                <button onClick={onBack}
                  className={`${btnBase} flex-1 py-3`}
                  style={{ background: 'var(--color-border)', color: 'var(--color-text)' }}>
                  <Home size={15} /> Accueil
                </button>
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}
