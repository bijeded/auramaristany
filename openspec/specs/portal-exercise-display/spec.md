# portal-exercise-display

## Purpose

Defines how exercises are presented to the client in the portal and how she logs her work against them: rest times as minute-based labels, an explicit "Hecho ✓" completion control, per-set entry of reps and weight, and a per-exercise `kg | lb` unit toggle. The unit is a property of the moment of capture — it is chosen per exercise, converts typed values in place, and is never stored; weight always persists as canonical kilograms so that history, charts and aggregation share one unit. Covers both the live `/portal/today` view and the read-only rendering of a logged day.
## Requirements
### Requirement: Rest time is displayed in minutes
The portal SHALL display exercise rest times as minute-based labels wherever they are shown to the client, derived from `rest_seconds` at render time. The stored `rest_seconds` value MUST NOT change.

Formatting rules: values under 60 render as `<n> seg`; exact minutes render as `<m> min`; other values render as `<m>:<ss> min`.

#### Scenario: Exact minute
- **WHEN** an exercise has `rest_seconds: 60`
- **THEN** the label reads `Descanso: 1 min`

#### Scenario: Minute and a half
- **WHEN** an exercise has `rest_seconds: 90`
- **THEN** the label reads `Descanso: 1:30 min`

#### Scenario: Under a minute
- **WHEN** an exercise has `rest_seconds: 45`
- **THEN** the label reads `Descanso: 45 seg`

#### Scenario: History view uses the same format
- **WHEN** a logged day is shown read-only (ExerciseListLogged)
- **THEN** rest labels use the same minute-based format as `/portal/today`

### Requirement: Exercise done control is an explicit "Hecho" button
Each exercise card in `/portal/today` SHALL present a "Hecho ✓" pill button of at least 48px height as the control to mark the exercise done. Toggling MUST preserve the existing completion state behavior (count, autosave, card done styling).

#### Scenario: Marking an exercise done
- **WHEN** the client taps the "Hecho" button on an undone exercise
- **THEN** the exercise is marked completed, the button shows its filled (lavender) done state, and the day's done count updates

#### Scenario: Unmarking
- **WHEN** the client taps the button on a completed exercise
- **THEN** the exercise returns to not-done and the button returns to its outlined state

#### Scenario: Tap target size
- **WHEN** the card renders on mobile
- **THEN** the button is at least 48px tall

### Requirement: Per-exercise weight unit toggle at log time
Each exercise card with the `weight_kg` metric in `/portal/today` SHALL offer a `kg | lb` toggle that applies to all of that exercise's set inputs. The default unit MUST be kg. The chosen unit MUST persist per exercise while the screen stays mounted (sticky per session), and MUST NOT be persisted to the database.

The toggle buttons SHALL render at a minimum height of 32px and a minimum width of 44px. The 32px height is a deliberate, documented exception to the ≥44px tap-target rule in `CLAUDE.md`: this control was judged visually too heavy at 44px next to the compact "Mi registro" header, and the shorter height was chosen with the tradeoff stated. It applies to this control only and MUST NOT be read as license to shrink other tap targets.

#### Scenario: Choosing lb for one exercise
- **WHEN** the client switches an exercise's toggle to lb
- **THEN** that exercise's weight column header reads "Peso (lb)" and its inputs are interpreted as lb, while other exercises keep their own unit

#### Scenario: Flip converts typed values in place
- **WHEN** the client has typed `55` with the unit in lb and flips the toggle to kg
- **THEN** the input value is rewritten to the kg equivalent (`24.9`); empty inputs stay empty

#### Scenario: Round-trip stability
- **WHEN** the client flips kg → lb → kg without editing
- **THEN** the displayed value returns to its original kg value (1-decimal rounding, no cumulative drift)

#### Scenario: Toggle control height
- **WHEN** the exercise card renders on mobile
- **THEN** each `kg` / `lb` button is at least 32px tall and at least 44px wide

#### Scenario: Shrinking the toggle does not shrink its neighbours
- **WHEN** the "Mi registro" panel renders alongside the "Hecho ✓" button
- **THEN** the "Hecho ✓" button keeps its own ≥48px height, unaffected by the toggle's 32px height

### Requirement: Weight is always stored in kilograms
Regardless of the entry unit, the system SHALL persist `weight_kg` values in kilograms rounded to 1 decimal. The `weight_kg` JSON key and the `progress_logs` structure MUST NOT change, and the entry unit MUST NOT be stored.

#### Scenario: Saving a value entered in lb
- **WHEN** the client logs `55` with the unit set to lb and autosave fires
- **THEN** the stored value is `24.9` (`55 × 0.45359237`, rounded to 1 decimal)

#### Scenario: Draft hydration is kg
- **WHEN** a previously saved day is reopened
- **THEN** inputs show the stored kg values and every exercise's toggle is reset to kg

