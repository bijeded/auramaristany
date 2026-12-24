# admin-content-authoring Specification

## Purpose
How Aura authors program content in the admin editor: one ordered list of months per variant, a required variant-and-position on every series, and shared series marked as shared so an edit's reach is visible before saving.

## Requirements

### Requirement: Aura authors an ordered curriculum per variant

The admin content editor SHALL present a program's content grouped by variant, each as its own ordered list of months. Creating a series SHALL require the variant or variants it belongs to and its position within each, and the month number shown SHALL be the position within the variant being viewed.

The editor SHALL be reachable only by an administrator, through the existing admin guard.

#### Scenario: Content is listed per variant
- **WHEN** Aura opens a program with several variants
- **THEN** each variant is presented with its own ordered list of months

#### Scenario: Creating a month for a specific variant
- **WHEN** Aura creates a month, choosing its variant and position
- **THEN** the series is created and mapped to that variant at that position

#### Scenario: Position already taken within the variant
- **WHEN** Aura creates a month at a position that variant already uses
- **THEN** she is shown an inline error naming the conflict, and nothing is written

#### Scenario: Same position in a different variant is allowed
- **WHEN** Aura creates a first month for a variant while another variant of the same program already has one
- **THEN** the creation succeeds

### Requirement: Every series belongs to at least one variant

The system SHALL require at least one variant mapping when a series is created, and SHALL NOT allow a series to be left mapped to no variant. A series with no mapping has no position and cannot appear in any curriculum.

Removing a series' last remaining mapping SHALL be presented to Aura as deleting the series, not as unmapping it.

#### Scenario: Creation without a variant is refused
- **WHEN** Aura attempts to create a month without selecting any variant
- **THEN** the creation is refused with an explanatory message and nothing is written

#### Scenario: Removing the last mapping
- **WHEN** Aura removes the only variant a series is mapped to
- **THEN** she is asked to confirm deletion of the series, with its days and blocks

### Requirement: Shared series are visible as shared

When a series is mapped to more than one variant, the editor SHALL make that visible wherever it appears, so that Aura knows an edit affects every variant showing it.

#### Scenario: A shared series is marked
- **WHEN** a series mapped to two variants is displayed in either variant's list
- **THEN** the editor indicates that it is shared and which variants show it

#### Scenario: Editing a shared series
- **WHEN** Aura edits a series mapped to more than one variant
- **THEN** she is informed before saving that the change affects every variant it is mapped to

### Requirement: Saving authored content is all-or-nothing

When Aura saves a day's blocks, a pillar's blocks, or a series' details together with its variant positions, or creates a series with its variant positions, the system SHALL either persist the entire write or persist nothing. A failed write SHALL leave the previously saved content exactly as it was and SHALL be reported to Aura as an error. A write reported as successful SHALL have persisted every part of it.

A failed write SHALL NOT leave a day or pillar with fewer blocks than before, a series mapped to no variant, a series whose details were saved while its positions were not (or the reverse), or a newly created series that exists without its positions.

#### Scenario: A block fails to save
- **WHEN** Aura saves a day's blocks and one of them is rejected by the database
- **THEN** she sees an error, and the day still shows exactly the blocks it had before the save

#### Scenario: A pillar block fails to save
- **WHEN** Aura saves a pillar's blocks and one of them is rejected by the database
- **THEN** she sees an error, and the pillar still shows exactly the blocks it had before the save

#### Scenario: Moving a month to a position already taken
- **WHEN** Aura edits a month's title and moves it to a position its variant already uses
- **THEN** she sees the inline position-taken error, the month keeps its previous positions in every variant, and its title is unchanged

#### Scenario: Series details fail after positions are valid
- **WHEN** Aura edits a month's positions and details, and the details cannot be written
- **THEN** she sees an error, and neither the positions nor the details have changed

#### Scenario: Creating a month at a position already taken
- **WHEN** Aura creates a new month and picks, for any selected variant, a position that variant already uses
- **THEN** she sees the inline position-taken error, and no new month exists in the program, neither in any variant's list nor unmapped

#### Scenario: A successful save
- **WHEN** Aura saves a day's blocks, a pillar's blocks, or a month's details and positions without error
- **THEN** reopening the editor shows everything she saved

#### Scenario: A successful creation
- **WHEN** Aura creates a month for one or more variants without error
- **THEN** the month appears, unpublished, at the chosen position in every variant she selected

### Requirement: An exercise is captured as timed or counted

For each exercise, the editor SHALL let Aura choose whether it is timed or counted. A timed exercise SHALL ask for "Actividad (seg)" and a counted one for "Repeticiones", never both. Sets, rest, notes, video and the logging options SHALL be available in both. A new exercise SHALL start as timed, with 45 seconds.

#### Scenario: Adding an exercise
- **WHEN** Aura adds an exercise
- **THEN** it is timed, with 45 in "Actividad (seg)", and no "Repeticiones" field is shown

#### Scenario: Capturing a counted exercise
- **WHEN** Aura changes an exercise to counted and writes "10 a 12"
- **THEN** after saving and reopening the day it is still counted, with "10 a 12" in "Repeticiones"

