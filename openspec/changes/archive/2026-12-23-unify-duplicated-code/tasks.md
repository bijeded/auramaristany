# Tasks

Start after `protect-deletes-and-bookings` has merged. Part A is groups 1 to 3 and part B is group 4; B can be dropped.

## 1. Rules behind data and access

- [x] 1.1 Add tests that an unpublished month gives no content in Hoy, the week and the pillars. Verify that they pass on today's code.
- [x] 1.2 Create the function from D1, use it in the three places and remove the repeated row types in `lib/content/queries.ts`. Verify that 1.1 still passes, and fails if the `published` filter is removed.
- [x] 1.3 Extend `__tests__/delete-routes.test.ts` with the 401 and 403 answers of the three admin routes. Verify that they pass on today's code, then use `requireAdmin()` per D3 and verify that they still pass.

## 2. Saving content

- [x] 2.1 Write a failing test for the shared block function (order, HTML cleaned only in text blocks), then create it and use it for days and pillars. Verify that it and the existing save tests pass.
- [x] 2.2 Write a failing test that the helper from D2 calls `rpc` with its client as receiver, then create it and use it in the five places. Update rule 10 in `CLAUDE.md`. Verify that the test passes and that `as unknown as { rpc` remains only in the helper and in `stripe-handlers.ts`.

## 3. Screens

- [x] 3.1 Make `WorkoutView` use `BlockView` per D4. Verify with a test that renders every block type in both.
- [x] 3.2 Use the existing question type, YouTube helper and weekday label, and create the short-date helper test-first. Verify with `npx tsc --noEmit` and the tests.

## 4. Waits and data

- [x] 4.1 Run the reads together in the portal layout, `getHistoryLog` and `getDayWithBlocks`. Verify that existing tests pass and that a missing or foreign record still gives "not found".
- [x] 4.2 Limit the client list to the newest record per client per D5. Verify with a read-only query that every client's date matches today's.
- [x] 4.3 Remove `"use client"` from the four components. Verify that the build passes and note the change in size of each page.

## 5. Verification

- [x] 5.1 Run `npx tsc --noEmit`, `npm run lint`, `npm run test:run` and `npm run build`. Verify that all pass.
- [x] 5.2 In the built-in browser, compare with `main` at desktop size and at 375px, without saving: Hoy, the activity, the week, the pillars, a history day, messages, the admin client list and client detail, and the day and pillar editors. Verify that they look and read the same.
- [x] 5.3 Save a day and a pillar against a disposable local database, never the live demo. Verify that reopening each shows what was saved.
- [x] 5.4 Run `/security-review` and `/code-review`. Verify that each finding is fixed, or dismissed with a reason in the PR body.

## 6. PR handoff

- [x] 6.1 Open the PR `refactor: keep one copy of each shared rule` from `task/unify-duplicated-code`. The body gives the silent-defect flag (**yes: reads behind RLS, a type tied to a DB CHECK**). Squash-merge on green CI and verify that Production deployed it.

## Workflow follow-up

- Archive with `/openspec-archive-change` on `chore/archive-unify-duplicated-code`. There are no specs to sync.
