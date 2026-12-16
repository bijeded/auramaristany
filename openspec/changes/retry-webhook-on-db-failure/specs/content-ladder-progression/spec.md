# Spec Delta

## ADDED Requirements

### Requirement: Content never falls behind because a read failed

When the content plan or the next level cannot be read while a renewal is processed, the system SHALL record neither the invoice nor the month, and SHALL fail the event so that Stripe retries it. A content plan that could not be read SHALL NOT be treated as an empty one.

#### Scenario: Read fails and the retry succeeds
- **WHEN** a client at position 2 pays for her next month, the content plan cannot be read, and Stripe retries once the database works
- **THEN** the first attempt records nothing
- **AND** the retry records the invoice and moves her to position 3

#### Scenario: Next level exists but has no content yet
- **WHEN** every read succeeds and the next level has no content
- **THEN** the month is counted and her position stays where it is, as before
