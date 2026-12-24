# Design

## Context

See proposal.md for why. The password reset had the same problem and solved it with a token link verified on submit (`openspec/changes/archive/2026-12-15-fix-password-reset/design.md`, D1 and D2). This change follows that pattern.

The details below were checked on a disposable local Supabase that sent real emails to a local mailbox:

| Checked | Result |
|---|---|
| Verifying the token in a browser that didn't register | Works and signs in |
| The same link a second time, or a made-up one | `otp_expired` for both |
| Destination inside the link | Arrives intact, already encoded by Supabase |
| Destination not on Supabase's allowed list | Replaced by the site's address; the link still works |
| Today's link in another browser | The account is confirmed, but signing in fails with `pkce_code_verifier_not_found` |
| Registering again with an unconfirmed email | Sends a new link and cancels the first; the first password stays |
| Requesting another link for an unknown or confirmed email | Same answer as for a valid one |

## Goals / Non-Goals

**Goals:** one screen for every confirmation outcome; safe to deploy before or after the template changes.

**Non-Goals:** moving other emails to this screen; removing `/auth/callback`.

## Decisions

### D1. The email carries a token and the original address

Template link: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&redirect_to={{ .RedirectTo }}`

`RedirectTo` is the address registration already sends, `/auth/callback?next=…`. Registration doesn't change, so the old and new templates both work with the same code, and going back only means restoring the template.

- *Using `{{ .RedirectTo }}` as the start of the link:* if the address is missing from the allowed list, the link breaks. This way only the destination is lost.
- *Changing registration to send the destination directly:* it would break emails sent with the old template during the switch.

### D2. The destination is read from `next`, never from the address

The screen takes the `next` parameter out of `redirect_to` and passes it through `safeNextPath`. The host in `redirect_to` is ignored, so a changed link can't lead to another site. The default stays `/portal/today`.

### D3. Confirm on a button press

The page shows the button and does nothing on open. On press, it calls `verifyOtp({ type: "email", token_hash })` with the normal browser client, which saves the session, and then loads the destination with `loadPage()`.

- *Supabase's documented route*, which verifies when the link is opened: a scanner uses up the link.
- *The in-memory client from the password reset:* it protects a second step that acts on the session. Here there is only one call, and it returns the link's own session.

### D4. One screen for links that don't work

It appears when there is no token, or when Supabase rejects it. Used and expired links give the same error, so the text covers both: the account may already be confirmed, so try signing in; if that fails, request another link.

`/auth/callback` sends its failures here, keeping `next`, instead of to `/auth/login?error=callback_failed`, which nothing reads. It stays for emails already sent.

Another link is requested with `auth.resend({ type: "signup" })`, sending the same address as registration.

- *Suggesting to register again:* it sends a link, but silently keeps the first password.

### D5. Shared helpers

- `isLinkRejected`, now inside `UpdatePasswordForm`, moves to `lib/auth/` so both screens agree on which errors mean a bad link and which are temporary.
- The address sent with registration is built in one function, used by registration and by the request for another link.

## Risks / Trade-offs

- **The template lives outside the repo, and nothing in CI notices a change** → a comment on the page names the exact link, L8 gets a check, and the last task uses a real email.
- **One more tap than today for someone using a single browser** → accepted: it is what stops scanners from using up the link.
- **The token stays in the address bar until the button is pressed** → it works once and expires; `loadPage()` removes it from history, and the referrer policy already hides it from other sites.
- **Two quick requests for one email can reveal that an unconfirmed account exists**, because Supabase only limits real ones → the same limit as the password reset; it belongs to L8.

## Migration Plan

1. Merge and deploy. Emails still carry the old link, which keeps working as today.
2. The maintainer changes the template link.
3. Check with a real email opened on another device.

Rollback: restore the old template link first, then revert the PR. No data is involved.
