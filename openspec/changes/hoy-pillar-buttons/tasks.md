# Tasks

Visible text in neutral Mexican Spanish, colors from tokens, buttons ≥48px and tap targets ≥44px.

## 1. Data (test-first)

- [x] 1.1 Move `PILLARS` to a shared module and import it in `lib/admin/queries.ts` and the admin pillar pages (design → D4). Verify: `npx tsc --noEmit` passes, the list exists once, and no ADR names a moved or removed symbol.
- [x] 1.2 Write failing tests for the pure helper that decides what "Hoy" shows (design → D3): CuarentaMás with activity and two pillars → three buttons, activity first; all four pillars → five; no activity and one pillar → one; neither → empty; a pillar without blocks → no button; a day without blocks → no activity; pillars given in reverse → admin order; an unknown key → last, not dropped; Aura's title as label; Strong & Fit with activity → workout; Strong & Fit without → empty. Then implement it. Verify: the tests fail first, then pass.
- [x] 1.3 Extract the month resolution from `getTodayContent` (design → D2), keeping its return type, its `null` cases, the explicit `published` filter and the `!program_variant_id` hint. Check React `cache()` in the current docs first. Verify: the existing tests pass unchanged and `app/portal/booking/page.tsx` is not edited.
- [x] 1.4 Remove the `sort_order` ordering of pillars in `getCurrentMonthPillars` and the now unused access read in `app/portal/layout.tsx`. Verify: `pillars-access` tests pass, changed only where the mock chained `.order()`.

## 2. Pages (test-first)

- [x] 2.1 Turn `TodayView` into the workout view (design → D5): optional back link, optional banner, no rest or "disponible pronto" cards. Adapt `today-view-rollover.test.tsx` without weakening its assertions. Verify: the rollover tests pass, and a new test finds the link to `/portal/today` only when asked for.
- [x] 2.2 Build the "Hoy" buttons and the "Sin actividades" message. The buttons are links styled as buttons, so they declare `font-head` themselves (`button-typography`); titles wrap, with `minWidth: 0` in the flex row (rule 21). Verify: component tests for three buttons with their addresses, and for the empty message.
- [x] 2.3 Rewrite `app/portal/today/page.tsx` on top of 1.2: banner plus buttons, workout, or empty. Verify: `npm run build` passes and both layouts render in section 5.
- [x] 2.4 Add `today/actividad` (redirects to `/portal/today` without an activity or for a program without pillars; keeps `todayFormKey`) and `today/pilares/[pillarKey]` (title, all blocks, back link; redirects when the key is not an active pillar). Identity from `getUser()`, header date as on the other pages. Verify: page tests cover each redirect and one successful render.
- [x] 2.5 Replace `app/portal/pilares/page.tsx` with a redirect to `/portal/today` and delete `PillarsView.tsx`. Verify: no import of it remains.
- [x] 2.6 Keep the last sent form in memory and prefer it over an older server log (design → D8): the save returns `updated_at`, `getTodayContent` reads it. Verify: hook tests for reopening with the save in flight, after it was confirmed with an older log, with a newer log from another device, and after a failed save, with and without a newer log; another day, date or subscription never sees it.

## 3. Navigation (test-first)

- [x] 3.1 Remove the "Pilares" tab and its prop from `PortalNav`, and keep "Hoy" current on pages under `/portal/today`; leave the other tabs' rule as it is. Verify: tests for the five tabs in order, and for the current tab on `/portal/today/actividad`.
- [x] 3.2 In "Semana", link today's row as the spec says, passing the address from the page, and label days without content "Sin actividades" from the shared constant. Verify: tests for a CuarentaMás day with activity, a Strong & Fit day, and a day without content; no "Descanso" label or moon icon remains in `WeekView`.
- [x] 3.3 Add `/portal/today/actividad` and `/portal/today/pilares/alimentacion` to the graduated cases in `__tests__/middleware.test.ts`. Verify: they pass without changing `lib/middleware-utils.ts`.
- [x] 3.4 Update the refreshed paths in `pillarActions.ts` and `dayActions.ts` to cover the new pages, and the comments and the D38 row in `BACKLOG.md` that name `TodayView` or "Hoy" as the workout page. Verify: no reference to a removed component remains.

## 4. Review

- [x] 4.1 Run `npx tsc --noEmit`, `npm run lint`, `npm run test:run` and `npm run build`. Verify: all four exit 0.
- [x] 4.2 Run `/code-review` (the pillar list mirrors a DB `CHECK`). Verify: each finding is fixed or dismissed with a reason in the PR body.

## 5. Check in the app

Built-in browser at about 375px and at desktop width, local server against the real database. Use `DEV_DATE` to choose the day. If the development server does not respond to clicks, use a local production build. Note the id of every log created and delete only those at the end.

- [x] 5.1 Gabriela Torres (Principiante Poco Tiempo / Esencial Principiante). Verify: banner and two buttons; the activity and the pillar open with all their content; the back link returns to "Hoy"; five tabs, with "Hoy" current on all three pages.
- [x] 5.2 Regina Ávalos (Esencial Intermedio; same Monday, Wednesday and Friday content as Valentina Castro), on a Wednesday and on a Thursday. Verify: one button on Wednesday; banner and "Sin actividades" on Thursday; opening the activity address on Thursday lands on "Hoy".
- [x] 5.3 As Gabriela, on a day without a log: mark an exercise, enter reps and a note, return to "Hoy" within a second, and reopen the activity right away. Verify: everything is there, with one log for that day. Repeat with the browser's back button.
- [ ] 5.4 Patricia Reyes (Strong & Fit), on a Wednesday and on a Thursday. Verify: the workout shows directly on "Hoy" on Wednesday and "Sin actividades" on Thursday; the activity address lands on "Hoy".
- [ ] 5.5 As Gabriela and as Patricia, tap today's row in "Semana". Verify: it opens the activity page and "Hoy" respectively. Open `/portal/pilares`. Verify: it lands on "Hoy".
- [ ] 5.6 As Natalia Gutiérrez (completed), open the activity and pillar addresses. Verify: both land on the graduated view.
- [x] 5.7 Check a very long pillar title and five buttons with fixture data in a component rendered locally, without changing the demo's content. Verify: titles wrap, nothing overflows, and text contrast is at least 4.5:1.
- [ ] 5.8 Delete the logs created in 5.3 by id. Verify: the client's log count matches the count before.

## 6. PR

- [ ] 6.1 Open the PR `feat(portal): show the day's activity and pillars as buttons on Hoy` from `task/hoy-pillar-buttons`. The body includes the results of section 5, the note about days without content in the demo, and the silent-defect flag: **yes — the pillar list mirrors a DB `CHECK`**, with whether `/code-review` ran. Verify: CI is green, then squash-merge.

## Workflow follow-up

- `chore/archive-hoy-pillar-buttons`: archive with the delta-spec sync, after the merge.
