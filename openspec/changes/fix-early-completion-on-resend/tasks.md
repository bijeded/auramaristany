# Tasks

## 1. Handler, test-first

- [x] 1.1 In `__tests__/webhooks.test.ts`, let the Supabase mock answer the `invoices` lookup by `stripe_invoice_id` (default: not recorded). Verify that the existing tests still pass unchanged.
- [x] 1.2 Reproduce the bug: a CuarentaMás subscription at 5 of 6 receives an invoice that is already recorded. Expect a successful return, no `stripe.subscriptions.update` and no `record_invoice_and_advance`. Verify that it fails on today's code because Stripe is called.
- [x] 1.3 Add tests for: a recorded invoice on a rolling plan does nothing; a lookup error rejects, with no Stripe call and no record (D3); the subscription is read before the invoice (D2); a new final invoice still calls Stripe first and then records. Verify that the first three fail on today's code and the last one passes.
- [x] 1.4 Add the lookup to the renewal branch of `handleInvoicePaid` (D1–D4) and rewrite the comments that describe the old order, including why the subscription is read first. Verify that 1.2 and 1.3 pass. Adapt the existing "una redelivery" test, which must keep covering the case where the function itself returns `false`.
- [x] 1.5 Add the sentence from D6 to rule 16 in `CLAUDE.md`, and run `grep -rn "idempot" docs/adr openspec/specs openspec/config.yaml` for text that contradicts it. Verify that nothing does, or correct it.
- [x] 1.6 Limit `scripts/backfill-first-invoices.ts` to `subscription_create` invoices (D1; found by `/security-review`). Verify against a real test-mode subscription that it skips a renewal and still picks up a first invoice.

## 2. Verification

- [x] 2.1 Run `npx tsc --noEmit`, `npm run lint`, `npm run test:run` and `npm run build`. Verify that all four pass.
- [x] 2.2 Before and after, on a seeded client at month 5 of 6 (Lucía Jiménez or Leticia Zamora): send the local server a signed `invoice.paid` for an invoice she already has. Her Stripe id is synthetic, so nothing can change. Verify that `main` answers 500, because it calls Stripe for an unknown subscription, that this branch answers 200, and that her row and invoice count are identical throughout.
- [x] 2.3 Full path on a disposable client (`@test.aura.mx`) with a real test-mode CuarentaMás subscription, created without a charge the way the seed does it, and a row at month 4. Using signed events against the local server, verify in both Stripe and the database: a new invoice moves her to month 5 with no end scheduled; the same invoice again changes nothing; the next new invoice moves her to month 6 with `completed_at` set and the Stripe subscription ending at period end; that invoice again changes nothing.
- [x] 2.4 Clean up: delete the disposable account first and then its Stripe customer, so the live demo's webhook finds no one to email. Verify that the demo database has the same accounts and invoice count as before 2.3.
- [x] 2.5 Run `/security-review` (webhooks, money) and `/code-review` (cancellation state). Verify that each finding is fixed, or dismissed with a reason in the PR body.

## 3. PR handoff

- [ ] 3.1 Open the PR `fix(webhooks): keep repeated invoices from ending a plan early` from `task/fix-early-completion-on-resend`. The body gives the evidence from 2.2 and 2.3, the review results and the silent-defect flag (**yes: cancellation state**). Squash-merge on green CI and verify that Production deployed it.

## Workflow follow-up

- Archive with `/openspec-archive-change` on `chore/archive-fix-early-completion-on-resend`, syncing the delta spec.
