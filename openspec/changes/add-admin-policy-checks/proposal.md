# Proposal

## Why

Four database policies let an admin write to a table without saying explicitly who may save rows (`with check`). It is not a hole today: when that part is missing, Postgres applies the policy's read condition, which is the same one, "is an admin". But it goes against review rule 3, and it is fragile: if someone later loosened the read condition of one of them, who may write would change silently. This is item D36, the last fix before launch, and these tables hold identities and money.

The four, all from migration 001:

| Table | Policy |
|---|---|
| `profiles` | `profiles_admin_insert_update_delete` |
| `invoices` | `invoices_admin_write` |
| `subscription_events` | `subscription_events_admin_only` |
| `message_recipients` | `message_recipients_admin_write` |

**Checked while planning**

- The live database has exactly these four without the check (read-only query, 2026-12-24). The same query on a local database with all the migrations gives the same four.
- On that local database, a client and an admin got the same results before and after the change. A client can't create invoices, payment events or message recipients, or make themselves an admin, and can still change their own name. An admin can do everything they could before.

## What Changes

- Migration 029 adds `with check (is_admin())` to the four policies, as migration 022 did for the content tables. After it, no policy in the app's tables lacks the check.
- `BACKLOG.md`: D36 is removed. It was the only item left in "Fixes Before Launch", so that section and its step go too.

Nobody gains or loses access, and nothing changes on screen.

**Non-goals**

- Changing who can do what in any table.
- Policies that read or delete, which don't use `with check`.
- An automatic check that stops a future policy from leaving it out. Rule 3 and the reviews cover it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. No behavior changes, so this change has no specs (`skip_specs: true`).

## Impact

- **New:** `supabase/migrations/029_admin_write_checks.sql`.
- **Database:** four policies change in production. No data is read or changed, and the app's code doesn't depend on it, so it can be applied before the merge without affecting anyone.
- **Sensitive surface:** yes: RLS and a migration, on identity and money tables. `/security-review` is required. No fan-out.
- **Silent-defect surface:** yes: a migration and RLS. `/code-review` is required.
- **Review rules touched:** 3 (explicit `with check`), 11 (applied and verified against the real database before the merge).
- **Money or people figures:** none.
- **Design:** none written. There is no real choice to make: `alter policy` adds the check without touching the rest of the policy or leaving a moment without it, as migration 022 already decided.
