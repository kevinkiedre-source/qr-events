import { useState, useEffect } from 'react'
import QRCode from 'qrcode'
import { supabase } from '../lib/supabase.js'

export default function TicketView({ token }) {
  const [guest, setGuest]   = useState(null)
  const [event, setEvent]   = useState(null)
  const [qrUrl, setQrUrl]   = useState('')
  const [status, setStatus] = useState('loading') // loading | found | invalid

  useEffect(() => {
    if (!token) { setStatus('invalid'); return }
    const load = async () => {
      try {
        const { data: g, error } = await supabase
          .from('guests').select('*, events(*)').eq('token', token).single()
        if (error || !g) { setStatus('invalid'); return }
        setGuest(g)
        setEvent(g.events)
        setStatus('found')
        const url = `${window.location.origin}/ticket/${token}`
        const dataUrl = await QRCode.toDataURL(url, {
          width: 260, margin: 2,
          color: { dark: '#C9A84C', light: '#0a0a0a' }
        })
        setQrUrl(dataUrl)
      } catch { setStatus('invalid') }
    }
    load()

    // Listen for real-time check-in update
    const channel = supabase
      .channel(`ticket-${token}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'guests', filter: `token=eq.${token}` },
        payload => setGuest(g => ({ ...g, ...payload.new }))
      )
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [token])

  const bg = { background: '#0a0a0a', minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }

  if (status === 'loading') return (
    <div style={bg}>
      <p style={{ color: '#666' }}>Chargement de votre billet…</p>
    </div>
  )

  if (status === 'invalid') return (
    <div style={bg}>
      <div style={{ textAlign: 'center', background: '#111', border: '1px solid #C9A84C33', borderRadius: 16, padding: '40px 32px', maxWidth: 360, width: '100%' }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>❌</div>
        <div style={{ fontFamily: "'DM Serif Display', serif", fontSize: 24, marginBottom: 8 }}>Billet invalide</div>
        <div style={{ fontSize: 13, color: '#666' }}>Ce lien ne correspond à aucun billet valide. Contacte l'organisateur.</div>
      </div>
    </div>
  )

  return (
    <div style={{ ...bg, flexDirection: 'column', gap: 16 }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=Inter:wght@400;600&display=swap');`}</style>
      <div style={{ textAlign: 'center', background: '#111', border: '1px solid #C9A84C55', borderRadius: 20, padding: '36px 32px', maxWidth: 360, width: '100%', fontFamily: 'Inter, sans-serif' }}>

        {/* Header */}
        <div style={{ fontSize: 10, letterSpacing: 4, textTransform: 'uppercase', color: '#C9A84C', marginBottom: 8 }}>
          Billet officiel
        </div>
        <div style={{ fontFamily: "'DM Serif Display', serif", fontSize: 30, color: '#f0ede8', lineHeight: 1.1, marginBottom: 4 }}>
          {guest.name}
        </div>
        <div style={{ fontSize: 14, color: '#888', marginBottom: 4 }}>{event?.name}</div>
        {event?.date && (
          <div style={{ fontSize: 12, color: '#666', marginBottom: 20 }}>
            📅 {new Date(event.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            {event.location ? ` · 📍 ${event.location}` : ''}
          </div>
        )}

        {/* Dashed divider */}
        <div style={{ border: 'none', borderTop: '1px dashed #C9A84C33', margin: '0 0 20px' }} />

        {/* QR code */}
        {qrUrl
          ? <img src={qrUrl} alt="QR Code" style={{ width: 220, height: 220, borderRadius: 10, marginBottom: 16 }} />
          : <div style={{ width: 220, height: 220, background: '#1a1a1a', borderRadius: 10, margin: '0 auto 16px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#444', fontSize: 12 }}>Génération…</div>
        }

        {/* Status */}
        {guest.checked_in
          ? (
            <div style={{ background: '#061a0e', border: '1px solid #1a5030', borderRadius: 8, padding: '10px 16px', marginBottom: 12 }}>
              <div style={{ color: '#4caf80', fontWeight: 600, fontSize: 14 }}>✓ Billet utilisé</div>
              {guest.checked_at && <div style={{ fontSize: 12, color: '#3a7a50', marginTop: 2 }}>
                Scanné à {new Date(guest.checked_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
              </div>}
            </div>
          ) : (
            <div style={{ background: '#0d1a0d', border: '1px solid #1a3a1a', borderRadius: 8, padding: '10px 16px', marginBottom: 12 }}>
              <div style={{ color: '#4caf80', fontSize: 14 }}>Présentez ce QR code à l'entrée</div>
            </div>
          )
        }

        {/* Token */}
        <div style={{ fontSize: 10, color: '#444', letterSpacing: 3, textTransform: 'uppercase', marginTop: 8 }}>
          {token.slice(0, 8).toUpperCase()} · {token.slice(8, 16).toUpperCase()}
        </div>
      </div>

      <p style={{ fontSize: 11, color: '#444', textAlign: 'center' }}>
        Ne partagez pas ce lien — il est personnel et unique.
      </p>
    </div>
  )
}
