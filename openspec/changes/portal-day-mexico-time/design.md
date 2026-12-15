# Design

## Context

See proposal.md for the motivation. Four facts about the current code shape the approach:

- `serverToday()` returns a `Date` that callers use in two ways. Some need a moment ("is this call in the future?"), others need a day (`toISOString().split("T")[0]`, or `getUTC*` inside the grid math). Both compile, so nothing flags a mix-up.
- Stripe writes `current_period_start` and `current_period_end` as full timestamps, and the day math reads their UTC date. Today and the period start therefore have to move together. For a client who subscribed Monday 5 January at 19:00, running the real `getCurrentDayKey` gives:

| Moment (Mexico City) | Today's code | Only "today" moved | Both moved |
|---|---|---|---|
| Mon 5, 19:30 | W1 Tuesday | W1 Monday | W1 Monday |
| Mon 12, 10:00 | W1 Monday | W1 Monday | **W2 Monday** |
| Mon 12, 19:30 | W2 Tuesday | W1 Monday | **W2 Monday** |

- `dayLabel`, `longDateLabel` and `weekdayLabel` accept both plain dates and timestamps and cut at the `T`. That is right for a plain date and a day late for an evening timestamp. `invoices.invoice_date` is the trap: its column is `timestamptz`, but the webhook writes a plain date into it, so it holds midnight UTC. Converting it would show the previous day.

