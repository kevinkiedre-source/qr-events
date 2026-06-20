import { createClient } from '@supabase/supabase-js'

// ─── CONFIGURATION ────────────────────────────────────────────────────────────
const SUPABASE_URL  = import.meta.env.VITE_SUPABASE_URL  || 'https://xrahhhaiwrjvgyieznza.supabase.co'
const SUPABASE_ANON = import.meta.env.VITE_SUPABASE_ANON || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhyYWhoaGFpd3Jqdmd5aWV6bnphIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4NjI3ODMsImV4cCI6MjA5NzQzODc4M30.F3CLp4it8W7wnjz4yhbm1HJeYAfU7J32igCpb8gzR2E'

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON, {
  realtime: { params: { eventsPerSecond: 20 } }
})

// ─── SCHÉMA SQL À COLLER DANS SUPABASE → SQL EDITOR ─────────────────────────
/*
-- Table événements
create table if not exists events (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  date        date,
  location    text,
  created_at  timestamptz default now()
);

-- Table invités
create table if not exists guests (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid references events(id) on delete cascade,
  name        text not null,
  email       text,
  token       text unique not null,
  checked_in  boolean default false,
  checked_at  timestamptz,
  created_at  timestamptz default now()
);

-- Index pour les lookups rapides par token
create index if not exists guests_token_idx on guests(token);

-- Activer le temps réel sur la table guests
alter publication supabase_realtime add table guests;

-- RLS : accès public en lecture/écriture (ajuste selon tes besoins de sécurité)
alter table events enable row level security;
alter table guests enable row level security;

create policy "Public read events"  on events for select using (true);
create policy "Public write events" on events for insert with check (true);
create policy "Public update events" on events for update using (true);
create policy "Public delete events" on events for delete using (true);

create policy "Public read guests"  on guests for select using (true);
create policy "Public write guests" on guests for insert with check (true);
create policy "Public update guests" on guests for update using (true);
create policy "Public delete guests" on guests for delete using (true);
*/

// ─── API HELPERS ──────────────────────────────────────────────────────────────

export async function getEvents() {
  const { data, error } = await supabase
    .from('events').select('*').order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function createEvent(payload) {
  const { data, error } = await supabase
    .from('events').insert(payload).select().single()
  if (error) throw error
  return data
}

export async function deleteEvent(id) {
  const { error } = await supabase.from('events').delete().eq('id', id)
  if (error) throw error
}

export async function getGuests(eventId) {
  const { data, error } = await supabase
    .from('guests').select('*').eq('event_id', eventId).order('name')
  if (error) throw error
  return data
}

export async function addGuest(payload) {
  const { data, error } = await supabase
    .from('guests').insert(payload).select().single()
  if (error) throw error
  return data
}

export async function deleteGuest(id) {
  const { error } = await supabase.from('guests').delete().eq('id', id)
  if (error) throw error
}

export async function checkInGuest(token) {
  // Cherche le guest par token
  const { data: guest, error: findErr } = await supabase
    .from('guests').select('*').eq('token', token).single()
  if (findErr || !guest) return { status: 'invalid', guest: null }
  if (guest.checked_in) return { status: 'already', guest }

  // Marque comme check-in
  const { error: updateErr } = await supabase
    .from('guests')
    .update({ checked_in: true, checked_at: new Date().toISOString() })
    .eq('id', guest.id)
  if (updateErr) throw updateErr
  return { status: 'valid', guest }
}

export async function exportGuestsCSV(eventId) {
  const guests = await getGuests(eventId)
  const header = 'Nom,Email,Statut,Heure check-in'
  const rows = guests.map(g =>
    `"${g.name}","${g.email || ''}","${g.checked_in ? 'Présent' : 'Absent'}","${g.checked_at ? new Date(g.checked_at).toLocaleString('fr-FR') : ''}"`
  )
  return [header, ...rows].join('\n')
}
