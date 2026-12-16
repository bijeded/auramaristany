# Design

## Context

An exercise is an object inside the `content` JSON of an `exercise_list` block. There is no column, `CHECK` or enum for it, and the server does not validate its fields today. `reps` is free text. See proposal.md for the motivation.

## Goals / Non-Goals

**Goals:** one place that says whether an exercise is timed, and content that reads correctly whichever version of the app is running.

**Non-Goals:** validating the other exercise fields, or a general system of units.

## Decisions

**D1. One optional number, `work_seconds`, is the whole state.** If it is present the exercise is timed, and if it is absent it is counted. Content saved before this change has no such field, so it stays counted without a backfill.
- *Rejected: a `type` field plus the number.* The two could contradict each other, and every reader would need a rule for that.
- *Rejected: writing "45 seg" in `reps`.* It already displays well, but depends on Aura typing the unit every time, and the log box would read "45 seg reps".
- *Rejected: renaming the label only.* The portal would still say "45 repeticiones", and counted exercises could not be captured.

**D2. `reps` is left alone when an exercise is timed.** Changing back restores it, and an older version of the app still shows something sensible. The cost is that `reps` can hold a stale value, so no reader may use it without checking `work_seconds` first (D3).

**D3. Every reader goes through `lib/content/sets-reps-label.ts`.** `describeTarget(exercise)` replaces `formatSetsReps(sets, reps)`. It returns the sets text ("3 series", or "4 series × 12 repeticiones") and the activity time, or none for a counted exercise. `formatSetsReps` stops being exported, so no surface can skip the check. The surfaces that show or use the target are:

| Surface | Uses |
|---|---|
| Current day card: badges | `describeTarget` |
| Current day card: log box heading and repetitions placeholder | helpers in the same file |
| Days without logging, and pillars (`ExerciseListReadOnly`) | `describeTarget` |
| Past days with a log (`ExerciseListLogged`) | `describeTarget` |
| `scripts/history-db.ts`, which bases seeded repetitions on `reps` | passes no `reps` for a timed exercise, so the seed uses its own default |

Seconds are worded by the existing `formatRestLabel`, so activity and rest always match.

**D4. The editor's logic is pure and tested.** A new `lib/admin/exercise-target.ts` holds the two options, the new-exercise defaults and the change between kinds. The options list is one exported constant (rule 8).

**D5. The same check runs before saving and on the server.** `validateBlock` is already pure. The forms call it before writing anything, so a missing number never leaves a day's title saved without its exercises. The server keeps enforcing it (rule 4).

**D6. The forms handle the result of saving blocks.** On an error they show it and stay open. A new day remembers the id it got, so the second attempt updates it instead of colliding with itself. Errors use the `alert` the forms already have.

**D7. The captured content is converted before the merge.** The current app ignores `work_seconds`, and `reps` is not touched, so the live demo looks the same until the new version is out. That lets the new version be checked against real data first. It is a one-off update and not a migration: it edits content Aura owns, not the schema.

## Risks / Trade-offs

- [Aura is capturing content now, so the 24 exercises may have changed or grown] → List them again right before converting. Convert only those in Mes 1 of Esencial Principiante with 3 series, "45" and 30 seconds of rest, and report any other.
- [Someone saves a day from an editor opened before the conversion] → That day goes back to repetitions. Check again after the merge.
- [A counted "12" becomes 12 seconds when changed to timed] → The number is in view in the field she just changed.

## Migration Plan

1. Back up the affected blocks to the gitignored backup folder.
2. Convert, then check the count and that nothing else in the blocks changed.
3. Check the new version locally against that content, then merge.
4. Rollback: revert the PR. The content needs no undo, because the old version ignores the new field.
