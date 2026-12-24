# Proposal

## Why

Four admin and webhook operations ignore a failed database call and carry on as if it had worked. Each one loses data or hides the failure:

| Where | What happens |
|---|---|
| **A1** Deleting a day that clients have logged (`lib/admin/dayActions.ts`, `deleteDay`) | The exercises are erased first. Then the database refuses to delete the day, because client records point to it. Aura sees an error and the day is left published and empty. |
| **A2** Copying a day or week over existing days (`cloneDay`, `cloneWeek`) | The same erasure, and its error is ignored. If the copied exercises fail to save, Aura is told the copy worked. |
| **B** Deleting a client (`app/api/admin/clients/[clientId]/route.ts`) | If the subscription check cannot be read, it counts as "no subscriptions" and a paying client can be permanently deleted. Photo files that fail to delete stay in storage with nothing pointing to them. |
| **C** A Calendly booking or cancellation (`lib/content/booking-queries.ts`) | If the database fails, Calendly is told the event was saved and never sends it again. The booking or cancellation is lost. |

A1 follows from the code and the database schema; it has not been reproduced on the live demo, because that would destroy content.

## What Changes

**A: days**

- Deleting a day removes the day and its content together, or nothing.
- A day with client records cannot be deleted or overwritten. Aura sees why, and the day stays as it was. She can still edit it.
- Copying a week onto a week with such a day copies nothing and names the day.
- A copy that fails is reported, and never leaves an empty day behind.
- "¿Sobrescribir?" is offered only when the destination is occupied, not after any error.

**B: clients**

- If the subscriptions or photos cannot be read, or the photo files cannot be deleted, the client is not deleted and Aura sees an error.

**C: bookings**

- If a booking event cannot be saved, the webhook answers with an error and Calendly retries it (for up to 24 hours, per its documentation).
- A cancelled booking stays cancelled when an older "created" event arrives late. Today that would reactivate it. ADR 0001 accepted this because it was rare; retries make it likely, so it has to be fixed together.

- The client is found by exact email. Today an address containing `*` could match another client (found in review).

**D: error texts**

- Uploading a progress photo shows a generic Spanish message on failure instead of the database's raw text. The message-cleanup cron stops returning raw database text too.

**Non-goals**

- No migration and no change to who can delete what.
- Stripe webhook handlers (D44 in `BACKLOG.md`).
- Deleting a single photo and creating a Stripe customer at checkout also ignore some errors, with much smaller consequences. They go to `BACKLOG.md`.
- No search for past lost bookings.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-content-authoring`: adds the rules for deleting and copying days.
- `admin-clients-list`: adds that a client is deleted only after the checks succeed.
- `portal-booking`: adds retries for booking events that could not be saved, and that a cancellation is final.

## Impact

- **Code:** `lib/admin/dayActions.ts`, `components/admin/DayCellMenu.tsx`, `components/admin/CloneWeekButton.tsx`, `app/api/admin/clients/[clientId]/route.ts`, `lib/content/booking-queries.ts`, `app/api/webhooks/calendly/route.ts`, `app/api/portal/photos/route.ts`, `app/api/cron/purge-messages/route.ts`, and their tests.
- **Docs:** ADR 0001, `CLAUDE.md` rule 5 and `BACKLOG.md`.
- **Sensitive surface:** yes, service-role and webhooks. `/security-review` is required. No fan-out change: the cron only changes its error text.
- **Silent-defect surface:** yes, booking status and reads behind RLS. `/code-review` is required.
- **Review rules touched:** 3, 5, 6, 10, 16, 20.
- **Money or people figures:** none.
