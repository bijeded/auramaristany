# Proposal

## Why

The platform's calendar day is UTC, so it rolls over at 18:00 in Mexico City. A client who trains in the evening sees tomorrow's header and tomorrow's workout, and her log is saved under tomorrow's date. Evening timestamps shown as dates are also a day late: a call on 4 June at 18:30 reads "Tu llamada es el 5 de junio".

This has to land before real clients arrive (backlog D37). The wrong day is stored, not only displayed, so fixing it later would mean correcting client records. The automated-message rules are also still off, so the dates inside their dedupe keys can change today without re-sending anything.

## What Changes

- The calendar day is Mexico City's for every client, wherever she is. It drives the portal headers, the day's content, the Semana calendar, the admin clients list, the admin dashboard heading and the automated-message rules.
- The billing period's start and end move to the same calendar. Moving only "today" would shift week boundaries by a day for anyone who subscribed after 18:00.
- New progress logs, progress photos and enrollment dates are stored with the Mexico City day. For a log, that is the day its form was opened (`portal-progress-logging`).
- The check that accepts a save only for today or the day before uses the same Mexico City day as the form. If only one of them moved, valid evening saves would be refused.
- Timestamps shown as dates (next call, renewal, end of access, message dates) show the Mexico City date, whatever the server's or browser's time zone.
- Values that are already plain dates are never converted. This includes invoice dates, which are stored as midnight UTC. It also fixes the admin payments table, which re-reads that midnight in the browser's zone and shows the previous day in Mexico.
- Semana always shows today. Today it is empty on renewal day until the renewal goes through, and the new calendar would make that more common for evening subscribers.
- The demo seed anchors its periods at an hour that falls on the same date in UTC and in Mexico City.

### Non-goals

- **Per-client time zones.** Clients in Tijuana, Cancún or abroad get Mexico City's midnight.
- **Revenue month cutoff and stored invoice dates.** "Ingresos por mes" keeps its UTC buckets, and `invoice_date` is still written as the UTC day. An evening charge can therefore still be dated the next day. That is a separate money decision.
- **Rolling windows measured in hours**, such as "renews in the next 7 days" and message retention. They compare instants, not days.
- **Correcting existing rows.** Only demo data exists, and L6 deletes it.
- **The rules for what identifies a log and when a save is accepted.** They shipped in `progress-log-per-date` (PR #94) and stay as they are. This change only moves the day they are measured against.
- **Cron schedules** do not move. The message cron runs at 09:00 in Mexico City, when both calendars agree on today's date.

## Capabilities

### New Capabilities

- `platform-calendar-day`: which calendar day it is for the platform, how billing periods and timestamps map to that day, what date new records carry, and which values must never be converted.

### Modified Capabilities

- `portal-week-calendar`: the window uses Mexico City days instead of UTC days, and always includes today.
- `portal-header-date`: the "current real date" in the header is defined as Mexico City's date.
- `automated-messages`: day comparisons use Mexico City days instead of UTC days.
- `demo-seed`: seeded periods start and end on the same date in UTC and in Mexico City.

## Impact

**Code**
- Day math and "today": `lib/content/server-today.ts`, `lib/content/access.ts`, `lib/content/queries.ts`, `lib/content/log-date.ts`, `lib/content/history.ts`, `lib/content/booking-queries.ts`, `app/api/portal/progress/route.ts`.
- Cron: `lib/cron/notice-rules.ts`, `app/api/cron/automated-messages/route.ts`.
- Writers: `app/api/portal/photos/route.ts`, and `enrollment_date` in `lib/webhooks/stripe-handlers.ts`.
- Date labels: `lib/admin/date-helpers.ts` and the portal and admin components that call it or format dates on their own.
- Demo seed: `scripts/seed-demo.ts`, `scripts/history-seed.ts`.

**Docs:** a new ADR (0007) and one new review rule in `CLAUDE.md`.

**Database:** no migration. Every affected date column is written explicitly by the app, so no `current_date` default is in play.

**Dependencies:** none added.

**Review rules touched:** 14 (money figures are deliberately left alone), 16 (a webhook handler is edited, its idempotency is not), 17 (grid day math), 20 (ADRs that name changed symbols).

**Sensitive surface: yes.** The change edits a Stripe webhook handler and code that runs with the service role (photo upload, message cron). `/security-review` runs before the PR.

**Fan-out: yes.** It changes the date logic of the cron that messages every client. Runtime verification is required before merge; the rules stay off.
