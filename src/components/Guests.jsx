import { useState, useEffect, useRef } from 'react'
import QRCode from 'qrcode'
import { supabase, getGuests, addGuest, deleteGuest, exportGuestsCSV } from '../lib/supabase.js'
import { useToast } from './Toast.jsx'

function generateToken() {
  const arr = new Uint8Array(16)
  crypto.getRandomValues(arr)
  return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('')
}

function copyToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text)
  }
  const ta = document.createElement('textarea')
  ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'
  document.body.appendChild(ta); ta.focus(); ta.select()
  try { document.execCommand('copy') } catch {}
  document.body.removeChild(ta)
  return Promise.resolve()
}

function GuestTicketModal({ guest, event, onClose }) {
  const [qrUrl, setQrUrl] = useState('')
  const ticketUrl = `${window.location.origin}/ticket/${guest.token}`

  useEffect(() => {
    QRCode.toDataURL(ticketUrl, {
      width: 240, margin: 2,
      color: { dark: '#C9A84C', light: '#0a0a0a' }
    }).then(setQrUrl)
  }, [ticketUrl])

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 16 }}
      onClick={onClose}>
      <div style={{ background: '#111', border: '1px solid #C9A84C44', borderRadius: 16, padding: '32px 28px', maxWidth: 340, width: '100%', textAlign: 'center' }}
        onClick={e => e.stopPropagation()}>
        <div style={{ fontSize: 10, letterSpacing: 4, textTransform: 'uppercase', color: 'var(--gold)', marginBottom: 6 }}>Billet officiel</div>
        <div className="serif" style={{ fontSize: 26, marginBottom: 2 }}>{guest.name}</div>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 20 }}>{event.name}</div>
        {event.date && <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 20 }}>
          📅 {new Date(event.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
          {event.location ? ` · ${event.location}` : ''}
        </div>}
        {qrUrl && <img src={qrUrl} alt="QR" style={{ borderRadius: 8, width: 200, height: 200, marginBottom: 16 }} />}
        <div style={{ fontSize: 10, color: '#444', letterSpacing: 2, marginBottom: 20 }}>
          {guest.token.slice(0, 8).toUpperCase()}
        </div>
        <div style={{ display: 'flex', gap: 8, flexDirection: 'column' }}>
          <button className="btn btn-gold" style={{ width: '100%' }}
            onClick={() => { copyToClipboard(ticketUrl); }}>
            📋 Copier le lien invité
          </button>
          {guest.email && (
            <a className="btn btn-ghost" style={{ width: '100%', textDecoration: 'none' }}
              href={`mailto:${guest.email}?subject=Votre billet — ${event.name}&body=Bonjour ${guest.name},%0D%0A%0D%0AVoici votre billet personnel pour ${event.name} :%0D%0A${ticketUrl}%0D%0A%0D%0APrésentez ce QR code à l'entrée.%0D%0A%0D%0AÀ bientôt !`}>
              ✉️ Envoyer par email
            </a>
          )}
          <button className="btn btn-ghost" style={{ width: '100%' }} onClick={onClose}>Fermer</button>
        </div>
      </div>
    </div>
  )
}

