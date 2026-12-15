# Design

## Context

See proposal.md → Why for the motivation, the 15.5 versus 16.5 comparison and the affected files. Facts here were checked on 2026-12-15.

- **Support:** the [Next.js support policy](https://nextjs.org/support-policy) lists 16.x as Active LTS. Security releases for 15 were extended, and end on 31 January 2027. 14.x is unsupported.
- **Hosting:** Vercel, Node 24.x, Linux. No custom server.
- **Not used by the app:** `next/image`, `next/font`, rewrites, redirects in the config, i18n, the Pages Router, the Edge runtime for routes, CSP nonces, `unstable_cache`, `revalidateTag`, custom webpack config.
- **Used by the app:** 24 Server Actions in 9 files, 13 route handlers, middleware that redirects by role and subscription, `revalidatePath`.

### Which advisories reach this app

| Advisories | Severity | Reaches the demo? | Why |
|---|---|---|---|
| Server Components and Server Actions denial of service: `h25m-26qc-wcjf`, `q4gf-8mx6-v5v3`, `8h8q-6873-q5fj`, `m99w-x7hq-7vfj`, `p3m5-59mp-jv5r` | 5 high | **Yes** | They need only the App Router and a Server Action. Vercel deployed firewall rules for [the first](https://vercel.com/changelog/summary-of-cve-2026-23864) and [the second](https://vercel.com/changelog/summary-of-cve-2026-23869), and says not to rely on them for full protection. No equivalent statement was found for the other three. The effect is slowness or downtime, not data exposure. |
| Server Action ids exposed: `955p-x3mx-jcvp` | Moderate | **Yes, low impact** | An id alone gives no access: all 24 actions check the user or the admin role on the server. |
| Image optimizer code execution with AVIF: `2xp9-vwfh-vxw4` | Critical | No | [Vercel states](https://vercel.com/changelog/nextjs-august-2026-security-release) that hosted apps are protected. It turned off AVIF processing in its own image service. |
| Image optimizer code execution with SVG: `2464-fhr4-w9xw` | Critical | No, **inferred** | The flaw is in `sharp`, which this app does not install. The live `/_next/image` endpoint does answer, but Vercel's service handles it, and it rejected an external image URL. No Vercel statement about this advisory was found. |
| Code execution on Windows servers: `p293-qw3h-jr36` | Critical | No | Vercel runs Linux. |
| Platform credentials disclosed through a Server Action redirect: `4f2j-f7g9-g3gf` (15 December 2026) | High | No | It needs a Server Action that calls `redirect`. None of the 24 does. |
| Other image optimizer issues: `9g9p-9gw9-jx7f`, `3x4c-7xq6-9pq8`, `h64f-5h5j-jqjh` | 3 moderate | No | Self-hosted apps only. |
| Cache poisoning: `wfc6-r584-vfw7`, `vfv6-92ff-j949`, `3g8h-86w9-wvmq` | 1 moderate, 2 low | Unlikely | They need a shared cache that mixes response types. Live responses carry the `Vary` header that separates them. Not tested further. |
| Request forgery and smuggling: `p9j2-gv94-2wf4`, `c4j6-fc7j-m34r`, `89xv-2m56-2m9x`, `ggv3-7p47-pfv8` | 3 high, 1 moderate | No | They need rewrites, a custom server or self-hosting. |
| Middleware bypass with i18n: `36qx-fr4f-26g5` | High | No | Pages Router with i18n only. |
| Script injection: `ffhc-5mcf-pf4q`, `gx5p-jg67-6x7h` | 2 moderate | No | They need CSP nonces or `beforeInteractive` scripts. Calendly loads with `afterInteractive`. |
| Response mix-ups: `68g3-v927-f742`, `4633-3j49-mh5q`, `4c39-4ccg-62r3`, `pc58-hwjq-p385` | 4 moderate | No | They need unusual `fetch` calls, Server Actions on Edge, or self-hosting. |

This says the demo is not in immediate danger. It does not replace the upgrade: L8 requires a clean audit, and the five denial-of-service advisories stay open until then.

## Goals / Non-Goals

**Goals:**
- Production `npm audit` at zero, with no high or critical finding in any dependency.
- Every screen and endpoint behaves as it does today.
- A mistake that the build cannot see is caught by a test.

**Non-Goals:**
- Using the upgrade to restructure code or adopt new framework features.

## Decisions

### D1. One step to 16.5.x

The proposal compares the versions. The alternative, 15.5 first and 16 later, would split the risk. Most of the risk is in React 19 and async request data, though, and both belong to the first step. Two upgrades would mean checking the whole app twice.

### D2. A test catches synchronous `params` and `searchParams`

Next 16 passes both as promises. Reading them the old way gives `undefined` without an error. In the trial, the build rejected this in API routes and accepted it in pages.

The new test reads every `page.tsx`, `layout.tsx` and `route.ts` under `app/` and fails, naming the file, when `params` or `searchParams` is not typed as a `Promise`. It works like `__tests__/admin-page-guards.test.ts`. It is written first and must fail on exactly the six files in the proposal.

Alternative: Next's generated `PageProps` types. They would need a generation step before `tsc` in CI, and they protect only pages that use them.

### D3. Rename `middleware.ts` to `proxy.ts` in this change

`middleware.ts` still works in 16 but is deprecated. Renaming it also moves it from the Edge runtime to Node.js, which removes the current build warning about `@supabase/supabase-js` on Edge. The gate must be fully checked after this upgrade anyway, so renaming it later would mean doing that twice.

In the trial, the renamed file redirected signed-out visits to `/portal` and `/admin`, and left cron and webhook routes alone.

- The exported function becomes `proxy`. The `matcher` stays an inline literal (rule 19).
- `lib/middleware-utils.ts` and the test files keep their names, so the diff shows only what changes behavior. Comments that say "middleware" still describe what it does.

### D4. Keep the caching defaults of Next 16, except for visited pages

| Change in Next 15 and 16 | Effect here |
|---|---|
| `fetch` is not cached by default | None expected. Pages that read data depend on the session cookie, so they are already uncached. |
| `GET` routes are not cached by default | None. The two cron routes are already `force-dynamic`, and `/auth/callback` reads the request. |
| Visited pages are no longer reused for 30 seconds | Returning to a portal tab took 545–1,158 ms locally, against 11–20 ms on the live demo. `experimental.staleTimes.dynamic: 30` restores the Next 14 value. |

The maintainer approved `staleTimes` on 2026-12-15, after that measurement. It is an experimental option, but it is the only one that keeps the old behavior without adopting Cache Components. A note saved in Hoy must still be there when the client returns within those 30 seconds (task 5.3).

**Cached redirects need their own handling.** In Next 16, `router.refresh()` clears cached pages but not cached redirects. Task 5.8 found it: after the questionnaire, the browser followed an old "Hoy → questionnaire" redirect and showed a blank page. A small copy of the flow reproduced the stale redirect with `staleTimes: 30`, and not with Next 14 or without the setting. These places change what a person can reach while a redirect may be cached:

- `submitOnboarding` calls `revalidatePath("/", "layout")`, which clears them.
- `/portal/activando` leaves with a full page load. Here the same copy also failed on Next 14: a returning client who pays again lands on "Sin suscripción", because the tab bar had already preloaded Hoy. That is an older bug with the same cause, fixed here because it is the same line of the same flow.

- `LoginForm` and `LogoutButton` use a full page load too. On the Preview, a client without a subscription signed out and a paying client signed in 11 seconds later, and the browser requested "Sin suscripción" for her first. A small copy confirmed it: without tapping anything, the second person stays on the first one's page. A full load keeps nothing from the previous person.

### D5. Build with Turbopack

It is the default in 16, the trial built and loaded with it, and the app has no webpack config. If a problem appears only with Turbopack, `next build --webpack` is the fallback.

### D6. ESLint 9 with the same scope and the same code

`eslint-config-next` 16 needs ESLint 9 and its new config format. The script becomes `eslint app components lib`, which is what `next lint` covers today.

`eslint-config-next` 16 also lowers `no-unused-vars` and `no-unused-expressions` to warnings, which CI would let through. The config sets both back to errors, as they were.

The new rules report two errors, both in effects that copy server data into local state after a save. Each gets a one-line exception with its reason, and a backlog entry. Rewriting them would change how two admin editors behave inside a security upgrade.

### D7. Stop `next dev` from writing `AGENTS.md`

`next.config.mjs` sets `agentRules: false` and `experimental.agentUpgrade: false`. Without them, `next dev` created the file in the trial, and it comes back whenever it is deleted.

## Risks / Trade-offs

- **A client with an iPhone on iOS 15 or older loses access** → The maintainer confirms the minimum in this review. Supabase or Vercel logs may show which browsers the demo has had, but there are no real clients yet to measure.
- **The route gate behaves differently on Node.js** → Every role and subscription state available in the demo is checked on the Preview URL. `getRedirectPath` already has tests. Admin pages also check the role themselves.
- **React 19 changes a chart, drag and drop or the text editor** → Their packages declare React 19 support and the tests pass, but tests do not draw screens. Each is used in the browser.
- **Emails render differently** → Every template is rendered with React 18 and React 19, and the HTML compared.
- **A page open during the deploy fails on its next save** → This happens on every deploy already. Reloading fixes it.
- **Sign-up or payment breaks without any test failing** → Task 5.8 follows a new client from registration to Hoy, with a Stripe test card.
- **The live demo hides a local webhook failure** → Both use the same database. If the demo's webhook is on the same Stripe test account, it also records the payment, and the local app would look correct. Task 5.8 therefore checks the local responses, not only the screens.
- **The December advisories ask for a later version** → Task 1.2 checks them before anything is installed.

## Migration Plan

1. Bring `task/upgrade-nextjs-16` up to date with `main`, which includes bijeded/auramaristany#98.
2. Implement on that branch and verify locally against a production build.
3. Open the PR and repeat the gate checks on the Preview URL.
4. Squash-merge on green CI, then check the live demo.

**Rollback:** promote the previous deployment in Vercel, then revert the PR. The change has no migration, no environment variable and no stored data format, so going back loses nothing.
