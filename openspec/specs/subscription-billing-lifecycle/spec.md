# subscription-billing-lifecycle Specification

## Purpose

Cuándo empieza y cuándo deja de cobrar una suscripción, y cómo termina. Distingue los programas de plazo fijo —que cobran un número definido de meses y luego se acaban— de los rolling, que cobran hasta que la cliente cancela. Cubre también la diferencia entre terminar un programa y abandonarlo, que no son lo mismo ni para el cobro ni para lo que la cliente conserva después.

## Requirements
### Requirement: A fixed-term subscription stops billing at its defined end

A subscription on a `fixed_term_monthly` program SHALL stop billing once the client has paid for the program's full duration. On the paid month at which `months_elapsed` reaches `duration_months`, the system SHALL record `completed_at` and cancel the Stripe subscription **at period end**.

Cancellation SHALL be at period end and never immediate: the client has paid for that month and SHALL retain it in full. The system SHALL NOT wait for a further paid invoice before ending the subscription, as that would charge the client for a month beyond the program.

The status SHALL become `completed` only when that final period actually ends, not when completion is scheduled. The two are a month apart: completion is scheduled at the *start* of the final paid month, and `completed` is the status that withdraws training content. Writing it early would take from the client the month she has just paid for. `completed_at` is therefore the record that completion is *pending*, and the status change follows at period end.

#### Scenario: Final month of a fixed-term program is scheduled to end
- **WHEN** the paid invoice that brings a CuarentaMás subscription to `months_elapsed = 6` with `duration_months = 6` is recorded
- **THEN** `completed_at` is recorded and the Stripe subscription is set to cancel at period end, and the status remains unchanged

#### Scenario: The client keeps her final paid month
- **WHEN** a subscription is scheduled to complete and its current period has not yet ended
- **THEN** the client retains full access to that month's training content until the period ends

#### Scenario: Status becomes completed when the period ends
- **WHEN** the final period of a subscription carrying `completed_at` ends and Stripe deletes it
- **THEN** the status becomes `completed`

#### Scenario: No invoice beyond the program
- **WHEN** the period following a completed subscription's final month would begin
- **THEN** no further invoice is raised and the client is not charged

#### Scenario: Before the final month
- **WHEN** a paid invoice brings a CuarentaMás subscription to `months_elapsed = 3` with `duration_months = 6`
- **THEN** the status is unchanged and no cancellation is scheduled

### Requirement: A repeated invoice never schedules the end of a plan

Receiving a renewal invoice that is already recorded SHALL NOT schedule the end of a fixed-term subscription, whatever month the client is in. The system SHALL respond successfully and leave both the Stripe subscription and the stored subscription unchanged.

#### Scenario: Latest invoice repeated in the second-to-last month
- **WHEN** a CuarentaMás client is at `months_elapsed = 5` of 6 and the invoice that brought her there is received again
- **THEN** no end is scheduled in Stripe, `months_elapsed` stays at 5 and `completed_at` stays empty
- **AND** the event responds successfully

#### Scenario: Older invoice repeated in the second-to-last month
- **WHEN** a CuarentaMás client is at `months_elapsed = 5` of 6 and the invoice for month 3 is received again
- **THEN** no end is scheduled in Stripe and nothing changes

#### Scenario: Both copies arrive at almost the same time
- **WHEN** the invoice for month 5 of 6 is received twice and the second copy is processed while the first is being recorded
- **THEN** the month advances once, to 5, and no end is scheduled in Stripe

#### Scenario: The real final invoice still ends the plan
- **WHEN** a CuarentaMás client is at `months_elapsed = 5` of 6, an earlier invoice has been repeated, and a new renewal invoice is then paid
- **THEN** `months_elapsed` becomes 6, `completed_at` is recorded and the Stripe subscription is set to cancel at period end

#### Scenario: Final invoice repeated after the plan was scheduled to end
- **WHEN** the invoice that scheduled the end is received again, before or after the final period ends
- **THEN** nothing changes and the event responds successfully

