# Spec Delta

## MODIFIED Requirements

### Requirement: Week calendar window
The system SHALL compute the calendar window as up to 8 consecutive days starting at today (today plus the next 7 days), using the same Mexico City calendar day and `DEV_DATE` override as `/portal/today`. Today SHALL always be included. Later days whose date is on or after the Mexico City date of the subscription's `current_period_end` MUST be excluded. Days beyond week 4 of the period but before `current_period_end` MUST be clamped to week 4.

#### Scenario: Full window mid-period
- **WHEN** a client with an active subscription opens the calendar 10 days into their billing period
- **THEN** 8 rows are shown: today plus the next 7 days

#### Scenario: Window cut at renewal
- **WHEN** the client's `current_period_end` falls 3 days from today
- **THEN** only today plus the 2 future days before `current_period_end` are shown (3 rows), and no day of the next period appears

#### Scenario: Days 29–31 repeat week 4
- **WHEN** a window day falls after day 28 of the period but before `current_period_end`
- **THEN** that day's content is resolved with `week_number = 4` (same clamp as `/portal/today`)

#### Scenario: Renewal day before the renewal goes through
- **WHEN** a client with portal access opens the calendar on the date of `current_period_end`, before the subscription has renewed
- **THEN** exactly one row is shown, today's, with the same workout `/portal/today` shows

#### Scenario: Evening view
- **WHEN** a client opens the calendar on a Monday at 19:30 Mexico City time
- **THEN** the first row is Monday, marked as today
