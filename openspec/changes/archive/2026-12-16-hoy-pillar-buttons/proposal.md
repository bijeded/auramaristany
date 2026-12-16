# Proposal

## Why

Aura wants "Hoy" to present the whole program, not only the workout. Today it opens straight into the day's exercises, and the month's other pillars sit in a separate tab as an accordion, where they are easy to miss.

## What Changes

**CuarentaMás and CuarentaMás Extra**
- "Hoy" keeps the progress banner and shows one to five large buttons below it: "Actividad física del día" first, then each pillar Aura has published for the month, in the admin's order and with the title she wrote.
- Each button opens its own page, with a button at the top that returns to "Hoy".
- The exercises, logging, weight units, "Agendar llamada" and "Mis notas de hoy" move to the activity page and work as they do now.
- Only what has content gets a button: a pillar that is unpublished or empty is not shown, and neither is the activity on a day without one.

**Strong & Fit**
- "Hoy" opens the workout directly, as it does now. These programs have no pillars.

**All programs**
- When there is nothing to show, "Hoy" says "Sin actividades". This replaces the "Hoy es día de descanso" and "El contenido de hoy estará disponible pronto" cards: rest is written as the day's content.
- The "Pilares" tab and its accordion page are removed, leaving five tabs. The old address sends the client to "Hoy".
- Today's row in "Semana" opens the day's activity directly.
- "Semana" says "Sin actividades" instead of "Descanso" on days without content, the same wording as "Hoy".

**What the demo will show.** Only Esencial Principiante (today "Principiante Poco Tiempo") has content on all 28 days and a published pillar. The first month of the other nine variants has content on Monday, Wednesday and Friday only, so those clients will see "Sin actividades" on the other days until Aura adds the rest days as content.

**Non-goals**
- No change to how Aura edits days or pillars, and no new pillars.
- No completion mark or progress on the buttons, and no logging inside pillars.
- No change to who can see what: portal access, the content month and the graduated portal stay as they are.
- No demo content is created.

**Sensitive surface: none.** No auth, RLS, service-role, webhook, money or migration change. **Fan-out: none.**

**Review rules touched:** 2 and 3 (identity from the server, RLS-aware reads), 8 (one pillar list, with a fallback), 12 (explicit published filters stay), 15 (access only through `subscription-access.ts`), 20 (removed names checked in the ADRs; none appear), 21 (pillar titles are free text inside a flex row), 22 (days through `lib/calendar-day.ts`).

## Capabilities

### New Capabilities

- `portal-today`: what "Hoy" shows for each kind of program, the activity and pillar pages it opens, and what appears when there is nothing for the day.

### Modified Capabilities

- `portal-week-calendar`: today's row links to the day's activity; days without content read "Sin actividades"; the tab order no longer includes "Pilares".
- `portal-header-date`: the pages that show today's date now include the activity and pillar pages instead of "Pilares".
- `portal-progress-logging`: coming back to the workout, and opening today's workout from the out-of-date notice, account for the activity page.

## Impact

- Routes: `app/portal/today/page.tsx`; new `today/actividad` and `today/pilares/[pillarKey]`; `app/portal/pilares/page.tsx` becomes a redirect.
- Components: `TodayView.tsx` splits into the workout and the new "Hoy"; `PillarsView.tsx` is removed; `PortalNav.tsx`, `WeekView.tsx`, `app/portal/layout.tsx`, `app/portal/semana/page.tsx`.
- Data: `lib/content/queries.ts`, `lib/content/pillars.ts`; the pillar list moves from `lib/admin/queries.ts` to a shared module.
- `lib/admin/pillarActions.ts`, `lib/admin/dayActions.ts`: which pages are refreshed after a save.
- `hooks/useProgressForm.ts`, `app/api/portal/progress/route.ts`: reopening the form before its last save finishes (design D8).
- `BACKLOG.md`: D38 names `TodayView`.
- No database, Stripe, email, cron or environment changes. Independent from `rename-cuarentamas-variants`; either can ship first.
