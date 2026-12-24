# Spec Delta

## ADDED Requirements

### Requirement: A client is deleted only after every check succeeds

Deleting a client is permanent. The system SHALL delete a client only after confirming that no live subscription blocks it and removing the client's photo files. If the subscriptions or photos cannot be read, or the files cannot be removed, the client SHALL NOT be deleted and Aura SHALL see an error.

#### Scenario: Subscriptions cannot be read
- **WHEN** Aura deletes a client and the client's subscriptions cannot be read
- **THEN** she sees an error and the client still exists

#### Scenario: Client with a live subscription
- **WHEN** Aura deletes a client who has a live subscription
- **THEN** the deletion is refused with the reason and the client still exists

#### Scenario: Photo files cannot be removed
- **WHEN** Aura deletes a client and the client's photo files cannot be removed
- **THEN** she sees an error, the client still exists, and she can try again
