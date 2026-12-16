# portal-progress-logging Specification

## Purpose
Defines how a client's workout log is kept: what identifies a log, which date each save belongs to, and what happens when a session crosses the end of the day, so that logged history is never lost, duplicated or mixed between days.

## Requirements

### Requirement: A log belongs to one program day on one date
The system SHALL keep one progress log per client, program day and date. Saving a program day on a date SHALL NOT change any log of that program day from another date.

#### Scenario: The end of a billing period repeats week 4
- **WHEN** a client logged day 22 of their period, and on day 29 the portal shows that same program day and they save it
- **THEN** there are two logs, and the day-22 log keeps its date, exercises, completion and notes

#### Scenario: Repeating a month of content
- **WHEN** a client repeating their last rung saves a program day they logged in an earlier period
- **THEN** both logs exist, each with its own date and contents

#### Scenario: Several saves on the same date
- **WHEN** a client saves the same program day several times on one date
- **THEN** there is one log for that date, holding the most recent contents

#### Scenario: Both visits appear in the history
- **WHEN** a client who logged the same program day on two dates opens Historial
- **THEN** it lists two entries, each with its own date, and each opens its own contents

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

### Requirement: A save belongs to the date its form was opened for
Every save from the Hoy form SHALL be recorded under the date the form was opened for, not the date on which the save arrives.

#### Scenario: A session crosses the end of the day
- **WHEN** a client opens the form, saves, and saves again after the portal's day has rolled over
- **THEN** there is still one log, dated the day the form was opened, holding the latest contents

### Requirement: A form can be finished after the day rolls over
When the portal's day rolls over while a client is logging, the form SHALL stay on the workout they opened, with their entries, until they leave the page or reload it.

#### Scenario: Saving after the rollover
- **WHEN** a save succeeds after the portal's day has rolled over
- **THEN** the page keeps showing the workout the client opened and the entries they made

#### Scenario: Coming back after the rollover
- **WHEN** that client goes to another portal page and then opens the day's workout again
- **THEN** it shows the current day's workout, without the earlier workout's entries

### Requirement: Saves are accepted only for today or the day before
The system SHALL refuse a save whose date is not the portal's current date or the calendar day before it, and SHALL leave every existing log unchanged when it refuses one.

#### Scenario: A form left open overnight
- **WHEN** a save arrives dated one day before the current date
- **THEN** it is recorded under that date

#### Scenario: A form left open for days
- **WHEN** a save arrives dated two or more days before the current date
- **THEN** it is refused and no log is created or changed

#### Scenario: A future date
- **WHEN** a save arrives dated after the current date
- **THEN** it is refused and no log is created or changed

#### Scenario: A missing or malformed date
- **WHEN** a save arrives without a date, or with a value that is not a `YYYY-MM-DD` date
- **THEN** it is refused as invalid and no log is created or changed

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

### Requirement: Entries never move between program days
The Hoy form SHALL NOT save the entries of one program day or date into the log of another.

#### Scenario: The page changes to another day
- **WHEN** Hoy changes from Monday's workout to Tuesday's and the client marks an exercise as done
- **THEN** Tuesday's log contains only what was entered for Tuesday, and Monday's log is unchanged

### Requirement: Closing the form keeps the last edit
An edit that has not been autosaved yet when the client moves to another page of the portal, or when the form changes to another day, SHALL be saved to the program day and date of the form where it was made.

#### Scenario: Leaving right after typing
- **WHEN** a client types a weight and opens Semana before the autosave runs
- **THEN** the weight is in that day's log

#### Scenario: Leaving without edits
- **WHEN** a client opens Hoy and leaves without changing anything
- **THEN** no log is created
