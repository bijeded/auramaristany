# Tasks

Database: project `bgvxaagfnzvzamtxqbkg`, through `supabase db query --remote`. Read with `--read-only`; only 2.3 writes.

The policy query: `select tablename, policyname, cmd, qual, with_check from pg_policies where schemaname = 'public' and cmd in ('ALL', 'INSERT', 'UPDATE') and with_check is null order by tablename`.

## 1. Migration

- [x] 1.1 Write `supabase/migrations/029_admin_write_checks.sql`: a block-comment header and the four `alter policy … with check (is_admin());` inside one transaction. Verify that it is the next number after 028 and that no existing migration changed.
- [x] 1.2 On a disposable local database with migrations 001 to 028, record what a client and an admin can do on the four tables: create an invoice, a payment event and a message recipient; a client making themselves an admin and changing their own name; an admin changing a client's name. Apply 029 and repeat. Verify that both results are identical, that the client is refused in the first four cases, and that the policy query returns nothing.

## 2. Production

- [x] 2.1 Record the state before, read-only: the policy query and every policy on the four tables. Verify that the query returns exactly the four in the proposal. Anything else stops the change.
- [x] 2.2 Run `/security-review` (RLS, migration) and `/code-review` (migration, RLS) on the migration before applying it. Verify that each finding is fixed, or dismissed with a reason in the PR body.
- [x] 2.3 Apply 029. Verify (rule 11): the policy query returns nothing; the four policies have `with_check = is_admin()`; and everything else on the four tables is identical to 2.1. Record the time for the PR body.

## 3. Documentation

- [x] 3.1 In `BACKLOG.md`: delete the "Fixes Before Launch" section and step 1 of "Order of work", renumber the steps, the sections and the references to them, and use L6 in the example command. Verify that `grep -nE "D36|Step 1" BACKLOG.md` shows no reference to the deleted step.

## 4. Verification

- [x] 4.1 Run `npx tsc --noEmit`, `npm run lint`, `npm run test:run` and `npm run build`. Verify that all pass.

## 5. PR handoff

- [ ] 5.1 Open the PR `fix(db): declare with check on four admin policies` from `task/add-admin-policy-checks`. The body gives the before and after from 1.2, 2.1 and 2.3, when 029 was applied, the review results and the silent-defect flag (**yes: migration and RLS**). Squash-merge on green CI.

## Workflow follow-up

- Archive with `/openspec-archive-change` on `chore/archive-add-admin-policy-checks`. There are no specs to sync.
