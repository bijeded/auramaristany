# Design

## Context

See proposal.md for the cases. Everything is in `lib/webhooks/stripe-handlers.ts`. The route answers 500 when a handler throws, and Stripe then retries. The December 15 change made the other handlers throw and left these two out (its design, D6), because they save the event's own copy of the subscription.

Stripe doesn't guarantee the order of events, and its docs recommend fetching the latest object before acting on a copy that may be old. `handleCheckoutCompleted` already does this.

## Goals / Non-Goals

**Goals:** any of the three handlers can fail at any step and run again, hours later and in any order, with the same result.

**Non-Goals:** a queue, a log of processed events, or changes to how the ending of a plan is decided.

## Decisions

### D1 · One function saves the current subscription

A new `syncSubscription(supabase, stripeSubscriptionId)` is used by both handlers:

1. Read the local row with `readLocalSubscription`. Throw on error; return `null` if there is no row.
2. Fetch the subscription with `stripe.subscriptions.retrieve`. Throw on error.
3. Apply today's rules for a finished or finishing plan, unchanged, and save.
4. Return the row's `profile_id` and Stripe's current status.

`handleSubscriptionUpdated` only calls it. `handlePaymentFailed` calls it and then decides on the email. `handlePaymentFailed` stops writing a fixed `past_due`, so it also follows the rules for finished plans, which it skips today.

With no local row it stops before calling Stripe. If the event arrived before checkout, checkout saves Stripe's current state itself.

Alternatives rejected:
- **Throw only when the event says `canceled`**, which is final and safe to retry. It fixes A1 but leaves A2 and A3.
- **Compare event dates and skip old ones.** Stripe advises against ordering events by `created`, and it would need a new column.

### D2 · Save only if the status hasn't changed since it was read

The update filters by the status read in step 1 and returns the saved row. If no row comes back, another event changed it in the meantime: start again from step 1 in the same request, up to three times, and then throw so Stripe retries.

Starting again matters because the collision is normal: every failed renewal sends "updated" and "payment failed" together. Throwing at once, as first planned, would delay the email until Stripe's next retry (found in the code review).

Without this there is a real case: the last payment attempt fails and Stripe sends "payment failed" and "deleted" almost together. The first could fetch `past_due`, the second could save `canceled`, and then the first would save `past_due`. No later event would correct it, and the client would keep access without paying.

The local row must be read **before** fetching from Stripe. In the other order, an ending saved between the two would pass the filter.

Alternative rejected: a database lock. The Supabase client can't hold one across a call to Stripe.

### D3 · The ending is still decided in one place

`isCompletionScheduled` and the stored `completed` status keep deciding whether a plan finished, in that function and in `handleSubscriptionDeleted`. Precedence is unchanged: stored `completed` first, then a scheduled completion, then Stripe's status. The status values come from `SubscriptionStatus` in `lib/supabase/types.ts`, and their `CHECK` is in migration 017. No values are added.

`handleSubscriptionDeleted` doesn't fetch from Stripe: a deleted subscription can't change again.

### D4 · When the "payment failed" email goes out

Only if Stripe's status is `past_due` or `unpaid`. The email asks her to update her card so she doesn't lose access, which is wrong once she has paid or the subscription has ended. The two statuses go in a constant typed as `readonly SubscriptionStatus[]`.

Both emails read the contact with `getProfileContact`, which already throws on error, using the `profile_id` from the local row. `getContactBySubscription` is deleted. The email stays the last step, so nothing after it can fail and cause a second one.

### D5 · The "Pago fallido" reason

Check with `.limit(1)` instead of `maybeSingle()`, and throw if the check or the insert fails. `maybeSingle()` returns an error when there are two rows, and today's code can already create two. Once errors throw, such a subscription would fail on every retry.

Alternative rejected: a unique index. It would also cover two copies of the event processed at the same instant, but it needs a migration for a case whose only effect is one extra row in a chart.

### D6 · Extend rule 16

Add to rule 16 in `CLAUDE.md`: *"Never save an event's copy of an object that can still change: fetch the current one, because a late retry carries an old copy."*

## Risks / Trade-offs

- **Two "updated" events processed at the same instant, with the same status,** can still leave the older period or scheduled cancellation. → The window drops from hours to milliseconds. The status, which controls access, is covered by D2.
- **An error that never goes away** fails until Stripe stops retrying. → Stripe reports failing webhooks by email, which is better than not knowing.
- **The "payment failed" email depends on Stripe already holding the subscription as `past_due`.** → Checked with a real failed renewal: `past_due` came before the "payment failed" event.

## Migration Plan

Code only. To roll back, revert the PR.
