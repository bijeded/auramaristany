# portal-week-calendar Specification

## Purpose
TBD - created by archiving change a12-portal-week-calendar. Update Purpose after archive.
## Requirements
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

### Requirement: Read-only titles with no future navigation
The calendar SHALL display, per row, a capitalized Spanish date label and the day's title only. Future rows MUST NOT link anywhere nor expose day ids. Today's row MUST be visually highlighted and link to the day's activity: the activity page for programs with pillars, `/portal/today` for programs without them. When today has no title to show, its row MUST link to `/portal/today`. Day blocks/exercise content MUST NOT be fetched.

#### Scenario: Today row opens the activity
- **WHEN** a CuarentaMás client taps the first (today) row on a day with an activity
- **THEN** the day's activity page opens

#### Scenario: Today row links to Hoy
- **WHEN** a Strong & Fit client taps the first (today) row
- **THEN** they navigate to `/portal/today`

#### Scenario: Today row on a day without an activity
- **WHEN** today's row reads "Sin actividades" and the client taps it
- **THEN** they navigate to `/portal/today`

#### Scenario: Future rows are inert
- **WHEN** the client taps any future row
- **THEN** nothing happens (no link, no navigation affordance)

### Requirement: Rest days and unpublished days
Days with no `program_day` row visible to the client for the resolved (series, week, day) SHALL render with the label "Sin actividades", the same wording Hoy uses. They SHALL NOT be labeled as rest days. The calendar reads through the RLS-aware client; the `program_days` policy (`published = true or is_admin()`) therefore hides unpublished days, which render like days without content. The query SHALL NOT add its own `published` filter nor bypass RLS.

#### Scenario: Rest day rendering
- **WHEN** a window day has no `program_day` row
- **THEN** the row shows the date with a "Sin actividades" label

#### Scenario: Rest written as content
- **WHEN** a window day is a published "Descanso Activo"
- **THEN** the row shows that title

#### Scenario: Unpublished day hidden by RLS
- **WHEN** a window day exists but has `published = false`
- **THEN** the row renders as "Sin actividades" for the client (RLS filters the row); no service-role read is used

### Requirement: Access gating
The calendar SHALL be served only to authenticated clients whose subscription status grants portal access (`active`/`trialing`/`past_due` via the existing access path), reading data with the RLS-aware client and identity from `getUser()`. Series selection MUST use `months_elapsed` (never dates).

#### Scenario: No accessible subscription
- **WHEN** a user without an access-granting subscription requests `/portal/semana`
- **THEN** they are handled like other portal routes (redirected per middleware / sin-suscripcion flow), and no calendar data is returned

### Requirement: Navigation tab "Semana"
The portal bottom nav SHALL show the same five tabs to every client with access to training content, whatever their program: "Hoy" (icon `Sun`), "Semana" (icon `CalendarDays`, routed to `/portal/semana`), "Historial", "Mensajes" and "Perfil" (icon `User`, routed to `/portal/settings`). It SHALL NOT include a "Pilares" tab.

#### Scenario: Tab present and ordered
- **WHEN** the portal nav renders for a CuarentaMás, CuarentaMás Extra or Strong & Fit client
- **THEN** tabs appear in order: Hoy (Sun) · Semana (CalendarDays) · Historial · Mensajes · Perfil (User)

#### Scenario: Active state
- **WHEN** the client is on `/portal/semana`
- **THEN** the "Semana" tab renders in the active (lavender) state

