# Spec Delta

## ADDED Requirements

### Requirement: A booking event that could not be saved is retried

When a correctly signed booking event cannot be saved because the database failed, the endpoint SHALL answer with a server error so that Calendly delivers it again. A failed lookup of the client SHALL NOT be treated as an email without a profile. The error SHALL NOT include the client's email in the response or the logs.

#### Scenario: The booking cannot be saved
- **WHEN** a signed `invitee.created` event arrives and the booking cannot be written
- **THEN** the endpoint answers with a server error, and a later delivery saves the booking

#### Scenario: The client lookup fails
- **WHEN** a signed `invitee.created` event arrives and the profile lookup fails
- **THEN** the endpoint answers with a server error

#### Scenario: The cancellation cannot be saved
- **WHEN** a signed `invitee.canceled` event arrives and the booking cannot be updated
- **THEN** the endpoint answers with a server error, and a later delivery cancels the booking

### Requirement: A cancellation is final whatever the order of events

Once a booking has been cancelled, a later or repeated `invitee.created` event for the same booking SHALL NOT make it active again. This SHALL hold even when the cancellation arrives before the booking was saved. A rescheduled call is a new booking and is not affected.

#### Scenario: Created event delivered again after a cancellation
- **WHEN** an `invitee.created` event is delivered again for a booking that is already cancelled
- **THEN** the booking stays cancelled and the client can book again

#### Scenario: Cancellation arrives before the booking was saved
- **WHEN** `invitee.created` failed to save, `invitee.canceled` arrives, and `invitee.created` is then retried
- **THEN** the booking ends as cancelled

#### Scenario: Cancellation for an unknown email
- **WHEN** `invitee.canceled` arrives for a booking that was never saved and whose email matches no profile
- **THEN** the endpoint answers with success and writes nothing
