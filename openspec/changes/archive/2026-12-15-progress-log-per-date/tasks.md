# Tasks

Database: project `bgvxaagfnzvzamtxqbkg`, through the Management API, SQL on one line.

## 1. New constraint (before the code)

- [x] 1.1 Read the live state, read-only: (a) `select conname, pg_get_constraintdef(oid) from pg_constraint where conrelid = 'progress_logs'::regclass and contype = 'u'`; (b) `select count(*) from progress_logs where log_date > (created_at at time zone 'utc')::date`, which counts rows already moved to a later date. Verify: (a) returns only `progress_logs_profile_id_program_day_id_key` on `(profile_id, program_day_id)`; if it differs, stop and update the artifacts. Record both results for the PR body.
- [x] 1.2 Write `supabase/migrations/024_progress_logs_unique_per_date.sql`: add `progress_logs_profile_day_date_key unique (profile_id, program_day_id, log_date)`, leaving the old constraint in place. Block-comment header stating why and that 025 follows the deploy. Verify: it is the next number after 023 and no existing migration changed.
- [x] 1.3 Write `supabase/migrations/025_progress_logs_drop_unique_per_day.sql`: drop `progress_logs_profile_id_program_day_id_key`. Header: apply only once the code that upserts on the three columns is live in Production, and why (design → Risks). **Do not apply it yet.** Verify: the file contains only that statement.
- [x] 1.4 Apply 024. Verify (rule 11): query 1.1(a) returns both constraints.
- [x] 1.5 Prove the end state without keeping any change, inside one `begin; … rollback;`: run 025's statement; for one existing log, insert the same client and program day with `log_date + 7` using `on conflict (profile_id, program_day_id, log_date) do update`; then repeat that insert with other notes. Verify: the original row is unchanged, exactly one new row exists, it holds the second notes, and after the rollback the row count and both constraints are as before. Record the output for the PR body.

## 2. Save path (test-first)

- [x] 2.1 Write failing tests for a pure helper in `lib/content/log-date.ts` that decides whether a form date is accepted: today and the previous day yes; two days before, tomorrow, and an impossible date such as `2026-13-45` no; previous day across month end, year end and Feb 29. Then implement it on calendar strings in UTC. Verify: the tests fail first, then pass.
- [x] 2.2 Reproduce the defect in `__tests__/progress-log.test.ts`: `upsertProgressLog` with a `logDate` different from the current date writes that `log_date` and uses conflict target `profile_id,program_day_id,log_date`. Replace the assertion that pins the old target. Then change `upsertProgressLog` to take `logDate` and stop calling `serverToday()`. Verify: the new assertions fail on the current code for that reason, then pass.
- [x] 2.3 Move `uuidLike` and its comment from `lib/admin/seriesActions.ts` to `lib/validation/uuid-like.ts` and import it there. Verify: `npm run test:run -- series-actions` passes unchanged.
- [x] 2.4 Write failing tests for `app/api/portal/progress/route.ts`: no user → 401; missing or malformed `logDate`, or `dayId` that is not uuid-like → 400; a date outside the window → 409; none of these call `upsertProgressLog`; today → 200 with `isCurrentDay: true`; the previous day → 200 with `isCurrentDay: false` and the previous day passed through; a seeded-style id (`00000000-0000-0000-0002-000000000010`) is accepted; `subscriptionId` in the body is still ignored. Then add the zod body schema (unparseable JSON is also 400), the date check against `serverToday()`, and the response field. Verify: the tests fail first, then pass.

## 3. Hoy form (test-first)

