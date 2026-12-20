# Cyrene Residence — Frontend V1

## تشغيل
Use the existing backend setup and environment settings from the original README. In admin-web: `npm ci`, copy `.env.example` to `.env.local`, configure the API/JWT values as in the original system, then `npm run dev`. The existing login and API require a running backend. No auth bypass or fake production records were added.

## Changes
- Coastal navy, ivory, teal and champagne UI. Static interior banners, responsive sidebar, original logo extracted from supplied reference screenshot.
- Splash/login with 9-frame animated WebP ocean illustration, pause button and reduced-motion support. This is concept imagery, not verified photographs of the actual compound.
- Existing backend-connected pages retained. New distinct routes for units, service catalogue, workers, appointments, invitations, community, internal mail, transportation, incidents, facilities and settings. Tasks reuses existing Kanban.
- Units, catalogue, workers, appointments and invitations query existing APIs. Search, filtering, CSV export and details panels provided. Appointments can confirm via existing API.
- Community, mail, transportation and incidents are explicitly labelled temporary interactive previews, not persistent functionality. Facilities is a reference list based on provided project guide, not live operational data.
- Owner search and type matching corrected, complaint description displayed. Password recovery shows explicit unavailable state. No backend changes.

## Verification / limitations
TypeScript syntax parsing only; npm offline install failed (missing cached zod dependency), so no Next production build, full type check, browser visual verification or end-to-end test was completed. Existing backend security gaps remain. Some original screens still need detailed workflows and UX refinement. No real unit inventory, commercial prices, or live occupancy figures were inserted.
