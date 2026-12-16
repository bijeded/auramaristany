# Tasks

Database: project `bgvxaagfnzvzamtxqbkg`, through the Management API, SQL on one line. Names, slugs and ids: proposal table and `scripts/seed-stripe.ts`.

## 1. Scripts and fixtures

- [x] 1.1 Update the five names and slugs in `scripts/seed-stripe.ts` and the five labels (and their section comments) in `scripts/seed-demo.ts`, using the exact new names. Verify: a case-insensitive search for `poco tiempo`, `tiempo suficiente`, `-poco` and `-suf` in `app`, `components`, `lib`, `scripts` finds nothing.
- [x] 1.2 Replace the old names and the old slug in `__tests__/finance-helpers`, `series-actions`, `message-helpers` and `middleware` tests. Verify: `npm run test:run` passes and the same search in `__tests__` finds nothing.

## 2. Database

- [x] 2.1 Write `supabase/migrations/026_rename_cuarentamas_variants.sql` (design → D1, D2): five updates of `name` and `slug` by id, and the title replacement on `program_series`, in one transaction, with a block-comment header. Verify: it is the next number after 025 and no existing migration changed.
- [x] 2.2 Record the state before, read-only: the 10 variants (id, name, slug, price, `stripe_price_id`), the number of series whose title **or description** contains an old name (30 titles on 2026-12-16), and the subscription count per variant id. Verify: if a description contains one, add it to 026 before applying.
- [x] 2.3 Run the migration's statements inside `begin; … rollback;`. Verify: 5 variants and 30 series affected, and the state is unchanged after the rollback.
- [x] 2.4 Apply 026. Verify (rule 11): the five variants have the new names and slugs, the other five are unchanged, no series title or description contains an old name, there are still 60 series, and prices, `stripe_price_id` and subscription counts match 2.2. Record the date for the PR body.

## 3. Stripe (test mode)

- [x] 3.1 Run the one-off update (design → D3) on the products behind the five variants' prices: product name, `variant_slug` in product and price metadata. Verify: reading them back shows the new names and slugs, the same price ids and amounts (99900 MXN), and the three real test subscriptions (Gabriela Torres, Patricia Reyes, Adriana Ortega) with the same status and price as before.

## 4. Check in the app

Run as executed: on a local production build, because the development server does not respond to clicks under the app's CSP.

- [x] 4.1 In the built-in browser at about 375px, open the five new checkout addresses and one retired address. Verify: each new one shows its name and price without overflow; the retired one shows the not-found page.
- [x] 4.2 As a demo client without a subscription, or any signed-in client allowed to start a checkout, continue to Stripe from one new address, then go back without paying. Verify: Stripe shows the new name and going back returns to the new address. Do not complete the payment.
- [x] 4.3 As Gabriela Torres, open Perfil; as admin, open Clientes, Finanzas, the message recipients and the CuarentaMás content screen. Verify: only new names appear, and none is cut off or overflows.

## 5. Review and PR

- [x] 5.1 Run `npx tsc --noEmit`, `npm run lint`, `npm run test:run` and `npm run build`. Verify: all four exit 0.
- [ ] 5.2 Run `/security-review` (migration) and `/code-review` (silent-defect surface: migration). Verify: each finding is fixed or dismissed with a reason in the PR body.
- [ ] 5.3 Open the PR `feat(admin): rename the five CuarentaMás variants` from `task/rename-cuarentamas-variants`. The body states when 026 was applied and verified, the Stripe result, that any WordPress buttons must be updated to the new addresses (list all five), and the silent-defect flag: **yes — migration**, with whether `/code-review` ran. Verify: CI is green, then squash-merge.

## Workflow follow-up

- `chore/archive-rename-cuarentamas-variants`: archive with the delta-spec sync, after the merge.
