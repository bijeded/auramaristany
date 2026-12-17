# Tasks

Database: project `bgvxaagfnzvzamtxqbkg`, through the Management API, SQL on one line. Values: proposal table and design → D1.

## 1. Scripts and text

- [x] 1.1 Add the variant to `scripts/seed-stripe.ts`, after Integral Avanzado. Verify: the script has 11 entries, and the new id, slug and name match `028` exactly. Do not run it.
- [x] 1.2 Update the text that counts ten: "10 Prices" to "11 Prices" in `CLAUDE.md`; remove the number in the comments of `lib/webhooks/stripe-handlers.ts` and `__tests__/webhooks.test.ts`; in the two comments of `scripts/seed-demo.ts`, say that Esencial Avanzado has no demo clients. Verify: a search for `diez precios`, `10 Prices` and `las 10 variantes` in `CLAUDE.md`, `lib`, `scripts` and `__tests__` finds nothing.

## 2. Database

- [x] 2.1 Write `supabase/migrations/028_add_esencial_avanzado_variant.sql` (design → D1), with a block-comment header. Verify: it is the next number after 027 and no existing migration changed.
- [x] 2.2 Record the state before, read-only: every column of the 10 variants, and the number of series, mappings and subscriptions per variant. Verify: the new id and slug do not exist.
- [x] 2.3 Run the insert inside `begin; … rollback;`. Verify: one row inserted, and the state is unchanged after the rollback.
- [x] 2.4 Apply 028. Verify (rule 11): there are 11 variants, the new one has the values in D1 and is closed, and the other ten and their counts match 2.2. Record the date for the PR body.

## 3. Stripe (test mode)

- [x] 3.1 Run the one-off command (design → D2). Verify by reading it back from Stripe: one product named "CuarentaMás Esencial Avanzado" with one active price of 99900 MXN per month, the right metadata, and test mode.
- [x] 3.2 Write the price id to the new row only. Verify: the row holds the id from 3.1, `price_mxn` × 100 equals Stripe's amount, and the other ten price ids match 2.2.

## 4. Months and check in the app

- [x] 4.1 As admin, create the six months with "Nueva serie", titled "Mes N · CuarentaMás Esencial Avanzado", in positions 1 to 6. Verify in the database: 6 series mapped to the new variant at positions 1–6, all drafts, with no days, and no other series changed.
- [x] 4.2 Open the CuarentaMás content screen in the built-in browser, at desktop width and about 375px. Verify: six variants in the list, the new one with 6 months, and no text cut off or overflowing. Result: holds at desktop width. At 375px the variant titles wrap and fit, but the month cards are cut off for every variant, because the admin keeps its sidebar open on a phone. That was already so and is not part of this change.
- [x] 4.3 Open `/checkout/cuarenta-mas-esencial-avanzado`. Verify: the not-found page. Then, signed in, send a payment request for that slug from the browser. Verify: it answers 404 and no Stripe session is created.
- [x] 4.4 Open `/checkout/cuarenta-mas-integral-avanzado`. Verify: it still shows its name and $999.

## 5. Review and PR

- [x] 5.1 Run `npx tsc --noEmit`, `npm run lint`, `npm run test:run` and `npm run build`. Verify: all four exit 0.
- [x] 5.2 Run `/security-review` (money, migration) and `/code-review` (silent-defect surface: migration). Verify: each finding is fixed or dismissed with a reason in the PR body.
- [x] 5.3 Open the PR `feat(admin): add the CuarentaMás Esencial Avanzado variant` from `task/add-esencial-avanzado-variant`. The body states when 028 was applied and verified, the Stripe result, that the plan is closed for sale and what opens it, that the WordPress button must wait, and the silent-defect flag: **yes — migration**, with whether `/code-review` ran. Verify: CI is green, then squash-merge.

## Workflow follow-up

- `chore/archive-add-esencial-avanzado-variant`: archive with the delta-spec sync, after the merge.
- Load and publish the six months from `../Ejercicios/Esencial Avanzado`.
- Open the plan for sale when the maintainer says so (design → D4), then tell the maintainer that the WordPress button can go up.
