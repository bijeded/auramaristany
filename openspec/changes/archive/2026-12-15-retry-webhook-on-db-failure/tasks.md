# Tasks

Part A is groups 1 and 2. Part B is groups 3 and 4, and can be dropped without affecting Part A.

## 1. Renewals: the subscription (A1)

- [x] 1.1 In `__tests__/webhooks.test.ts`, add tests: a renewal whose subscription read fails rejects, with no Stripe call and no record; the same for a first invoice; a renewal with no matching subscription still resolves and records nothing. Verify that the first two fail on today's code because it resolves.
- [x] 1.2 Use `maybeSingle()` and throw on error in both reads of `handleInvoicePaid` (D1). Verify that 1.1 and the existing tests pass, changing the mock only as needed for `maybeSingle()`.

## 2. Renewals: the content (A2)

- [x] 2.1 Add tests: a failed read of the content plan and a failed read of the next level each reject without recording; on a final month, a failure followed by a successful retry records the completion once. Verify that they fail on today's code because the month is recorded.
- [x] 2.2 Make `readCurriculum` and `nextContentPosition` throw on read errors (D2). Verify that 2.1 passes, along with the existing tests for empty levels and frozen positions.

## 3. Checkout (B1)

- [x] 3.1 Add tests: a failed insert rejects; a failed content read rejects before inserting; a unique violation records the first invoice and sends no welcome email; a failed invoice record rejects after the email was sent once; a `latest_invoice` that is a renewal is not recorded. Verify that each fails on today's code for its stated reason.
- [x] 3.2 Rewrite the steps after `subscriptions.retrieve` in `handleCheckoutCompleted` per D3 and D4, with a comment on why the email goes before the invoice. Verify that 3.1 and the existing checkout tests pass.

- [x] 3.3 Fix the review findings, test-first: save Stripe's current status, scheduled cancellation and start date; send no welcome email for a cancelled subscription; read the contact before inserting; in renewals, read the content before calling Stripe; make the mock's `single()` return an error when there is no row. Verify that the new tests fail first, and that changing any `maybeSingle()` in the handlers back to `single()` breaks a test.

## 4. Endings (B2)

- [x] 4.1 Add tests: a failed read in `handleSubscriptionDeleted` rejects with no status written and no email; `handleSubscriptionUpdated` behaves as before when its read fails. Verify that the first fails on today's code because it writes `canceled`.
- [x] 4.2 Return the error from `readLocalSubscription` and throw on it in `handleSubscriptionDeleted` (D5). Verify that 4.1 passes.

## 5. Documentation

- [x] 5.1 Add the sentence from D7 to rule 16 in `CLAUDE.md`, and D44 to `BACKLOG.md` with the reason from D6, updating the index range. Verify that `grep -rnE "idempot|retr(y|ies)" docs/adr openspec/specs` shows nothing that contradicts them.

## 6. Verification

- [x] 6.1 Run `npx tsc --noEmit`, `npm run lint`, `npm run test:run` and `npm run build`. Verify that all four pass.
- [x] 6.2 Runtime check with a disposable client (`@test.aura.mx`) and a Stripe test-mode subscription paid with a test card. The local server reaches the real database through a local proxy that fails chosen requests until told to stop. Confirm first that email is off locally, and wait until the live demo has handled Stripe's own events for that subscription. For each of A1, A2, B1 and B2, send a signed event with the failure on and then again with it off. Verify a 500 that changes nothing, then a 200 with the right result, and for B1 a third delivery that changes nothing, plus a subscription cancelled in Stripe before its checkout is processed. For B2, send a signed event and do not cancel in Stripe, so the live demo does not process an ending.
- [x] 6.3 Clean up: delete the disposable account first and then its Stripe customer. Verify that account, profile, subscription and invoice counts match those taken before 6.2.
- [x] 6.4 Run `/security-review` (webhooks, money, service-role) and `/code-review` (cancellation state). Verify that each finding is fixed, or dismissed with a reason in the PR body.

## 7. PR handoff

- [x] 7.1 Open the PR `fix(webhooks): retry when the database fails` from `task/retry-webhook-on-db-failure`. The body gives the evidence from 6.2, the review results and the silent-defect flag (**yes: cancellation state**). Squash-merge on green CI and verify that Production deployed it.

## Workflow follow-up

- Archive with `/openspec-archive-change` on `chore/archive-retry-webhook-on-db-failure`, syncing both delta specs.
