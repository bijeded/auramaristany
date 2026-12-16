# Tasks

## 1. Safe destinations

- [x] 1.1 Write failing tests for `safeNextPath` in `__tests__/next-path.test.ts`: accepts `/checkout/x?x=1#plan`; returns `null` for empty, `https://…`, `//host`, `/\host`, `/<tab>/host`, `/..//host`, `javascript:…` and a path without a leading slash. Verify they fail because the helper is missing.
- [x] 1.2 Implement `lib/auth/next-path.ts` (design D4) and verify 1.1 passes.
- [x] 1.3 Add failing tests for the three callers: sign-in with `next=//other-site.com` loads `/portal/today` (`__tests__/auth-full-load.test.tsx`); the callback redirects to this site for the same input; registration leaves it out of `emailRedirectTo` and the sign-in link, and keeps `/checkout/…` in both. Verify the unsafe cases fail against today's code.
- [x] 1.4 Use the helper in `LoginForm.tsx`, `RegisterForm.tsx` and `app/auth/callback/route.ts`. Verify 1.3 passes and that no other code reads `next` from a URL.

## 2. Shared password rule

- [x] 2.1 Write failing tests for a password check in `__tests__/password.test.ts` (too short, different, valid), then implement `lib/auth/password.ts` with registration's current messages. Verify they pass.
- [x] 2.2 Use it in `RegisterForm.tsx` and verify its messages are unchanged.

## 3. Reset screens

- [x] 3.1 Write failing tests for `UpdatePasswordForm` covering: no token shows the invalid-link message; nothing is called on open; an invalid password calls neither Supabase method; success calls `verifyOtp` then `updateUser` and loads `/portal/today`; a rejected link never calls `updateUser`; `same_password` then a retry calls `verifyOtp` only once; a network failure keeps the form.
- [x] 3.2 Build `components/auth/UpdatePasswordForm.tsx` and `app/auth/reset-password/update/page.tsx` (design D2, D3, D5), with a comment naming the exact template link. Copy in neutral Mexican Spanish, colors from tokens, button ≥48px, fields and links ≥44px, errors announced to screen readers. Verify 3.1 passes.
- [x] 3.3 Update `ResetPasswordForm.tsx`: drop `redirectTo`, replace the raw error with a Spanish message, clear it on retry, and meet the same size floors. Verify with a test that provider text never renders.
- [x] 3.4 Add tests to `__tests__/middleware.test.ts` that `/auth/reset-password/update` is not redirected with or without a session, and verify they pass.
- [x] 3.5 Add the template link to L8 in `BACKLOG.md` and verify it matches design D1 exactly.

## 4. Verification before merge

- [x] 4.1 Run `npx tsc --noEmit`, `npm run lint`, `npm run test:run` and `npm run build`; verify all pass.
- [x] 4.2 Check both reset screens in the built-in browser at desktop width and ~375px: form, each error, and the invalid-link state. Verify no overflow and no console errors.
- [x] 4.3 Runtime check against the real Supabase project without sending email. Sign in on the local server as one seeded client, then open a recovery link generated with the admin API for another. The maintainer types the passwords. Verify that reloading doesn't use up the link, the new password lands on Hoy as the link's account, the old one fails for that account, the first client's password still works, and reusing the link shows the invalid message. Then restore the seed password with the admin API.
- [x] 4.4 Run `/security-review` (auth surface). Verify each finding is fixed or dismissed with a reason in the PR body.
- [x] 4.5 Open the PR with the silent-defect flag (none touched; state whether `/code-review` ran) and the pending template step. Verify CI is green, then squash-merge.

## 5. Going live

- [x] 5.1 The maintainer sets the link in Supabase → Authentication → Email Templates → Reset password to `{{ .SiteURL }}/auth/reset-password/update?token_hash={{ .TokenHash }}`, and confirms that Site URL is `https://app.auramaristany.com` and the minimum password length is at least 8. Verify by reading the saved template back. *Saved and confirmed by the maintainer on 2026-12-15. There is no management token to read it back with, so the emailed link in 5.2 is the proof.*
- [x] 5.2 The maintainer registers with their own email on the live demo, requests a reset in Safari, and opens the link from the mail app on their phone. Verify the password changes and they end up signed in. Seeded clients can't be used: `@test.aura.mx` doesn't receive email. Remove the test account afterwards, with the maintainer's approval. *The maintainer reported on 2026-12-15 that every step worked, including the rejected second use. The test account had not been removed when this was archived: approval was pending.*

## Workflow follow-up

- Archive with `/openspec-archive-change` on `chore/archive-fix-password-reset`, syncing both new specs, once 5.2 passes.
