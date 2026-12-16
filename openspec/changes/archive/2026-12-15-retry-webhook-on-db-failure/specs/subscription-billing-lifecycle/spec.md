# Spec Delta

## ADDED Requirements

### Requirement: A database failure never loses a paid month

When a paid invoice arrives and the client's subscription cannot be read, the system SHALL fail the event so that Stripe retries it, and SHALL NOT change anything in Stripe or in the database. A subscription that could not be read SHALL NOT be treated as one that does not exist.

#### Scenario: Read fails on an ordinary renewal
- **WHEN** a client's month-3 invoice arrives, her subscription cannot be read, and Stripe retries once the database works
- **THEN** the first attempt changes nothing
- **AND** the retry records the invoice and advances her to month 3

#### Scenario: Read fails on the final month
- **WHEN** the same happens with the month-6 invoice of a 6-month plan
- **THEN** the retry schedules the end of the plan, and month 7 is not charged

#### Scenario: Renewal for an unknown subscription
- **WHEN** an invoice arrives for a subscription that is not in the database, and the read succeeded
- **THEN** nothing is recorded and the event responds successfully

### Requirement: A paid checkout always produces a subscription

When a completed checkout cannot be saved, the system SHALL fail the event so that Stripe retries it until the subscription exists.

#### Scenario: Saving fails once
- **WHEN** a client pays, saving her subscription fails, and Stripe retries once the database works
- **THEN** the retry creates her subscription at month 1 with its first payment recorded, and she has access

#### Scenario: The starting content cannot be read
- **WHEN** a client pays and the content plan of her program cannot be read
- **THEN** no subscription is created with a guessed starting point, and the event fails so Stripe retries

#### Scenario: The client's contact details cannot be read
- **WHEN** a client pays and her contact details cannot be read
- **THEN** the event fails before anything is saved, so the retry still sends the welcome email

### Requirement: A late checkout saves the subscription as it is now

A subscription created from a completed checkout SHALL carry the status, the scheduled cancellation and the start date that Stripe reports when it is saved, because the event may be processed long after the purchase.

#### Scenario: Cancelled before the retry
- **WHEN** saving a purchase fails, the subscription is cancelled in Stripe, and the checkout is then retried
- **THEN** the subscription is saved as `canceled`, she has no access and receives no welcome email
- **AND** her first payment is recorded

#### Scenario: Retried on a later day
- **WHEN** a checkout from 4 June in Mexico City is saved by a retry on 7 June
- **THEN** her start date is 4 June

### Requirement: A repeated checkout completes the purchase without duplicating it

When a completed checkout is received for a subscription that already exists, the system SHALL record its first payment if it is missing and still the latest invoice, and change nothing else. It SHALL NOT create a second subscription or send a second welcome email.

#### Scenario: First payment failed to save
- **WHEN** a subscription was created but recording its first payment failed, and Stripe retries the checkout
- **THEN** the first payment is recorded, and there is still one subscription

#### Scenario: Plain repeat
- **WHEN** a checkout that was fully processed is received again
- **THEN** nothing changes and the event responds successfully

### Requirement: Checkout records only the first payment

Processing a completed checkout SHALL record the invoice that started the subscription and no other, because a renewal recorded without advancing the month would never count.

#### Scenario: Checkout repeated after a renewal
- **WHEN** a checkout is received again and the subscription's latest invoice is a renewal
- **THEN** that renewal is not recorded by the checkout, and it still advances the month when its own event is processed

### Requirement: An ending is recorded only when its kind is known

When a subscription ends and the stored subscription cannot be read, the system SHALL fail the event so that Stripe retries it. It SHALL NOT record a cancellation or send an email on that attempt.

#### Scenario: Read fails when a finished plan ends
- **WHEN** a client's completed plan ends, her subscription cannot be read, and Stripe retries once the database works
- **THEN** the first attempt changes nothing and sends no email
- **AND** the retry records the subscription as `completed`
