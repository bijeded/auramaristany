# 0007. The platform's calendar day is Mexico City's

Status: Accepted · Date: 2026-12-15

## Context

Every "today" was the UTC date of the server clock, so the portal's day changed at 18:00 in
Mexico City. A client training in the evening saw tomorrow's workout under tomorrow's date,
and her log was stored a day late. Timestamps shown as dates were cut at the `T`, which is
also the UTC date: a call on 4 June at 18:30 read "Tu llamada es el 5 de junio".

Nothing flagged any of it. A timestamp and a date are both `string`, `serverToday()` returned
a `Date` that callers used as a moment or as a day, and everything is correct until 18:00.

## Decision

**The calendar day is Mexico City's, for every client, wherever she is.** `lib/calendar-day.ts`
is the only place that names the time zone or turns a moment into a day:

- `mexicoDay(instant)` is for a real moment: a period bound, a booked call, a message.
- `storedDay(value)` is for a value that already is a date: `log_date`, `taken_at`,
  `enrollment_date`. It converts nothing.

Both return a branded `CalendarDay`, and everything that works with days accepts only that.
Passing a raw database string does not compile, so each call site states which of the two it
has. `serverToday()` returns a `CalendarDay`; `serverNow()` returns the moment.

Two consequences are easy to undo by accident:

1. **Both sides of a comparison move together.** Stripe's `current_period_start` is a
   timestamp. With only "today" in Mexico City time, a client who subscribed on a Monday at
   19:00 would start week 2 on Tuesday, and her first evening's log would fall before her
   own period. `getCurrentDayKey` therefore takes the raw timestamp and converts it itself.
2. **`invoices.invoice_date` is a date, not a moment.** The column is `timestamptz`, but the
   webhook writes a plain date, so it holds midnight UTC. `mexicoDay` would show the day
   before. It takes `storedDay`.

## Alternatives considered

- **A time zone per client**: rejected for now. It needs a stored preference and a day that
  differs between a client and Aura's view of her. It would start in `lib/calendar-day.ts`.
- **Plain strings and a naming convention**: rejected. That is what produced the wrong call
  date.
- **`TZ=America/Mexico_City` on the server**: rejected. `toISOString` and `getUTC*` ignore
  it, and it does not reach the browser.
- **A fixed `-06:00` offset**: rejected. It is right today, because Mexico City dropped
  daylight saving in October 2022, but wrong for earlier dates and silent if that changes.
- **A date library**: rejected. One conversion that `Intl` already does.

## Consequences

- A client in Tijuana or abroad sees the day change at Mexico City's midnight, not her own.
- The type forces a choice; it cannot check that the choice is right. Wrapping a stored date
  in `mexicoDay` compiles and shows the previous day. Review rule 22 exists for that.
- **Money follows the same day** (since 2026-12-16; it was first left on UTC). The webhook
  and `scripts/backfill-first-invoices.ts` write `invoice_date` as `mexicoDay(created)`, still
  stored as midnight UTC, so "Ingresos por mes" bucketing by UTC month buckets by the Mexico
  City day; its current month is `mexicoDay(now)`'s. Before, a charge after 18:00 was dated the next day and, on a month's last
  evening, counted in the next month. Rows written before the change keep their UTC day.
- The demo seed anchors at noon UTC, which is the same date in both calendars. Anchored at
  midnight UTC, every seeded period would start a day early for the portal.
- The message cron runs at 09:00 in Mexico City, when both calendars agree on today. Only
  the period start moved for it.