export default function Guests({ event, onBack }) {
  const [guests, setGuests]     = useState([])
  const [loading, setLoading]   = useState(true)
  const [form, setForm]         = useState({ name: '', email: '' })
  const [adding, setAdding]     = useState(false)
  const [search, setSearch]     = useState('')
  const [modal, setModal]       = useState(null)
  const [filter, setFilter]     = useState('all') // all | present | absent
  const toast = useToast()

  // Load guests
  const load = async () => {
    try { setGuests(await getGuests(event.id)) }
    catch (e) { toast('Erreur : ' + e.message, 'err') }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [event.id])

  // Real-time subscription
  useEffect(() => {
    const channel = supabase
      .channel(`guests-${event.id}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'guests',
        filter: `event_id=eq.${event.id}`
      }, payload => {
        if (payload.eventType === 'UPDATE') {
          setGuests(g => g.map(x => x.id === payload.new.id ? payload.new : x))
        } else if (payload.eventType === 'INSERT') {
          setGuests(g => [...g, payload.new].sort((a,b) => a.name.localeCompare(b.name)))
        } else if (payload.eventType === 'DELETE') {
          setGuests(g => g.filter(x => x.id !== payload.old.id))
        }
      })
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [event.id])

  const handleAdd = async () => {
    if (!form.name.trim()) return
    setAdding(true)
    try {
      const token = generateToken()
      await addGuest({ event_id: event.id, name: form.name.trim(), email: form.email.trim(), token })
      setForm({ name: '', email: '' })
      toast('Invité ajouté ✓', 'ok')
    } catch (e) {
      toast('Erreur : ' + e.message, 'err')
    }
    setAdding(false)
  }

  const handleDelete = async (id, name) => {
    if (!confirm(`Supprimer "${name}" ?`)) return
    try {
      await deleteGuest(id)
      toast('Invité supprimé', 'info')
    } catch (e) {
      toast('Erreur : ' + e.message, 'err')
    }
  }

  const handleExport = async () => {
    try {
      const csv = await exportGuestsCSV(event.id)
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = `${event.name}-invités.csv`; a.click()
      URL.revokeObjectURL(url)
      toast('Export CSV téléchargé ✓', 'ok')
    } catch (e) {
      toast('Erreur export : ' + e.message, 'err')
    }
  }

  const filtered = guests
    .filter(g => {
      if (filter === 'present') return g.checked_in
      if (filter === 'absent')  return !g.checked_in
      return true
    })
    .filter(g => !search || g.name.toLowerCase().includes(search.toLowerCase()) || (g.email || '').toLowerCase().includes(search.toLowerCase()))

  const total   = guests.length
  const present = guests.filter(g => g.checked_in).length
  const absent  = total - present

  return (
    <div className="page">
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <button className="btn btn-ghost btn-sm" onClick={onBack}>← Retour</button>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 11, letterSpacing: 3, textTransform: 'uppercase', color: 'var(--gold)' }}>Invités</div>
          <h2 className="serif" style={{ fontSize: 22 }}>{event.name}</h2>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={handleExport}>📥 CSV</button>
      </div>

      {/* Stats */}
      <div className="stats-row" style={{ marginBottom: 20 }}>
        <div className="stat-card"><div className="stat-num">{total}</div><div className="stat-label">Total</div></div>
        <div className="stat-card"><div className="stat-num" style={{ color: '#4caf80' }}>{present}</div><div className="stat-label">Présents</div></div>
        <div className="stat-card"><div className="stat-num" style={{ color: '#888' }}>{absent}</div><div className="stat-label">Absents</div></div>
        <div className="stat-card"><div className="stat-num">{total > 0 ? Math.round(present/total*100) : 0}%</div><div className="stat-label">Taux</div></div>
      </div>

      {/* Add guest */}
      <div className="card" style={{ marginBottom: 20 }}>
        <p className="section-title">Ajouter un invité</p>
        <div className="row">
          <input className="input" placeholder="Nom complet *" value={form.name}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
            onKeyDown={e => e.key === 'Enter' && handleAdd()} />
          <input className="input" placeholder="Email (pour envoi)" value={form.email}
            onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
            onKeyDown={e => e.key === 'Enter' && handleAdd()} />
        </div>
        <button className="btn btn-gold mt16" onClick={handleAdd} disabled={adding || !form.name.trim()}>
          {adding ? 'Ajout…' : '+ Générer le billet'}
        </button>
      </div>

      {/* Search & filter */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
        <input className="input" style={{ flex: 2, minWidth: 160 }} placeholder="🔍 Rechercher un invité…"
          value={search} onChange={e => setSearch(e.target.value)} />
        <select className="input" style={{ flex: 1, minWidth: 120 }} value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="all">Tous</option>
          <option value="present">Présents</option>
          <option value="absent">Absents</option>
        </select>
      </div>

      {/* Guest list */}
      {loading
        ? <p style={{ color: '#666', textAlign: 'center', padding: 32 }}>Chargement…</p>
        : filtered.length === 0
          ? <div className="empty"><div className="empty-icon">👤</div><p>Aucun invité trouvé.</p></div>
          : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {filtered.map(g => (
                <div key={g.id} className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '14px 16px', borderColor: g.checked_in ? '#1a3a20' : 'var(--border)' }}>
                  <div style={{ flex: 1, minWidth: 120 }}>
                    <div style={{ fontWeight: 600 }}>{g.name}</div>
                    {g.email && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{g.email}</div>}
                    {g.checked_in && g.checked_at && (
                      <div style={{ fontSize: 11, color: '#4caf80', marginTop: 3 }}>
                        ✓ {new Date(g.checked_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    )}
                  </div>
                  <span className={`badge ${g.checked_in ? 'badge-ok' : 'badge-pending'}`}>
                    {g.checked_in ? '✓ Présent' : 'En attente'}
                  </span>
                  <button className="btn btn-ghost btn-sm" onClick={() => setModal(g)}>🎟️</button>
                  <button className="btn btn-danger btn-sm" onClick={() => handleDelete(g.id, g.name)}>✕</button>
                </div>
              ))}
            </div>
          )
      }

      {modal && <GuestTicketModal guest={modal} event={event} onClose={() => setModal(null)} />}
    </div>
  )
}
