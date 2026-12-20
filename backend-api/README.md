# Cyrene Residence — Backend API

NestJS + Prisma + PostgreSQL backend for the Admin Web app. Implements the 18-model schema from the architecture doc, JWT auth, and the endpoints the 8 admin screens need.

## Getting started

```bash
docker compose up -d        # starts PostgreSQL on :5432
npm install
cp .env.example .env
npx prisma migrate dev --name init
npm run seed
npm run start:dev           # http://localhost:4000
```

The seed script creates a demo admin login:

- **Email:** `admin@cyreneresidence.com`
- **Password:** `Cyrene@2026`

It also seeds 5 owners/units, 4 workers, service requests at every status, announcements, complaints, appointments, a QR invite + visitor log, and one security guard on shift — so every screen in `admin-web` shows real data immediately.

## Endpoints

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/login`, `GET /auth/me` |
| Dashboard | `GET /dashboard/summary` |
| Owners | `GET /owners`, `GET /owners/:id`, `POST /owners` |
| Services | `GET /services/board`, `GET /services/service-types`, `GET /services/workers`, `POST /services`, `PATCH /services/:id/status` |
| Announcements | `GET /announcements`, `POST /announcements` |
| Security | `GET /security/visitor-logs?today=true`, `GET /security/qr-invites`, `POST /security/qr-invites`, `GET /security/staff`, `GET /security/incidents/weekly-count` |
| Complaints | `GET /complaints`, `PATCH /complaints/:id` |
| Appointments | `GET /appointments?upcoming=true`, `PATCH /appointments/:id` |
| Analytics | `GET /analytics/overview`, `GET /analytics/requests-by-month`, `GET /analytics/top-workers` |

Every route except `/auth/login` and `/health` requires the `cyrene_session` cookie (or an `Authorization: Bearer` header) with a JWT whose payload has `role: "ADMIN"` — set `JWT_SECRET` to the **same value** in this project's `.env` and in `admin-web`'s `.env.local` so tokens issued here verify there.

## Notes

- `TOTAL_UNITS_IN_COMPOUND` (optional env var, defaults to 210) feeds the occupancy-rate calculation, since the schema only has rows for units that already have an owner — there's no "vacant unit" record yet.
- File uploads (ID photos, contracts, before/after task photos) aren't wired to storage yet — `idPhotoUrl` / `contractUrl` / `beforePhotoUrl` / `afterPhotoUrl` are plain string columns, ready for an S3/Cloudinary URL once that's added.
- The Owner/Worker/Community/Transportation mobile-app endpoints described in the architecture doc aren't built here — this backend only covers the Admin Web screens.
