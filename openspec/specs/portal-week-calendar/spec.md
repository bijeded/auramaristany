# portal-week-calendar Specification

## Purpose
Lets a client see what today and the next days of their program hold, without opening future days. The list covers only the period already paid for, and says why when that leaves fewer days than usual.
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

### Requirement: Note when the list stops at the renewal date
When the end of the subscription's period leaves the calendar with fewer than 8 days, and the subscription is not ending, the calendar SHALL show below the list the note "Tu próxima semana se activa con tu renovación." The note SHALL be plain text, with no link and no payment information. When all 8 days are shown, no note SHALL appear.

#### Scenario: List cut by the renewal
- **WHEN** a client whose subscription will renew opens the calendar 3 days before `current_period_end`
- **THEN** 3 days are listed and the renewal note appears below them

#### Scenario: Full list
- **WHEN** `current_period_end` is 8 or more days away
- **THEN** 8 days are listed and no note appears

#### Scenario: First day the list is cut
- **WHEN** `current_period_end` is exactly 7 days away
- **THEN** 7 days are listed and the renewal note appears

#### Scenario: Renewal day before the renewal goes through
- **WHEN** a client opens the calendar on the date of `current_period_end`, before the subscription has renewed
- **THEN** only today is listed and the renewal note appears

#### Scenario: No published month
- **WHEN** the calendar has no content month to show and displays "Tu nueva serie se activa con tu próximo pago"
- **THEN** no note is added to that message

### Requirement: Note when the subscription is ending
When the list is cut short and the subscription will not renew, the calendar SHALL show the date the period ends instead of the renewal note, as a Mexico City calendar date with its year. A cancelled subscription in its paid period SHALL read "Tu acceso termina el <fecha>." The last paid month of a finished program SHALL read "Tu último mes termina el <fecha>." A finished program carries a scheduled cancellation too, and SHALL read as finished.

#### Scenario: Cancelled client in her last days
- **WHEN** a client who cancelled opens the calendar 4 days before her access ends on 28 December 2026
- **THEN** 4 days are listed, followed by "Tu acceso termina el 28 de diciembre de 2026.", and nothing mentions a renewal

#### Scenario: Client finishing her program
- **WHEN** a client in the last paid month of a six-month program opens the calendar 5 days before it ends on 4 January 2027
- **THEN** 5 days are listed, followed by "Tu último mes termina el 4 de enero de 2027."

#### Scenario: Ending, but not this week
- **WHEN** a client who cancelled opens the calendar 8 or more days before her access ends
- **THEN** 8 days are listed and no note appears

#### Scenario: Period that ends in the evening
- **WHEN** the period ends on 28 December at 19:00 Mexico City time, which is already 29 December in UTC
- **THEN** the note says 28 December
