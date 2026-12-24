# Tasks

## 1. Baseline

- [x] 1.1 Rebuild the measurement outside the repo: a production build pointed at a local stand-in for Supabase that waits 100 ms per call and logs each one, with 10 photos and no real credentials. Verify: it reproduces the "Steps now" column of the proposal within one step.
- [x] 1.2 Record the compressed JavaScript per route from the production build, and save screenshots at 375px and desktop of sign-in, Hoy, Historial (both tabs), Perfil, dashboard, client detail and the day editor. Verify: the numbers and images exist outside the repo and come from the commit this branch starts from.

## 2. Route gate

- [x] 2.1 Write tests that call `proxy()` with a mocked Supabase client for: signed out, admin, admin with a subscription row, paying client, client who has not finished onboarding, graduated client, client without a subscription, and a client with one completed and one active subscription. Verify: they pass on the current code.
- [x] 2.2 Add a test that the profile and subscription reads both start before either one answers, and that neither starts before `getUser()` answers. Verify: it fails on the current code because the subscription read waits.
- [x] 2.3 Read both together in `proxy.ts` (design D3). Verify: the tests from 2.1 and 2.2 pass, and so do `middleware.test.ts` and `middleware-matcher.test.ts`.

## 3. Photo links

- [x] 3.1 Write tests for a shared signing helper: links matched by path when the answer comes in another order, an entry with an error left out, no call when there are no photos, and an empty list plus a logged error when the call fails. Verify: they fail because the helper does not exist.
- [x] 3.2 Add the helper and use it in Historial and in `getClientDetail` (design D2), keeping the RLS-aware client in the portal and the service role in the admin. Verify: the tests pass, no loop over `createSignedUrl` remains, and a read-only request with 250 paths that do not exist returns 250 entries from the real bucket.

## 4. Parallel reads

- [x] 4.1 Portal: apply design D1 to `getContentMonth`, `getTodayContent`, `getAccountData`, the block filter in `getHistoryList`, and the Hoy, activity, booking and Historial pages. Verify: `today-pages`, `account-queries` and the history tests pass, and every existing filter is still in the diff.
- [x] 4.2 Admin: apply design D1 to `getClientDetail`, `getAdminPrograms`, `getAdminProgram`, `getSentMessages`, `getContentRunway` and the pillars page. Verify: `admin-queries` and `admin-page-guards` pass, and `requireAdmin()` finishes before any other read or any use of the service client.

## 5. Fonts

- [x] 5.1 Move Oswald and Hind to `next/font/google` and remove the `@import` (design D4). Verify: `button-typography` and `badge-contrast` pass, the browser makes no request to `fonts.googleapis.com` or `fonts.gstatic.com`, and headings, buttons and body text match the 1.2 screenshots.
- [x] 5.2 Compare the first paint of the local sign-in page with and without `preload` for Hind, five loads each. Verify: the faster option is kept, and both medians are in the PR.

## 6. Code on demand

- [x] 6.1 Extend `auth-full-load.test.tsx`: signing out still ends the session before the full load, and a failed download of the Supabase client reloads the page. Verify: the second case fails on the current code.
- [x] 6.2 Load the Supabase client on click in `LogoutButton`. Verify: the tests pass, and the build shows no Supabase client on Perfil or on admin pages.
- [x] 6.3 Move the Recharts part of `PerformanceChart` and `RevenueBarChart` to their own files, loaded on demand (design D5), and update ADR 0005 where it names those files. Verify: a test shows each empty message without loading the chart file, and the build shows no Recharts in the first load of Historial or the dashboard.
- [x] 6.4 Load `TextBlockEditor` on demand from `BlockListEditor`. Verify: a test shows that saving before the editor appears keeps the existing HTML, and the build shows no Tiptap in the first load of the editors.

## 7. Photo grids

- [x] 7.1 Write tests for the link-age check and its hook: no renewal while links are valid, one renewal after they expire however many images fail, and none again until the new links expire. Verify: they fail because neither exists.
- [x] 7.2 Add the hook and `loading="lazy"` to `PhotosTab` and `ClientPhotosTab`, in the grid and the full-size view (design D6). Verify: the tests pass.

## 8. Integration checks

- [x] 8.1 Run `npx tsc --noEmit`, `npm run lint`, `npm run test:run` and `npm run build`. Verify: all four pass.
- [x] 8.2 Repeat 1.1 and 1.2 on this branch. Verify: every page in the proposal's table reaches its estimate or better, no page takes more steps than before, and the before and after numbers are in the PR. If an estimate is missed, explain why and correct the proposal.
- [x] 8.3 Against the real database, use a local production build in the built-in browser. The maintainer signs in when asked. Compare with the live demo, for one paying client, one graduated client and the admin: Hoy, activity, Semana, Historial, Perfil, dashboard, client detail and content. Verify: same data and order at 375px and desktop, no console errors, and each account lands on the same pages. Save nothing.
- [x] 8.4 In the same build, sign out from Perfil and from the admin. Open Fotos in Historial and the photos tab of a client with photos, if one exists; if none does, say so in the PR and rely on 7.1 for link renewal. To check renewal, shorten the link life locally and do not commit it. Verify: the session ends, photos load on scroll, and an expired one recovers.
- [x] 8.5 Run `/security-review` and `/code-review`. Verify: every finding is fixed, or dismissed with a reason in the PR body.
- [x] 8.6 Open the PR, with the before and after numbers and a line stating that the diff touches a silent-defect surface (cancellation state reads) and that `/code-review` ran. Verify: CI is green, and the Preview URL shows sign-in with the right fonts. Outcome: the Preview URL needs a Vercel login, so the fonts were checked on the live sign-in page after the merge instead.

## Workflow follow-up

- Squash-merge on green CI, then compare the live sign-in page's first paint with the 1.6 s sample from 23 December 2026. Result, first visit after the deploy: 872 ms, with no request to Google Fonts. Samples of the old build that day ran from 280 ms (repeat visit) to 1,604 ms.
- Archive in a separate PR (`chore/archive-speed-up-page-loads`), accepting the delta-spec sync.