#### Scenario: Seconds that were captured as repetitions
- **WHEN** Aura changes to timed an exercise that has "45" in "Repeticiones"
- **THEN** "Actividad (seg)" shows 45

#### Scenario: Repetitions that are not a single number
- **WHEN** Aura changes to timed an exercise that has "10 a 12" in "Repeticiones"
- **THEN** "Actividad (seg)" shows 45

#### Scenario: Changing back
- **WHEN** Aura changes an exercise from counted to timed and back before leaving the editor
- **THEN** "Repeticiones" shows what it had before

#### Scenario: Copying a day or a week
- **WHEN** Aura copies a day with timed exercises
- **THEN** the copies are timed, with the same seconds

### Requirement: A timed exercise needs its seconds of activity

The system SHALL refuse to save a timed exercise whose seconds of activity are not a whole number from 1 to 3600. The message SHALL name the exercise. Nothing in the day or pillar SHALL be saved.

#### Scenario: Empty seconds
- **WHEN** Aura clears "Actividad (seg)" of "Sentadilla" and saves
- **THEN** she is told that "Sentadilla" needs its seconds of activity, and the saved day is unchanged

#### Scenario: The exercise has no name yet
- **WHEN** the exercise without seconds has no name
- **THEN** the message identifies it by its position in the list

### Requirement: A refused save keeps the editor open

When any part of saving a day or a pillar is refused or fails, the editor SHALL show the error and stay open with everything Aura wrote. It SHALL NOT return to the list as if the save had worked. Saving again after correcting the problem SHALL work.

#### Scenario: Blocks are refused
- **WHEN** Aura saves a day and its blocks are refused
- **THEN** she sees the reason, stays in the editor, and her changes are still there

#### Scenario: Retrying a new day
- **WHEN** Aura saves a new day, its blocks fail, and she saves again
- **THEN** the day is saved once, with its blocks, and no conflict with the first attempt is reported

### Requirement: Aura can place a cardio calculator for either zone

The editor SHALL offer a Zona 2 and a Zona 3 cardio calculator as separate blocks, in days and in pilares. Neither SHALL ask Aura to configure anything, and each SHALL tell her which zone the client will see.

#### Scenario: Adding the Zona 3 calculator to a day
- **WHEN** Aura adds "Calculadora Cardio Zona 3" to a day, saves and reopens it
- **THEN** the block is there, in the position where she left it

#### Scenario: Adding the Zona 3 calculator to a pilar
- **WHEN** Aura adds "Calculadora Cardio Zona 3" to a pilar, saves and reopens it
- **THEN** the block is there, in the position where she left it

#### Scenario: Both zones in one day
- **WHEN** Aura places both calculators in the same day and saves
- **THEN** both are kept, in her order

#### Scenario: Copying a week
- **WHEN** Aura copies a week whose days have a Zona 3 calculator
- **THEN** the copied days have it too

### Requirement: A day with client records is never deleted or replaced

When any client has a progress record for a day, the system SHALL refuse to delete that day or to copy another day over it. The day and its content SHALL stay exactly as they were, and Aura SHALL be told that the day has client records. Editing the day SHALL remain available.

#### Scenario: Deleting a day with records
- **WHEN** Aura deletes a day that a client has logged
- **THEN** she is told the day has client records, and the day still shows all its content

#### Scenario: Copying over a day with records
- **WHEN** Aura copies a day onto an occupied cell whose day a client has logged, and confirms overwriting
- **THEN** she is told the destination has client records, and the destination day is unchanged

#### Scenario: Copying a week when one destination day has records
- **WHEN** Aura copies a week over another whose Friday a client has logged, and confirms overwriting
- **THEN** she is told that Friday has client records, and no day of the destination week has changed

#### Scenario: Records cannot be checked
- **WHEN** Aura copies over an occupied cell and the client records cannot be read
- **THEN** she sees an error and the destination day is unchanged

### Requirement: Deleting a day is all-or-nothing

Deleting a day SHALL remove the day together with its content, or leave both as they were.

#### Scenario: Deleting a day without records
- **WHEN** Aura deletes a day that no client has logged
- **THEN** its cell becomes empty and its content is gone

#### Scenario: The deletion fails
- **WHEN** Aura deletes a day and the database rejects the deletion
- **THEN** she sees an error and the day still shows all its content

### Requirement: Copying a day reports success only when everything was copied

A copy reported as successful SHALL have copied the day and all its content. A failed copy SHALL be reported as an error and SHALL NOT leave a new day without its content. The option to overwrite SHALL be offered only when the destination is occupied.

#### Scenario: Copying into an empty cell
- **WHEN** Aura copies a day with three blocks into an empty cell
- **THEN** the new day has the same details and the same three blocks

#### Scenario: Overwriting a day without records
- **WHEN** Aura copies a day onto an occupied cell that no client has logged, and confirms overwriting
- **THEN** the destination day has the details and blocks of the copied day

#### Scenario: The content fails to copy
- **WHEN** Aura copies a day into an empty cell and its content cannot be saved
- **THEN** she sees an error and the destination cell is still empty

#### Scenario: The source cannot be read
- **WHEN** Aura copies a day and its content cannot be read
- **THEN** she sees an error, she is not offered to overwrite, and nothing is copied
