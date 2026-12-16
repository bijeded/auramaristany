# Design

## Context

See proposal.md for the four cases. All are in `lib/webhooks/stripe-handlers.ts`. The route answers 500 when a handler throws and 200 otherwise, and Stripe retries a 500 for up to three days. So throwing is the recovery mechanism, as long as running the handler again is safe.

The installed Supabase client retries some failed reads by itself (network errors and statuses 503 and 520), which covers short blips. It never retries writes, so B1 has no protection at all.

## Goals / Non-Goals

**Goals:** in the handlers touched, a failed database call is never read as data, and each of them can be run again from any point where it can fail.

**Non-Goals:** the two handlers that copy a snapshot (D6), and any change to what a month, a level or an ending means.

## Decisions

### D1 · Separate "no row" from "failed"

Read with `maybeSingle()`: no row comes back as `data: null` without an error, so any `error` is a real failure and throws. `.single()` reports both as errors, which is how the confusion started.

Where a missing row is legitimate, today's behavior stays: an unknown subscription on a renewal, or a first invoice that arrives before checkout.

Alternative rejected: keep `.single()` and compare the error code with `PGRST116`. Every reader would have to remember it.

### D2 · The read helpers throw

`readCurriculum` and `nextContentPosition` throw on a read error instead of returning an empty map or `null`. Their valid empty results keep their meaning.

In a renewal they now run before the Stripe call. They only read, so rule 16's order still holds. After the call, a failure would leave the end scheduled in Stripe without `completed_at` until the retry, and the portal would show a finishing client as cancelling.

### D3 · Make checkout safe to run again

Throwing on a failed insert is not enough: if the insert works and recording the first invoice fails, the retry finds the subscription already there. The order becomes:

1. Read the content plan and the client's contact details. Throw if either fails.
2. Insert the subscription with the status, scheduled cancellation and start date that Stripe reports now.
   - **Inserted:** send the welcome email, unless the subscription is already cancelled.
   - **Unique violation (`23505`):** it already exists. Read its id and send nothing.
   - **Any other error:** throw.
3. Record the first invoice. Throw if it fails.

The email goes before the invoice on purpose. `sendWelcomeEmail` never throws, and after it, a failure in step 3 retries through the "already exists" path, which sends nothing. In the other order, that failure would lose the email. The contact is read before the insert for the same reason. One gap remains: if the insert is saved but its response is lost, the retry sees a duplicate and no email goes out. Accepted, since the alternative is sending it twice.

The status can't be a fixed `active`, as it was. A retry can run hours later, and any event Stripe sent in between, including a cancellation, found no row to update. The retry would then save a cancelled client as active, and nothing would ever correct it. Both reviews found this.

`stripe_subscription_id` is the only unique column besides the generated id, so `23505` has one meaning.

Alternatives rejected: checking for the row before inserting, which still needs the `23505` case for two copies at once; and an upsert that ignores duplicates, which hides whether the row is new, and the email depends on that.

### D4 · Checkout records only `subscription_create`

Before recording `latest_invoice`, check its `billing_reason`. D3 makes repeated checkouts do work they used to skip, so without this check, resending one after a renewal could record the renewal without advancing the month. The cost is one narrow case: if checkout is first completed after a renewal, the first payment has to be recovered by resending its own event or running the backfill script. It also keeps true that renewals are recorded only by the function that advances the month, which the fix in PR #105 relies on.

### D5 · Reading the ending

`readLocalSubscription` returns its error as well as the row. `handleSubscriptionDeleted` throws on it before writing anything. `handleSubscriptionUpdated` keeps today's behavior (D6).

The ending itself is still decided only by `isCompletionScheduled` and the stored `completed` status.

### D6 · Leave the snapshot handlers alone

`handleSubscriptionUpdated` and `handlePaymentFailed` write the state carried by the event. If one fails, a newer event succeeds, and Stripe then retries the old one, the old state wins: a client who has since paid could go back to `past_due`. The fix is probably to fetch the current subscription from Stripe instead of trusting the event, which is a separate decision. Recorded as D44, together with the cancellation-reason record and the emails sent when a subscription ends or a payment fails, which also ignore failed reads.

### D7 · Extend rule 16

Add to rule 16 in `CLAUDE.md`: *"A failed read or write is never 'not found' or 'done': throw, so the provider retries, and make the handler safe to run again."*

## Risks / Trade-offs

- **An error that never goes away** (for example, checkout for a deleted account) now fails for three days instead of once. Stripe reports failing webhooks by email, which is better than a paid client nobody knows about.
- **The client may wait.** After a failed checkout, the activation page times out after 30 seconds and her access appears when Stripe retries. Today it never appears.
- **The unit tests mock the database**, so the runtime check makes real reads and writes fail through a local proxy.

## Migration Plan

Code only. To roll back, revert the PR.
