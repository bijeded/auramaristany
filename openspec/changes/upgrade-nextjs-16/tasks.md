# Tasks

## 1. Preconditions

- [x] 1.1 Merge the updated `main` into `task/upgrade-nextjs-16`, so it includes bijeded/auramaristany#98. Verify: `npm ls sanitize-html` shows 2.18.x, and CI uses Node 24.
- [x] 1.2 Read the Next.js advisories published on or after 2026-12-15 and choose the newest 16.5.x that fixes all of them, never below 16.5.2. If a fix needs 16.6 or later, stop and update this plan. Verify: the chosen version and the advisories it covers are listed in the PR.
- [x] 1.3 Before upgrading, save the HTML of the four email templates rendered with the current packages. For screens, group 5 compares the new local build with the pre-upgrade code on the same database (the live demo for the portal, a local build of `main` for the admin) at desktop width and 375px on Hoy, Semana, Historial, Mi progreso, Ajustes, dashboard, client detail, onboarding settings and the day editor. Verify: the email files exist outside the repo, and both baselines run the pre-upgrade commit.

## 2. Async request data (still on Next 14)

- [x] 2.1 Write a test that reads every `page.tsx`, `layout.tsx` and `route.ts` under `app/` and fails, naming the file, when `params` or `searchParams` is not typed as a `Promise`. Verify: it fails on exactly the six files listed in the proposal.
- [x] 2.2 Write tests for the three `DELETE` routes that pass `params` as a promise and check that the real id reaches each query. Client deletion must include the case where an active subscription blocks it. Verify: they fail on the current code for that reason.
- [x] 2.3 Move the six files to `Promise` types with `await`. Verify: the tests from 2.1 and 2.2 pass, and so do the full suite, `tsc` and the build.

## 3. Framework upgrade

- [x] 3.1 Install the chosen `next`, with `react`, `react-dom` and their types on 19. Do not use `--force` or `--legacy-peer-deps`. Verify: `npm ls` reports no invalid packages, and the Stripe version and `apiVersion` are unchanged.
- [x] 3.2 Set `agentRules: false` and `experimental.agentUpgrade: false` in `next.config.mjs`. Verify: `npm run dev` creates no `AGENTS.md`, and the sign-in screen accepts input in dev mode.
- [x] 3.3 Rename `middleware.ts` to `proxy.ts` and its function to `proxy`, keep the matcher as an inline literal, and update the test import. Verify: `middleware-matcher.test.ts` and `middleware.test.ts` pass, and the build shows no deprecation or Edge warning.
- [x] 3.4 Commit the `tsconfig.json` changes that the build makes. Verify: a second build leaves the working tree clean.
- [x] 3.5 Update the stack table, structure and rule 19 in `CLAUDE.md`, the Next version in `openspec/config.yaml`, and any ADR or comment that names the `middleware.ts` file. Verify: a search for `middleware.ts` and `Next.js 14` outside `openspec/changes/` and `docs/superpowers/` finds nothing.
- [x] 3.6 Set `experimental.staleTimes.dynamic` to 30 in `next.config.mjs` (design D4, added after measuring). Verify: returning to a portal tab within 30 seconds makes no wait, as on the live demo.
- [x] 3.7 Clear saved redirects when access changes (design D4, found by 5.8): `submitOnboarding` calls `revalidatePath("/", "layout")`, and `/portal/activando`, sign-in and sign-out use a full page load. Verify: tests fail without each change, and in the browser the questionnaire and activation reach Hoy, and so does a paying client who signs in right after a client without a subscription signs out.

## 4. Lint

- [x] 4.1 Install ESLint 9 and the matching `eslint-config-next`, replace `.eslintrc.json` with `eslint.config.mjs`, and set the script to `eslint app components lib`. Update the lint command's description in `CLAUDE.md`. Verify: adding an unused variable to a file in each folder makes `npm run lint` fail; then remove them.
- [x] 4.2 Add a one-line exception with its reason for `react-hooks/set-state-in-effect` in `AutomatedMessagesEditor.tsx` and `OnboardingBuilder.tsx`, and a `BACKLOG.md` entry to remove both. Verify: `npm run lint` passes, and no other rule is turned off.

## 5. Runtime verification

Use a local production build (`npm run build`, then `npm start`) on port 3000 in the built-in browser. The maintainer signs in to the admin and client accounts when asked. Do not save over real content: use a draft day created for this check, and delete it afterwards.

