import { useState, useEffect, useRef, useCallback } from 'react'
import { supabase, getEvents, checkInGuest } from '../lib/supabase.js'
import { useToast } from './Toast.jsx'

// Load jsQR as fallback
let jsQRLoaded = false
function loadJsQR() {
  return new Promise(resolve => {
    if (window.jsQR) { resolve(window.jsQR); return }
    if (jsQRLoaded) { const t = setInterval(() => { if (window.jsQR) { clearInterval(t); resolve(window.jsQR) } }, 50); return }
    jsQRLoaded = true
    const s = document.createElement('script')
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jsqr/1.4.0/jsQR.min.js'
    s.onload = () => resolve(window.jsQR)
    s.onerror = () => resolve(null)
    document.head.appendChild(s)
  })
}

export default function Scanner({ event }) {
  const [events, setEvents]       = useState([])
  const [selEvent, setSelEvent]   = useState(event || null)
  const [camState, setCamState]   = useState('idle') // idle | starting | active | error
  const [camError, setCamError]   = useState('')
  const [result, setResult]       = useState(null)
  const [manualInput, setManual]  = useState('')
  const [cameras, setCameras]     = useState([])
  const [camIdx, setCamIdx]       = useState(0)
  const [useBarcode, setUseBarcode] = useState(false)
  const toast = useToast()

  const videoRef  = useRef()
  const canvasRef = useRef()
  const streamRef = useRef(null)
  const rafRef    = useRef(null)
  const scanLock  = useRef(false)

  // Load events if no event prop
  useEffect(() => {
    if (!event) {
      getEvents().then(setEvents).catch(() => {})
    }
    // Detect BarcodeDetector support
    if ('BarcodeDetector' in window) {
      setUseBarcode(true)
    }
  }, [event])

  const processToken = useCallback(async (raw) => {
    if (scanLock.current) return
    if (!selEvent) { toast('Sélectionne un événement d\'abord', 'err'); return }

    scanLock.current = true
    let token = raw.trim()

    // Extract token from full URL
    try {
      const url = new URL(token)
      const parts = url.pathname.split('/')
      token = parts[parts.length - 1]
    } catch {}

    try {
      const { status, guest } = await checkInGuest(token)
      setResult({ status, guest, token })
      if (status === 'valid')   toast(`✅ ${guest.name} — Accès autorisé`, 'ok', 4000)
      if (status === 'already') toast(`⚠️ ${guest.name} — Déjà scanné`, 'info', 4000)
      if (status === 'invalid') toast('❌ Billet invalide ou inconnu', 'err', 4000)
    } catch (e) {
      toast('Erreur réseau : ' + e.message, 'err')
    }

    setTimeout(() => { scanLock.current = false }, 3000)
  }, [selEvent, toast])

  // ── Stop camera ──────────────────────────────────────────────────────────────
  const stopCamera = useCallback(() => {
    cancelAnimationFrame(rafRef.current)
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop())
      streamRef.current = null
    }
    if (videoRef.current) videoRef.current.srcObject = null
    setCamState('idle')
  }, [])

  // ── Start camera ─────────────────────────────────────────────────────────────
  const startCamera = useCallback(async (idx = 0) => {
    setCamState('starting')
    setCamError('')
    setResult(null)
    scanLock.current = false

    try {
      // Get camera list
      const devices = await navigator.mediaDevices.enumerateDevices()
      const vids = devices.filter(d => d.kind === 'videoinput')
      setCameras(vids)

      // Prefer back camera
      const constraints = {
        video: vids[idx]?.deviceId
          ? { deviceId: { exact: vids[idx].deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
      }

      if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop())
      const stream = await navigator.mediaDevices.getUserMedia(constraints)
      streamRef.current = stream

      const video = videoRef.current
      video.srcObject = stream
      video.setAttribute('playsinline', '')
      video.setAttribute('muted', '')
      await new Promise(res => { video.onloadedmetadata = res })
      await video.play()
      setCamState('active')

      // ── Scan method: BarcodeDetector (native, fastest) ──────────────────────
      if ('BarcodeDetector' in window) {
        const bd = new window.BarcodeDetector({ formats: ['qr_code'] })
        const tick = async () => {
          if (!streamRef.current) return
          try {
            const codes = await bd.detect(video)
            if (codes.length > 0) {
              stopCamera()
              processToken(codes[0].rawValue)
              return
            }
          } catch {}
          rafRef.current = requestAnimationFrame(tick)
        }
        rafRef.current = requestAnimationFrame(tick)

      // ── Fallback: jsQR ───────────────────────────────────────────────────────
      } else {
        await loadJsQR()
        const canvas = canvasRef.current
        const ctx = canvas.getContext('2d', { willReadFrequently: true })

        const tick = () => {
          if (!streamRef.current) return
          const v = videoRef.current
          if (v.readyState >= 2 && v.videoWidth > 0) {
            canvas.width  = v.videoWidth
            canvas.height = v.videoHeight
            ctx.drawImage(v, 0, 0)
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
            const code = window.jsQR?.(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })
            if (code?.data) {
              stopCamera()
              processToken(code.data)
              return
            }
          }
          rafRef.current = requestAnimationFrame(tick)
        }
        rafRef.current = requestAnimationFrame(tick)
      }

    } catch (err) {
      setCamState('error')
      if (err.name === 'NotAllowedError')
        setCamError('Accès caméra refusé. Autorise la caméra dans les paramètres du navigateur.')
      else if (err.name === 'NotFoundError')
        setCamError('Aucune caméra trouvée sur cet appareil.')
      else
        setCamError('Erreur caméra : ' + err.message)
    }
  }, [stopCamera, processToken])

  useEffect(() => () => stopCamera(), [stopCamera])

  const switchCam = () => {
    const next = (camIdx + 1) % cameras.length
    setCamIdx(next)
    startCamera(next)
  }

  const handleManual = () => {
    if (!manualInput.trim()) return
    processToken(manualInput)
    setManual('')
  }

  const resultConfig = {
    valid:   { icon: '✅', label: 'ACCÈS AUTORISÉ', color: '#4caf80' },
    already: { icon: '⚠️', label: 'DÉJÀ SCANNÉ',   color: '#e67e22' },
    invalid: { icon: '❌', label: 'BILLET INVALIDE', color: '#e05050' },
  }

  return (
    <div className="page">
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 11, letterSpacing: 3, textTransform: 'uppercase', color: 'var(--gold)', marginBottom: 4 }}>Check-in</div>
        <h2 className="serif" style={{ fontSize: 28 }}>Scanner</h2>
      </div>

      {/* Event selector */}
      {!event && (
        <div className="card" style={{ marginBottom: 20 }}>
          <label style={{ fontSize: 12, color: 'var(--muted)', display: 'block', marginBottom: 8 }}>ÉVÉNEMENT À SCANNER</label>
          <select className="input" value={selEvent?.id || ''} onChange={e => setSelEvent(events.find(x => x.id === e.target.value) || null)}>
            <option value="">— Sélectionne un événement —</option>
            {events.map(ev => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
          </select>
        </div>
      )}

      {selEvent && (
        <div style={{ fontSize: 13, color: 'var(--gold)', marginBottom: 16, padding: '8px 12px', background: 'var(--gold-dim)', borderRadius: 8, border: '1px solid var(--gold-border)' }}>
          🎪 {selEvent.name}
        </div>
      )}

      {/* Camera */}
      <div className="card" style={{ marginBottom: 16, padding: 0, overflow: 'hidden' }}>
        {camState === 'active' ? (
          <div className="camera-wrap">
            <video ref={videoRef} playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
            <canvas ref={canvasRef} style={{ display: 'none' }} />
            <div className="cam-overlay">
              <div className="cam-frame">
                <div className="cam-corner tl"/><div className="cam-corner tr"/>
                <div className="cam-corner bl"/><div className="cam-corner br"/>
                <div className="cam-line"/>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ padding: 24, textAlign: 'center' }}>
            <video ref={videoRef} playsInline muted style={{ display: 'none' }} />
            <canvas ref={canvasRef} style={{ display: 'none' }} />
            {camState === 'idle' && (
              <>
                <div style={{ fontSize: 48, marginBottom: 12 }}>📷</div>
                <p style={{ color: 'var(--muted)', fontSize: 14, marginBottom: 16 }}>Caméra prête à être activée</p>
              </>
            )}
            {camState === 'starting' && (
              <p style={{ color: 'var(--muted)', fontSize: 14, padding: '24px 0' }}>Démarrage caméra…</p>
            )}
            {camState === 'error' && (
              <p style={{ color: '#e05050', fontSize: 13, padding: '16px 0' }}>⚠ {camError}</p>
            )}
          </div>
        )}
      </div>

      {/* Camera controls */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
        {camState !== 'active'
          ? <button className="btn btn-gold" style={{ flex: 1 }} onClick={() => startCamera(camIdx)} disabled={camState === 'starting'}>
              📷 {camState === 'starting' ? 'Démarrage…' : 'Activer la caméra'}
            </button>
          : <button className="btn btn-ghost" style={{ flex: 1 }} onClick={stopCamera}>
              ⏹ Arrêter
            </button>
        }
        {camState === 'active' && cameras.length > 1 && (
          <button className="btn btn-ghost" onClick={switchCam}>🔄 Changer</button>
        )}
      </div>

      {/* Scan result */}
      {result && (
        <div className={`scan-result ${result.status}`} style={{ marginBottom: 20 }}>
          <div className="scan-icon">{resultConfig[result.status].icon}</div>
          {result.guest && <div className="scan-name">{result.guest.name}</div>}
          <div style={{ fontSize: 12, letterSpacing: 2, fontWeight: 700, color: resultConfig[result.status].color, marginBottom: 4 }}>
            {resultConfig[result.status].label}
          </div>
          {result.status === 'already' && result.guest?.checked_at && (
            <div className="scan-sub">Scanné à {new Date(result.guest.checked_at).toLocaleTimeString('fr-FR')}</div>
          )}
          <button className="btn btn-ghost btn-sm" style={{ marginTop: 12 }}
            onClick={() => { setResult(null); startCamera(camIdx) }}>
            Scanner le suivant
          </button>
        </div>
      )}

      {/* Manual fallback */}
      <div className="divider">ou saisie manuelle</div>
      <div style={{ display: 'flex', gap: 8 }}>
        <input className="input" placeholder="Colle le lien ou le token du billet…"
          value={manualInput} onChange={e => setManual(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleManual()} />
        <button className="btn btn-gold" onClick={handleManual} disabled={!manualInput.trim()}>OK</button>
      </div>
    </div>
  )
}
