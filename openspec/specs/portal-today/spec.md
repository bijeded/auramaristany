# portal-today Specification

## Purpose
Defines what a client finds on "Hoy": the day's physical activity and the month's pillars, how each one opens, and what appears when there is nothing for the day.

## Requirements

### Requirement: Hoy presents the program as buttons
For programs with pillars (CuarentaMás and CuarentaMás Extra), Hoy SHALL show one button for the day's physical activity, labeled "Actividad física del día", and one for each active pillar of the client's current content month. It SHALL NOT show the workout or a pillar's content on Hoy itself.

#### Scenario: Activity and pillars
- **WHEN** a CuarentaMás client whose month has two active pillars opens Hoy on a day with an activity
- **THEN** they see three buttons: "Actividad física del día" and the two pillars

#### Scenario: All pillars active
- **WHEN** the month has its four pillars active and the day has an activity
- **THEN** five buttons are shown

#### Scenario: A day without an activity
- **WHEN** the day has no activity and the month has one active pillar
- **THEN** only that pillar's button is shown

### Requirement: Only what has content gets a button
A pillar SHALL be active when it is published for the client's current content month and has at least one content block. A day SHALL have an activity when its program day is published and has at least one content block.

#### Scenario: Published but empty pillar
- **WHEN** Aura has published a pillar without adding any content
- **THEN** Hoy shows no button for it

#### Scenario: Unpublished pillar
- **WHEN** a pillar has content but is not published
- **THEN** Hoy shows no button for it

#### Scenario: Rest written as content
- **WHEN** the day is a published "Descanso Activo" with content
- **THEN** "Actividad física del día" is shown and opens that content

### Requirement: Buttons keep a fixed order and Aura's titles
The physical activity SHALL come first, followed by the pillars in the order the admin lists them. Each pillar's button SHALL show the title Aura wrote for that month.

#### Scenario: Order does not depend on when pillars were created
- **WHEN** Aura created "Respiraciones y suelo pélvico" before "Alimentación con intención"
- **THEN** Hoy lists "Alimentación con intención" first, as the admin does

#### Scenario: Long title on a phone
- **WHEN** a pillar's title is longer than the button's width on a 375px screen
- **THEN** it wraps inside the button and the page does not scroll horizontally

### Requirement: Each button opens its own page with a way back
Each button SHALL open a separate page with that content, and each page SHALL have a control at the top, at least 44px tall, that returns to Hoy. The Hoy tab SHALL stay marked as current on these pages.

#### Scenario: Opening a pillar
- **WHEN** a client taps a pillar's button
- **THEN** a page opens with the pillar's title and all its content in order, with nothing to expand

#### Scenario: Going back
- **WHEN** the client uses the control at the top of an activity or pillar page
- **THEN** they return to Hoy, even if they opened the page directly from a link

### Requirement: The activity page is the workout on Hoy
For programs with pillars, the workout and its log SHALL be on the activity page, with the same content, logging and notes that Hoy had. Where another specification refers to the workout or form on Hoy or at `/portal/today`, it SHALL apply to this page for these programs.

#### Scenario: Logging from the activity page
- **WHEN** a client marks an exercise, enters reps and writes a note on the activity page
- **THEN** they are saved as before, and are there when the client goes back to Hoy and reopens the activity

#### Scenario: Leaving right after typing
- **WHEN** a client types a note and returns to Hoy before the autosave runs
- **THEN** the note is saved

### Requirement: Programs without pillars open the workout on Hoy
For programs without pillars (Strong & Fit), Hoy SHALL show the day's workout directly, without buttons.

#### Scenario: Strong & Fit client
- **WHEN** a Strong & Fit client opens Hoy on a day with an activity
- **THEN** they see the progress banner and the workout with its log, and no buttons

### Requirement: Hoy says when there is nothing to show
When there is neither an activity nor an active pillar, Hoy SHALL show the message "Sin actividades". It SHALL NOT describe the day as a rest day.

#### Scenario: Nothing published for the day
- **WHEN** a CuarentaMás client opens Hoy on a day without an activity, in a month without active pillars
- **THEN** they see "Sin actividades" and no buttons

#### Scenario: Strong & Fit day without an activity
- **WHEN** a Strong & Fit client opens Hoy on a day without an activity
- **THEN** they see "Sin actividades"

### Requirement: The progress banner does not depend on the day
Hoy SHALL show the progress banner whenever the client has a current content month, including on days without an activity.

#### Scenario: Day without an activity
- **WHEN** a client opens Hoy on a day without an activity
- **THEN** the banner shows their month and week above the buttons or the "Sin actividades" message

### Requirement: The banner's bar measures what its text says
In a fixed-term program, the progress banner's bar SHALL show the client's month out of the program's total months, the same share Perfil shows. In a program with no end, the bar SHALL show the week out of the month's four weeks.

#### Scenario: Last week of an early month
- **WHEN** a CuarentaMás client is on "Mes 2 de 6 · Semana 4"
- **THEN** the bar is one third full, and Perfil shows 33%

#### Scenario: Program with no end
- **WHEN** a Strong & Fit client is on week 3 of their month
- **THEN** the bar is three quarters full

### Requirement: Pages with nothing to show return to Hoy
An activity or pillar page that has no content for the client at that moment SHALL send them to Hoy. So SHALL the retired Pilares page.

#### Scenario: Pillar from another month
- **WHEN** a client opens a saved link to a pillar that is not active in their current month
- **THEN** they land on Hoy

#### Scenario: Activity page on a Strong & Fit subscription
- **WHEN** a Strong & Fit client opens the activity page's address
- **THEN** they land on Hoy, with the workout

#### Scenario: Old Pilares address
- **WHEN** a paying client opens `/portal/pilares`
- **THEN** they land on Hoy

#### Scenario: Graduated client
- **WHEN** a client with a `completed` subscription opens the activity page or a pillar page
- **THEN** they are sent to the graduated view, as with any training content
