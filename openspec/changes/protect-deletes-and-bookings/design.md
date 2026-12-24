# Design

## Context

See proposal.md for the four problems. Constraints that shape the fix:

- `program_day_blocks.day_id` cascades when its day is deleted. `progress_logs.program_day_id` does not (migration 001), so the database already refuses to delete a logged day.
- `save_day_blocks` (migration 021) replaces a day's blocks in one transaction.
- Calendly retries a failed delivery for up to 24 hours with growing pauses, and disables the webhook if deliveries keep failing after that.

## Goals / Non-Goals

**Goals:** fix all four without a migration.

**Non-Goals:** a single transaction for copying a whole week.

## Decisions

**D1. `deleteDay` deletes only the day row.** The cascade removes the blocks in the same statement, so it is all or nothing. Error code `23503` (still referenced) becomes the "has client records" message; the database is the authority, so there is no check that could go stale.

**D2. Overwriting updates the destination day in place.** First check `progress_logs` for the destination, then replace its blocks with `save_day_blocks`, then update its details. Deleting and inserting again, as today, can lose the destination if the insert fails. If the last step fails, Aura sees an error and copying again completes it.
Alternative: a `clone_day` Postgres function, fully atomic. Rejected for now: it needs a migration on the live demo database for a case that a retry already fixes.

**D3. Logged days are refused, not overwritten.** Client records store results by exercise id. New exercises would leave the client's history pointing at exercises that no longer exist.

**D4. Copying to an empty cell inserts the day, then calls `save_day_blocks`.** If the blocks fail, the new day is deleted. If that also fails, an empty day remains and the error is still shown.

**D5. `cloneWeek` checks every destination day for records before writing anything.** One query for the whole week. `cloneDay` returns whether the cell was occupied, and the two components offer to overwrite only then.

**D6. Booking functions throw on a database error.** The route already turns an exception into a 500 and logs only the message. The thrown text is fixed and never includes the database's message, which could contain the email.

**D7. "Created" inserts and never updates** (`ignoreDuplicates` on `calendly_invitee_uri`), so a cancelled row stays cancelled. **"Canceled" updates by invitee URI; if no row matched and the email maps to a profile, it writes the row already cancelled.** Both events carry the email and time. Rescheduling creates a new invitee URI, so it is not blocked. The status values stay in `BookingStatus`, matching the `CHECK` in migration 012. ADR 0001 is updated: its "accepted residual" no longer applies.

**D8. The webhook finds the client by equality on the lowercased email,** not with `ilike` (added after review). The database API treats `*` as a wildcard and offers no way to escape it: an address containing one could match another client, or match several and now fail every retry. Every stored email is lowercase. `escapeLikePattern` is removed and rule 5 updated.

## Risks / Trade-offs

- [A client logs a day between the check and the overwrite in D2] → Same result as Aura editing that day at that moment. Accepted.
- [A permanent database failure makes Calendly disable the webhook] → Only after 24 hours of failures; today those bookings would be lost without a trace.
- [A client's photos are removed and then deleting the account fails] → Same as today. The client keeps an account without photo files, and trying again finishes it.
