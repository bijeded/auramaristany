# Proposal

## Why

Nobody can reset a forgotten password. The email link leads to `/auth/reset-password/update`, which does not exist (404). Separately, sign-in, registration and the email-confirmation callback accept `next=//other-site.com`, so a link that starts on Aura's own sign-in page can end on someone else's site. Both must be fixed before real clients join.

## What Changes

- Add the missing "new password" screen at `/auth/reset-password/update`.
- The reset link works in any browser or device, not only the one that requested it. Today it depends on a cookie from the requesting browser, so asking in Safari and opening the link in the Gmail app would fail even if the page existed.
- Opening the link does not use it up. Only submitting the new password does, so email scanners that open links can't spoil it.
- An expired, used or incomplete link shows a clear message and a way to request another.
- The "request a link" screen stops showing Supabase's raw English errors.
- Every place that reads `next` goes through one check that only accepts paths on this site: sign-in, registration and the callback. Registration was not in the original report; it has the same check.
- Registration and reset share one password rule (at least 8 characters, both fields equal).
- **Manual step outside the repo:** the maintainer changes the link in Supabase's "Reset password" email template. Until then, emailed links do not work.

**Non-goals**

- The registration confirmation email keeps its current link. It has the same one-browser limit: opened elsewhere, the account is confirmed, but the person lands on sign-in with no explanation and loses their checkout destination.
- Changing the password while signed in (Ajustes).
- Magic links, social sign-in, two-factor, and rate limiting beyond Supabase's own (L8).
- The 40px controls on the sign-in and registration screens.
- The app's own emails (welcome, payment failed) and their silent failures.

## Capabilities

### New Capabilities
- `password-reset`: requesting a reset link and choosing a new password from it.
- `post-auth-redirect`: where a person may be sent after signing in, registering or confirming their email.

### Modified Capabilities

None. No existing spec covers sign-in, registration or password reset.

## Impact

- **Sensitive surface: auth.** `/security-review` runs before the PR. No RLS, service-role, webhook, money or migration changes, and no fan-out.
- **Review rules touched:** 2 (the account comes from the link Supabase verifies, never from an id in the page), 4 (`next` is untrusted input, checked on the server in the callback), 6 (raw provider errors never reach the person).
- **Silent-defect surface:** none.
- **New:** `app/auth/reset-password/update/page.tsx`, `components/auth/UpdatePasswordForm.tsx`, `lib/auth/next-path.ts`, `lib/auth/password.ts`, `lib/supabase/link-client.ts`, and tests.
- **Changed:** `components/auth/ResetPasswordForm.tsx`, `LoginForm.tsx`, `RegisterForm.tsx`, `app/auth/callback/route.ts`, and `BACKLOG.md` (L8 gets a check on the email template).
- **Supabase dashboard:** the "Reset password" email template. No new dependencies or environment variables.
