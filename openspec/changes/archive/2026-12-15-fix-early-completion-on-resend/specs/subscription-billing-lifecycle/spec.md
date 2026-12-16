# Spec Delta

## ADDED Requirements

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
