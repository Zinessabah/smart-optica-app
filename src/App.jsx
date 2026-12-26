import { useState, useCallback, useEffect, useMemo } from 'react'
import { Ruler, Camera, Upload, History, ArrowLeft, ScanFace, Glasses, ChevronRight } from 'lucide-react'
import PhotoPicker from './PhotoPicker'
import ProfileMeasure from './ProfileMeasure'
import CalibrationOverlay from './CalibrationOverlay'
import PupilMarker from './PupilMarker'
import ResultCard from './ResultCard'
import RealityAugmentedPage from './pages/RealityAugmentedPage'
import VirtualTryOnPage from './pages/VirtualTryOnPage'
import LensDemoPage from './pages/LensDemoPage'
import { analyzeImage, checkHealth } from './services/api'
import AuthScreen from './components/AuthScreen'
import HistoryPage from './pages/HistoryPage'
import { getToken, fetchMe, clearSession } from './services/auth'
import { restoreSession, isStepResumable, SESSION_KEY } from './core/sessionPersistence'
import { loadSessionState, saveSessionState, clearSessionState } from './core/sessionStore'
import { readCaptureIds, loadCapturePair } from './core/captureBridge'
import { isNativeApp, requestNativePhotos } from './core/nativeBridge'
import { isIOSDevice } from './core/cameraCapture'

