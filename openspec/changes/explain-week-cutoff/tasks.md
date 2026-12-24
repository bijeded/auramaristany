# Tasks

## 1. Choosing the note

- [x] 1.1 In `__tests__/week-note.test.ts`, write failing tests for a pure function that takes the number of days shown and the subscription's `status`, `cancel_at_period_end`, `completed_at` and `current_period_end`, and returns the text or `null`. Cover: 8 days gives no note for any state; 7 days and 1 day give the renewal note for `active`, `trialing` and `past_due`; a cancelled subscription; a finishing one, which also has `cancel_at_period_end` set; an end time of 19:00 in Mexico City. Verify that they fail because the function does not exist.
- [x] 1.2 In `lib/content/access.ts`, name the window size as an exported constant and use it in `getUpcomingDayKeys`. Verify that `__tests__/upcoming-day-keys.test.ts` passes unchanged.
- [x] 1.3 Create the function in `lib/content/week-note.ts`. It gets the state from `deriveCancellationState` (rule 13), the date from `longDateLabel(mexicoDay(...))` (rule 22), and compares against the constant from 1.2. Verify that 1.1 passes.

## 2. Showing the note

- [x] 2.1 Update `__tests__/published-month.test.ts` to expect the rows and the note from `getWeekCalendar`, and still `null` for an unpublished month. Verify that it fails on today's code.
- [x] 2.2 In `getWeekCalendar`, add `status`, `cancel_at_period_end` and `completed_at` to the existing subscription select, typed from `lib/supabase/types.ts` (rule 8), and return the rows with the note. Do not add a query. Verify that 2.1 passes.
- [x] 2.3 In `__tests__/portal-navigation.test.tsx`, add failing tests: `WeekView` shows a note it is given as text and not as a link, shows nothing without one, and shows none next to the "Tu nueva serie…" message. Then pass the note through `app/portal/semana/page.tsx` and render it below the list in `WeekView`, using `var(--gris-texto)` because `--gris-suave` on white is under 4.5:1. Verify that the tests pass.

## 3. Verification

- [x] 3.1 Run `npx tsc --noEmit`, `npm run lint`, `npm run test:run` and `npm run build`. Verify that all pass.
- [x] 3.2 In the built-in browser, at 375px and at desktop size, open `/portal/semana` on a local server with a throwaway local database built from the migrations, never the demo: the login page sends passwords to whichever Supabase project the app points at. With `DEV_DATE=2026-12-24` and four made-up clients, verify the text, the date and that the note wraps cleanly: renews on 27 December (3 days, renewal note); cancelled, ends on 28 December at 19:00 in Mexico City (4 days); finishing, ends on 29 December (5 days); renews on 6 January (8 days, no note).
- [x] 3.3 Run `/code-review`. Verify that each finding is fixed, or dismissed with a reason in the PR body.

## 4. PR handoff

- [ ] 4.1 Open the PR `feat(portal): explain why the week list stops at the renewal date` from `task/explain-week-cutoff`. The body gives the silent-defect flag (**yes: cancellation state**) and says that `/code-review` ran. Squash-merge on green CI and verify that Production deployed it.

## Workflow follow-up

- Archive with `/openspec-archive-change` on `chore/archive-explain-week-cutoff`, syncing the delta into `openspec/specs/portal-week-calendar/spec.md`. That spec's Purpose is still a "TBD" placeholder: write a real one in the same PR.
