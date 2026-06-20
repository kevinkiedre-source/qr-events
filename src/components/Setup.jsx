import { useState } from 'react'

const LS_KEY = 'qr_events_config'

export function loadConfig() {
  try { return JSON.parse(localStorage.getItem(LS_KEY) || 'null') }
  catch { return null }
}

export function saveConfig(cfg) {
  localStorage.setItem(LS_KEY, JSON.stringify(cfg))
}

export default function Setup({ onDone }) {
  const [url, setUrl]   = useState('')
  const [anon, setAnon] = useState('')
  const [err, setErr]   = useState('')
  const [loading, setLoading] = useState(false)

  const handleSave = async () => {
    if (!url.startsWith('https://') || !anon) {
      setErr('Vérifie les deux champs.')
      return
    }
    setLoading(true)
    setErr('')
    // Quick connectivity test
    try {
      const res = await fetch(`${url}/rest/v1/events?limit=1`, {
        headers: { apikey: anon, Authorization: `Bearer ${anon}` }
      })
      if (res.status === 404 || res.ok || res.status === 400) {
        // 404 = table doesn't exist yet (that's fine), 200 = all good
        saveConfig({ url: url.trim(), anon: anon.trim() })
        onDone({ url: url.trim(), anon: anon.trim() })
      } else {
        setErr(`Erreur ${res.status} — vérifie tes clés.`)
      }
    } catch {
      setErr('Impossible de contacter Supabase. Vérifie l\'URL.')
    }
    setLoading(false)
  }

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: '#0a0a0a' }}>
      <div style={{ width: '100%', maxWidth: 480 }}>
        <div style={{ textAlign: 'center', marginBottom: 36 }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>🎟️</div>
          <h1 className="serif" style={{ fontSize: 32, marginBottom: 8 }}>QR Events</h1>
          <p style={{ color: '#888', fontSize: 14 }}>Connecte ta base de données Supabase pour commencer</p>
        </div>

        <div className="card" style={{ marginBottom: 16 }}>
          <p className="section-title" style={{ fontSize: 16, marginBottom: 16 }}>Configuration Supabase</p>

          <div style={{ background: '#0d1a0d', border: '1px solid #1a3a1a', borderRadius: 8, padding: 14, marginBottom: 20, fontSize: 13, color: '#4caf80', lineHeight: 1.7 }}>
            <strong>Étapes rapides :</strong><br />
            1. Va sur <a href="https://supabase.com" target="_blank" rel="noreferrer" style={{ color: '#C9A84C' }}>supabase.com</a> → crée un projet gratuit<br />
            2. <strong>Settings → API</strong> → copie Project URL + anon key<br />
            3. <strong>SQL Editor</strong> → colle et exécute le schéma SQL (voir README)
          </div>

          <label style={{ fontSize: 12, color: '#888', display: 'block', marginBottom: 6 }}>PROJECT URL</label>
          <input className="input" placeholder="https://xxxxxxxxxxxx.supabase.co"
            value={url} onChange={e => setUrl(e.target.value)} style={{ marginBottom: 12 }} />

          <label style={{ fontSize: 12, color: '#888', display: 'block', marginBottom: 6 }}>ANON PUBLIC KEY</label>
          <input className="input" placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
            value={anon} onChange={e => setAnon(e.target.value)} type="password" />

          {err && <p style={{ color: '#e05050', fontSize: 13, marginTop: 10 }}>⚠ {err}</p>}

          <button className="btn btn-gold btn-lg" style={{ width: '100%', marginTop: 20 }}
            onClick={handleSave} disabled={loading}>
            {loading ? 'Connexion…' : 'Connecter & démarrer →'}
          </button>
        </div>

        <p style={{ textAlign: 'center', fontSize: 12, color: '#444' }}>
          Tes clés sont stockées uniquement sur cet appareil.
        </p>
      </div>
    </div>
  )
}
