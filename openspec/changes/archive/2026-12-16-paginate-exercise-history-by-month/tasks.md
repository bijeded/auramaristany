# Tasks

## 1. Month logic

- [x] 1.1 Write failing tests for a pure helper that takes the history items and a requested month and returns the month to show, its items, and the nearest earlier and later months with workouts. Cover: latest by default, skipped empty months, both ends, a single month, no workouts, a malformed month, a month without workouts, and 30 November versus 1 December. Verify they fail because the helper doesn't exist.
- [x] 1.2 Implement the helper in `lib/content/`, reusing `monthKey`, and verify the tests from 1.1 pass.

## 2. History list

- [x] 2.1 Check the current Next.js docs (context7) for changing a query parameter without a server round trip or a new browser history entry, and for what the back button restores. Verify by noting the approach used in the PR.
- [x] 2.2 Write failing component tests for the list: opens on the latest month, moves with "Mes anterior" and "Mes siguiente", disables at the ends, hides the controls with one month, and leaves the chart's exercise and metric alone. Verify they fail.
- [x] 2.3 Show one month at a time in `PerformanceTab`, with the month name from `monthLabel`, 48px icon buttons, accessible names, an announced month name, and the month kept in the address. Colors come from tokens. Verify the tests from 2.2 pass.
- [x] 2.4 Point "Volver al historial" in `HistoryDayView` at the workout's own month, and verify with a test that a workout dated 10 November links to November.

## 3. Integration checks

- [x] 3.1 Run `npx tsc --noEmit`, `npm run lint`, `npm run test:run` and `npm run build`, and verify all pass.
- [x] 3.2 Check it in the built-in browser at about 375px, signed in as Paulina Escobar, who has workouts in October, November and December 2026. The maintainer types the password. Verify: opens on December; back to November and October; "Mes anterior" disabled on October; both ways of returning from a workout; the chart unchanged; the longest month name fits on one line. Read-only: nothing is saved or deleted.
- [x] 3.3 Open the PR. State that the diff touches no silent-defect surface and whether `/code-review` ran, and verify CI is green before merging.

## Workflow follow-up

- After the merge, archive the change and sync the delta spec in its own PR, `chore/archive-paginate-exercise-history-by-month`.
