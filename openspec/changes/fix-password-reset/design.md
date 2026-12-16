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

The page only reads `token_hash` and shows the form. On submit, `UpdatePasswordForm` checks the password rule, then calls `verifyOtp({ type: "recovery", token_hash })`, then `updateUser({ password })`, and only then signs the browser in.

- *Supabase's documented `/auth/confirm` route* verifies on GET: a scanner uses up the link, and opening it signs the person in before they choose a password.

### D3. The link's session stays in memory until the password is saved

`verifyOtp` and `updateUser` run on a client whose session lives only in memory (`lib/supabase/link-client.ts`), not in the cookies. `verifyOtp` uses up the token, so the form keeps that client for a retry after a rejected password. Once the password is saved, the session is copied to the cookies and the app loads.

`updateUser` takes no account: it changes whoever owns the client's current session.

- *The cookie client plus a "link verified" flag* (the first version, replaced after the security review): between a rejected password and the retry, someone else can sign in from another tab, and the retry would change their password.
- *Comparing user ids before `updateUser`:* leaves a gap between the check and the call.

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
| `validation_failed`, for example a password that is too long | Says that password can't be used and asks for another |
| `updateUser` after the link's session was lost | Link no longer valid, button to request another |
| Password saved, but the browser can't be signed in | The sign-in screen, where the new password works |
| Any other failure in either call, such as no network | Generic "try again"; the form stays, and the link is not called invalid |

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
