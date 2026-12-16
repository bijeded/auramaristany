# Proposal

## Why

Aura prescribes many exercises by time, for example 3 series of 45 seconds of activity with 30 seconds of rest. The editor only offers "Repeticiones", so those 45 seconds are stored as repetitions and the client reads "3 series × 45 repeticiones".

## What Changes

**In the admin editor**
- Each exercise is either **timed** or **counted**. A timed one asks for "Actividad (seg)", a counted one for "Repeticiones". "Series" and "Descanso (seg)" stay in both.
- New exercises start as timed, with 45 seconds.
- Changing an exercise to timed carries over its number: an exercise already captured as "45" repetitions becomes 45 seconds. Changing it back restores the repetitions it had.
- A timed exercise without its seconds cannot be saved. Aura sees which exercise is missing them and loses nothing she typed.
- **Fix this depends on:** today, when a day's or pillar's blocks are refused, the editor ignores the error and closes as if it had saved. It will show the error and stay open.

**In the portal**
- A timed exercise shows three separate items on every screen: "3 series", "Actividad 45 seg" and "Descanso 30 seg".
- The client can register repetitions, weight or both, for both kinds, as Aura enables them. In a timed exercise she writes how many repetitions she managed in each set. The log box is headed "3 series de 45 seg" and no longer suggests 45 as the repetitions.

**In the content already captured**
- The 24 exercises in Mes 1 of Esencial Principiante (3 series, "45", 30 seconds of rest) become timed, after a backup.

**Non-goals**
- No change to the "Registrar reps" and "Registrar peso" options, to logs already saved, or to the progress chart, which keeps showing repetitions and weight.
- No logging of seconds by the client, and no timer.
- No change to how rest is captured or shown.
- Exercises that record nothing keep listing their sets without values in Historial.

**Sensitive surface: none.** No auth, RLS, webhook, money or migration change. The exercise is stored in an existing JSON column. **Fan-out: a one-off content update** of 24 exercises, checked against the real database. **Money/people split:** not affected.

**Review rules touched:** 4 (the seconds are validated on the server), 8 (the options list comes from one constant), 21 (every surface that shows the target is listed in the design and checked at 375px).

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `portal-exercise-display`: a timed exercise shows its sets, activity and rest as separate items, and its log box does not present seconds as repetitions.
- `admin-content-authoring`: an exercise is captured as timed or counted, a timed one needs its seconds, and a refused save keeps the editor open.

## Impact

- Admin: `components/admin/blocks/ExerciseListBlockEditor.tsx`, `DayEditorForm.tsx`, `PillarEditorForm.tsx`, `lib/admin/content-validation.ts`.
- Portal: `components/portal/blocks/ExerciseListBlock.tsx`, `ExerciseListReadOnly.tsx`, `ExerciseListLogged.tsx`, `lib/content/sets-reps-label.ts`, `lib/content/queries.ts` (type only).
- Demo script: `scripts/history-db.ts`, so Sofía's rebuilt history does not read old repetitions from a timed exercise.
- Database: content of 16 days in Mes 1 of Esencial Principiante. No schema change.
