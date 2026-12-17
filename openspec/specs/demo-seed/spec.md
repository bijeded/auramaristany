# demo-seed Specification

## Purpose

The demo seed produces the data Aura's demo and every manual smoke check run against. This capability states which seeded clients are backed by real Stripe test-mode subscriptions, so Stripe-touching flows (cancel, reactivate) can be exercised on seeded data.

## Requirements


### Requirement: Named seeded clients are backed by real Stripe test-mode subscriptions

The seed SHALL create, for a fixed and documented set of clients, a Stripe test-mode customer and subscription on the client's variant price, and SHALL store those real ids in the client's profile and subscription row. At least two clients in the set SHALL be cancellable (active, no cancellation pending) and at least one SHALL be in the grace window (active, cancellation scheduled at period end). All other seeded clients keep synthetic ids.

#### Scenario: Cancelling a Stripe-backed active client succeeds
- **WHEN** a freshly seeded, Stripe-backed cancellable client cancels from portal settings with a reason
- **THEN** Stripe reports the subscription with `cancel_at_period_end = true`, the client sees the grace state, and a `cancellation_surveys` row with that reason exists

#### Scenario: Reactivating the Stripe-backed grace client succeeds
- **WHEN** the Stripe-backed grace client reactivates from portal settings
- **THEN** Stripe reports `cancel_at_period_end = false` and the client no longer sees the grace state

#### Scenario: Synthetic clients are unchanged
- **WHEN** the seed finishes
- **THEN** every client outside the Stripe-backed set has the same scenario, status and synthetic ids it had before this change

### Requirement: Stripe-backed rows match their Stripe subscription

For each Stripe-backed client, the row's `status`, `cancel_at_period_end`, `current_period_start` and `current_period_end` SHALL equal what Stripe reports, and the period SHALL be the one the seed computes for the client's scenario, with today strictly after `current_period_start`.

#### Scenario: A later webhook does not move the period
- **WHEN** Stripe delivers `customer.subscription.updated` for a Stripe-backed client (for example after a cancel)
- **THEN** the row's current period is the same as right after seeding

#### Scenario: Seeding charges nothing
- **WHEN** the seed creates a Stripe-backed subscription
- **THEN** Stripe holds no invoice for that customer, and the client's invoice rows are the same synthetic history the seed writes for its scenario

### Requirement: Reseeding does not accumulate Stripe objects

On every run that creates Stripe objects, the seed SHALL first remove the Stripe test-mode customers a previous seed run created, identified by seed metadata, and SHALL never touch Stripe objects without that metadata.

#### Scenario: Second run
- **WHEN** the seed runs twice in a row
- **THEN** Stripe holds exactly one set of seed-tagged customers, the ones the current DB references

#### Scenario: Checkout-created customers are left alone
- **WHEN** a client registered through real test-mode checkout exists and the seed runs
- **THEN** that customer and its subscription still exist in Stripe

### Requirement: The seed only creates Stripe objects in test mode

The seed SHALL abort before any Stripe or database write when `STRIPE_SECRET_KEY` is not a test-mode key. `--dry-run` SHALL make no Stripe call.

#### Scenario: Live key
- **WHEN** the seed runs with a key not starting with `sk_test_`
- **THEN** it exits non-zero with a message naming the problem, and neither Stripe nor the database changed

#### Scenario: Dry run
- **WHEN** the seed runs with `--dry-run`
- **THEN** it prints the client table, marking the Stripe-backed clients, and makes no network call

### Requirement: The seed's output names the Stripe-backed clients

The printed client table SHALL mark every Stripe-backed client and the flow it can exercise, so a smoke card can pick a client whose flow is possible on the data that exists.

#### Scenario: Table after a real run
- **WHEN** the seed completes
- **THEN** the table shows, for each Stripe-backed client, that it is Stripe-backed and whether it exercises cancel or reactivate

### Requirement: Seeded history follows the portal's day grid
The seed SHALL give Paulina Escobar (`pau.escobar@test.aura.mx`) an active subscription in month 2 of CuarentaMás Integral Avanzado whose current period started 24 days before the run date, and a workout history covering Mes 1 and the past days of Mes 2. No other client SHALL have seeded history. For each past date from her enrollment up to but excluding today, any log written SHALL reference the program day that the portal resolves for that date, taken from the month (Mes 1 or Mes 2) whose period contains it, and SHALL carry that date as its `log_date`. No log SHALL be dated before her enrollment, on today, or after today.

#### Scenario: Log matches the portal's cell for its date
- **WHEN** the seed has run and a log for Paulina is dated D, inside a month whose period started on S
- **THEN** its program day is that month's day at week `floor((D - S)/7) + 1` (never above 4) and D's weekday, which is the day `/portal/today` would have shown on D

