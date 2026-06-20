import { useState, useEffect } from 'react'
import { getEvents, createEvent, deleteEvent } from '../lib/supabase.js'
import { useToast } from './Toast.jsx'

export default function Events({ onSelect }) {
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState({ name: '', date: '', location: '' })
  const toast = useToast()

  const load = async () => {
    try {
      setEvents(await getEvents())
    } catch (e) {
      toast('Erreur chargement : ' + e.message, 'err')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const handleCreate = async () => {
    if (!form.name.trim()) return
    setCreating(true)
    try {
      const ev = await createEvent(form)
      setEvents(e => [ev, ...e])
      setForm({ name: '', date: '', location: '' })
      toast('Événement créé ✓', 'ok')
    } catch (e) {
      toast('Erreur : ' + e.message, 'err')
    }
    setCreating(false)
  }

  const handleDelete = async (id, name) => {
    if (!confirm(`Supprimer "${name}" et tous ses invités ?`)) return
    try {
      await deleteEvent(id)
      setEvents(e => e.filter(x => x.id !== id))
      toast('Événement supprimé', 'info')
    } catch (e) {
      toast('Erreur : ' + e.message, 'err')
    }
  }

  return (
    <div className="page">
      <div style={{ marginBottom: 28 }}>
        <div style={{ fontSize: 11, letterSpacing: 4, textTransform: 'uppercase', color: 'var(--gold)', marginBottom: 6 }}>Billetterie Pro</div>
        <h1 className="serif" style={{ fontSize: 32 }}>Mes événements</h1>
      </div>

      {/* Create form */}
      <div className="card" style={{ marginBottom: 24 }}>
        <p className="section-title">Nouvel événement</p>
        <div className="row">
          <input className="input" placeholder="Nom de l'événement *" value={form.name}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
          <input className="input" type="date" value={form.date}
            onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
        </div>
        <input className="input mt8" placeholder="Lieu (optionnel)" value={form.location}
          onChange={e => setForm(f => ({ ...f, location: e.target.value }))} />
        <button className="btn btn-gold mt16" onClick={handleCreate} disabled={creating || !form.name.trim()}>
          {creating ? 'Création…' : '+ Créer l\'événement'}
        </button>
      </div>

      {/* Events list */}
      {loading
        ? <p style={{ color: '#666', textAlign: 'center', padding: 32 }}>Chargement…</p>
        : events.length === 0
          ? <div className="empty"><div className="empty-icon">🎪</div><p>Aucun événement.<br />Crée le premier ci-dessus.</p></div>
          : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {events.map(ev => (
                <div key={ev.id} className="card" style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}
                  onClick={() => onSelect(ev)}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 16 }}>{ev.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3 }}>
                      {ev.date ? new Date(ev.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Date non définie'}
                      {ev.location ? ` · ${ev.location}` : ''}
                    </div>
                  </div>
                  <button className="btn btn-gold btn-sm" onClick={e => { e.stopPropagation(); onSelect(ev) }}>
                    Gérer →
                  </button>
                  <button className="btn btn-danger btn-sm" onClick={e => { e.stopPropagation(); handleDelete(ev.id, ev.name) }}>
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )
      }
    </div>
  )
}
