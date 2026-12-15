# Spec Delta

## MODIFIED Requirements

### Requirement: Daily evaluation of automated rules

The system SHALL evaluate all automated message rules once per day via a scheduled cron route. The route MUST authenticate with `Authorization: Bearer <CRON_SECRET>` and MUST reject any request without the correct secret. The middleware `matcher` MUST continue to exclude `api/cron` so the route is reachable without a session. All day comparisons SHALL use whole Mexico City calendar days, for today and for `current_period_start` alike, and SHALL derive "today" from the shared `serverToday()` helper so `DEV_DATE` is honored in development. Whether a booked call is still in the future SHALL be decided by the exact moment, not by the day.

#### Scenario: Request without the cron secret
- **WHEN** a request reaches the automated-messages cron route without a matching `Authorization: Bearer <CRON_SECRET>` header
- **THEN** the route responds 401 and evaluates no rules and sends nothing

#### Scenario: Authorized daily run
- **WHEN** the cron route is invoked with the correct secret
- **THEN** every active rule is evaluated against every client whose subscription grants access, and a summary of what was sent is returned

#### Scenario: Dry run
- **WHEN** the cron route is invoked with the correct secret and `dryRun=1`
- **THEN** the route reports **aggregate counts** — how many clients were considered and how many notices each rule would send — and writes no ledger rows, no messages, and sends no email
- **AND** the response contains no per-client identifiers or period keys, because a period key for the inactivity rule is that client's last activity date

#### Scenario: Implausible fan-out
- **WHEN** a single run would send to more than the configured per-run cap of clients
- **THEN** the run aborts without sending, and reports the attempted count as an error

#### Scenario: Evening subscriber's booking window
- **WHEN** a client subscribed on a Monday at 19:00 Mexico City time and Aura's `agendar` run starts on the week 2 Monday cell
- **THEN** the booking reminder is sent on the following Monday, the first day that client sees the window in her portal

#### Scenario: Run in the Mexico City evening
- **WHEN** the route is invoked at 20:00 Mexico City time
- **THEN** it evaluates that same day, not the next one