#### Scenario: Last days of a period do not wrap
- **WHEN** a date is 21 or more days after the start of its period
- **THEN** its log references a week-4 day, never week 1 or another month

#### Scenario: Today is not pre-logged
- **WHEN** Paulina opens `/portal/today` after a seed run
- **THEN** today's workout has no existing log

#### Scenario: Only Paulina has history
- **WHEN** the seed has run
- **THEN** no other client, Sofía Ramírez included, has a progress log

### Requirement: Rest days and missing content are never logged
The seed SHALL NOT write a log for a Sunday, for a cell with no published program day, or for a program day with no `exercise_list` exercises.

#### Scenario: Descanso Activo stays empty
- **WHEN** the seeded history is listed
- **THEN** no entry is dated on a Sunday

### Requirement: Logged content comes from the captured program
Each exercise entry in a log SHALL be keyed by an exercise id that exists in that day's `exercise_list` blocks at seed time. It SHALL hold at most as many series as the exercise prescribes sets, and SHALL fill only the metrics the exercise declares. The seed SHALL NOT write to any catalog table.

#### Scenario: Aura edits a month and the seed is re-run
- **WHEN** Aura renames or replaces an exercise in Mes 1 or Mes 2 and the seed runs again
- **THEN** Paulina's history shows the current exercise and no entry references the removed one

#### Scenario: A month is empty
- **WHEN** Mes 1 or Mes 2 has no workouts and the seed runs
- **THEN** the demo is seeded, Paulina has no history for that month, and the output names the month and `--history-only`

#### Scenario: Metrics respect the exercise
- **WHEN** an exercise declares only `reps_done`
- **THEN** its logged series carry no `weight_kg`

### Requirement: History reads as realistic months
Of Paulina's loggable days in each month, the seed SHALL leave 2 or 3 unlogged (skipped) and SHALL log 1 or 2 as partial (not every exercise completed). All remaining loggable days SHALL be fully completed. For each exercise logged in more than one week of a month, the logged values SHALL NOT decrease from its first logged week to its last. Logged repetitions SHALL stay inside what the exercise prescribes, and bodyweight or band exercises SHALL carry no weight. The outcome SHALL be the same on every run relative to the period start.

#### Scenario: Performance chart shows a trend
- **WHEN** Paulina opens Desempeño for an exercise that is logged in several weeks
- **THEN** the chart shows several points and the last is not lower than the first

#### Scenario: Historial shows a mix of outcomes
- **WHEN** Paulina opens Historial
- **THEN** the entries cover both months and include fully completed days, at least one partial day, and gaps where days were skipped

#### Scenario: Notes match the workout
- **WHEN** a seeded log carries a personal note tied to an exercise
- **THEN** that day is fully completed and includes that exercise, whatever weekday the seed ran on

### Requirement: History can be rebuilt without reseeding
With `--history-only`, the seed SHALL rebuild Paulina's history from the Mes 1 and Mes 2 content that exists at that moment and SHALL change nothing else: no user, subscription, message, catalog row or Stripe object. It SHALL replace her logs dated from the start of her Mes 1 up to but excluding today, and SHALL leave today's log as it is. No log SHALL be dated on or after `current_period_end`.

#### Scenario: A month was written after the demo was seeded
- **WHEN** Aura finishes or changes one of her months and the seed runs with `--history-only`
- **THEN** Paulina has a history that follows those workouts, and every other client, message and subscription is as it was

#### Scenario: Run twice
- **WHEN** it runs twice on the same day with the same content
- **THEN** Paulina's history is the same after both runs

#### Scenario: Nothing to build from
- **WHEN** one of her months has no published workouts for its past days
- **THEN** it names the month, exits non-zero, and her existing logs are unchanged

#### Scenario: The period has ended
- **WHEN** it runs after her `current_period_end`
- **THEN** the last log is dated before that day

### Requirement: An unknown option never reseeds
The seed SHALL refuse to run when it receives an argument it does not know or more than one option, before any Stripe or database call.

#### Scenario: Mistyped option
- **WHEN** the seed runs with `--history_only`
- **THEN** it exits non-zero naming the argument, and the demo is unchanged

### Requirement: Seeded periods fall on one date in both calendars

The seed SHALL take Mexico City's current day as its run date. Every billing period start and end it writes SHALL fall on the same calendar date in UTC and in Mexico City.

#### Scenario: Seed run in the evening
- **WHEN** the seed runs on 4 June at 20:00 Mexico City time
- **THEN** its run date is 4 June, and Paulina's current period starts 24 days before 4 June

#### Scenario: Seeded dates match the portal
- **WHEN** a seeded client opens her settings after a seed run
- **THEN** the renewal date shown is the date the seed printed for her period end

#### Scenario: Seeded history matches the portal's grid
- **WHEN** the seed has run and a log for Paulina is dated D
- **THEN** its program day is the one `/portal/today` would have shown on D under the Mexico City calendar
