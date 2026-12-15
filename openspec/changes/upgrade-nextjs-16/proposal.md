# Proposal

## Why

The app runs `next` 14.2.35, the last 14.2 release. Next 14 is out of support, and `npm audit` reports 26 advisories against it: 3 critical, 9 high, 12 moderate, 2 low. None has a fix in 14.x. `BACKLOG.md` → L8 requires no high or critical findings before launch, so the launch is blocked until this upgrade ships.

The demo is **not** exposed to the three critical ones. Five high-severity denial-of-service advisories do reach it, because they need only an App Router app that uses Server Actions. Vercel filters some of those requests, but says not to rely on that as full protection. The full assessment is in design → *Which advisories reach this app*.

**Recommendation: go straight to 16.5.x, not through 15.5.x.**

| | 15.5.29 | 16.5.2 |
|---|---|---|
| Security releases | End **31 January 2027** | Active support |
| December 2026 security release | Not named in the [advance notice](https://nextjs.org/blog/upcoming-nextjs-security-release-december-2026); 15.5.29, from 3 November, was still the newest 15.x on 15 December | 16.5.x is the only line it names |
| Production `npm audit` after upgrading | 1 high, 1 moderate (the `postcss` that `next` bundles), or 0 with an npm override | **0** |
| Passes L8 | Only with that override | **Yes** |
| Needs React 19 | Yes | Yes |
| ESLint | Can stay on 8 | Needs 9 |
| Oldest iPhone system supported | iOS 12 | **iOS 16.4** |

The deciding reason is support: 15.x stops receiving security fixes in about six weeks, and the advance notice for the latest release does not mention it. 15.5 could pass L8 today by overriding `next`'s `postcss` to 8.5.23, but the app would need a second upgrade almost at once. Most of the work is React 19 and async request data, which both versions need, so 15.5 would save only the ESLint move.

**Minimum version: 16.5.2.** The advisories published so far are fixed from 16.4.5. The security release of 15 December 2026 added eight advisories (five high, three moderate), all fixed in 16.5.2, which is the version installed.

**Update, 15 December 2026:** that release also fixed the 15.x line, as 15.5.31, after the comparison above was written. The choice of 16 stands, because 15.x still stops receiving security fixes on 31 January 2027.

## What Changes

- `next` 14.2.35 → 16.5.x (at least 16.5.2), `react` and `react-dom` 18 → 19, and their types.
- **BREAKING (browsers):** the oldest supported browsers become Safari and iOS **16.4**, and Chrome, Edge and Firefox **111**. An iPhone 7 or older cannot update past iOS 15, so a client using one may not be able to use the portal. **This is the decision to confirm in this review.**
- Three pages and three API routes read URL data in the old synchronous way and move to the async form.
- A new test fails if any page or route goes back to the old form. Neither `tsc` nor the build catches it in pages (see Impact).
- `middleware.ts` becomes `proxy.ts`, its new name in Next 16. Who can reach which route does not change.
- `next lint` no longer exists. Linting runs ESLint 9 directly, over the same folders as today.
- `staleTimes` keeps the 30-second reuse of visited pages, which Next 16 turns off by default. Without it, returning to a portal tab goes from instant to about a second.
- Finishing the questionnaire and leaving the activation page no longer follow a redirect the browser saved earlier (design D4). The second one is an older bug: a client who pays again was sent to "Sin suscripción".
- `next dev` would otherwise write an `AGENTS.md` file into the repo. That is turned off, because `CLAUDE.md` is this project's only instruction file.

**Non-goals**
- No new Next 16 features: no Cache Components, React Compiler or view transitions.
- No CSP change. The nonce-based CSP stays in L8.
- No move to `next/image`, Tailwind 4 or ESLint 10.
- Test files stay outside lint, as now. They have 24 existing unused-variable errors.
- No change to the Stripe `apiVersion`, the database, RLS or environment variables.
- No fix for the password-reset link. It ends on `/auth/reset-password/update`, a page that does not exist, and the live demo already returns 404 there. It needs its own change; this one only checks that the steps before it still work.
- `@tailwindcss/typography` keeps its moderate advisory. It is a build tool with no fixed release.

**Sensitive surface: yes — auth.** The route gate is renamed and changes runtime, and the three API routes use the service role. `/security-review` is required before the PR. Webhook and cron code does not change, but the framework under it does, so both are checked at runtime. **Fan-out: none added.**

**Review rules touched:** 2 and 3 (the gate and the admin routes keep their server-side checks), 16 (webhooks still receive the raw body), 18 (email output must not change under React 19), 19 (the matcher stays an inline literal, now in `proxy.ts`), 20 (documents that name `middleware.ts` are updated in the same change).

## Capabilities

### New Capabilities

- `supported-browsers`: the oldest browsers on which clients and Aura can use the app. Nothing records this today, and the upgrade raises it.

### Modified Capabilities

_None._ `admin-access-guard`, `portal-booking`, `automated-messages` and `portal-week-calendar` mention middleware, but their requirements describe behavior that stays the same.

## Impact

A trial upgrade to 16.5.2 ran in a throwaway copy outside the repo. After fixing only the three API routes, the types, all 865 tests and the build passed, and every route kept its static or dynamic type.

⚠ **That green build still had three broken pages.** The build checks the types of API routes but not of pages. In a test page written the same way, the id arrived as `undefined` and `?page=3` was ignored:

| File | What would break |
|---|---|
| `app/portal/history/[logId]/page.tsx` | No past workout opens |
| `app/admin/clients/[clientId]/page.tsx` | No client detail opens |
| `app/portal/settings/page.tsx` | Payment history stays on page 1 |
| `app/api/portal/photos/[id]/route.ts` | The build fails |
| `app/api/admin/clients/[clientId]/route.ts` | The build fails |
| `app/api/admin/clients/[clientId]/photos/[photoId]/route.ts` | The build fails |

Other files:

- `middleware.ts` → `proxy.ts`, and the import in `__tests__/middleware-matcher.test.ts`.
- `package.json`, `package-lock.json`, `next.config.mjs`, `tsconfig.json` (Next rewrites part of it), `.eslintrc.json` → `eslint.config.mjs`.
- `components/admin/AutomatedMessagesEditor.tsx` and `components/admin/OnboardingBuilder.tsx`: one new lint error each.
- `CLAUDE.md` (stack, commands, structure, rule 19) and the Next version in `openspec/config.yaml`.
- `cookies()` is already awaited in `lib/supabase/server.ts`. The app does not use `headers()` or `draftMode()`.

**Builds on** [bijeded/auramaristany#98](https://github.com/bijeded/auramaristany/pull/98), merged on 2026-12-15: both change the lockfile, and it moved CI to Node 24.
