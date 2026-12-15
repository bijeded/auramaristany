# Design

## Context

See proposal.md → Why for the defect and its reproduction. The current path:

1. `getTodayContent` computes today with `serverToday()` (UTC on Vercel), resolves the program day, and reads the log by `profile_id + program_day_id + log_date`. It already returns the date as `effectiveDate`, which the form ignores.
2. `useProgressForm` initializes its state once from `existingLog`. 1.5 s after each edit it posts `dayId` and the **whole** form.
3. The route derives the user and subscription. `upsertProgressLog` computes the date again and upserts on `profile_id,program_day_id`.
4. On success the hook calls `router.refresh()`. It exists to keep the Router Cache from serving a blank form on return, but after a rollover it also delivers the next day's content to the live form.

The read identifies a log by three columns, the write by two. Two date computations, one at open and one at save, make the rollover visible.

Constraints: Supabase is one database shared by local, Preview and Production, so a migration takes effect before or after the code that needs it, never with it. CI never touches the database.

## Goals / Non-Goals

**Goals:**
- One identity for a log, `(profile_id, program_day_id, log_date)`, used by the constraint, the read and the write.
- One date per form, computed when the content is loaded.
- No moment during the rollout when a save can overwrite, and no moment when ordinary saves fail.

**Non-Goals:**
- Defining "today" (D37).
- Offline queueing, retries, or merging edits from two devices. The last save of a given day and date still wins.

## Decisions

### D1 — Uniqueness is `(profile_id, program_day_id, log_date)`

Existing rows cannot violate it: they are already unique on a subset of the columns, and `log_date` is `not null`.

*Alternatives:*
- **`(profile_id, log_date)`, one log per date.** Rejected: a date can legitimately hold two program days, for example after an admin changes the content or when D37 moves the day boundary, and the second would overwrite the first.
- **Add the billing period or `content_loops` to the key.** Rejected: days 29–31 repeat *inside* one period, which is the most common case.
- **Give days 29–31 their own cells.** Rejected: a content-model change that leaves repeated rungs broken.

### D2 — The form carries its date, and the server bounds it

`getTodayContent` already returns `effectiveDate`. The hook sends it as `logDate`, and `upsertProgressLog` writes the date it is given instead of computing one. The route checks it with a pure helper in `lib/content/log-date.ts`, comparing calendar strings against `serverToday()`:

- today or the previous calendar day → save, `200 { id, isCurrentDay }`
- any other well-formed date → `409`, nothing written
- missing or malformed → `400` from zod

The one-day allowance is what lets an evening session finish. It is bounded because without a limit a phone tab left open since Monday, used on Thursday, would overwrite Monday's log with Thursday's workout, which is the defect being fixed.

The bound protects data integrity. It is not an access control: RLS already lets a client write their own logs, and identity still comes from `getUser()` (rule 2).

