# Tasks

## 1. Database

- [x] 1.1 Read the two current `block_type` constraints from the real database (name and values) and write `supabase/migrations/027_cardio_zone3_block_type.sql`, which keeps those values and adds `cardio_zone3` to both. Verify that the file differs from the current constraints only in that value.
- [x] 1.2 Apply the migration and verify it against the real database before merge: both constraints list `cardio_zone3`, and the number of blocks in each table has not changed. Record when it was applied, for the PR.

## 2. One list of block types

- [x] 2.1 Write failing tests in `__tests__/content-validation.test.ts`: `cardio_zone3` is accepted and an unknown type is still refused. Then create `lib/content/block-types.ts` and use it in the validator, `BlockListEditor.tsx`, `lib/admin/queries.ts` and `lib/content/queries.ts`. Verify that the tests pass and that a search finds no other handwritten list.

## 3. Calculator

- [x] 3.1 Write failing tests in `__tests__/cardio.test.ts` for Zona 3 (50 gives 119–136, 45 gives 123–140, an invalid age gives none) and for the position of each zone on the bar. Then move `lib/content/cardio.ts` to one table of zones. Verify that they pass and that the Zona 2 expected values are unchanged.
- [x] 3.2 Write failing component tests for both zones: title, range, age out of range, empty field, independent ages, and an age field identified by its zone. Then turn `CardioZone2Block` into `CardioZoneBlock` with a field of at least 44px. Verify that they pass.
- [x] 3.3 Show the block in `WorkoutView.tsx` and `BlockView.tsx`. Verify with a test per file that a `cardio_zone3` block shows the Zona 3 calculator.
- [x] 3.4 Add "Calculadora Cardio Zona 3" to the editor, with its notice. Verify with a component test that it can be added and that the notice names Zona 3.

## 4. Integration checks and handoff

- [x] 4.1 Run `npx tsc --noEmit`, `npm run lint`, `npm run test:run` and `npm run build`, all passing.
- [x] 4.2 In the built-in browser with the local version: add the calculator to one draft cardio day of Mes 2, save, reopen it and verify that it is stored in its position. The maintainer signs in. Skip the save if Mes 2 is already published by then, and use an empty draft day instead.
- [x] 4.3 Check both calculators at 375px on a temporary local page that is deleted before the commit, because no published day has the new block yet. Verify the ranges, the bar, the field height and that nothing overflows.
- [ ] 4.4 Run `/security-review` (migration) and `/code-review` (silent-defect surface) before the PR. Fix or dismiss each finding with a reason.
- [ ] 4.5 Open the PR, stating that it touches a silent-defect surface (migration, `CHECK`, block type union), that both reviews ran, and when the migration was applied. Squash-merge it on green CI.

## 5. Content of Mes 2

- [ ] 5.1 After the deploy, add the "Cardio zona 3" heading and the calculator after the Zona 2 one, on Miércoles and Sábado of the 4 weeks of Mes 2 of Esencial Principiante. Verify by reading the 8 days again that the rest of each day and its status have not changed.

## Workflow follow-up

- Archive the change in its own PR, with the spec sync.
