# Proposal

## Why

Aura renamed the five CuarentaMás variants. The time-based wording ("Poco Tiempo", "Tiempo Suficiente") becomes "Esencial" and "Integral", placed before the level. The old names are in the database, Stripe, the checkout links and the demo scripts.

## What Changes

| Current name | New name | New checkout slug |
|---|---|---|
| CuarentaMás Principiante Poco Tiempo | **CuarentaMás Esencial Principiante** | `cuarenta-mas-esencial-principiante` |
| CuarentaMás Principiante Tiempo Suficiente | **CuarentaMás Integral Principiante** | `cuarenta-mas-integral-principiante` |
| CuarentaMás Intermedio Poco Tiempo | **CuarentaMás Esencial Intermedio** | `cuarenta-mas-esencial-intermedio` |
| CuarentaMás Intermedio Tiempo Suficiente | **CuarentaMás Integral Intermedio** | `cuarenta-mas-integral-intermedio` |
| CuarentaMás Avanzado Tiempo Suficiente | **CuarentaMás Integral Avanzado** | `cuarenta-mas-integral-avanzado` |

- The five variants take the new name and slug in the database. Checkout, the portal and the admin read both from there.
- The 30 month titles that contain an old name ("Mes 1 · CuarentaMás Principiante Poco Tiempo") take the new one.
- The five Stripe test products take the new name, and their metadata and their prices' metadata take the new slug. Prices, amounts and subscriptions are unchanged.
- `scripts/seed-stripe.ts`, `scripts/seed-demo.ts` and the test fixtures use the new names, so a later seed or the launch setup does not bring the old ones back.
- **BREAKING**: the five old `/checkout/…` addresses stop working, with no redirect. The app is a demo with no real clients.

**Links to the old addresses.** No button in this repository uses them. Its only checkout link is the graduated client's, which goes to CuarentaMás Extra and does not change. If the WordPress site has buttons to the old addresses, they must be updated there by the maintainer: that site is outside this repository.

**Non-goals**
- No change to CuarentaMás Extra, Strong & Fit, or the program name "CuarentaMás".
- No change to levels, prices, content, or the `time_availability` column and its values (`poco_tiempo`, `tiempo_suficiente`). They are internal and never shown.
- No edits to applied migrations or to `docs/superpowers/`.
- Past Stripe invoices keep the description they were issued with.

**Sensitive surface: yes — migration** (data only, no schema change). `/security-review` is required before the PR. **Fan-out: none.** **Money/people split:** not affected; no figure changes, only its label.

**Review rules touched:** 11 (migration applied and verified against the real database before merge). Rule 1 applies to the Stripe step: the secret stays in `.env.local`.

## Capabilities

### New Capabilities

- `program-variant-catalog`: the name and checkout address of each program variant, and the guarantee that every surface shows the same one. No existing spec covers it.

### Modified Capabilities

_None._ No existing spec names these variants by the old wording.

## Impact

- `supabase/migrations/026_rename_cuarentamas_variants.sql` (new).
- Stripe test mode: 5 products and their prices' metadata.
- `scripts/seed-stripe.ts`, `scripts/seed-demo.ts`.
- `__tests__/finance-helpers.test.ts`, `series-actions.test.ts`, `message-helpers.test.ts`, `middleware.test.ts`.
- Admin lists sorted by name show the variants in a new order: Esencial before Integral, instead of by level.
- No component or route changes.
