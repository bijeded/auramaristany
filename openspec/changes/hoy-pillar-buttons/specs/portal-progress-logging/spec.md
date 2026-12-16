# Spec Delta

## MODIFIED Requirements

### Requirement: The Hoy form opens with the log of its own date
The Hoy form SHALL open with the contents of the log for the shown program day on the current date, and SHALL open empty when that date has no log, even if the program day was logged on an earlier date. When the client reopens it before their last save has finished, it SHALL open with what they left, not with an earlier version of the log.

#### Scenario: Reopening on the same date
- **WHEN** a client saves, leaves, and reopens Hoy on the same date
- **THEN** the form shows what they saved

#### Scenario: Reopening before the save finishes
- **WHEN** a client types a note, returns to Hoy and reopens the workout while the save is still on its way
- **THEN** the form shows the note, and the log ends up with it

#### Scenario: A newer log from another device
- **WHEN** a client saves on their phone, then saves the same workout on their computer, and later reopens it on the phone
- **THEN** the phone shows what was saved on the computer

#### Scenario: Opening a repeated program day
- **WHEN** a client opens a program day they logged a week earlier and have not logged today
- **THEN** the form is empty

### Requirement: A form can be finished after the day rolls over
When the portal's day rolls over while a client is logging, the form SHALL stay on the workout they opened, with their entries, until they leave the page or reload it.

#### Scenario: Saving after the rollover
- **WHEN** a save succeeds after the portal's day has rolled over
- **THEN** the page keeps showing the workout the client opened and the entries they made

#### Scenario: Coming back after the rollover
- **WHEN** that client goes to another portal page and then opens the day's workout again
- **THEN** it shows the current day's workout, without the earlier workout's entries

### Requirement: A refused out-of-date form explains itself
When a save is refused because its date is no longer accepted, the form SHALL tell the client that the workout is from another day and that the change was not saved, SHALL offer a control that opens today's workout, and SHALL keep the client's entries on screen until they use it. It SHALL NOT describe the refusal as a connection problem.

#### Scenario: Typing in a form left open for days
- **WHEN** a client types in a form opened three days ago and the autosave is refused
- **THEN** the notice appears with a button to see today's workout, and what they typed stays visible

#### Scenario: Opening today's workout from the notice
- **WHEN** the client uses that button
- **THEN** the page shows the current day's workout with that day's log, or an empty form if there is none

#### Scenario: Today has no workout
- **WHEN** the client uses that button on a day without an activity
- **THEN** they land on Hoy, which shows what there is for the day
