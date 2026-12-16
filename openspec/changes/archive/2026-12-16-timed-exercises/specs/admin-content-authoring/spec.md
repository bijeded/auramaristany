# Spec Delta

## ADDED Requirements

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
