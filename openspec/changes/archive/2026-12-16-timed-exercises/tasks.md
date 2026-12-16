# Tasks

## 1. Target of an exercise in the portal

- [x] 1.1 Write failing tests in `__tests__/sets-reps-label.test.ts` for `describeTarget`, the log box heading and the repetitions placeholder: timed under and over a minute, stale `reps`, no `work_seconds`, and every existing counted case. Then implement them in `lib/content/sets-reps-label.ts` until they pass.
- [x] 1.2 Add `work_seconds?` to the exercise types and move the three portal surfaces to the new helpers. Verify with a component test per surface that a timed exercise shows "3 series", "Actividad 45 seg" and the rest as separate items, and with a search that nothing in `components/` reads `reps` directly except the editor.
- [x] 1.3 In `scripts/history-db.ts`, stop passing `reps` for timed exercises. Verify with a test in `__tests__/history-refresh.test.ts` that a timed exercise with a leftover "45" does not produce 45 logged repetitions.

## 2. Capturing in the admin

- [x] 2.1 Write failing tests for `lib/admin/exercise-target.ts` (options, new-exercise defaults, change to timed with "45" and with "10 a 12", change back), then implement it until they pass.
- [x] 2.2 Add the choice to `ExerciseListBlockEditor`, with "Actividad (seg)" or "Repeticiones" according to it and a tap target of at least 44px. Verify with a component test that only one field shows and that a new exercise starts at 45 seconds.
- [x] 2.3 Write failing tests in `__tests__/content-validation.test.ts` for missing, zero, decimal and above-3600 seconds, with and without a name, and for an exercise without `work_seconds`. Then extend `validateBlock` until they pass.
- [x] 2.4 Write failing component tests for `DayEditorForm` and `PillarEditorForm`: a refused block shows the error, does not navigate and writes nothing, a server error stays in the editor, and a retry of a new day reuses its id. Then fix both forms until they pass.

## 3. Content already captured

- [x] 3.1 List the exercises in Mes 1 of Esencial Principiante and back up their blocks in `.tmp-demo-content-backup-2026-12-16/`. Verify that the copy holds the same number of blocks as the query.
- [x] 3.2 Set `work_seconds` to 45 on those with 3 series, "45" and 30 seconds of rest. Verify against the database that the expected number changed, that the rest of each block is identical to the backup, and that no other day changed. Report any exercise that did not match.

## 4. Integration checks and handoff

- [x] 4.1 Run `npx tsc --noEmit`, `npm run lint`, `npm run test:run` and `npm run build`, all passing.
- [x] 4.2 In the built-in browser against the real content: a client's workout day at 375px, and the admin editor at desktop size, where it is used. Verify the wording, that nothing overflows, and that the editor changes between the two kinds. Do not save any of Aura's days. The maintainer signs in. Future days only show their title, and past days need a log that no client has, so those two wordings are covered by the component tests.
- [x] 4.3 Run `/code-review` before the PR, because several screens depend on one optional field. Fix or dismiss each finding with a reason.
- [x] 4.4 Open the PR, stating that it touches no silent-defect surface, that `/code-review` ran, and when the content was converted. Squash-merge it on green CI.
- [x] 4.5 After the merge, query Mes 1 again and verify that the converted exercises are still timed.

## Workflow follow-up

- Archive the change in its own PR, with the spec sync.