// ── Écran d'accueil simplifié ──
function HomeScreen({ onStart, onHistory, onRealityAugmented, onVirtualTryOn, onLensSimulation }) {
  /**
   * Bouton « Prendre 2 photos ».
   *
   * Deux chemins, et un seul est emprunte :
   *
   *  1. dans l'APPLICATION ANDROID, on demande l'appareil photo NATIF (jauges a bulle, deux genres
   *     de capture, envoi vers le serveur). La camera du navigateur ne s'ouvrirait meme pas ici :
   *     `getUserMedia` exige HTTPS, et le service est en HTTP.
   *  2. dans un NAVIGATEUR, le pont est absent, `requestNativePhotos()` rend `false`, et on suit
   *     exactement le chemin d'avant.
   *
   * L'ordre compte : on demande le natif EN PREMIER, et on ne bascule sur le navigateur que s'il
   * n'a pas repondu. Un pont present mais en echec rend `false`, donc l'utilisateur n'est jamais
   * laisse devant un bouton sans effet.
   */
  const handleTakeTwoPhotos = useCallback(() => {
    if (requestNativePhotos()) return
    onStart('camera')
  }, [onStart])

  const card = "w-full flex items-center gap-3.5 rounded-2xl border text-left cursor-pointer transition-all duration-200 hover:-translate-y-px active:scale-[0.99]"
  const cardStyle = { background: 'var(--color-card)', borderColor: 'var(--color-border)' }
  const chevron = <ChevronRight size={18} className="shrink-0" style={{ color: 'var(--color-text-dim)' }} />
  const groupLabel = "flex items-center gap-2.5 text-[10px] font-bold uppercase tracking-[0.14em] mb-2.5 mx-0.5"

  return (
    <div className="max-w-lg mx-auto animate-fade-in">
      <div className="text-center space-y-1 mb-6">
        <h1 className="text-2xl font-bold" style={{ color: 'var(--color-text)', fontFamily: "'Playfair Display', Georgia, serif" }}>
          Smart Optica
        </h1>
        <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
          Centrage digital de précision
        </p>
      </div>

      {/* ── Centrage : parcours principal ── */}
      <section className="mb-5">
        <h2 className={groupLabel} style={{ color: 'var(--color-text-dim)' }}>
          Centrage
          <span className="flex-1 h-px" style={{ background: 'var(--color-border)' }} />
        </h2>

        <button onClick={handleTakeTwoPhotos} className={`${card} px-4 py-[18px]`}
          style={{ background: 'linear-gradient(135deg, rgba(201,160,90,0.16), var(--color-card) 60%)', borderColor: 'rgba(201,160,90,0.45)' }}>
          <div className="w-[50px] h-[50px] rounded-xl flex items-center justify-center shrink-0"
            style={{ background: 'var(--color-gold)' }}>
            <Camera size={24} style={{ color: 'var(--color-bg)' }} />
          </div>
          <div className="flex-1 min-w-0">
            <span className="block text-base font-medium" style={{ color: 'var(--color-text)' }}>Prendre 2 photos</span>
            <span className="block text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
              {isNativeApp()
                ? 'Face + Profil, caméra à niveaux'
                : isIOSDevice()
                  ? "Face + Profil, appareil photo de l'iPad"
                  : "Face + Profil avec l'appareil"}
            </span>
          </div>
          {chevron}
        </button>

        <button onClick={() => onStart('upload')} className={`${card} px-4 py-3 mt-2.5`} style={cardStyle}>
          <div className="w-[38px] h-[38px] rounded-xl flex items-center justify-center shrink-0"
            style={{ background: 'var(--color-gold-bg)' }}>
            <Upload size={18} style={{ color: 'var(--color-gold)' }} />
          </div>
          <div className="flex-1 min-w-0">
            <span className="block text-[15px] font-medium" style={{ color: 'var(--color-text)' }}>Télécharger 2 photos</span>
            <span className="block text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>Face + Profil depuis la galerie</span>
          </div>
          {chevron}
        </button>
      </section>

      {/* ── Réalité augmentée : deux outils côte à côte ── */}
      <section className="mb-5">
        <h2 className={groupLabel} style={{ color: 'var(--color-text-dim)' }}>
          Réalité augmentée
          <span className="flex-1 h-px" style={{ background: 'var(--color-border)' }} />
        </h2>

        <div className="grid grid-cols-2 gap-2.5">
          <button onClick={onRealityAugmented} className={`${card} flex-col items-start gap-2.5 p-3.5 min-h-[128px]`} style={cardStyle}>
            <div className="w-[38px] h-[38px] rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'rgba(124,58,237,0.14)' }}>
              <ScanFace size={19} style={{ color: '#a78bfa' }} />
            </div>
            <div className="min-w-0">
              <span className="block text-sm font-medium" style={{ color: 'var(--color-text)' }}>Morphologie du visage</span>
              <span className="block text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--color-text-muted)' }}>
                Forme & montures conseillées
              </span>
            </div>
          </button>

          <button onClick={onVirtualTryOn} className={`${card} flex-col items-start gap-2.5 p-3.5 min-h-[128px]`} style={cardStyle}>
            <div className="w-[38px] h-[38px] rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'rgba(124,58,237,0.14)' }}>
              <Glasses size={19} style={{ color: '#a78bfa' }} />
            </div>
            <div className="min-w-0">
              <span className="block text-sm font-medium" style={{ color: 'var(--color-text)' }}>Essayage virtuel</span>
              <span className="block text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--color-text-muted)' }}>
                Essaie des montures sur photo
              </span>
            </div>
          </button>
        </div>

        <button onClick={onLensSimulation} className={`${card} px-4 py-3 mt-2.5`} style={cardStyle}>
          <div className="w-[38px] h-[38px] rounded-xl flex items-center justify-center shrink-0"
            style={{ background: 'rgba(124,58,237,0.14)' }}>
            <Glasses size={18} style={{ color: '#a78bfa' }} />
          </div>
          <div className="flex-1 min-w-0">
            <span className="block text-[15px] font-medium" style={{ color: 'var(--color-text)' }}>Verres & traitements</span>
            <span className="block text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
              Avant / après : teintes et traitements sur la monture
            </span>
          </div>
          {chevron}
        </button>
      </section>

      {/* ── Suivi ── */}
      <section>
        <h2 className={groupLabel} style={{ color: 'var(--color-text-dim)' }}>
          Suivi
          <span className="flex-1 h-px" style={{ background: 'var(--color-border)' }} />
        </h2>

        <button onClick={onHistory} className={`${card} px-4 py-3`} style={cardStyle}>
          <div className="w-[38px] h-[38px] rounded-xl flex items-center justify-center shrink-0"
            style={{ background: 'var(--color-gold-bg)' }}>
            <History size={18} style={{ color: 'var(--color-gold)' }} />
          </div>
          <div className="flex-1 min-w-0">
            <span className="block text-[15px] font-medium" style={{ color: 'var(--color-text)' }}>Historique des mesures</span>
            <span className="block text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>Voir les centrages enregistrés</span>
          </div>
          {chevron}
        </button>
      </section>
    </div>
  )
}

