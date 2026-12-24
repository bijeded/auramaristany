# Tasks

## 1. Shared helpers

- [x] 1.1 Write failing tests in `__tests__/confirmation-link.test.ts`: the address sent with registration, with and without a destination; and the destination read back from it (a checkout with its own parameters, another site in the address, another site in `next`, empty, and text that isn't an address). Verify they fail because the helpers don't exist.
- [x] 1.2 Add both helpers in `lib/auth/` (design D2, D5), using `safeNextPath`. Use the first one in `RegisterForm.tsx`. Verify that 1.1 and `__tests__/register-form.test.tsx` pass unchanged.
- [x] 1.3 Move `isLinkRejected` from `UpdatePasswordForm.tsx` to `lib/auth/`, with a test for no connection (0), 403, 429 and 500. Verify that `__tests__/update-password-form.test.tsx` passes unchanged.

## 2. Confirmation screen

- [x] 2.1 Write failing tests for `ConfirmAccountForm`: nothing is called on open; the button verifies the token once and loads the destination; without a destination it loads `/portal/today`; a rejected link shows the message with a sign-in link that keeps the destination; no token shows the same message; a lost connection keeps the button, and a second press works.
- [x] 2.2 Add failing tests for requesting another link: it sends the email with the same address as registration; the answer is the same text whatever the account; a rejection shows the Spanish message, never the provider's text, and allows another try.
- [x] 2.3 Build `components/auth/ConfirmAccountForm.tsx` and `app/auth/confirm/page.tsx` (design D1, D3, D4), with a comment naming the exact template link. Copy in neutral Mexican Spanish, colors from tokens, buttons ≥48px, fields and links ≥44px, errors announced to screen readers. Verify that 2.1 and 2.2 pass.
- [x] 2.4 Add tests to `__tests__/middleware.test.ts` that `/auth/confirm` is not redirected with or without a session. Verify that they pass.

## 3. Links already sent

- [x] 3.1 Change the failure test in `__tests__/auth-callback.test.ts`: a rejected code, and a visit with no code, go to `/auth/confirm` and keep a safe `next`; one from another site is dropped. Verify that it fails on the current code.
- [x] 3.2 Update `app/auth/callback/route.ts` (design D4). Verify that 3.1 passes and that `grep -rn callback_failed app components lib __tests__` finds nothing.

## 4. Documentation

- [x] 4.1 In `BACKLOG.md`: delete the D46 section, remove it from "Order of work", use D47 in the example command, delete the D46 note in L4, and add the "Confirm signup" link to the template check in L8. Verify that `grep -n D46 BACKLOG.md` finds nothing and that the link matches design D1 exactly.

## 5. Verification

- [x] 5.1 Run `npx tsc --noEmit`, `npm run lint`, `npm run test:run` and `npm run build`. Verify that all pass.
- [x] 5.2 Runtime check against a disposable local Supabase with this repo's migrations, email confirmation on, the new template link and a local mailbox. In the built-in browser, with separate sessions: register from a checkout and confirm in another browser; open the link twice before confirming; reuse it; request another link and confirm with it; confirm while another account is signed in. Then use the old template link in another browser. Verify each result against the spec.
- [x] 5.3 In the built-in browser, check every state of the screen at desktop size and at 375px. Verify no overflow and no console errors.
- [x] 5.4 Run `/security-review` (auth). Verify that each finding is fixed, or dismissed with a reason in the PR body.

## 6. PR handoff

- [ ] 6.1 Open the PR `feat(auth): confirm an account from any browser` from `task/confirm-account-any-browser`. The body gives the evidence from 5.2, the review result, the silent-defect flag (**none touched**; state whether `/code-review` ran) and the pending template step. Squash-merge on green CI and verify that Production deployed it.

## 7. Going live

- [ ] 7.1 The maintainer sets the link in Supabase → Authentication → Email Templates → Confirm signup to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&redirect_to={{ .RedirectTo }}`, only after 6.1 is deployed. Verify with the email in 7.2.
- [ ] 7.2 The maintainer registers on the live demo from a program's checkout on a computer, with an email that has no account, and opens the link on their phone. Verify that the phone ends up signed in on that checkout, without paying. Remove the test account afterwards, with the maintainer's approval.

## Workflow follow-up

- Archive with `/openspec-archive-change` on `chore/archive-confirm-account-any-browser`, syncing the new spec, once 7.2 passes.
