# Proposal

## Why

`/portal/semana` shows today plus the next 7 days, but leaves out every day on or after the subscription's renewal date. During the last week of each period the list gets shorter every day, down to a single row, and nothing on the screen says why. A client reads that as content that is missing or broken.

## What Changes

- When the renewal date cuts the list short, one line of text appears below it: **"Tu próxima semana se activa con tu renovación."**
- That sentence is false for a client who will not renew, so a client whose subscription is ending sees when it ends instead:
  - cancelled, still inside the paid period: **"Tu acceso termina el 28 de diciembre de 2026."**
  - in the last paid month of a finished program: **"Tu último mes termina el 4 de enero de 2027."**
- With the full 8 days, no note appears.

**Non-goals**

- The days shown do not change: the list is still cut at the renewal date, and no day of the next period is previewed.
- The existing message for a client with no published month ("Tu nueva serie se activa con tu próximo pago…") stays as it is, and no note is added to it.
- The note is plain text: no link, button, price or payment information.
- No changes to Hoy, Perfil or any other screen, and no changes to demo data.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `portal-week-calendar`: adds a requirement for the note that explains a list cut short by the end of the period.

## Impact

- `lib/content/access.ts`: the window size (8) becomes a named constant, so "was the list cut?" is asked against the same number that builds it.
- `lib/content/week-note.ts` (new, pure): picks the note from the number of days shown and the state returned by `deriveCancellationState`.
- `lib/content/queries.ts`: `getWeekCalendar` also reads `status`, `cancel_at_period_end` and `completed_at` from the subscription row it already loads, and returns the note with the rows. No additional query.
- `app/portal/semana/page.tsx` and `components/portal/WeekView.tsx`: pass and show the note.
- Tests: a new file for the note, plus `__tests__/portal-navigation.test.tsx` and `__tests__/published-month.test.ts` for the changed shapes.

**Review rules touched:** 8 (status type comes from `types.ts`), 13 (whether the subscription is ending is asked only of `deriveCancellationState`), 15 (access states are unchanged and not duplicated), 22 (the end date becomes a day only through `mexicoDay`).

**Sensitive surface:** no. No auth, RLS, service-role, webhook, money or migration change; the query stays on the RLS-aware client and reads the client's own row.
**Fan-out:** none.
**Silent-defect surface:** yes, cancellation state. `/code-review` runs before the PR.

**Design document:** skipped. There is no architectural choice: the lifecycle question already has its single derivation, `deriveCancellationState`, whose precedence (completion before cancellation) is kept as is.
