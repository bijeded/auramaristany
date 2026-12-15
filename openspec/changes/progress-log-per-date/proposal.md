# Proposal

## Why

When a client meets the same program day a second time, saving replaces what they logged the first time. `progress_logs` holds one row per client and program day (`unique(profile_id, program_day_id)`, migration 001, never changed since). The save upserts on that pair and writes today's `log_date`. The form only looks for a log dated today, so it opens blank, and the first autosave then replaces the old reps, weights and notes and moves the row to the new date.

This affects every client, nearly every month. Days 29–31 of a billing period are clamped to week 4, so they resolve to the program day of exactly a week earlier: three days in a 31-day month, two in a 30-day month. Repeating the last rung (`content_loops`) or subscribing again to the same variant revisits whole months. Overwritten history cannot be recovered, so this must land before real clients do.

**Reproduced 2026-12-15** by running the real `getTodayContent` and `upsertProgressLog` against an in-memory SQL table with the same constraint (not the live database; task 1.1 confirms the constraint there):

| Case | Result |
|---|---|
| **A.** Period starts Dec 1. Log on Dec 22, then open and save on Dec 29 | Both dates resolve to week 4 · martes. The form opens with no log, and after one save the only row is dated Dec 29 with the new note. The Dec 22 workout is gone. |
| **B.** One form saved at 23:50 and 00:10 UTC, with `log_date` simply added to the constraint | **Two** logs for one session. With today's constraint the single row moves to the next date instead. |
| **C.** The page refreshes after a save once the day has rolled over | The live form keeps Monday's entries but takes Tuesday's day id, so the next autosave writes Monday's notes and exercises into Tuesday's log. |

B and C matter because the day rolls over at 00:00 UTC, which is 18:00 in Mexico: an ordinary evening workout crosses it. Adding `log_date` to the constraint and nothing else would trade lost logs for duplicated ones.

## What Changes

- A progress log is identified by client, program day **and date**. Meeting a program day again on another date creates a new log and leaves the earlier one as it was.
- The Hoy form saves to the date it was opened for, instead of the server's date at the moment of each save. One session stays one log when the day rolls over.
- The server accepts that date only when it is today or the day before. A form left open longer is refused, and the client sees an explanation and a button to open today's workout.
- After a rollover the form stays on the workout in progress instead of switching to the next day's after a save.
- A form never carries its entries into another program day. An edit still waiting to be autosaved when the form closes is saved to the day it belongs to.
- The save endpoint validates its body with zod. It has no validation today, and it now receives a date from the browser.

**Non-goals**
- **No change to which day is "today".** Moving it from UTC to Mexico time is D37. Both changes touch `lib/content/queries.ts`, so they ship one after the other, **this one first** (design → D6).
- No change to the week-4 clamp or to what repeats: days 29–31 still show week 4 again.
- No recovery of logs already overwritten; the data no longer exists.
- No prefill or comparison with the earlier log. A repeated day opens blank, as now, and the earlier log is in Historial.
- No change to how readers present logs, to `exercises_done`, or to RLS on `progress_logs`.

**Sensitive surface: yes — migrations** (two, on a table that holds client data). `/security-review` is required before the PR. **Fan-out: none.** The cron reads only the latest `log_date`, and no email or backfill is involved.

**Review rules touched:** 2 (identity and subscription still come from the server; only the date is accepted from the browser, and it is bounded), 3 (RLS-aware client, policy unchanged), 4 (zod on the endpoint, with the shared `uuidLike`), 6 (save errors stay generic), 11 (migration applied and verified before merge).

## Capabilities

### New Capabilities

- `portal-progress-logging`: how a client's workout log is identified, which date a save belongs to, and what happens when a session crosses the end of the day. No existing spec covers saving.

### Modified Capabilities

_None._ `portal-exercise-display`, `portal-performance-display`, `admin-clients-list`, `automated-messages` and `demo-seed` keep their requirements. Design → D5 records how each reader of the logs was checked.

## Impact

- `supabase/migrations/024_*.sql` adds the new constraint before the deploy; `025_*.sql` drops the old one after it.
- `lib/content/queries.ts` — `upsertProgressLog` takes the date and the new conflict target.
- `lib/content/log-date.ts` — new pure helper for the accepted dates.
- `app/api/portal/progress/route.ts` — body validation, date check, response shape.
- `hooks/useProgressForm.ts`, `components/portal/TodayView.tsx`, `app/portal/today/page.tsx` — form identity, rollover and the out-of-date notice.
- `lib/admin/seriesActions.ts` — `uuidLike` moves to a shared module; no behavior change.
- `__tests__/progress-log.test.ts`, `__tests__/use-progress-form.test.ts`, plus new tests for the helper and the route.
- No environment variables, Stripe, email or cron changes.
