# Design

## Context

See proposal.md for the motivation. `handleInvoicePaid` handles a renewal in this order:

1. Read the subscription.
2. Compute the next month and whether it completes the plan.
3. If it does, and `completed_at` is empty, tell Stripe to cancel at period end.
4. Call `record_invoice_and_advance`, which records the invoice and advances in one transaction, or returns `false` if the invoice was already there.

Step 3 acts before anything has established that the invoice is new. It sits there on purpose (review rule 16): after step 4, a failed Stripe call could never be retried, because the retry would find the invoice recorded and stop.

## Goals / Non-Goals

**Goals:** a repeated invoice never reaches Stripe, and the retry guarantee of rule 16 stays intact.

**Non-Goals:** replacing the database gate. `record_invoice_and_advance` remains the only authority on whether an invoice counts.

## Decisions

### D1 · Look the invoice up, read-only, before the Stripe call

Between steps 1 and 2, read `invoices` by `stripe_invoice_id`. If a row exists, return.

This does not break rule 16. In this branch, a recorded renewal invoice proves that its Stripe call, if it needed one, already succeeded, because the record is only written afterwards. If the Stripe call fails, nothing is recorded and the retry goes through the full path again.

That proof needs the webhook to be the only writer of renewal invoices, and it was not: `scripts/backfill-first-invoices.ts` inserted any missing paid invoice, renewals included, without calling Stripe or advancing the month. Run while a final invoice was still being retried, it would have made that retry return early, and month 7 would be charged. The script now inserts only first invoices (`subscription_create`), which is what its name and its original design say. `/security-review` found this.

Alternatives rejected:

- **Move the Stripe call after `record_invoice_and_advance`.** This is the failure rule 16 exists to prevent: month 7 would be charged.
- **Undo the cancellation when the function returns `false`.** It could also undo a cancellation the client asked for herself, and it leaves a window in which the end is scheduled.
- **A Stripe idempotency key.** The wrong call was never made before, so there is nothing for the key to match.

### D2 · Read the subscription first, then the invoice

The order matters and must be stated in a code comment. Suppose two copies of the month-5 invoice overlap:

- **Invoice first:** the second copy finds no record, the first copy commits, and the second then reads month 5 and schedules the end. The bug is back.
- **Subscription first:** if the second copy read month 4, it computes month 5 and schedules nothing. If it read month 5, the first copy had already committed, and the invoice was written in the same transaction, so the lookup finds it.

### D3 · A failed lookup fails the event

If the query returns an error, log it and throw: the route answers 500 and Stripe retries. Treating an error as "not recorded" would reopen the bug, and treating it as "recorded" would lose a paid month.

### D4 · Keep the `completed_at` check

It still covers a new invoice arriving for a plan that is already scheduled to end. Removing it gains nothing.

### D5 · One derivation, unchanged

Whether a plan is complete is still decided only by `computeMonthsUpdate`. "Is this subscription ending?" is still answered only by `deriveCancellationState`.

### D6 · Clarify rule 16

Add to rule 16 in `CLAUDE.md`: *"A read-only check that the event is already recorded may come first, as long as the record is only written after the outward call succeeds."* Without it, a later reader could take the new check for a violation and remove it.

## Risks / Trade-offs

- **One more query per renewal.** It uses the column's unique index, and a repeat now skips the curriculum reads and the function call.
- **The unit tests mock the database**, so they cannot prove the overlap in D2. They pin the order of the two reads; the runtime check covers the rest of the path.
- **The runtime check uses the shared demo database and Stripe test mode.** It runs on a disposable client, removed at the end. The seeded clients are only sent invoices they already have.

## Migration Plan

Code only. It takes effect when Production deploys the merge. To roll back, revert the PR.