export default function App() {
  // ── Restauration de session (une seule fois, en amont des useState) ──
  // Évite le flash d'écran et l'écrasement d'une session en cours.
  const restored = useMemo(() => {
    if (typeof window === 'undefined' || !window.localStorage) return null
    try {
      const saved = restoreSession(window.localStorage.getItem(SESSION_KEY))
      if (saved && isStepResumable(saved.step, saved)) return saved
    } catch {
      /* session illisible → on repart de zéro */
    }
    return null
  }, [])

  const [step, setStep] = useState(restored?.step || 'home')
  const [photoSource, setPhotoSource] = useState(restored?.photoSource || null) // 'camera' | 'upload'
  const [measurements, setMeasurements] = useState(restored?.measurements || null)
  const [imageData, setImageData] = useState(restored?.imageData || null)
  const [profileImageUrl, setProfileImageUrl] = useState(restored?.profileImageUrl || null)
  const [calibration, setCalibration] = useState(restored?.calibration || null)
  const [faceData, setFaceData] = useState(restored?.faceData || null)
  const [serverConnected, setServerConnected] = useState(false)
  const [authState, setAuthState] = useState('checking') // 'checking' | 'anon' | 'auth'
  const [view, setView] = useState('home') // 'home' | 'history'
  // La session complète (photos comprises) vit dans IndexedDB ; la lecture est
  // asynchrone. Tant qu'elle n'a pas eu lieu, on n'écrit rien (sinon l'état
  // initial écraserait la session sauvegardée) et on n'affiche pas l'accueil.
  const [sessionReady, setSessionReady] = useState(false)

  useEffect(() => {
    let alive = true
    loadSessionState()
      .then((saved) => {
        if (!alive) return
        if (saved && isStepResumable(saved.step, saved)) {
          setStep(saved.step)
          setPhotoSource(saved.photoSource || null)
          setMeasurements(saved.measurements || null)
          setImageData(saved.imageData || null)
          setProfileImageUrl(saved.profileImageUrl || null)
          setCalibration(saved.calibration || null)
          setFaceData(saved.faceData || null)
        }
        setSessionReady(true)
      })
      .catch(() => { if (alive) setSessionReady(true) })
    return () => { alive = false }
  }, [])

  // ── Sauvegarde continue de la session (IndexedDB, repli localStorage) ──
  useEffect(() => {
    if (!sessionReady) return
    // On ne persiste que les étapes actives ; on ne sauvegarde pas le state d'auth.
    saveSessionState({
      step, photoSource, imageData, profileImageUrl,
      calibration, measurements, faceData,
    }).catch(() => { /* stockage indisponible : le parcours continue */ })
  }, [sessionReady, step, photoSource, imageData, profileImageUrl, calibration, measurements, faceData])

  // Vérification de session au démarrage
  useEffect(() => {
    const checkAuth = async () => {
      if (!getToken()) { setAuthState('anon'); return }
      const user = await fetchMe()
      setAuthState(user ? 'auth' : 'anon')
    }
    checkAuth()
  }, [])

  useEffect(() => {
    const check = async () => setServerConnected(await checkHealth())
    check()
    const interval = setInterval(check, 15000)
    return () => clearInterval(interval)
  }, [])

  /**
   * Captures venues de l'application Android.
   *
   * L'application ouvre cette interface avec les deux photos qu'elle vient de prendre
   * (`?face=…&profile=…`). On les charge AVANT tout affichage, puis on saute directement à la
   * calibration : l'opticien a déjà fait les photos, lui montrer l'écran d'accueil — qui propose
   * de les prendre — serait lui demander deux fois le même geste.
   *
   * C'est aussi ce qui rend inutile la caméra du navigateur, et donc son échec : sur un service
   * en HTTP, `navigator.mediaDevices` n'existe pas (contexte non sécurisé), et l'interface
   * annonçait à tort un problème de permissions.
   */
  const [bridge, setBridge] = useState(null) // null | 'loading' | 'failed'

  useEffect(() => {
    const ids = readCaptureIds()
    if (!ids) return
    let abandonne = false
    setBridge('loading')

    loadCapturePair(ids)
      .then(async ({ faceUrl, profileUrl }) => {
        if (abandonne) return
        setImageData(faceUrl)
        setProfileImageUrl(profileUrl)
        // 'native' : ni la caméra du navigateur, ni un fichier choisi à la main.
        setPhotoSource('native')
        setStep('calibrate')
        setBridge(null)
        // Détection du visage, comme pour une photo prise dans l'interface. Facultative : si elle
        // échoue, le pointage manuel reste disponible et la mesure reste possible.
        try {
          const blob = await (await fetch(faceUrl)).blob()
          const result = await analyzeImage(blob)
          if (result?.face_detected && !abandonne) setFaceData(result)
        } catch { /* détection facultative */ }
      })
      .catch(() => { if (!abandonne) setBridge('failed') })

    return () => { abandonne = true }
  }, [])

  const handleStart = useCallback((source) => {
    setPhotoSource(source)
    setStep('photo')
  }, [])

  // Photo face → photo latérale (les 2 photos d'abord)
  const handleCapture = useCallback(async (imageUrl) => {
    setImageData(imageUrl)
    setStep('photo-lateral')
    try {
      const blob = await (await fetch(imageUrl)).blob()
      const result = await analyzeImage(blob)
      if (result?.face_detected) setFaceData(result)
    } catch { /* API hors-ligne toléré */ }
  }, [])

  // Photo latérale → calibration
  const handleProfileCapture = useCallback((imageUrl) => {
    setProfileImageUrl(imageUrl)
    setStep('calibrate')
  }, [])

  // Calibration → mesures faciales
  const handleCalibrated = useCallback((scale) => { setCalibration(scale); setStep('pupils') }, [])
  const handleSkipCalibration = useCallback(() => { setCalibration(null); setStep('pupils') }, [])

  // Mesures faciales → mesures latérales
  const handlePupilsConfirmed = useCallback((data) => {
    setMeasurements(data)
    setStep(profileImageUrl ? 'profile-measure' : 'result')
  }, [profileImageUrl])

  // Mesures latérales → résultat
  const handleProfileMeasured = useCallback((profileData) => {
    setMeasurements(prev => prev ? { ...prev, pantoscopicAngle: profileData.pantoscopic_angle, vertexDistance: profileData.vertex_distance } : prev)
    setStep('result')
  }, [])
  const handleProfileSkip = useCallback(() => { setStep('result') }, [])

  // Reset complet (annule aussi la session persistée)
  const handleReset = useCallback(() => {
    setStep('home'); setMeasurements(null); setImageData(null)
    setProfileImageUrl(null); setCalibration(null)
    setFaceData(null); setPhotoSource(null)
    clearSessionState().catch(() => { /* ignore */ })
  }, [])

  // Garde d'authentification (après tous les hooks)
  if (authState === 'checking' || !sessionReady) {
    return (
      <div className="min-h-screen flex items-center justify-center"
        style={{ background: 'var(--color-bg)' }}>
        <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Chargement…</span>
      </div>
    )
  }
  if (authState === 'anon') {
    return <AuthScreen onAuthenticated={() => setAuthState('auth')} />
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--color-bg)' }}>

      {/* Chargement des photos venues de l'application. Un voile, et non une carte : pendant ce
          temps rien d'autre n'est utilisable, et laisser l'ecran actif ferait croire a un blocage. */}
      {bridge && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6"
          style={{ background: 'rgba(0,0,0,0.82)' }}>
          <div className="w-full max-w-sm rounded-2xl border p-6 text-center"
            style={{ background: 'var(--color-card)', borderColor: 'var(--color-border)' }}>
            {bridge === 'loading' ? (
              <>
                <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2"
                  style={{ borderColor: 'var(--color-border)', borderTopColor: 'var(--color-gold)' }} />
                <p className="text-sm" style={{ color: 'var(--color-text)' }}>
                  Chargement des photos prises avec l'appareil…
                </p>
                <p className="mt-2 text-xs" style={{ color: 'var(--color-text-muted)' }}>
                  L'envoi depuis le téléphone peut demander quelques secondes.
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-medium" style={{ color: 'var(--color-text)' }}>
                  Photos indisponibles
                </p>
                <p className="mt-2 text-xs" style={{ color: 'var(--color-text-muted)' }}>
                  Les deux photos n'ont pas pu être chargées. Vérifiez dans l'application que
                  l'envoi est bien terminé, puis rouvrez le centrage.
                </p>
                <button onClick={() => setBridge(null)}
                  className="mt-4 rounded-lg px-4 py-2 text-sm transition-opacity hover:opacity-70"
                  style={{ border: '1px solid var(--color-border)', color: 'var(--color-text)' }}>
                  Fermer
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <header className="sticky top-0 z-30 px-4 py-2.5 flex items-center justify-between"
        style={{ background: 'var(--color-bg)', borderBottom: '1px solid var(--color-border)' }}>
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-md flex items-center justify-center" style={{ background: 'var(--color-gold)' }}>
            <Ruler size={13} style={{ color: 'var(--color-bg)' }} />
          </div>
          <span className="text-[11px] font-bold tracking-wider uppercase" style={{ color: 'var(--color-text)' }}>
            Smart Optica
          </span>
        </div>
        <div className="flex items-center gap-3">
          {step !== 'home' && (
            <span className="flex items-center gap-1 text-[9px] font-mono"
              style={{ color: serverConnected ? 'var(--color-green)' : 'var(--color-red)' }}>
              <span className="inline-block w-1.5 h-1.5 rounded-full"
                style={{ background: serverConnected ? 'var(--color-green)' : 'var(--color-red)' }} />
              {serverConnected ? 'API' : 'HS'}
            </span>
          )}
          <button onClick={() => { clearSession(); setAuthState('anon') }}
            className="text-[10px] px-2 py-1 rounded-md transition-opacity hover:opacity-70"
            style={{ border: '1px solid var(--color-border)', color: 'var(--color-text-muted)' }}>
            Déconnexion
          </button>
        </div>
      </header>

      <main className="flex-1 w-full px-4 py-4 animate-fade-in max-w-2xl mx-auto">
        {view === 'history' && <HistoryPage onBackToHome={() => setView('home')} />}

        {step === 'home' && view !== 'history' && (
          <HomeScreen
            onStart={handleStart}
            onHistory={() => setView('history')}
            onRealityAugmented={() => setStep('ar')}
            onVirtualTryOn={() => setStep('tryon')}
            onLensSimulation={() => setStep('lenslab')}
          />
        )}

        {step === 'ar' && <RealityAugmentedPage onBack={() => setStep('home')} />}

        {step === 'tryon' && (
          <VirtualTryOnPage onBack={() => setStep('home')} onOpenLensDemo={() => setStep('lenslab')} />
        )}

        {step === 'lenslab' && (
          <LensDemoPage onBack={() => setStep('home')} onTryOnPhoto={() => setStep('tryon')} />
        )}

        {step === 'photo' && (
          <div className="space-y-4">
            <button onClick={handleReset} className="flex items-center gap-1.5 text-xs font-medium transition-opacity hover:opacity-70"
              style={{ color: 'var(--color-text-muted)' }}>
              <ArrowLeft size={15} /> Retour à l'accueil
            </button>
            <div className="text-center">
              <h2 className="text-lg font-semibold" style={{ color: 'var(--color-text)', fontFamily: "'Playfair Display', Georgia, serif'" }}>
                Photo de FACE
              </h2>
              <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                Patient avec le clip de calibration
              </p>
            </div>
            <PhotoPicker onCapture={handleCapture} onCancel={handleReset} initialMode={photoSource} kind="face" />
          </div>
        )}

        {step === 'photo-lateral' && (
          <div className="space-y-4">
            <button onClick={() => setStep('photo')} className="flex items-center gap-1.5 text-xs font-medium transition-opacity hover:opacity-70"
              style={{ color: 'var(--color-text-muted)' }}>
              <ArrowLeft size={15} /> Retour à la photo de face
            </button>
            <div className="text-center">
              <h2 className="text-lg font-semibold" style={{ color: 'var(--color-text)', fontFamily: "'Playfair Display', Georgia, serif'" }}>
                Photo de PROFIL (côté DROIT)
              </h2>
              <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                Patient de profil — angle pantoscopique & vertex
              </p>
            </div>
            <PhotoPicker onCapture={handleProfileCapture} onCancel={() => setStep('photo')} initialMode={photoSource === 'camera' ? 'camera' : 'upload'} kind="profile" />
          </div>
        )}

        {step === 'calibrate' && imageData && (
          <CalibrationOverlay
            imageUrl={imageData}
            onCalibrated={handleCalibrated}
            onSkip={handleSkipCalibration}
            onRetake={handleReset}
            initialPoints={faceData?.calibration}
          />
        )}

        {step === 'pupils' && imageData && (
          <PupilMarker
            imageUrl={imageData}
            calibration={calibration}
            onConfirm={handlePupilsConfirmed}
            onBack={() => setStep('calibrate')}
            onRetake={handleReset}
            initialLeftEye={faceData?.left_eye}
            initialRightEye={faceData?.right_eye}
            initialBridge={faceData?.nose}
            eyeOpenness={faceData?.eye_openness}
          />
        )}

        {step === 'profile-measure' && profileImageUrl && (
          <ProfileMeasure
            imageUrl={profileImageUrl}
            onCapture={handleProfileMeasured}
            onSkip={handleProfileSkip}
            onBack={() => setStep('pupils')}
          />
        )}

        {step === 'result' && measurements && (
          <ResultCard
            measurements={measurements}
            imageUrl={imageData}
            profileImageUrl={profileImageUrl}
            faceMorphology={faceData?.face_shape || null}
            onRetake={handleReset}
          />
        )}
      </main>
    </div>
  )
}
