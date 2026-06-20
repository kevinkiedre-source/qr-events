import { useState, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { createClient } from '@supabase/supabase-js'
import Setup, { loadConfig, saveConfig } from './components/Setup.jsx'
import Events from './components/Events.jsx'
import Guests from './components/Guests.jsx'
import Scanner from './components/Scanner.jsx'
import Dashboard from './components/Dashboard.jsx'
import TicketView from './components/TicketView.jsx'
import { ToastProvider } from './components/Toast.jsx'

// Patch supabase lib with runtime config
import * as supabaseLib from './lib/supabase.js'

function BottomNav({ tab, onChange }) {
  const items = [
    { key: 'dashboard', icon: '📊', label: 'Dashboard' },
    { key: 'events',    icon: '🎪', label: 'Événements' },
    { key: 'scanner',   icon: '📷', label: 'Scanner' },
  ]
  return (
    <nav className="bottom-nav">
      {items.map(it => (
        <button key={it.key} className={`nav-item ${tab === it.key ? 'active' : ''}`} onClick={() => onChange(it.key)}>
          <span className="nav-icon">{it.icon}</span>
          {it.label}
        </button>
      ))}
    </nav>
  )
}

export default function App() {
  const [tab, setTab]           = useState('events')
  const [selEvent, setSelEvent] = useState(null)
  const location = useLocation()

  // Check if this is a ticket URL: /ticket/<token>
  const ticketMatch = location.pathname.match(/^\/ticket\/([a-f0-9]+)$/)

  // Ticket view doesn't need auth
  if (ticketMatch) {
    return (
      <ToastProvider>
        <TicketView token={ticketMatch[1]} />
      </ToastProvider>
    )
  }

  const handleSelectEvent = (ev) => {
    setSelEvent(ev)
    setTab('guests')
  }

  return (
    <ToastProvider>
      {tab === 'dashboard' && <Dashboard />}
      {tab === 'events'    && !selEvent && <Events onSelect={handleSelectEvent} />}
      {tab === 'guests'    && selEvent  && <Guests event={selEvent} onBack={() => { setSelEvent(null); setTab('events') }} />}
      {tab === 'events'    && selEvent  && <Guests event={selEvent} onBack={() => setSelEvent(null)} />}
      {tab === 'scanner'   && <Scanner event={selEvent} />}
      <BottomNav tab={tab} onChange={t => { setTab(t); if (t !== 'guests') setSelEvent(null) }} />
    </ToastProvider>
  )
}
