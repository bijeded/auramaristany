# Design

## Context

- `getTodayContent` resolves the subscription, the content month and the day in one pass, and returns `null` for "no month" and "no day" alike. The banner's data is lost with it, so days without content have no banner today. `/portal/booking` also depends on it: `null` or no "agendar" block means not eligible.
- `getCurrentMonthPillars` already returns the month's published pillars with their blocks, and `[]` for Strong & Fit.
- Pillars have a `sort_order` column that nothing writes: every row is 0, so the current order is whatever Postgres returns. The order Aura sees in the admin comes from `PILLARS` in `lib/admin/queries.ts`.
- The workout form saves on unmount and then calls `router.refresh()`, so that reopening the page shows the saved log.

## Goals / Non-Goals

**Goals:** separate "Hoy" from the workout without changing how the workout loads, saves or handles a day change.

**Non-Goals:** merging the subscription reads of `queries.ts` and `pillars.ts`; writing `sort_order`.

## Decisions

**D1 — Routes under `/portal/today`.** `today/actividad` and `today/pilares/[pillarKey]`. The graduated allow-list closes them by default, and "Hoy" is their parent for the tab state. The pillar is addressed by its key (`alimentacion`), not its row id: the server resolves it against the client's own current month, so a link can never reach another month's or another program's pillar. *Alternative:* keep `/portal/pilares/[id]`; rejected because it needs an ownership check and outlives the month.

**D2 — The month is resolved separately from the day.** Extract the first half of `getTodayContent` (subscription, pointer, published series, progress, repeat label, program) into one function wrapped in React's `cache()`. "Hoy" uses it for the banner and for which layout to show; `getTodayContent` builds on it and keeps its return type and its `null`, so `/portal/booking` does not change. *Alternative:* make `getTodayContent` return a partial object; rejected because every caller that checks `!content` would change meaning silently.

**D3 — One decision for what "Hoy" shows.** A pure helper takes the program, the day's content and the pillars, and returns one of: the workout, a list of buttons, or empty. It owns "has content" (at least one block), the order and the labels. The "Sin actividades" text is one exported constant shared by "Hoy" and "Semana". Pages and links do not repeat those rules. Which programs have pillars also stays in one place: the set that was in `pillars.ts` moves beside the shared list (D4), because this helper is pure and `pillars.ts` is server-only.

**D4 — One pillar list.** `PILLARS` moves to a shared module used by the admin and by D3 for the order. A key missing from the list sorts last and is still shown, so a future key added to the DB `CHECK` (migration 004) cannot make a pillar disappear. `getCurrentMonthPillars` stops ordering by `sort_order`.

**D5 — The workout is one component in two places.** `TodayView` becomes the workout view, renamed `WorkoutView`, with the "Hoy" back link (activity page) or the banner (Strong & Fit). The name `TodayView` passes to the new "Hoy" with the buttons. The form key (`todayFormKey`) goes on both pages. If the day changes and the new day has no activity, the page's own redirect sends the client to "Hoy", which is what the "Ver el de hoy" button needs.

**D6 — The way back is a link to `/portal/today`, not browser history.** It works when the page was opened from "Semana" or a saved link. Same pattern as "Volver al historial", with a 44px target.

**D7 — `/portal/pilares` stays as a redirect.** It is one line, and clients may have it bookmarked. The graduated check runs before it, in the middleware.

**D8 — Reopening the form never shows less than the client left.** Added during implementation: the check in task 5.3 showed a blank form over a saved log, because the page was rendered before the save finished and the later refresh does not reach a mounted form. Typing in that blank form would then overwrite the log. The form now keeps, in the tab's memory, what it last sent for that subscription, day and date, and the save returns the log's `updated_at`. On opening, the form uses its own copy only while the server's log is missing or older than it; otherwise the server's log wins, so edits from another device are still seen. If the last save was never confirmed, the copy is used only while the server still has the log version it was based on, and the reopened form then sends it again. *Alternatives:* a delay on leaving, rejected by the risk below; refilling an untouched form when the refresh arrives, rejected because the client can type during that second.

## Risks / Trade-offs

- [The client goes back to "Hoy" and reopens the activity before the last save finishes, and sees the form without it] → The save already runs on unmount and refreshes when done. The window is the same as today when switching tabs, but this flow makes it more common, so it is checked at runtime (tasks 5.3). **It did show stale data; D8 is the revision.** If it shows stale data, stop and revise this design instead of adding a delay.
- [Nine variants show "Sin actividades" four days a week in the demo] → Expected, and stated in the proposal. It is content for Aura to add.
- [One more tap to reach the workout] → Requested. "Semana" links straight to it.

## Migration Plan

No data or configuration change. Rollback is reverting the PR.
