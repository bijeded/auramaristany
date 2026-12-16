# Tasks

Work on branch `task/portal-day-mexico-time`, cut from an up-to-date `main` that includes PR #94 (`progress-log-per-date`). `tsc` fails between groups 2 and 4 on purpose: its errors are the list of call sites left to update.

## 1. Calendar day module

- [x] 1.1 Write failing tests in `__tests__/calendar-day.test.ts` for `mexicoDay` (17:59, 18:00 and 23:59 Mexico City time, 00:00 the next day, a `+00:00` string, a date under the old daylight saving), `storedDay` (plain date, midnight-UTC timestamp, neither shifted) and `addDays` (month and year ends). Verify they fail because the module does not exist.
- [x] 1.2 Create `lib/calendar-day.ts` per design decision 1 and verify the tests pass under both `TZ=UTC` and `TZ=America/Mexico_City`.

## 2. "Today" and the content grid

- [x] 2.1 Update `__tests__/server-today.test.ts`: the existing `DEV_DATE` and production-guard cases move to `serverNow()`, and new failing cases expect `serverToday()` to return Monday at 19:30 Mexico City time on a Monday. Split the function per design decision 2 and verify the file passes.
- [x] 2.2 Add failing tests to `__tests__/content-access.test.ts` for the evening subscriber in design.md's table (all three moments). Change `toDayOfWeek` and `getCurrentDayKey` to take a `CalendarDay` and convert the period start, replace the tests that assert UTC weekdays, and verify the file passes.
- [x] 2.3 Add failing tests to `__tests__/upcoming-day-keys.test.ts`: on the period end date one row is returned, today's, and evening period bounds cut on the Mexico City date. Replace the "returns an empty list when today is on/after period end" case, change `getUpcomingDayKeys` per design decisions 3 and 4, and verify the file passes.
- [x] 2.4 Update `getTodayContent` and `getWeekCalendar` in `lib/content/queries.ts`, the period filter in `lib/content/history.ts`, and `getBookingState` in `lib/content/booking-queries.ts`. Verify `npx tsc --noEmit` reports no errors in `lib/content/`.
- [x] 2.5 Add failing tests to `__tests__/progress-route.test.ts` with the clock at 19:30 Mexico City time: that day's date is accepted with `isCurrentDay: true`, the day before is accepted with `false`, and the next day's date (the UTC one) gets 409. Add one at 00:05 for a form opened the day before. Update the route, and make `isAcceptedLogDate` in `lib/content/log-date.ts` take a `CalendarDay` and use `addDays`. Verify both files' tests pass.
- [x] 2.6 Remove the comments in `lib/content/log-date.ts` and the progress route that describe the 18:00 rollover and D37 as pending. Verify a search for `D37` in `app`, `lib`, `components` and `hooks` returns nothing.

## 3. Automated messages

- [x] 3.1 Add failing tests to `__tests__/notice-rules.test.ts`: an evening subscriber's booking reminder fires on her first visible day of the window, her first evening counts as inside the period, and her `period_key` carries the Mexico City start date. Pass a `CalendarDay` through the rules, convert `current_period_start`, and verify the whole file passes, including the existing day-1 and days 29–31 regressions.
- [x] 3.2 Update `app/api/cron/automated-messages/route.ts` to read the clock once, passing the moment to `getNoticeCandidates` and its day to the rules. Verify `npx tsc --noEmit` reports no errors in `lib/cron/` or `app/api/cron/`.

## 4. Writers and date labels

- [x] 4.1 Store the Mexico City day in `taken_at` (`app/api/portal/photos/route.ts`) and `enrollment_date` (`lib/webhooks/stripe-handlers.ts`). Cover the enrollment date with a failing test first in `__tests__/webhooks.test.ts`, at an evening moment. Verify it passes and that the existing `invoice_date` assertions are unchanged.
- [x] 4.2 Add failing tests to `__tests__/date-helpers.test.ts`: `weekdayLabel` at 19:30 Mexico City time, and an invoice dated midnight UTC labeled as that same day. Make the label helpers take a `CalendarDay` per design decision 5 and verify the file passes.
- [x] 4.3 Update the portal callers: the seven page headers, `SubscriptionCard`, `CancelSubscriptionSection`, `AgendarBlock`, `booking/page.tsx`, `PaymentHistory`, `PhotosTab`, `MessagesList` and `messages/[id]/page.tsx`. Verify `npx tsc --noEmit` reports no errors under `app/portal` or `components/portal`.
- [x] 4.4 Update the admin callers: the `nextChargeCell` helper (with a failing evening-renewal test first in `__tests__/clients-helpers.test.ts`), `ClientsTable`, `ClientDetailTabs`, `ClientPhotosTab`, `MessagesAdmin`, `PaymentsTable`, the clients page, and the dashboard heading and recent payments. Verify `npx tsc --noEmit` passes for the whole repo.
- [x] 4.5 Search `app`, `lib`, `components` and `hooks` for `toISOString().split`, `toISOString().slice`, `.slice(0, 10)`, `.split("T")` and `toLocaleDateString`/`toLocaleString` on dates. Verify each remaining hit is a declared non-goal or a plain date, and list them in the PR body.
- [x] 4.6 Verify `lib/admin/finance-helpers.ts`, `lib/admin/finance-queries.ts` and `invoiceRecord` have no diff, and that `__tests__/finance-helpers.test.ts` passes unmodified.

