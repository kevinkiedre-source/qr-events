# QR Events — Billetterie Professionnelle

Application PWA de billetterie QR avec check-in temps réel, installable sur Android.

---

## 🚀 Installation rapide

### 1. Créer le projet Supabase

1. Va sur [supabase.com](https://supabase.com) → **New project**
2. Choisis une région Europe, note le mot de passe DB
3. Une fois créé (≈ 2 min), va dans **Settings → API**
4. Copie le **Project URL** et la clé **anon public**

### 2. Créer les tables (SQL Editor)

Dans Supabase → **SQL Editor → New query**, colle et exécute :

```sql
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

-- Index rapide
create index if not exists guests_token_idx on guests(token);

-- Activer temps réel
alter publication supabase_realtime add table guests;

-- Sécurité (accès public — restreins selon tes besoins)
alter table events enable row level security;
alter table guests enable row level security;

create policy "read events"   on events for select using (true);
create policy "write events"  on events for insert with check (true);
create policy "update events" on events for update using (true);
create policy "delete events" on events for delete using (true);

create policy "read guests"   on guests for select using (true);
create policy "write guests"  on guests for insert with check (true);
create policy "update guests" on guests for update using (true);
create policy "delete guests" on guests for delete using (true);
```

### 3. Lancer l'app en développement

```bash
npm install
npm run dev
```

Ouvre http://localhost:3000 → saisis ton URL Supabase + clé anon → c'est parti !

### 4. Build de production

```bash
npm run build
# Le dossier dist/ est prêt à déployer
```

**Hébergement gratuit recommandé :** [Vercel](https://vercel.com) ou [Netlify](https://netlify.com)
- Connecte ton repo GitHub → déploiement automatique
- Configure les variables d'environnement :
  - `VITE_SUPABASE_URL` = ton URL Supabase
  - `VITE_SUPABASE_ANON` = ta clé anon

---

## 📱 Installer sur Android

1. Ouvre l'app dans Chrome Android
2. Chrome affiche une bannière "Ajouter à l'écran d'accueil"
3. OU menu ⋮ → "Ajouter à l'écran d'accueil"
4. L'app s'installe comme une vraie app native

---

## 🎯 Fonctionnalités

| Fonctionnalité | Description |
|---|---|
| **Multi-événements** | Crée et gère plusieurs événements |
| **Invités** | Ajout, recherche, filtre présents/absents |
| **QR unique** | Chaque invité a un token cryptographique |
| **Envoi lien** | Copie lien ou envoi direct par email |
| **Scanner caméra** | BarcodeDetector natif + jsQR fallback |
| **Temps réel** | Tous les agents voient les check-ins live |
| **Dashboard** | Stats globales + feed d'activité |
| **Export CSV** | Liste complète avec statuts |
| **PWA Android** | Installable, fonctionne hors-ligne (lecture) |

---

## 🔐 Sécurité avancée (optionnel)

Pour un accès sécurisé avec login :
1. Active **Authentication** dans Supabase
2. Modifie les RLS policies pour `auth.uid() is not null`
3. Ajoute un écran de connexion dans `Setup.jsx`

---

## 📞 Architecture

```
Organisateur (app)
    ↓
Supabase PostgreSQL  ←→ Agents scanners (temps réel via WebSocket)
    ↓
Invité (lien /ticket/TOKEN)
```