#### Scenario: History list unaffected
- **WHEN** a logged day is viewed in Historial
- **THEN** weights display in kg exactly as stored

### Requirement: An exercise's target volume names its units

Every surface that shows an exercise's target volume SHALL name its units rather than showing the numbers alone. A counted exercise SHALL read `<sets> series × <reps> repeticiones`, separated by `×`. A timed exercise SHALL show `<sets> series` and, as a separate item between it and the rest, `Actividad <time>`, with the time worded the same way as rest times. It SHALL NOT mention `repeticiones`.

`sets` is a whole number and `reps` is free text authored by Aura. Because Aura may enter a value that is not a repetition count, the noun `repeticiones` SHALL be appended only when `reps` is a repetition count: a single number (`12`) or a range written with `a`, `-`, or `–` (`10 a 12`, `10-12`). For any other value the label SHALL fall back to `<sets> series × <reps>`, leaving Aura's text to speak for itself.

The label SHALL be produced by one shared pure function, so that all surfaces showing target volume render byte-identical text for the same exercise.

#### Scenario: Fixed repetition count

- **WHEN** a counted exercise stores `sets = 4` and `reps = "12"`
- **THEN** its target volume reads `4 series × 12 repeticiones`

#### Scenario: Repetition range

- **WHEN** a counted exercise stores `sets = 4` and `reps = "10 a 12"`
- **THEN** its target volume reads `4 series × 10 a 12 repeticiones`

#### Scenario: Range written with a dash

- **WHEN** a counted exercise stores `reps = "10-12"` or `reps = "10 – 12"`
- **THEN** the value is recognized as a repetition count and the label ends in `repeticiones`

#### Scenario: A value that is not a repetition count

- **WHEN** a counted exercise stores `sets = 4` and `reps = "30 seg"`
- **THEN** its target volume reads `4 series × 30 seg`
- **AND** the word `repeticiones` does not appear

#### Scenario: Surrounding whitespace does not change the wording

- **WHEN** a counted exercise stores `reps = " 12 "`
- **THEN** the label reads `4 series × 12 repeticiones`, with the stored value trimmed

#### Scenario: Timed exercise under a minute

- **WHEN** a timed exercise has 3 sets of 45 seconds of activity and 30 seconds of rest
- **THEN** the client reads three items in this order: `3 series`, `Actividad 45 seg`, `Descanso 30 seg`

#### Scenario: Timed exercise of a minute or more

- **WHEN** a timed exercise has 3 sets of 60 or of 90 seconds of activity
- **THEN** its activity reads `Actividad 1 min` or `Actividad 1:30 min`

#### Scenario: Repetitions left over from before the exercise was timed

- **WHEN** an exercise was captured with `reps = "45"` and later changed to 45 seconds of activity
- **THEN** every surface shows `3 series` and `Actividad 45 seg`, and no repetitions target

#### Scenario: An exercise captured before exercises could be timed

- **WHEN** an exercise was saved with no indication of being timed
- **THEN** it is shown as a counted exercise, exactly as before

#### Scenario: The same exercise reads identically on every screen

- **WHEN** the same exercise is shown on the current day, on a future or rest day with no logging, and on a past day that already has a log
- **THEN** all three render the same target-volume text for that exercise

#### Scenario: The logging box keeps its own wording

- **WHEN** a client views the current day's card of a counted exercise, whose logging box is headed `Mi registro · 4 series de 12 reps`
- **THEN** that heading is unchanged by this requirement, and it may restate figures already shown in the target-volume label

### Requirement: Logging a timed exercise does not present seconds as repetitions

A timed exercise SHALL offer the same per-set logging as a counted one, for the metrics Aura enabled. Its log box SHALL state the target as time, and its repetitions fields SHALL NOT suggest the seconds as a repetition count.

#### Scenario: Log box of a timed exercise
- **WHEN** a client opens an exercise of 3 sets of 45 seconds that records repetitions
- **THEN** the box is headed `Mi registro · 3 series de 45 seg`, with one repetitions field per set and no `45` suggested in them

#### Scenario: Logged repetitions are kept as repetitions
- **WHEN** the client writes 14 in the first set of a timed exercise
- **THEN** Historial shows `Reps: 14` for that set and the progress chart counts them as repetitions

#### Scenario: Timed exercise with repetitions and weight
- **WHEN** Aura enables repetitions, weight or both in a timed exercise
- **THEN** the client can fill exactly those fields for each set, with the `kg | lb` toggle when weight is one of them

#### Scenario: Timed exercise that records nothing
- **WHEN** a timed exercise has neither repetitions nor weight enabled
- **THEN** the client sees its sets, activity, rest and the "Marcar como hecho" button, with no log box
