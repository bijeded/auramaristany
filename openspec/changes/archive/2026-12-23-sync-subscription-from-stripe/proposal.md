# Proposal

## Why

Two Stripe events, "subscription updated" and "payment failed", still answer "done" when the database fails, so Stripe never sends them again. They were left out of the December 15 fix because each one carries a copy of the subscription from when it was sent, and retrying an old copy could undo a newer one. This is item D44 and the first fix before launch.

| What goes wrong today | What happens to the client |
|---|---|
| **A1** "Updated" arrives as `canceled` after a finished plan, and reading her subscription fails | `completed` is overwritten with `canceled`. She loses the access kept by clients who finish, and no later event corrects it. |
| **A2** Saving either event fails | Her status, period or scheduled cancellation stays out of date until another event arrives. |
| **A3** An old event arrives late | It overwrites newer data. "Payment failed" always writes `past_due`, even on a subscription that is already `canceled` or `unpaid`, which gives access back to a client who isn't paying. |
| **B1** Checking or saving the automatic "Pago fallido" reason fails when a subscription ends | The reason is lost or saved twice, and the cancellation chart is wrong. |
| **B2** Reading her contact details fails | The "payment failed" or "subscription ended" email is never sent. |

A3 was found while planning. It happens without any database failure, and the same fix covers it.

## What Changes

**Part A: "updated" and "payment failed"**

- Both events are treated as a notice that something changed. The system asks Stripe for the subscription as it is now and saves that.
- If the database or Stripe fails, the event fails and Stripe retries it. This is now safe, because a late retry saves current data.
- `completed` stays final, as today.
- The "payment failed" email is sent only if the subscription still has a payment due (`past_due` or `unpaid`). Today it is always sent. A client who has already paid by the time of a retry doesn't get it, and one whose subscription has already ended gets only the "ended" email.

**Part B: when a subscription ends**

- If the "Pago fallido" reason can't be checked or saved, the event fails and Stripe retries, without saving it twice.
- If the contact details can't be read, for either email, the event fails and Stripe retries.

**Both**

- Review rule 16 in `CLAUDE.md` gains one sentence: an event's copy of a changing object is never saved; the current one is fetched.
- D44 leaves `BACKLOG.md`.

**Non-goals**

- Purchases and renewals: they were fixed on December 15.
- Retrying an email that Resend rejects. That stays logged only, as today.
- A database constraint against two "Pago fallido" rows for one subscription (see design D5).
- Changing which statuses give access, or the text of any email.
- Looking for past cases: the demo data is seeded.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `subscription-billing-lifecycle`: adds that the stored subscription follows Stripe's current state, what happens when saving it fails, and when the "payment failed" and "ended" emails are sent.
- `portal-subscription-management`: the automatic payment-failure reason is neither lost nor duplicated when the database fails.

## Impact

- **Code:** `handleSubscriptionUpdated`, `handlePaymentFailed`, `handleSubscriptionDeleted` and their helpers in `lib/webhooks/stripe-handlers.ts`, plus `__tests__/webhooks.test.ts`.
- **Stripe:** one extra read per "updated" or "payment failed" event. No new event types and no configuration change.
- **Database:** no migration.
- **Docs:** `CLAUDE.md` rule 16 and `BACKLOG.md`.
- **Sensitive surface:** yes: webhooks, money and service-role. `/security-review` is required. No fan-out.
- **Silent-defect surface:** yes: subscription status and cancellation state. `/code-review` is required.
- **Review rules touched:** 8 (status values), 13 (one derivation of the ending), 15 (`past_due` gives access), 16 (webhook retries).
- **Money or people figures:** none added or changed.
