# Cyrene admin redesign

Approved 2026-12-14 (direction 1, "day and sunset").

**Intent:** the console should look as luxurious as the Ras Gamila project and stay easy for daily work (our reading of the why).

**Approaches**
1. Day and sunset (picked): light, restful work surfaces; sunset imagery in the navigation and page tops.
2. Night sea: navy everywhere with gold. More dramatic, tiring on long tables.

**Design**
- Signature: dashboard sea cover changes with the time of day (sunrise, day, sunset, night). Other pages get a smaller cover suited to their section.
- Colour: sea navy, turquoise, lantern gold; bougainvillea fuchsia only for important alerts.
- Type: elegant Arabic display face for headings, clear Arabic/Latin face for tables; correct RTL and LTR.
- Navigation: dashboard first, then five groups: owners and units; services and team; security and visitors; community and communication; reports and settings.
- Dashboard: what needs action today first, then figures and appointments.
- One shared look for tables, forms, dialogs and empty states.
- Mobile and dark mode work on every page.
- Login: fix doubled logo during splash and Arabic alignment.

**Non-goals:** no change to data, sign-in behaviour or page functions. Preview pages stay labelled as previews.

**Order:** login, dashboard and owners first, shown to the user; then the remaining pages.

**Builder's calls:** replace stacked global CSS layers with one token system; keep Next/Tailwind and existing class names where pages depend on them; no new dependencies.