## 5. Demo seed

- [x] 5.1 Update `__tests__/history-seed.test.ts` for the new `getCurrentDayKey` signature, with a failing case where `planHistory` gets a period anchored at noon UTC and each log's cell matches the portal's. Update `scripts/history-seed.ts` and verify the file passes.
- [x] 5.2 Anchor `TODAY` in `scripts/seed-demo.ts` per design decision 6. Verify with the script's dry run, which writes nothing, that the printed run date is Mexico City's day and that periods print as before. If it is before 18:00 in Mexico City, also check the evening case with a faked clock in a test.

## 6. Decision record

- [x] 6.1 Write `docs/adr/0007-platform-calendar-day-is-mexico-city.md`: the decision, why both sides of the comparison move, why invoice dates are never converted, and the rejected options from design.md. Verify ADR 0002, which names `getCurrentDayKey`, still reads correctly and amend it if not.
- [x] 6.2 Add review rule 22 to `CLAUDE.md`, as worded in design decision 7, with a pointer to ADR 0007. Verify no existing rule is renumbered.

## 7. Verification

- [x] 7.1 Run `npx tsc --noEmit`, `npm run lint`, `npm run test:run` and `npm run build`, plus the test suite once under `TZ=UTC` and once under `TZ=America/Mexico_City`. Verify all pass.
- [x] 7.2 Query the real database, read-only, for the `is_active` value of both rows in `automated_messages` and the row count of `automated_notices`. Verify both rules are off and the ledger is empty. If not, stop and revise the plan before merging.
- [x] 7.3 With a throwaway read-only script, not committed, load the real access-granting subscriptions and print each client's grid cell, renewal date and Semana row count under the old and new code, at 10:00 and 19:30 Mexico City time. Verify every difference is explained by this change or by the seed's midnight-UTC periods.
- [x] 7.4 Run the cron route locally with `?dryRun=1` before and after the change, at the same hour. Verify the `candidates` counts match and that any difference in `byRule` is explained. Never run it without `dryRun`.
- [x] 7.5 After 18:00 Mexico City time, open the Preview as a seeded client. Verify Hoy, Semana and the other headers show that same day. In Ajustes and the admin payments table, verify the payment dates match each other. Then save one exercise in Hoy as a seeded client with no log for that day, reload, and verify the save is accepted and still there, dated that day in Historial. If no evening check is possible before merge, say so in the PR. **Done 2026-12-15 from 18:07 Mexico City time, on production after the merge instead of the Preview, by the maintainer's choice. All passed, except that the single-message header was not opened in a browser: the demo has no messages. The save was made as Verónica Salas, whose account keeps that log.**
- [x] 7.6 Run `/security-review`, since the diff touches a webhook handler and service-role code. Verify each finding is fixed or dismissed with a reason in the PR body.
- [x] 7.7 Open the PR. Verify its body states whether the final diff touched a silent-defect surface listed in `CLAUDE.md` (the plan expects none), flags that calendar-day conversions are the same kind of silent risk, and carries the results of 7.2 to 7.5. Merge it before 18:00 Mexico City time (see design.md, Risks). **Done: PR #96, merged 2026-12-15 at 12:12 Mexico City time. Its body says 7.5 was still pending.**

## Workflow follow-up

- After the merge, archive from `chore/archive-portal-day-mexico-time`, accept the spec sync, and delete D37 from `BACKLOG.md`.
- Add the two items this change leaves out to the backlog if they are still wanted: the revenue month cutoff in Mexico City time, and the UTC date written to `invoice_date`.
- Optional, maintainer's call: reseed the demo so seeded renewal dates line up again. It resets the demo data, including the three clients backed by Stripe test subscriptions. L6 makes it unnecessary.