- [x] 5.1 Route gate: check signed out, admin, active client, active client who has not finished onboarding, graduated client and client without a subscription against `/portal/today`, `/portal/settings`, `/onboarding/questionnaire`, `/admin/dashboard` and `/auth/login`. The test account from 5.8 covers two of these: no subscription before it pays, and unfinished onboarding after it pays. Verify: every redirect matches `getRedirectPath`, and the unfinished one goes from `/portal/*` to `/onboarding/questionnaire`.
- [x] 5.2 The three pages that the build cannot check: open a past workout from Historial, open a client's detail, and open page 2 of the payment history. If no demo client has more than 10 payments, cover that page with a test instead and say so in the PR. Verify: each shows the item in the URL.
- [x] 5.3 Portal: move between all tabs, write a note in Hoy, leave and return within 30 seconds, and upload then delete a test photo. Verify: the note is still there, the photo is gone, and moving between tabs is not noticeably slower than before. Restore the original note.
- [x] 5.4 Admin: check the dashboard charts, drag an onboarding question and put it back, and use formatting and colors in the day editor. Verify: they match the live demo (see 1.3) at desktop width and 375px, with no console errors.
- [x] 5.5 Emails: render the four templates again and compare them with 1.3. Verify: the HTML is the same, or every difference is explained in the PR.
- [x] 5.6 Stripe: run `stripe listen` against the local build and resend an existing test event twice. Verify: both return 200, the second changes nothing, and an altered signature returns 400.
- [x] 5.7 Cron: call `automated-messages` with `?dryRun=1` and the secret, then both cron routes without it. Verify: the dry run returns its summary and sends nothing, and the calls without the secret return 401. Do not run `purge-messages` with the secret, because it deletes messages.
- [x] 5.8 New client, from registration to Hoy. The database is the one the live demo uses, so **ask the maintainer before creating anything**.
  - **Who:** the maintainer registers one account with an email address they own, and types the password.
  - **Confirmation email:** Supabase sends it, not the app, so it arrives even though local app email is off. The maintainer opens the link in the same browser that registered. First, the maintainer checks that Supabase allows `http://localhost:3000/auth/callback` as a redirect. If it does not, ask before adding it.
  - **Steps:** start `stripe listen`, open `/checkout/[variantSlug]`, pay with Stripe's published test card, wait on `/portal/activando`, check the unfinished-onboarding state for 5.1, fill in the questionnaire, and reach Hoy.
  - Verify: each step leads to the next. `stripe listen` shows 200 from the **local** app for `checkout.session.completed` and `invoice.paid`. Reaching Hoy is not enough, because the live demo may record the same payment. The live demo may also send that address its welcome email.
- [x] 5.9 Password reset, with the account from 5.8: request the email on `/auth/reset-password` and open the link in the same browser. Verify: the request shows its confirmation, and `/auth/callback` signs the account in and redirects to `/auth/reset-password/update`. That page returns 404 on the live demo today, so the same 404 is the expected result here. Also open `/auth/callback` without a code and check that it returns to sign-in with its error.
- [x] 5.10 Calendly on `/portal/booking`: it loads only on a day whose content has an "agendar" block, for a client with no future call, and with `NEXT_PUBLIC_CALENDLY_URL` set when the app is built. `.env.local` does not have that value, so ask the maintainer for it, and use `DEV_DATE` to reach an eligible day. If no seeded day is eligible, say so in the PR; do not edit real content. **Result: no published day has an "agendar" block, so the embed was not verified.** Verify: the calendar appears, the loading placeholder goes away, and the console shows no CSP error. **Do not book a call.**
- [x] 5.11 Clean up the account from 5.8, after 5.1 to 5.10. Cancel its subscription **immediately** in the Stripe test dashboard, because cancelling from the portal waits until the period ends and the app blocks deletion until then. Then confirm the exact email address with the maintainer and delete only that account from the admin panel. This also exercises the client `DELETE` route with a real id. Verify: the subscription is `canceled` in Stripe, the account is gone from the clients list, and the number of clients is the same as before 5.8.
- [ ] 5.12 iPhone: this Mac has no iOS simulator, so the maintainer opens the Preview URL on a real iPhone, signs in and types in Hoy. Verify: the PR names the iOS version tested. If it is newer than 16.4, say that 16.4 relies on Next.js's published minimum.
- [x] 5.13 Run `npm audit` and `npm audit --omit=dev`. Verify: zero findings in production and no high or critical anywhere. Report the counts before and after.

## 6. Review and handoff

- [x] 6.1 Run `/security-review`, because the route gate and the service-role routes change. Verify: each finding is fixed, or dismissed with a reason in the PR.
- [x] 6.2 Run `/code-review`, because this upgrade can break pages without failing the build. Verify: each finding is fixed, or dismissed with a reason in the PR.
- [ ] 6.3 Open the PR from `task/upgrade-nextjs-16` and repeat 5.1 on its Preview URL, where the gate runs on Vercel. Leave out the unfinished-onboarding state, whose account is already deleted; the PR says it was checked locally and by the `getRedirectPath` tests. The PR states whether the diff touched a silent-defect surface, whether both reviews ran, what was not verified, and how to roll back. Verify: CI is green and the Preview results are in the PR.

## Workflow follow-up

- After the merge, repeat 5.1 (without the unfinished-onboarding state) and 5.2 on the live demo and confirm the next scheduled cron run succeeded in Vercel. If a check fails, promote the previous deployment first and investigate after.
- Record the result in `BACKLOG.md` → L8.
- Archive the change in `chore/archive-upgrade-nextjs-16`, with the spec sync.
