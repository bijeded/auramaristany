# Spec Delta

## ADDED Requirements

### Requirement: The stored subscription follows Stripe's current state

When Stripe reports that a subscription changed or that a payment failed, the system SHALL save the status, period and scheduled cancellation that Stripe holds at that moment, not the ones carried by the event. The rules that protect a finished or finishing plan SHALL still apply. An event for a subscription that is not in the database SHALL change nothing and respond successfully.

#### Scenario: An old event arrives after a newer one
- **WHEN** a client's payment fails, she pays, and the event that reported `past_due` is processed afterwards
- **THEN** her subscription stays `active`

#### Scenario: A failed payment is reported after the subscription ended
- **WHEN** a "payment failed" event is processed for a subscription that Stripe already holds as `canceled`
- **THEN** the stored status is not `past_due`, and she has no access to training content

#### Scenario: A failed payment on an unpaid subscription
- **WHEN** a "payment failed" event is processed for a subscription that Stripe holds as `unpaid`
- **THEN** the stored status is `unpaid`

#### Scenario: A renewal payment fails
- **WHEN** a client's renewal payment fails and Stripe holds the subscription as `past_due`
- **THEN** the stored status is `past_due` and she keeps access

#### Scenario: Reactivated before an old event arrives
- **WHEN** a client cancels, reactivates, and the event that reported the cancellation is processed afterwards
- **THEN** her subscription has no scheduled cancellation

#### Scenario: Unknown subscription
- **WHEN** either event arrives for a subscription that is not in the database, and the read succeeded
- **THEN** nothing is saved, no email is sent and the event responds successfully

### Requirement: A subscription change that cannot be saved is retried

When the system cannot read the stored subscription, get the current one from Stripe or save it, it SHALL fail the event so that Stripe retries it. The failed attempt SHALL NOT change the stored subscription or send an email.

#### Scenario: Read fails after a plan was completed
- **WHEN** a client's subscription is stored as `completed`, Stripe reports it as `canceled`, and reading the stored one fails
- **THEN** the event fails and the status stays `completed`
- **AND** the retry also leaves it as `completed`

#### Scenario: Saving fails once
- **WHEN** a client's subscription becomes `past_due`, saving it fails, and Stripe retries once the database works
- **THEN** the retry saves `past_due`

#### Scenario: Stripe cannot be reached
- **WHEN** an event arrives and the current subscription cannot be fetched from Stripe
- **THEN** the event fails and nothing is saved

### Requirement: A concurrent ending is never overwritten

When a stored subscription's status changes while a "subscription changed" or "payment failed" event is being processed, the system SHALL NOT overwrite the new status. It SHALL start again from the current state, without waiting for Stripe to resend the event, and SHALL fail the event if the status keeps changing.

#### Scenario: The subscription ends while a failed payment is being processed
- **WHEN** the system is processing a "payment failed" event and, before it saves, the subscription is stored as `canceled`
- **THEN** the status stays `canceled` and she receives no "payment failed" email

#### Scenario: A plan completes while a change is being processed
- **WHEN** the system is processing a "subscription changed" event and, before it saves, the subscription is stored as `completed`
- **THEN** the status stays `completed`

#### Scenario: Both events of a failed payment arrive together
- **WHEN** a renewal fails and Stripe sends "subscription changed" and "payment failed" at the same time
- **THEN** the status becomes `past_due`, she receives one "payment failed" email, and both events respond successfully

### Requirement: The payment-failed email is sent only while a payment is due

When a payment fails, the system SHALL email the client only if Stripe holds the subscription as `past_due` or `unpaid` when the event is processed.

#### Scenario: Payment still due
- **WHEN** a client's renewal payment fails and the subscription is `past_due`
- **THEN** she receives the "payment failed" email

#### Scenario: Paid before the retry
- **WHEN** processing a failed payment fails, she pays, and Stripe then retries the event
- **THEN** she receives no "payment failed" email

#### Scenario: The last attempt ends the subscription
- **WHEN** her last payment attempt fails and Stripe already holds the subscription as `canceled`
- **THEN** she receives the "subscription ended" email and no "payment failed" email

### Requirement: A failed contact read never skips a billing email

When a "payment failed" or "subscription ended" email is due and the client's contact details cannot be read, the system SHALL fail the event so that Stripe retries it. The email SHALL be the last step, so a retry after a failure never sends it twice.

#### Scenario: Contact read fails when a payment fails
- **WHEN** a payment fails, reading the client's contact details fails, and Stripe retries once the database works
- **THEN** she receives the "payment failed" email once

#### Scenario: Contact read fails when a subscription ends
- **WHEN** a cancelled subscription ends, reading the client's contact details fails, and Stripe retries once the database works
- **THEN** she receives the "subscription ended" email once

#### Scenario: Client without contact details
- **WHEN** either email is due and the read succeeds but there is no email address
- **THEN** no email is sent and the event responds successfully
