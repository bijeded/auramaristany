# Tasks

Groups 1 to 4 are independent; any of them can be dropped.

## 1. Days (A1, A2)

- [x] 1.1 Rewrite the fake client in `__tests__/day-clone.test.ts` so that it can hold rows and fail a chosen call. Add tests for deleting a logged day, a failed overwrite, a failed block copy, a failed source read and a week with one logged day. Verify that each fails on today's code for its stated reason.
- [x] 1.2 Change `deleteDay` per D1. Verify that its tests pass.
- [x] 1.3 Change `cloneDay` and `cloneWeek` per D2 to D5. Verify that all of 1.1 passes.
- [x] 1.4 Make `DayCellMenu` and `CloneWeekButton` offer to overwrite only when the destination is occupied. Verify with a component test for each: a generic error shows an alert and no overwrite question.

## 2. Clients (B)

- [x] 2.1 In `__tests__/delete-routes.test.ts`, add tests where reading subscriptions, reading photos and removing files each fail. Verify that they fail today because the client is deleted.
- [x] 2.2 Return a generic 500 in the three cases before deleting. Verify that 2.1 passes.

## 3. Bookings (C)

- [x] 3.1 Add tests for the Calendly route covering every scenario of the `portal-booking` delta. Verify that those for failures and event order fail on today's code.
- [x] 3.2 Implement D6 and D7. Verify that 3.1 passes and that no log or response contains the email.
- [x] 3.4 Fix the review findings, test-first: match the email by equality (D8), and check a week for records one row per day so the 1000-row limit cannot hide one. Verify that the new tests fail first.
- [x] 3.3 Update the decision and consequences in ADR 0001. Verify that `grep -rn "update-only\|residual" docs/adr` finds no outdated statement.

## 4. Error texts (D)

- [x] 4.1 Add tests that a failed photo upload, a failed photo insert and a failed cleanup return generic text. Verify that they fail today, then use `logAndGeneric` and verify that they pass.
- [x] 4.2 Add the two smaller cases from the non-goals to `BACKLOG.md`. Verify that its index matches its sections.

## 5. Verification

- [x] 5.1 Run `npx tsc --noEmit`, `npm run lint`, `npm run test:run` and `npm run build`. Verify that all pass.
- [x] 5.2 Runtime check against a disposable local database in Docker with this repo's migrations, never the live demo. Verify there: deleting and overwriting a logged and an unlogged day, a failed block copy, and signed Calendly events in the orders of the delta spec. If the local database cannot be set up, stop and say so instead of using the live one.
- [x] 5.3 In the built-in browser, against that local database, check the day grid at desktop size and at 375px: the messages for a logged day, copying a day and copying a week. Verify that the texts are readable and correct.
- [x] 5.4 Run `/security-review` and `/code-review`. Verify that each finding is fixed, or dismissed with a reason in the PR body.

## 6. PR handoff

- [ ] 6.1 Open the PR `fix: stop failed database calls from losing content, clients and bookings` from `task/protect-deletes-and-bookings`. The body gives the evidence from 5.2 and the silent-defect flag (**yes: booking status, reads behind RLS**). Squash-merge on green CI and verify that Production deployed it.

## Workflow follow-up

- Archive with `/openspec-archive-change` on `chore/archive-protect-deletes-and-bookings`, syncing the three delta specs.
