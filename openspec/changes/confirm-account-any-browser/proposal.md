# Proposal

## Why

The link in the confirmation email only works in the browser where the person registered. If they register on a computer and open the email on their phone, the account is confirmed, but they land on the sign-in screen with no explanation and lose the checkout they came from. This is item D46, and it affects the first step of every purchase.

The link has two more problems, found while planning:

- Opening it uses it up, so an email scanner that opens links can spoil it before the person does.
- An expired or used link also lands on the sign-in screen with no explanation and no way to get another.

## What Changes

- The confirmation email links to a new screen, `/auth/confirm`, with one button: "Confirmar mi cuenta". It works in any browser or device, signs the person in and takes them where they were going, for example to their checkout.
- Opening the link does not use it up. Only pressing the button does.
- A link that no longer works says so in Spanish. It suggests signing in, since the account may already be confirmed, and offers to send another link.
- Links from emails sent before this change keep working in the browser that registered. When they fail, they lead to that same message instead of the unexplained sign-in screen.
- **Manual step outside the repo:** after the deploy, the maintainer changes the link in Supabase's "Confirm signup" email template. Until then, emails carry the old link.

**Why not only a message on the sign-in screen**, the other option in the backlog: it is smaller, but the person would still have to sign in by hand on the phone, would lose their checkout, and scanners could still spoil the link.

**Non-goals**

- The sign-in screen says "Correo o contraseña incorrectos" to someone who has not confirmed their account, even with the right password.
- Registering again with an unconfirmed email sends a new link but keeps the first password. That is how Supabase works.
- The design or wording of the email itself, beyond its link.
- The size of the controls on the sign-in and registration screens.
- Magic links, social sign-in, and rate limiting beyond Supabase's own (L8).

## Capabilities

### New Capabilities

- `email-confirmation`: confirming a new account from the link in the email, and what happens when that link no longer works.

### Modified Capabilities

None. `post-auth-redirect` already says that confirmation follows only a destination on this site, and that does not change.

## Impact

- **New:** `app/auth/confirm/page.tsx`, `components/auth/ConfirmAccountForm.tsx`, shared helpers in `lib/auth/`, and tests.
- **Changed:** `app/auth/callback/route.ts`, `components/auth/RegisterForm.tsx` and `UpdatePasswordForm.tsx` (only to share helpers), and `BACKLOG.md`.
- **Supabase dashboard:** the "Confirm signup" email template. No new dependencies, environment variables or migration.
- **Sensitive surface:** yes, auth. `/security-review` is required. No fan-out.
- **Silent-defect surface:** none.
- **Review rules touched:** 2 (the account comes from the link Supabase verifies, never from an id in the page), 4 (the destination is untrusted input), 6 (no provider errors on screen).
- **Money or people figures:** none.
