# Proposal

## Why

When Stripe sends a paid invoice twice, a six-month client can lose her last month. If any renewal invoice we already recorded arrives again while she is in month 5 of 6, the webhook counts it as month 6 and tells Stripe to end the subscription. The database then recognizes the repeat and changes nothing, but Stripe has already scheduled the end.

Month 6 is never charged or delivered. Because our side never recorded a completion, the ending is stored as `canceled` instead of `completed`: she loses the access kept by clients who finish, gets the "your subscription ended" email with its invitation to reactivate, and counts as a client who left. Stripe documents that it can deliver an event more than once, and anyone can resend one from its dashboard.

This must be fixed before live payments. No current subscription is affected: on 2026-12-15 no fixed-term subscription in the demo database had an end scheduled without a recorded completion.

## What Changes

- Before scheduling the end of a fixed-term plan, the webhook checks whether the invoice is already recorded. If it is, it responds successfully and does nothing else, in Stripe or in the database.
- If that check fails, the webhook responds with an error so Stripe retries. It never guesses.
- Scheduling the end for a genuinely new final invoice is unchanged: Stripe first, then the record.
- The backfill script records only first invoices, as its name says. Otherwise a renewal it recorded would look already processed (added during implementation, see design D1).
- Review rule 16 in `CLAUDE.md` gains one sentence saying when a read-only check may come before the outward call.

**Non-goals**

- No change to how months, content position or completion are calculated, or to `record_invoice_and_advance`.
- No migration.
- No repair of past subscriptions, since none is affected.
- The other webhook gap found earlier, where the welcome email's send error is ignored, stays separate.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `subscription-billing-lifecycle`: adds that an already-recorded invoice never schedules the end of a plan, and that a check that cannot be completed is retried.

## Impact

- **Code:** the renewal branch of `handleInvoicePaid` in `lib/webhooks/stripe-handlers.ts`, `scripts/backfill-first-invoices.ts`, and `__tests__/webhooks.test.ts`.
- **Docs:** `CLAUDE.md`, rule 16.
- **Sensitive surface:** yes, webhooks and money. `/security-review` is required. No fan-out.
- **Silent-defect surface:** yes, cancellation state. `/code-review` is required.
- **Review rules touched:** 13 (an end scheduled in Stripe without `completed_at` reads as a cancellation), 16 (order of the outward call and the idempotency gate).
- **Money or people figures:** none added or changed.
