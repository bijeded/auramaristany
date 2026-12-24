# Spec Delta

## ADDED Requirements

### Requirement: The automatic payment-failure reason survives a database failure

When a subscription ends because of failed payments and the system cannot check for an existing `pago_fallido` reason or cannot save it, it SHALL fail the event so that Stripe retries it. A failed check SHALL NOT be treated as "no reason recorded yet".

#### Scenario: Saving the reason fails once
- **WHEN** a subscription ends because of failed payments, saving the reason fails, and Stripe retries once the database works
- **THEN** the subscription is `canceled` with exactly one `pago_fallido` reason

#### Scenario: The check fails
- **WHEN** a `pago_fallido` reason already exists, the event is received again and the check for it fails
- **THEN** no second reason is saved and the event fails

#### Scenario: More than one reason already exists
- **WHEN** a subscription already has two `pago_fallido` reasons and the event is received again
- **THEN** no other reason is saved and the event responds successfully

#### Scenario: No email before the reason is saved
- **WHEN** saving the reason fails
- **THEN** no "subscription ended" email is sent on that attempt, and the retry sends it once