- [x] 3.1 In `__tests__/use-progress-form.test.ts`, write failing tests: the payload includes the form's `logDate`; `isCurrentDay: true` refreshes once; `isCurrentDay: false` does not refresh until unmount, then refreshes once; unmounting with a pending edit sends it once with that form's `dayId` and `logDate`; unmounting without edits sends nothing; a `409` sets `stale`, does not refresh, and keeps the entries. Update the existing fetch mocks to the new response shape. Then implement design → D2–D4 in `hooks/useProgressForm.ts`. Verify: the tests fail first, then pass, and the existing kg/lb tests still pass.
- [x] 3.2 Reproduce case C in a component test: render the keyed `TodayView` for Monday, enter a note, rerender with Tuesday's content, mark an exercise done. Assert that Tuesday's payload contains only Tuesday's exercise ids and no Monday note, and that Monday's pending note was sent to Monday. Then pass `effectiveDate` from `TodayView` to the hook and add the key in `app/portal/today/page.tsx`, using one exported function for the key so the page and the test share it. Verify: the test fails without the key, then passes.
- [x] 3.3 Add the `stale` state to `SaveStatusBar`: "Este entrenamiento es de otro día y tu cambio no se guardó." and a "Ver el de hoy" button (≥48px, token colors, `role="status"` on the notice) that calls `router.refresh()`. Verify: a component test finds the text and the button, and clicking it refreshes.

## 4. Review

- [x] 4.1 Run `npx tsc --noEmit`, `npm run lint`, `npm run test:run` and `npm run build`. Verify: all four exit 0.
- [x] 4.2 Run `/security-review` (sensitive surface: migrations, and an endpoint that now takes a date from the browser). Verify: each finding is fixed or dismissed with a reason in the PR body.

## 5. Runtime verification before merge

Local dev server against the real database, as Sofía Ramírez, with `DEV_DATE` simulating the day. Choose a date D in her current period with published exercises and no log on D or D + 1. D, D + 1 and D + 3 must not be rest days. Note the id of every row created, and delete only those rows at the end.

Run as executed: `npm run dev` does not hydrate under the app's CSP (it blocks `eval`, and the problem predates this change), so the checks ran on a local production build with the date shifted inside the server process instead of through `DEV_DATE`. D was 2026-09-22.

- [x] 5.1 With `DEV_DATE=D`, save an entry. Leaving the tab open, restart with `DEV_DATE=D+1` and save again from that tab. Verify: one row, dated D, with the latest contents, and the page still shows D's workout.
- [x] 5.2 From there, go to Semana and back to Hoy. Verify: Hoy shows D + 1's content with no entries from D (design → D4's open point). Then type and open Semana within a second. Verify: the edit is in the log for D + 1.
- [x] 5.3 Open Hoy with `DEV_DATE=D`, then restart with `DEV_DATE=D+3` and type in the open tab at about 375px wide. Verify: the notice and button show without overflow, no row changes, the typed text stays, and the button opens D + 3's content.
- [x] 5.4 Delete the rows created in 5.1–5.3 by id. Verify: Sofía's log count equals the count before 5.1.

## 6. PR, deploy and old constraint

- [x] 6.1 Open PR `fix(portal): keep one progress log per date` from `task/progress-log-per-date`. The body states: when 024 was applied and verified (rule 11), that 025 is applied after the deploy and why, the results of 1.1, 1.5 and section 5, the security-review outcome, and the silent-defect flag: **yes — migrations on a client-data table**. Verify: CI is green, then squash-merge.
- [x] 6.2 When the Production deployment is ready, save an ordinary entry as a demo client on `app.auramaristany.com` and reload. Verify: the entry is still there. If not, revert the PR and do not continue.
- [x] 6.3 Apply 025. Verify: query 1.1(a) returns only `progress_logs_profile_day_date_key`.
- [x] 6.4 Verify the original defect is gone. Locally, as Sofía, pick a week-4 date W (days 22–24 of her period) with a log, and set `DEV_DATE` to W + 7. Verify: the form opens empty; after saving, Historial lists both dates and W's log has its original contents. Delete the row created, by id. Post the result as a PR comment.

## Workflow follow-up

- `chore/archive-progress-log-per-date`: `/opsx:archive` with the delta-spec sync, after 6.4 passes.
- In the same archive PR, add to D37's row in `BACKLOG.md` that the progress route's "today" and the form's date must move to Mexico time together (design → D6).
