# Spec Delta

## MODIFIED Requirements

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

### Requirement: Navigation tab "Semana"
The portal bottom nav SHALL show the same five tabs to every client with access to training content, whatever their program: "Hoy" (icon `Sun`), "Semana" (icon `CalendarDays`, routed to `/portal/semana`), "Historial", "Mensajes" and "Perfil" (icon `User`, routed to `/portal/settings`). It SHALL NOT include a "Pilares" tab.

#### Scenario: Tab present and ordered
- **WHEN** the portal nav renders for a CuarentaMás, CuarentaMás Extra or Strong & Fit client
- **THEN** tabs appear in order: Hoy (Sun) · Semana (CalendarDays) · Historial · Mensajes · Perfil (User)

#### Scenario: Active state
- **WHEN** the client is on `/portal/semana`
- **THEN** the "Semana" tab renders in the active (lavender) state
