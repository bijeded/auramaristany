# Design

## Context

See proposal.md for why. What constrains the approach:

- The browser client from `@supabase/ssr` always uses PKCE. With the default email link, `/auth/callback` needs a verifier cookie that exists only in the browser that asked for the link.
- The default link is also used up by the first visit, including a mail scanner's.
- The auth forms call Supabase from the browser; there are no auth server actions.
- `proxy.ts` gates only `/portal`, `/admin` and `/onboarding`, so the new page opens with or without a session.
- The router can keep redirects from before an identity change, so these flows use `loadPage()` (a full load).
- The email template lives in the Supabase dashboard. CI and Previews can't see it, and Production and Previews share one project.

## Goals / Non-Goals

**Goals:** one step that both verifies the link and changes the password; one definition each for "safe destination" and "valid password".

**Non-Goals:** moving the registration email to the same kind of link; a general `/auth/confirm` route.

## Decisions

### D1. The email link carries a token hash, straight to the new page

Template link: `{{ .SiteURL }}/auth/reset-password/update?token_hash={{ .TokenHash }}`.

Supabase verifies a token hash without the verifier cookie, so the link works in any browser.

- *Keep the callback and only add the page:* no dashboard change, but it fails whenever the mail app opens its own browser, which is common on phones.
- *`{{ .RedirectTo }}` instead of `{{ .SiteURL }}`:* would let Previews receive their own links, but an address missing from Supabase's allowed list silently produces a wrong link. A Preview is tested by changing the host in the link, since the token doesn't depend on it.

`ResetPasswordForm` stops sending `redirectTo`, which nothing reads any more.

### D2. The link is verified on submit, not on open

The page only reads `token_hash` and shows the form. On submit, `UpdatePasswordForm` checks the password rule, then calls `verifyOtp({ type: "recovery", token_hash })`, then `updateUser({ password })`.

- *Supabase's documented `/auth/confirm` route* verifies on GET: a scanner uses up the link, and opening it signs the person in before they choose a password.

### D3. `updateUser` runs only after this form verified this link

`verifyOtp` uses up the token, so a retry after a rejected password must skip it. The form keeps a `verified` flag, set only when its own `verifyOtp` succeeds.

It never falls back to "there is a session, so continue". In a shared browser, that would change the signed-in person's password using someone else's expired link.

### D4. One helper decides what a safe destination is

`safeNextPath(raw)` in `lib/auth/next-path.ts` returns a path or `null`. It resolves the value with `new URL` against a fixed placeholder origin, and requires the same origin and a resulting path that does not start with `//`. It returns path + query + hash from the parsed result, never the raw input.

- *Adding `!startsWith("//")`:* misses `/\host`, tabs, and `/..//host`, which browsers normalize into another site.
- `URL.parse` is avoided: it doesn't exist in Safari 16.4, our minimum.

Callers apply the `/portal/today` default; registration uses `null` to leave the destination out.

### D5. Errors are mapped by code

| Supabase result | What the person sees |
|---|---|
| `verifyOtp` with `otp_expired` or another rejection of the link | Link no longer valid, button to request another |
| `same_password` | Asks for a different password |
| `weak_password` | Asks for a stronger password |
| Network or server failure in either call | Generic "try again"; the form stays, and the link is not called invalid |

## Risks / Trade-offs

- **Template and code can drift, and nothing in CI notices** → a comment in the page names the exact link, L8 gets a check, and the final task uses a real email.
- **The token stays in the address bar until submit** → it is single use and expires; `Referrer-Policy: strict-origin-when-cross-origin` already keeps the query from other sites; the page loads no analytics; the final `location.replace` drops it from history.
- **Two quick requests for one email can still reveal that the account exists**, because Supabase only limits real accounts → its API answers the same way without our screen; rate limiting belongs to L8.
- **Supabase's own minimum length may be below 8**, and ours runs in the browser → the maintainer checks it while editing the template.

## Migration Plan

1. Merge and deploy the code. Links from the old template land on sign-in instead of a 404, because the request no longer sends a destination.
2. The maintainer changes the template link.
3. Check with a real email.

Rollback: revert the PR and restore the old template link. No data is involved.
