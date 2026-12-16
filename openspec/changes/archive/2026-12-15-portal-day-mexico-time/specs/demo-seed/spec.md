# Spec Delta

## ADDED Requirements

### Requirement: Seeded periods fall on one date in both calendars

The seed SHALL take Mexico City's current day as its run date. Every billing period start and end it writes SHALL fall on the same calendar date in UTC and in Mexico City.

#### Scenario: Seed run in the evening
- **WHEN** the seed runs on 4 June at 20:00 Mexico City time
- **THEN** its run date is 4 June, and Sofía's period starts 25 days before 4 June

#### Scenario: Seeded dates match the portal
- **WHEN** a seeded client opens her settings after a seed run
- **THEN** the renewal date shown is the date the seed printed for her period end

#### Scenario: Seeded history matches the portal's grid
- **WHEN** the seed has run and a log for Sofía is dated D
- **THEN** its program day is the one `/portal/today` would have shown on D under the Mexico City calendar