*Alternatives:*
- **Server date at save time (today's behavior).** Rejected: case B, two logs per evening session.
- **Update by log id once the first save returns it.** Rejected: the first save still needs a date, and two saves in flight before the id arrives would still insert twice.
- **An allowance in hours.** Rejected: it needs a timestamp of when the form was opened, for little gain over a calendar day.

**Accepted consequence:** a Monday form still open on Tuesday edits Monday's log. The form is labelled as Monday's and shows Monday's entries, so this is an edit of that log, not a loss.

### D3 — Form state is bound to its day and date

`app/portal/today/page.tsx` renders `TodayView` with `key={`${day.id}:${effectiveDate}`}` (a constant when there is no content). If the content changes day, React mounts a new form from that day's log instead of reusing the old state (case C).

Mounting a new form would drop an edit still waiting on the 1.5 s debounce, so the hook's unmount cleanup sends a pending save instead of only clearing the timer. The hook's `dayId` and `logDate` cannot change during its lifetime, so that save always goes to the right log. With no pending edit, nothing is sent. This also fixes edits lost when leaving Hoy within 1.5 s of typing.

*Alternative:* reset state in an effect when `dayId` changes. Rejected: there is a render in between with mixed state, and every field added later must be remembered in the reset.

### D4 — No refresh while a form outlives its day

When the response says `isCurrentDay: false`, the hook does not call `router.refresh()`, because that would replace the workout in progress with the next one. It records that a refresh is owed and calls it on unmount, so the Router Cache still cannot serve an old form on return. When `isCurrentDay: true`, it refreshes as today.

On `409` the hook sets a distinct `stale` status and does not refresh. The status bar shows the notice and a "Ver el de hoy" button (≥48px) that calls `router.refresh()`; D3's key then mounts today's form. Copy: "Este entrenamiento es de otro día y tu cambio no se guardó."

*Alternative:* refresh automatically on `409`. Rejected: what the client just typed would vanish without explanation.

⚠ `router.refresh()` from an unmount cleanup is the one behavior here that tests with a mocked router cannot prove. Task 5.2 checks it in a browser. If it does not clear the cached page on Next 14.2, revise this decision with `/opsx:update` rather than dropping the refresh.

### D5 — Readers need no change

Every reader was checked for an assumption of one log per program day:

| Reader | Result |
|---|---|
| `getHistoryList` (`history.ts`) | One item per row, keyed by log id. Exercise totals are looked up per day id and shared correctly by two logs. |
| `getHistoryLog` | Reads by log id. |
| `getPerformanceData` / `buildPerformanceSeries` | Groups by exercise and date. A repeated day becomes a second point; today the earlier point disappears. |
| `getClientDetail` (`clients-queries.ts`) | One table row per log, ordered by date. |
| Clients list and `notice-queries.ts` | Use only the latest `log_date`. The inactivity rule is unaffected. |
| `deleteSeries` (`seriesActions.ts`) | Deletes by `program_day_id`, so it removes every date. |
| `scripts/history-seed.ts` | Inserts one log per date and never reaches days 29–31. |

Volume stays at about one row per client per training date.

### D6 — This change ships before D37

D37 redefines "today"; this change makes each log's date come from one place, the loaded content. With this first, D37 changes how that date is computed and the save path follows. In the other order, D37 would have to change the save-time date computation that this change deletes, and overwriting would continue in the meantime.

What D37 must keep: the route's "today" and `effectiveDate` move together. If only one moves, valid evening saves are refused as out of date. Until D37 ships, the rollover is at 18:00 in Mexico, and D2–D4 are what keep it from splitting or mixing sessions.

### D7 — `uuidLike` moves to a shared module

The route needs the validator that `lib/admin/seriesActions.ts` keeps private, and a `"use server"` file can only export async functions. It moves with its comment to `lib/validation/uuid-like.ts`, and both import it. `z.string().uuid()` would reject seeded ids (rule 4).

## Risks / Trade-offs

- **Dropping the old constraint before the new code is live would make every save fail**, because the old upsert names that constraint as its target → two migrations, in the order below.
- **Between the deploy and 025, saving a repeated program day fails** against the old constraint and the form shows an error → nothing is overwritten, ordinary saves work, and the window is the few minutes until 025.
- **The old code cannot come back after 025.** It needs a constraint that cannot be recreated once a repeated day exists → run 025 only after the production smoke check, and fix forward after that.
- **Tabs opened before the deploy send no date** and get `400` until reloaded → acceptable while the demo has no real clients.
- **Two tabs on the same day and date** still overwrite each other → existing behavior, out of scope.

## Migration Plan

1. **024, before merge:** add `progress_logs_profile_day_date_key unique (profile_id, program_day_id, log_date)`, keeping the old constraint. The code in production is unaffected.
2. Verify 024 on the real database and the new code locally against it.
3. Merge; wait for the Production deployment to be ready; check an ordinary save.
4. **025, after the deploy:** drop `progress_logs_profile_id_program_day_id_key`. Both files are in the same PR, whose body states that 025 is applied after the deploy.
5. Verify a repeated program day keeps both logs.

**Rollback:** before step 4, revert the PR; the extra constraint is harmless. After step 4, fix forward.
