# Proposal

## Why

"Historial de ejercicios" lists every workout the client has ever logged in one column. At four workouts a week that is about 100 rows by the end of a six-month program, and finding an older workout means scrolling past all the newer ones.

## What Changes

- The list shows **one calendar month at a time**, newest workout first, with the month's name ("Diciembre de 2026") between a previous and a next control.
- It opens on the most recent month that has workouts. The controls move between months that have workouts and skip empty ones.
- With workouts in a single month, the name shows and the controls don't.
- Returning from a workout shows the month that workout belongs to, not the newest one. The browser's back button does the same for the month being viewed.

**Why calendar months and not program months ("Mes 2"):** the Fotos tab on the same screen already groups by calendar month, every row shows a calendar date, and it works the same for open-ended programs and for clients who finished theirs. The trade-off: the graph above covers the current billing period, so the two can span different dates. For Paulina, the graph starts on 21 November while the list opens on December.

### Non-goals

- The graph ("Tu desempeño") keeps showing only the current period.
- The admin "Progreso" tab keeps its full list.
- The Fotos tab keeps its month pills.
- No month picker or jump-to-month, and no change to what a row or a workout's page shows.
- No change to how much history is loaded: all of it still arrives with the page, so changing month is instant.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `portal-performance-display`: adds how "Historial de ejercicios" is split by month, moved through, and returned to. No existing requirement changes.

## Impact

- **Code:** `components/portal/PerformanceTab.tsx` (the list), `components/portal/HistoryDayView.tsx` (the "Volver al historial" link), and a new pure helper with tests. Month keys and names reuse `monthKey` and `monthLabel` from `lib/admin/date-helpers.ts`.
- **Review rules touched:** 22 (dates). `log_date` is already a stored calendar date, so its month is read from it directly and never through a timestamp.
- **Sensitive surface:** none. No auth, RLS, service-role, webhooks, money or migrations, and no fan-out.
- **Queries, database, dependencies:** no change.
