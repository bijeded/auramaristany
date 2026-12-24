# Proposal

## Why

Some rules that must stay the same are written in several places, so a change to one copy can miss the others. The clearest case is the check that a client only sees published months: it exists three times. A few pages also wait for database reads one after another when they could run together.

## What Changes

**A: one copy of each rule**

| Rule | Copies today | Becomes |
|---|---|---|
| Which published month a client sees | `lib/content/queries.ts` (`getContentMonth`, `getWeekCalendar`), `lib/content/pillars.ts` | One server-only function |
| "Is this an admin?" in API routes | `upload`, `clients/[clientId]` and `photos/[photoId]` under `app/api/admin/` | `requireAdmin()`, as everywhere else |
| Preparing and cleaning blocks before saving | `lib/admin/dayActions.ts`, `lib/admin/pillarActions.ts` | One function |
| Calling a database function | 5 copies of the same cast in `dayActions`, `pillarActions`, `onboardingActions`, `seriesActions` (2) | One helper |
| Drawing a content block in the portal | `components/portal/WorkoutView.tsx`, `components/portal/blocks/BlockView.tsx` | `BlockView`, so a new block type is added once |
| Onboarding question types | `questionnaire/page.tsx`, `QuestionnaireForm.tsx` | The existing exported type |
| Reading a YouTube id, two date formats | `ExerciseListBlock`, `HistoryDayView`, `WeekView`, `PerformanceTab` | The existing helpers, plus one for the short date |

**B: fewer waits and less data**

- The portal layout, a history day and the admin day editor run their two reads together instead of one after the other.
- The admin client list reads only each client's latest record, not every record of every client.
- `HistoryDayView`, `MessagesList`, `PortalHeader` and `BlockView` stop being sent to the browser as interactive code; they have no interaction of their own.

**Non-goals**

- `lib/webhooks/stripe-handlers.ts`, including its own copy of the cast: D44 will rewrite that part.
- Cron modules.
- Joining the separate subscription reads, or caching the signed-in user: PR 138 looked at both and kept them.
- Splitting long files that do one job, and similar-looking admin headers and pagination.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. Users see the same thing, so `skip_specs` is set.

## Impact

- **Code:** the files above, plus `lib/content/history.ts`, `lib/admin/queries.ts`, `lib/admin/clients-queries.ts`, `lib/admin/auth.ts` and `app/portal/layout.tsx`.
- **Docs:** the wording of rule 10 in `CLAUDE.md`, which asks for a local cast at each call.
- **Sensitive surface:** yes, admin checks and service-role routes. `/security-review` is required. No fan-out.
- **Silent-defect surface:** yes, reads behind RLS and a type tied to a DB `CHECK`. `/code-review` is required.
- **Review rules touched:** 3, 4, 8, 10, 12, 15, 20, 22.
- **Money or people figures:** none.
- **Order:** after `protect-deletes-and-bookings`, which edits `dayActions.ts` and one of the same routes.