- Since `progress-log-per-date` (PR #94), the Hoy form sends back the date it was loaded with (`effectiveDate`), and `app/api/portal/progress/route.ts` compares it with its own `serverToday()`. The two must use the same calendar, or the route answers 409 to valid evening saves.

## Goals / Non-Goals

**Goals:**
- One module owns the time zone and every conversion from a moment to a day.
- Passing a timestamp where a day is expected fails `tsc`, so the compiler lists the call sites instead of a grep.
- The grid rules (4-week clamp, first day of a period) keep their behavior. Only the dates fed to them change.

**Non-Goals:**
- A general date library, or a time zone setting per client or per environment.
- Changing how `finance-helpers.ts` buckets or windows anything.

## Decisions

### 1. A branded `CalendarDay` with two constructors

New pure module `lib/calendar-day.ts`, usable from server and client code:

- `PLATFORM_TIME_ZONE = "America/Mexico_City"`: the only place the zone is written.
- `type CalendarDay`: a branded `"YYYY-MM-DD"` string.
- `mexicoDay(instant: Date | string): CalendarDay`: for a real moment.
- `storedDay(value: string): CalendarDay`: for a value that already is a date. It takes the first ten characters and converts nothing.
- `addDays(day, n)`: steps a day forward or back.

Database fields stay typed as `string`, so each call site has to choose between `mexicoDay` and `storedDay`. That choice is the bug in this area, and the brand puts it in the diff where it can be reviewed.

`mexicoDay` uses `Intl.DateTimeFormat` with `formatToParts`, so it does not depend on how a locale orders the date. The day count between two dates reuses the existing `daysBetween`.

*Alternatives considered:*
- *Plain strings with a naming convention.* This is today's situation, and it already produced the wrong call date.
- *`date-fns-tz` or Luxon.* A dependency for one conversion that the runtime already does.
- *A fixed `-06:00` offset.* Correct today, since Mexico City has had no daylight saving since October 2022, but it would break silently if that changed and for older dates.
- *Setting `TZ` on Vercel.* The day math uses `getUTC*` and `toISOString`, which ignore `TZ`. It also has no effect in the browser, so client components would still disagree.

### 2. `serverToday()` returns a day; a new `serverNow()` returns the moment

`serverNow(): Date` takes over the current body, with the `DEV_DATE` override and its production guard. `serverToday(): CalendarDay` becomes `mexicoDay(serverNow())`. The changed return type makes every current caller fail to compile until it picks one.

| Caller | Uses |
|---|---|
| `getTodayContent` (including `effectiveDate`), `getWeekCalendar` | `serverToday()` |
| Progress save route | `serverToday()` |
| Admin clients list | `serverToday()` |
| `getBookingState` | `serverNow()` |
| Message cron: call still in the future | `serverNow()` |
| Message cron: rule evaluation | the day of that same `serverNow()` value |

`effectiveDate` and the save route therefore move in the same commit, and the return type change makes it impossible to update one and compile without the other. `isAcceptedLogDate` takes "today" as a `CalendarDay` and steps back with `addDays`, replacing its own day arithmetic. The date sent by the form stays a plain `string`: it is untrusted input, already validated by the route's schema.

`upsertProgressLog` no longer reads the clock, so it needs no change.

The cron reads the clock once and derives the day from it, so one run cannot straddle midnight with two answers.

The portal header and the dashboard heading must ignore `DEV_DATE` (portal-header-date spec), so they use `mexicoDay(new Date())` rather than `serverToday()`. The photo upload ignores it today and keeps doing so.

### 3. The period bounds are converted inside the grid helpers

`getCurrentDayKey` and `getUpcomingDayKeys` keep taking the raw Stripe timestamps and convert them with `mexicoDay` themselves. "Today" becomes a required `CalendarDay`; the `new Date()` default is removed, because it is a hidden clock read in the wrong calendar.

Two readers use a period start outside those helpers and get the same conversion: the `log_date >=` filter in `getPerformanceData`, and in `notice-rules.ts` both the "before the period started" guard (rule 17) and the booking `period_key`.

*Alternative considered:* converting in each query. That leaves several places to forget one, which is the failure shown in the table above.

### 4. Semana always includes today

`getUpcomingDayKeys` applies the `current_period_end` cut from tomorrow onwards. Access is already decided by subscription status, and Hoy shows today's workout on renewal day, so an empty Semana contradicted it. Without this, an evening subscriber would lose the single row she sees today during her renewal day.

### 5. Date labels take a `CalendarDay`

`dayLabel`, `longDateLabel` and `weekdayLabel` accept only a `CalendarDay`, and `weekdayLabel` loses its optional argument. Each caller states what it holds:

| Value | Constructor |
|---|---|
| `current_period_end`, `endsAt`, next call, message dates | `mexicoDay` |
| `enrollment_date`, `log_date`, `taken_at`, `last_activity_date` | `storedDay` |
| `invoice_date` | `storedDay`, with a comment on why |

Components that format on their own (`MessagesList`, the message page, `MessagesAdmin`, `PaymentsTable`, the dashboard's recent payments) move to these helpers, or pass `PLATFORM_TIME_ZONE` where they also show a time. The format each one shows today is kept.

### 6. The seed anchors at noon UTC

Noon UTC is 06:00 in Mexico City, the same date in both calendars. The existing UTC month and day arithmetic in `seed-demo.ts`, and the dates it prints, stay correct without being rewritten. `TODAY` becomes Mexico City's current day at 12:00 UTC.

*Alternative considered:* anchoring at Mexico City midnight (06:00 UTC). It also works, but sits exactly on the boundary.

### 7. Record it as ADR 0007 and one review rule

Nothing in CI catches a new `toISOString().split("T")[0]`. ADR 0007 records the decision and its reasons. `CLAUDE.md` gets a numbered review rule: a moment becomes a day only through `mexicoDay`, a stored date only through `storedDay`.

## Risks / Trade-offs

- **[A stored date is wrapped in `mexicoDay`, or the reverse, and compiles]** → The brand forces a choice but cannot check it. Tests pin both cases with an evening timestamp and a midnight-UTC invoice date, and the runtime check compares real rows.
- **[Tests pass only because of the machine's time zone]** → The new tests use explicit UTC timestamps on both sides of 18:00, and the suite is run under `TZ=UTC` and `TZ=America/Mexico_City`.
- **[The booking `period_key` changes for evening subscribers, so a sent reminder could repeat]** → Both rules shipped turned off. A task confirms in the real database that they still are, and that the ledger is empty, before merge.
- **[Existing seeded clients have periods at midnight UTC, which is the previous day in Mexico City]** → Until the next reseed their renewal dates show one day earlier and their grid starts a day earlier. It is cosmetic, affects only demo data, and L6 removes it. Reseeding resets the demo, so it is left to the maintainer.
- **[Forms open during an evening deploy]** → Between 18:00 and midnight, a form loaded from the old code carries tomorrow's date, which the new code refuses as a future date. Logs saved that evening also stay dated the next day. Merging before 18:00 Mexico City time avoids both.
- **[Clients outside Mexico City's zone see the day change at an odd hour]** → Accepted. It is the decision this change records. The zone lives in one module, so a per-client zone would start there.

## Migration Plan

1. Merge before 18:00 Mexico City time, since merging deploys (see Risks). There is no database migration and no configuration change.
2. Rollback is reverting the PR. Dates stored in the meantime are correct calendar dates and need no repair.
