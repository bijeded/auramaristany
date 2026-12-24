# Design

## Context

See proposal.md → *Why* for the measurements. Three facts shape the approach:

- **The server and the database are already close.** Vercel runs the functions in `iad1` and Supabase is in `us-east-1`. The cost is the number of sequential calls, not the distance.
- **The sign-in check is not repeated between a layout and its page.** Next merges identical `GET` requests within one render. The measurement showed two calls to `/auth/v1/user` per page: one in `proxy.ts` and one in the render. Wrapping `getUser()` in `cache()` would save nothing.
- **Pages already ship without a loading state**, so the server's total time is what the person waits.

## Goals / Non-Goals

**Goals:** fewer sequential calls per page, less code and no third-party request before the first paint, and the same data, order and access decisions as today.

**Non-Goals:** see proposal.md. At design level, also no shared data layer and no merging of the separate subscription reads: they run in parallel already, and joining them would couple screens that answer different questions.

## Decisions

### D1. Parallelize only reads that do not depend on each other

Use `Promise.all`. A read that needs an id from another still waits for it.

| Where | Together | Still after |
|---|---|---|
| `getContentMonth` | published series map, rung name | subscription |
| `getTodayContent` | blocks, existing log | today's `program_day` |
| Hoy, activity and booking pages | `getBookingState` with the content reads | `getUser()` |
| `getAccountData` | profile, subscriptions, invoices | then the rung |
| Historial page | history, performance, photo rows and their links | `getUser()` |
| `getClientDetail` | profile, subscriptions, onboarding questions and answers, logs, photos, invoices, messages | `requireAdmin()` |
| `getClientDetail`, second step | rung names, surveys | subscriptions |
| `getAdminProgram` | program, series, variants | then the map, which needs the variant ids |
| `getAdminPrograms`, `getSentMessages`, `getContentRunway`, pillars page | all of their reads | the admin check |

- `requireAdmin()` finishes before any other read starts, above all before the service-role client signs links (rule 3).
- Surveys stay scoped to the subscription ids already loaded, as `admin-client-detail` requires.
- Early returns keep their results. For example, a client id that does not exist still gives a 404, although the other reads now run and are discarded.
- Hoy asks for the booking state on every visit, including programs with pillars, where the page does not use it. That is one indexed read which adds no wait. Asking only when needed would add a step for Strong & Fit.
- `getHistoryList` also filters blocks to `exercise_list`. The count already ignores every other type, so the result is the same with less data.

**Alternative rejected:** one database function per page. It would be the fewest calls, but it needs migrations and moves logic out of tested code.

### D2. Sign photo links in one batch

`createSignedUrls(paths, ttl)` replaces the loop, in one shared server-only helper used by both screens. The caller passes the client, so the portal keeps the RLS-aware one and the admin keeps the service role.

- Results are matched by `path`, not by position. An entry with an error or without a link is dropped, as today.
- With no photos, the helper makes no call.
- If the whole call fails, it logs the error and returns no photos. Today that failure would hit each photo and give the same screen, but with nothing in the log.

### D3. The gate reads the profile and the subscriptions together

After `getUser()`, `proxy.ts` starts both reads. The subscription result is used only when the role is `client`, exactly as today, so an admin who has a subscription row is still routed as an admin. For an admin this costs one extra read per request, in parallel.

`getUser()` still goes first and alone, because it refreshes the session that both reads use. `getRedirectPath`, `derivePortalTier` and the matcher do not change.

**Alternative rejected:** verifying the session locally with `getClaims()`. It would save a step, but a revoked session would keep working until its token expired.

### D4. Fonts through `next/font/google`

Oswald (400–700) and Hind (300–700), `display: "swap"`, as CSS variables on `<html>`. The tokens keep their names and point to those variables: `--font-head: var(--font-oswald), system-ui, sans-serif`, and the same for `--font-body` with Hind. Nothing that uses the tokens changes, including the `button` rule in `globals.css`.

Preloading every weight could compete with the page's own CSS. The implementation measures the first paint with and without `preload` for Hind and keeps the faster one.

**Alternative rejected:** committing the font files with `next/font/local`. It removes the build's dependency on Google, but adds binary files to maintain. It is the fallback if a build ever fails for that reason.

### D5. Heavy code on demand

- **Sign-out button:** `import()` of the Supabase client on click. If that download fails, the page reloads, so the button never looks as if it worked while the session is still open.
- **Charts:** the "Registra al menos 2 entrenamientos…" and "Aún no hay ingresos…" messages stay in `PerformanceChart` and `RevenueBarChart`, so they appear at once and need no chart code. The Recharts part moves to its own file, loaded with `next/dynamic` and `ssr: false`. An empty box of the same height (200 and 240 px) holds its place. Recharts already draws nothing on the server, so the HTML looks the same.
- **Text editor:** `BlockListEditor` loads `TextBlockEditor` the same way, only when the day or pillar has a text block. The block's HTML lives in the parent form, so saving before the editor appears keeps the text.

### D6. Photos on scroll, with link renewal

The grid images get `loading="lazy"`. The cells already have a fixed aspect ratio, so nothing moves.

Links last 10 minutes (`SIGNED_URL_TTL_SECONDS`) and lazy loading makes it more likely to request one after that. On an image error, a small shared hook calls `router.refresh()`, but only if the links have expired and it has not already done so in the last 10 minutes. The second condition means a file that is really missing, or a device clock that runs ahead, cannot cause a loop. It does nothing while the device is offline, because Next answers a failed refresh with a full navigation and the page would be lost. The age check is a pure function with tests.

The server sends each photo's expiry time with its link. The browser cannot work it out from when the grid appeared, because the Fotos tab only appears when tapped, which can be long after the page loaded.

**Alternatives rejected:** longer links, because they are private photos and the links are in the page's HTML; and leaving photos to load all at once, which on a phone means up to 250 images of 1280 px.

## Risks / Trade-offs

- **[A parallel read uses a value that used to be checked first]** → Every read keeps its own filters (`published`, `profile_id`, access states). Tests cover the early returns, and `/code-review` looks at this specifically.
- **[The gate lets someone through, or blocks someone]** → Tests call `proxy()` for each role and tier, written against the current code first. `/security-review` runs before the PR.
- **[More simultaneous calls to Supabase]** → The total per page stays the same or drops, except one read for admins in the gate and one on Hoy.
- **[A lazy chunk is missing after a new deploy]** → Sign-out reloads the page. The chart or editor shows a message in its place, and the rest of the page keeps working, including unsaved edits. Reloading fixes it.
- **[Storage rejects a batch of 250 paths]** → A read-only request with 250 paths against the real bucket checks this before the helper is used (task 3.2). If there is a limit, the helper splits the list and sends the parts together.
- **[Text looks different while fonts load]** → `next/font` adjusts the fallback font to the real one's size, which should reduce the jump. Checked by eye at 375 px and desktop.

## Migration Plan

One PR, with no data or environment change. Rollback is reverting the PR.
