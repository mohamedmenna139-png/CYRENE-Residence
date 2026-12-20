# Cyrene redesign implementation plan

**Goal:** apply the approved "day and sunset" design to every admin page.
**Spec:** ../specs/2026-12-14-cyrene-redesign-design.md
**Architecture:** one CSS token system (light and dark) replaces the stacked layers in `app/globals.css`; Tailwind colours read the same tokens. Shared shell (sidebar, top bar, cover) carries the look to all pages.
**Execution:** inline, in this session. No git repository, so a dated backup folder replaces commits.

## Constraints
- No change to API calls, sign-in behaviour, page functions or dependencies. Preview pages keep their labels.
- Arabic is the default; every page must work in RTL, LTR, dark and at 390px wide.

## Review focus
- API failure on the dashboard must never read as "nothing needs attention".
- Wide tables must scroll inside their panel on mobile, not stretch the page.
- Dark theme and language must be right before first paint.
- Long owner names and empty lists must not break layouts.
- Reduced motion must be respected.

## Stage 1 (shown to the user before stage 2)
- [x] Isolated test copy: mock API, test secret, sample data
- [x] Tokens, fonts, `globals.css`, `tailwind.config.ts`
- [x] Sidebar (5 groups), top bar, time-aware cover
- [x] Login and password recovery
- [x] Dashboard, owners
- [x] `tsc --noEmit`; screenshots RTL, LTR, dark, mobile; console clean

## Stage 2
- [x] Remaining pages, group by group, same checks on each
