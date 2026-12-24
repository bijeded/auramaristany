# Tasks

Tests go in `__tests__/webhooks.test.ts`. Each new test is run on the current code first and must fail for the reason stated.

## 1. "Subscription updated" (A1, A2, A3)

- [x] 1.1 Prepare the mocks: `subscriptions.retrieve` returns the current subscription, and the update supports the status filter and returns the saved row. Pass the subscription through `retrieve` in the existing `handleSubscriptionUpdated` tests. Verify that they still pass on the current code.
- [x] 1.2 Add tests: the event says `past_due` and Stripe says `active`, so `active` is saved; the event says cancellation scheduled and Stripe says not, so none is saved; a failed read rejects without saving (replaces the test "`updated` sigue escribiendo aunque no pueda leer la fila"); a failed Stripe call rejects without saving; a failed save rejects; a save that matches no row rejects; no local row resolves without calling Stripe. Verify that each one fails on the current code, except those that pin behavior it already has.
- [x] 1.3 Add `syncSubscription` (D1, D2, D3) and use it in `handleSubscriptionUpdated`, reading the local row before calling Stripe. Replace the comment that cites D44. Verify that 1.2 and the existing tests for finished and finishing plans pass, and that swapping the two reads breaks a test.

## 2. "Payment failed" (A2, A3, B2)

- [x] 2.1 Add tests: Stripe says `past_due` or `unpaid`, so that status is saved and one email is sent; `active` or `canceled`, so that status is saved and no email is sent; a finished plan stays `completed`; a failed save or contact read rejects with no email; the retry sends it once; an unknown subscription resolves with no email. Verify that the ones covering new behavior fail on the current code.
- [x] 2.2 Use `syncSubscription` in `handlePaymentFailed`, with the email rule and contact read from D4. Verify that 2.1 passes.

## 3. When a subscription ends (B1, B2)

- [x] 3.1 Add tests: a failed check for the reason rejects without saving another; a failed insert rejects with no email, and the retry saves one reason and sends one email; two existing reasons resolve without adding a third; a failed contact read rejects, and the retry sends the email once. Verify that the first, second and fourth fail on the current code because it resolves.
- [x] 3.2 Apply D5 and the contact read from D4 in `handleSubscriptionDeleted`, and delete `getContactBySubscription`. Verify that 3.1 and the existing ending tests pass, and that `grep -rn getContactBySubscription app lib __tests__` finds nothing.

## 4. Documentation

- [x] 4.1 Add the sentence from D6 to rule 16 in `CLAUDE.md`. In `BACKLOG.md`, delete the D44 section, remove it from "Order of work" and use D46 in the example command. Verify that `grep -rn "D44" BACKLOG.md CLAUDE.md lib __tests__` finds nothing.

## 5. Verification

- [x] 5.1 Run `npx tsc --noEmit`, `npm run lint`, `npm run test:run` and `npm run build`. Verify that all four pass.
- [ ] 5.2 Prepare the runtime check. Note the account, profile, subscription, invoice and cancellation-reason counts. Create a disposable client (`@test.aura.mx`) and a Stripe test-mode subscription paid with a test card, through the API and not checkout, so the live demo sends no welcome email. Insert her local row. The local server reaches the real database through a local proxy that fails chosen requests until told to stop. Verify that email is off locally and that the live demo has already handled Stripe's events for that subscription.
- [ ] 5.3 Send signed events only to the local server and check the row after each one:
  - "Updated" carrying an old `past_due`: 200, and the row stays `active`.
  - "Payment failed" with the subscription paid: 200, and the row stays `active`.
  - "Updated" with the read failing, then with the save failing: 500 each time and no change. Without the failure: 200.
  - "Deleted" with reason `payment_failed` and the reason insert failing: 500 and no reason. Without the failure: 200 and one reason. Sent a third time: still one.
  - Row set to `completed`, subscription then cancelled in Stripe, and "updated" with the read failing: 500 and still `completed`. Without the failure: 200 and still `completed`.
- [ ] 5.4 Clean up: delete the disposable account first and then its Stripe customer. Verify that the counts match those from 5.2.
- [ ] 5.5 Run `/security-review` (webhooks, money, service-role) and `/code-review` (subscription status and cancellation state). Verify that each finding is fixed, or dismissed with a reason in the PR body.

## 6. PR handoff

- [ ] 6.1 Open the PR `fix(webhooks): save Stripe's current subscription and retry on failure` from `task/sync-subscription-from-stripe`. The body gives the evidence from 5.3, the review results, the silent-defect flag (**yes: subscription status and cancellation state**), and what was not checked at runtime: a real failed payment and the delivery of both emails, because they would send mail to an address that doesn't exist (BACKLOG L8 §7 covers the failed payment and its email). Squash-merge on green CI and verify that Production deployed it.

## Workflow follow-up

- Archive with `/openspec-archive-change` on `chore/archive-sync-subscription-from-stripe`, syncing both delta specs.
