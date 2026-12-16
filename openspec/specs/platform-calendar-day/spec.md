# platform-calendar-day Specification

## Purpose

Defines which calendar day it is for the whole platform, so that the day a client sees, the day her records carry and the dates shown to her and to Aura all follow the same Mexico City calendar.

## Requirements

### Requirement: The platform day is Mexico City's

The platform SHALL use the calendar day in Mexico City as "today" for every client and for the admin, regardless of where the client is, of the server's time zone and of the browser's time zone. The day SHALL change at midnight in Mexico City.

#### Scenario: Evening in Mexico City
- **WHEN** a client opens Hoy on Monday 12 January at 19:30 Mexico City time
- **THEN** the header and the workout are Monday's, not Tuesday's

#### Scenario: The day changes at midnight
- **WHEN** a client opens Hoy at 23:59 and again at 00:01 Mexico City time
- **THEN** the first visit shows the day that is ending and the second shows the new day

#### Scenario: Client in another time zone
- **WHEN** a client in Tijuana opens Hoy at 23:30 her time on Monday, which is already Tuesday in Mexico City
- **THEN** she sees Tuesday's workout

#### Scenario: Admin in the evening
- **WHEN** Aura opens the dashboard or the clients list at 20:00 Mexico City time
- **THEN** the dashboard heading shows that day's date, and a client who logged progress that day reads "hoy"

### Requirement: Billing periods are placed on the same calendar as today

Whenever a billing period's start or end is compared with a day, the platform SHALL use the Mexico City date of that start or end. The content week, the weeks shown ahead, the performance charts and the automated-message rules SHALL all use that date.

#### Scenario: Evening subscriber's second week
- **WHEN** a client subscribed on Monday 5 January at 19:00 Mexico City time and opens Hoy on Monday 12 January at 10:00
- **THEN** she sees week 2, Monday

#### Scenario: First evening counts as day one
- **WHEN** that client opens Hoy on Monday 5 January at 19:30
- **THEN** she sees week 1, Monday

#### Scenario: First evening's log reaches the charts
- **WHEN** that client logs an exercise on the evening she subscribed
- **THEN** the log is included in the current month's performance charts

### Requirement: New records carry the Mexico City day

The platform SHALL store the Mexico City day as the date of a new progress photo and a new enrollment. A new progress log SHALL carry the Mexico City day on which its form was opened.

#### Scenario: Evening workout
- **WHEN** a client saves her workout on 4 June at 20:00 Mexico City time
- **THEN** the log is dated 4 June, and reopening Hoy that evening shows what she saved

#### Scenario: Workout that crosses midnight
- **WHEN** a client opens Hoy on 4 June at 23:50 Mexico City time and saves at 00:05
- **THEN** the save is accepted and the log is dated 4 June

#### Scenario: Evening photo
- **WHEN** a client uploads a progress photo on 30 June at 21:00 Mexico City time
- **THEN** the photo is dated 30 June and appears under June

#### Scenario: Evening enrollment
- **WHEN** a client completes checkout on 4 June at 19:00 Mexico City time
- **THEN** her "Fecha de inicio" is 4 June

### Requirement: A save is checked against the same day its form shows

When the platform decides whether a progress save is for today or the day before, it SHALL use the same Mexico City day that the Hoy form was loaded with. A form opened and saved within one Mexico City day SHALL NOT be refused as out of date.

#### Scenario: Save in the evening
- **WHEN** a client opens Hoy at 19:00 Mexico City time and saves at 19:30
- **THEN** the save is accepted as the current day's

#### Scenario: Form opened before 18:00 and saved after
- **WHEN** a client opens Hoy at 17:50 Mexico City time and saves at 18:10
- **THEN** the save is accepted as the current day's, because the day has not changed

### Requirement: Moments shown as dates use Mexico City's date

When a stored moment in time is shown as a date, the platform SHALL show its Mexico City date. This covers the next call, the next charge, the end of access or of the plan, and message dates, in the portal and in the admin. The same moment SHALL show the same date when the page is server-rendered and after it loads in any browser.

#### Scenario: Evening call
- **WHEN** a client has a call booked for 4 June at 18:30 Mexico City time
- **THEN** the portal says the call is on 4 June

#### Scenario: Evening renewal
- **WHEN** a client's period ends on 5 February at 19:00 Mexico City time
- **THEN** the client's settings and the admin clients list both show 5 February

#### Scenario: Browser in another time zone
- **WHEN** a message sent on 4 June at 23:30 Mexico City time is read in a browser set to Madrid time
- **THEN** its date reads 4 June, and does not change while the page loads

### Requirement: Plain dates are never shifted

A value that already stands for a calendar date SHALL be shown as that date, with no time zone conversion. This covers log, photo, enrollment and invoice dates, including an invoice date stored as midnight UTC.

#### Scenario: Payment date in a Mexico browser
- **WHEN** Aura opens the payments table from Mexico and an invoice is dated 8 June
- **THEN** the table shows 8 June, the same date the client sees in her payment history

#### Scenario: Log date in history
- **WHEN** a client opens a log dated 4 June from her history
- **THEN** the page shows 4 June

### Requirement: The calendar day does not move money figures

Adopting the Mexico City day SHALL NOT change the amounts or the month buckets of any revenue figure, nor the date written for a new invoice.

#### Scenario: Revenue by month is unchanged
- **WHEN** the same invoices are aggregated before and after this behavior applies
- **THEN** every month of "Ingresos por mes" has the same total
