# Spec Delta

## ADDED Requirements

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
