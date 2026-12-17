# Spec Delta

## ADDED Requirements

### Requirement: Exercise history shows one month at a time
"Historial de ejercicios" SHALL list only the workouts logged in one calendar month, most recent first, under that month's name. It SHALL open on the most recent month that has a logged workout. A workout belongs to the month of its log date.

#### Scenario: Opens on the latest month with workouts
- **WHEN** a client with workouts in October, November and December 2026 opens Historial
- **THEN** the list is titled "Diciembre de 2026" and shows only December's workouts, newest first

#### Scenario: The current month has no workouts yet
- **WHEN** today is 2 January and the client's last workout was on 30 December
- **THEN** the list opens on December

#### Scenario: A workout on the last day of a month
- **WHEN** a workout is dated 30 November
- **THEN** it appears under November, whatever the time or the device's time zone

#### Scenario: No workouts at all
- **WHEN** the client has never logged a workout
- **THEN** the existing empty message shows, with no month name and no controls

### Requirement: The client moves between months that have workouts
The list SHALL offer a previous-month and a next-month control that move to the nearest earlier or later month with logged workouts. A control with nowhere to go SHALL be disabled. When all workouts fall in one month, the controls SHALL NOT be shown. Changing month SHALL NOT change the progress chart, its exercise or its metric.

#### Scenario: Empty months are skipped
- **WHEN** the client has workouts in September and November but none in October, and goes back from November
- **THEN** the list shows September

#### Scenario: Ends of the history
- **WHEN** the client is on her first month with workouts
- **THEN** the previous-month control is disabled and the next-month control works

#### Scenario: Only one month
- **WHEN** all the client's workouts are in December
- **THEN** "Diciembre de 2026" shows without controls

#### Scenario: The chart stays put
- **WHEN** the client has chosen an exercise and "Peso" on the chart and changes the list's month
- **THEN** the chart still shows that exercise and metric

### Requirement: Month controls are easy to tap and announced
Each month control SHALL be at least 48px tall and 48px wide and SHALL carry an accessible name in Spanish stating its direction. The new month's name SHALL be announced to assistive technology when it changes.

#### Scenario: On a phone
- **WHEN** the list renders at 375px wide with the longest month name ("Septiembre de 2026")
- **THEN** both controls are at least 48px by 48px, and the name fits between them on one line

#### Scenario: With a screen reader
- **WHEN** the client activates the previous-month control
- **THEN** it was announced as "Mes anterior", and the new month's name is read out

### Requirement: Returning from a workout keeps the month
Leaving a past workout SHALL bring the client back to the month she came from. A month in the address that is malformed or has no workouts SHALL fall back to the most recent month with workouts, with no error.

#### Scenario: Through "Volver al historial"
- **WHEN** the client opens a workout dated 10 November and taps "Volver al historial"
- **THEN** the list shows November

#### Scenario: Through the browser's back button
- **WHEN** the client moves to October, opens a workout and goes back with the browser
- **THEN** the list shows October

#### Scenario: Changing months does not pile up browser history
- **WHEN** the client moves through three months and presses the browser's back button once
- **THEN** she leaves Historial instead of stepping through the months

#### Scenario: Unknown month in the address
- **WHEN** Historial opens with a month that is not valid or has no workouts
- **THEN** the list shows the most recent month with workouts
