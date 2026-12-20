# Cyrene Residence — Admin Web

Operations console for the team running Cyrene Residence (Ras Gamila, Sharm El Sheikh). Built with Next.js 14 (App Router) + TypeScript + Tailwind, matching the approved admin design.

## Screens included

| Route | Screen |
|---|---|
| `/login` | Sign in |
| `/dashboard` | Dashboard (today's tasks, KPIs, announcements, appointments) |
| `/owners` | Owners & Units |
| `/services` | Services & Tasks (kanban) |
| `/announcements` | Announcements & Community |
| `/security` | Security & QR Invites |
| `/complaints` | Complaints & Appointments |
| `/analytics` | Analytics |

## Getting started

```bash
npm install
cp .env.example .env.local   # then set JWT_SECRET and NEXT_PUBLIC_API_URL
npm run dev
```

Open http://localhost:3000 — it redirects to `/dashboard`, and `middleware.ts` will send you to `/login` until a valid `cyrene_session` cookie (signed with `JWT_SECRET`, role `ADMIN`) is set by the backend's login endpoint.

## Structure

- `app/(auth)/login` — public login screen, split layout with the real hero photo.
- `app/(dashboard)/*` — the 7 authenticated screens, sharing `Sidebar` + the dashboard shell from `app/(dashboard)/layout.tsx`.
- `components/layout` — `Sidebar`, `HeroBanner` (the photo/gradient hero used on every screen).
- `components/ui` — `Card`, `Kpi`, `Chip` primitives shared across screens.
- `lib/auth.ts` — JWT session cookie helpers (sign in / read session / sign out), used by the server actions behind the login form.
- `lib/api/client.ts` — typed fetch wrapper for the NestJS backend.
- `lib/socket.ts` — Socket.IO client for the live gate-activity feed.
- `tailwind.config.ts` — the brand tokens (sea / sand / coral / paper / ink palette, Fraunces + Inter).
- `public/images/hero-login.jpg`, `public/images/hero-dashboard.jpg` — the two approved hero photos.

## Still to wire up

- Hook the login form up to a server action that calls the NestJS `/auth/login` endpoint and calls `createSession()`.
- Replace the static arrays in each page with the `useQuery` hooks (pattern in `hooks/useOwners.ts`) once the backend endpoints exist.
- Owners table row click → open the detail panel with real data instead of the static "Nadia Farouk" example.
- Kanban drag-and-drop for the Services board (currently static columns).