### Requirement: An unverifiable invoice is retried

When the system cannot determine whether a renewal invoice is already recorded, it SHALL fail the event so that Stripe retries it, without scheduling any end and without recording or advancing anything.

#### Scenario: The check fails and the retry succeeds
- **WHEN** a client's new final invoice arrives, the check for an existing record fails, and Stripe retries the event once the check works
- **THEN** the first attempt changes nothing in Stripe or in the database
- **AND** the retry schedules the end and advances the subscription to its final month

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

### Requirement: A rolling subscription bills until the client cancels

A subscription on a `rolling_monthly` program SHALL NOT complete and SHALL continue billing every month until the client cancels it. `CuarentaMás Extra` SHALL be a rolling program, matching how it is sold.

#### Scenario: Rolling subscription passes six months
- **WHEN** a CuarentaMás Extra subscription reaches `months_elapsed = 7`
- **THEN** it continues billing, its status is unchanged, and no completion occurs

#### Scenario: Rolling subscription ends only by cancellation
- **WHEN** a client on a rolling program cancels
- **THEN** the subscription ends at the end of the already-paid period, per the existing cancellation behavior

### Requirement: Completion is terminal and outranks generic cancellation

The deletion handler SHALL distinguish a subscription that finished from one that was quit: when the deleted subscription carries `completed_at`, its status SHALL become `completed`; otherwise it SHALL become `canceled` as before. Once a subscription's status is `completed`, no later event SHALL change it to `canceled`.

Without this rule, completing a program would be recorded as quitting it, and the client would lose the access granted to clients who finished.

#### Scenario: Stripe deletes a subscription scheduled to complete
- **WHEN** a `customer.subscription.deleted` event arrives for a subscription carrying `completed_at`
- **THEN** the status becomes `completed`, not `canceled`

#### Scenario: A completed status is never downgraded
- **WHEN** a `customer.subscription.deleted` event is redelivered for a subscription whose status is already `completed`
- **THEN** the status remains `completed`

#### Scenario: Ordinary cancellation is unaffected
- **WHEN** a `customer.subscription.deleted` event arrives for a subscription carrying no `completed_at`
- **THEN** the status becomes `canceled` as before

#### Scenario: Completion logs no involuntary cancellation
- **WHEN** the subscription deleted at the end of a completed period carries `cancellation_details.reason` of `cancellation_requested`
- **THEN** no cancellation survey row is written

### Requirement: Stored statuses and application statuses agree

The set of statuses the database permits SHALL match the set the application defines. `completed` and `trialing` SHALL both be permitted, and any future status value SHALL be added to the constraint in the same change that introduces it.

#### Scenario: Completion is storable
- **WHEN** the system writes a status of `completed`
- **THEN** the write succeeds

#### Scenario: Trial status is storable
- **WHEN** the system writes a status of `trialing`
- **THEN** the write succeeds

### Requirement: Checkout enforces no eligibility gate

Purchase eligibility SHALL be decided by Aura's evaluation outside the platform, which directs a client to the program and level she qualifies for. The checkout path SHALL NOT refuse a purchase on the basis of the client's previous or current subscriptions.

The content-derived prerequisite rules SHALL be removed, because they refuse precisely the clients Aura has evaluated and approved: a client sent directly to an advanced level has no qualifying prior subscription.

#### Scenario: Evaluated client enters at an advanced level
- **WHEN** a client with no prior subscription starts checkout for CuarentaMás Extra Avanzado
- **THEN** the checkout proceeds

#### Scenario: Client continuing from a finished program
- **WHEN** a client whose CuarentaMás subscription is `completed` starts checkout for CuarentaMás Extra
- **THEN** the checkout proceeds

#### Scenario: No prerequisite refusal remains
- **WHEN** any client starts checkout for any active variant
- **THEN** the purchase is never refused for failing a prerequisite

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
