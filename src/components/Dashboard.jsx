import { useState, useEffect } from 'react'
import { supabase, getEvents, getGuests } from '../lib/supabase.js'
import { useToast } from './Toast.jsx'

function MiniBar({ value, max, color = 'var(--gold)' }) {
  const pct = max > 0 ? Math.round(value / max * 100) : 0
  return (
    <div style={{ background: '#1a1a1a', borderRadius: 99, height: 6, overflow: 'hidden', marginTop: 6 }}>
      <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 99, transition: 'width 0.5s ease' }} />
    </div>
  )
}

export default function Dashboard() {
  const [events, setEvents]   = useState([])
  const [stats, setStats]     = useState({}) // eventId → { total, present, recent }
  const [loading, setLoading] = useState(true)
  const [activity, setActivity] = useState([]) // last check-ins across all events
  const toast = useToast()

  const loadAll = async () => {
    try {
      const evs = await getEvents()
      setEvents(evs)
      const allStats = {}
      for (const ev of evs) {
        const guests = await getGuests(ev.id)
        const present = guests.filter(g => g.checked_in)
        allStats[ev.id] = {
          total: guests.length,
          present: present.length,
        }
        // Collect recent check-ins
        present.forEach(g => {
          if (g.checked_at) {
            setActivity(a => {
              const entry = { name: g.name, event: ev.name, at: g.checked_at, id: g.id }
              const next = [entry, ...a.filter(x => x.id !== g.id)].slice(0, 20)
              return next.sort((a,b) => new Date(b.at) - new Date(a.at))
            })
          }
        })
      }
      setStats(allStats)
    } catch (e) {
      toast('Erreur dashboard : ' + e.message, 'err')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadAll() }, [])

  // Global real-time listener for check-ins
  useEffect(() => {
    const channel = supabase
      .channel('dashboard-checkins')
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'guests'
      }, payload => {
        const g = payload.new
        if (!g.checked_in) return
        // Update stats
        setStats(s => {
          const ev = events.find(e => e.id === g.event_id)
          if (!ev) return s
          const prev = s[g.event_id] || { total: 0, present: 0 }
          return { ...s, [g.event_id]: { ...prev, present: prev.present + 1 } }
        })
        // Add to activity feed
        const evName = events.find(e => e.id === g.event_id)?.name || ''
        setActivity(a => [{ name: g.name, event: evName, at: g.checked_at, id: g.id }, ...a].slice(0, 20))
      })
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [events])

  const totalGuests  = Object.values(stats).reduce((s, v) => s + v.total, 0)
  const totalPresent = Object.values(stats).reduce((s, v) => s + v.present, 0)

  return (
    <div className="page">
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 11, letterSpacing: 3, textTransform: 'uppercase', color: 'var(--gold)', marginBottom: 4 }}>Vue globale</div>
        <h2 className="serif" style={{ fontSize: 28 }}>Dashboard</h2>
      </div>

      {/* Global stats */}
      <div className="stats-row" style={{ marginBottom: 24 }}>
        <div className="stat-card">
          <div className="stat-num">{events.length}</div>
          <div className="stat-label">Événements</div>
        </div>
        <div className="stat-card">
          <div className="stat-num">{totalGuests}</div>
          <div className="stat-label">Invités total</div>
        </div>
        <div className="stat-card">
          <div className="stat-num" style={{ color: '#4caf80' }}>{totalPresent}</div>
          <div className="stat-label">Check-ins</div>
        </div>
        <div className="stat-card">
          <div className="stat-num">{totalGuests > 0 ? Math.round(totalPresent/totalGuests*100) : 0}%</div>
          <div className="stat-label">Présence</div>
        </div>
      </div>

      {/* Per-event breakdown */}
      {loading
        ? <p style={{ color: '#666', textAlign: 'center', padding: 32 }}>Chargement…</p>
        : events.length === 0
          ? <div className="empty"><div className="empty-icon">📊</div><p>Aucun événement encore.</p></div>
          : (
            <>
              <div className="section-title">Par événement</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 28 }}>
                {events.map(ev => {
                  const s = stats[ev.id] || { total: 0, present: 0 }
                  const pct = s.total > 0 ? Math.round(s.present / s.total * 100) : 0
                  return (
                    <div key={ev.id} className="card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                        <div>
                          <div style={{ fontWeight: 600 }}>{ev.name}</div>
                          {ev.date && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                            {new Date(ev.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                            {ev.location ? ` · ${ev.location}` : ''}
                          </div>}
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: 20, fontFamily: "'DM Serif Display', serif", color: '#4caf80' }}>{s.present}</div>
                          <div style={{ fontSize: 11, color: 'var(--muted)' }}>/ {s.total}</div>
                        </div>
                      </div>
                      <MiniBar value={s.present} max={s.total} color="#4caf80" />
                      <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 5, textAlign: 'right' }}>{pct}% présents</div>
                    </div>
                  )
                })}
              </div>

              {/* Activity feed */}
              {activity.length > 0 && (
                <>
                  <div className="section-title">Derniers check-ins <span style={{ fontSize: 13, color: '#555', fontFamily: 'Inter' }}>(temps réel)</span></div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {activity.slice(0, 10).map((a, i) => (
                      <div key={a.id + i} className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px' }}>
                        <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--gold-dim)', border: '1px solid var(--gold-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14 }}>
                          ✓
                        </div>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 600, fontSize: 14 }}>{a.name}</div>
                          <div style={{ fontSize: 11, color: 'var(--muted)' }}>{a.event}</div>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                          {new Date(a.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          )
      }
    </div>
  )
}
