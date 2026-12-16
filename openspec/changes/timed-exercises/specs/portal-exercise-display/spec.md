# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
