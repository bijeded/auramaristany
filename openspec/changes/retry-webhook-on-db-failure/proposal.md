# Proposal

## Why

The Stripe webhook sometimes treats a failed database call as an answer. It logs the error, carries on as if there were nothing to do, and tells Stripe the event was handled, so Stripe never sends it again. One bad moment in the database becomes permanent:

| When this fails | What happens to the client |
|---|---|
| **A1** Reading the subscription on a renewal | The paid month is never counted. On a final month, the end of the plan is never scheduled and she is charged for month 7. |
| **A2** Reading the content plan on a renewal | The month is counted but her content doesn't advance. She sees last month again and stays one month behind. |
| **B1** Saving the subscription after checkout | She has paid and has no access. Nothing recovers it. |
| **B2** Reading the subscription when it ends | A client who finished her program is stored as having cancelled. She loses the access kept by clients who finish and gets the "your subscription ended" email. |

A1 and A2 are the two bugs reported after PR #105. B1 and B2 were found while tracing them: same cause, same file, same fix. B1 is the worst of the four. This must be fixed before live payments.

## What Changes

**Part A: renewals**

- If the subscription, the next level or the content plan cannot be read, the event fails and Stripe retries. Nothing is recorded until everything has been read.
- A renewal for a subscription we don't have is still acknowledged, as today.

**Part B: start and end of a subscription**

- If a new subscription cannot be saved, the event fails and Stripe retries.
- If checkout is delivered again for a subscription that already exists, the webhook makes sure the first payment is recorded, then stops. It creates no second subscription and sends no second welcome email.
- A subscription saved by a late retry gets its real status and start date from Stripe, so one cancelled in the meantime is not saved as active (added after the reviews, see design D3).
- Checkout records only the first invoice. Today it records the latest one, which on a late delivery could be a renewal that then never counts.
- If the subscription cannot be read when it ends, the event fails and Stripe retries, instead of recording a cancellation.

**Both**

- Review rule 16 in `CLAUDE.md` gains one sentence: a failed read or write is never treated as "not found" or "done".

**Non-goals**

- `customer.subscription.updated` and `invoice.payment_failed` also ignore failed writes, but they copy a snapshot of the subscription. Retrying an old snapshot could undo a newer one, so they need their own decision. They go to `BACKLOG.md` as D44.
- The welcome email's ignored send error stays separate.
- The automatic cancellation-reason record for failed payments is unchanged.
- No migration, and no search for past cases: the demo data is seeded.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `subscription-billing-lifecycle`: adds what happens when the database fails on a renewal, on a purchase and at the end of a subscription.
- `content-ladder-progression`: adds that content never stays behind because a read failed.

## Impact

- **Code:** `handleInvoicePaid`, `handleCheckoutCompleted`, `handleSubscriptionDeleted` and their read helpers in `lib/webhooks/stripe-handlers.ts`, and `__tests__/webhooks.test.ts`.
- **Docs:** `CLAUDE.md` rule 16, and `BACKLOG.md` (new D44).
- **Sensitive surface:** yes, webhooks, money and service-role. `/security-review` is required. No fan-out.
- **Silent-defect surface:** yes, cancellation state. `/code-review` is required.
- **Review rules touched:** 13 (which ending is recorded), 16 (webhook retries).
- **Money or people figures:** none added or changed.
