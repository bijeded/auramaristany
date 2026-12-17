# Proposal

## Why

Aura first decided not to offer an advanced level of CuarentaMás Esencial and has now changed her mind. Her six monthly documents are ready, but the app has no plan to load them into or to sell: CuarentaMás has five variants, and Esencial stops at Intermedio.

## What Changes

- A sixth CuarentaMás variant:

| Field | Value |
|---|---|
| Name | CuarentaMás Esencial Avanzado |
| Checkout address | `/checkout/cuarenta-mas-esencial-avanzado` |
| Price | $999 MXN per month, the same as every other variant |
| Duration | 6 months, from the CuarentaMás program |
| Level | `avanzado` |

- Its Stripe product and monthly price, in test mode.
- Its six months in the admin ("Mes 1 · CuarentaMás Esencial Avanzado" to "Mes 6 · …"), as drafts and without days.
- **It starts closed for sale.** Its address shows the not-found page until the content is loaded, so nobody can pay for an empty program. Aura can already edit it in the admin. The app has this switch today; this change writes the behavior into the spec.
- `scripts/seed-stripe.ts` includes the variant, so the launch setup creates its live price.

A client who finishes it is sent to CuarentaMás Extra Avanzado, like those who finish Integral Avanzado. That rule goes by level and needs no change.

**After this change, as separate steps**
1. Load and publish the six months from Aura's documents, as was done for the other five variants. Mes 5 and 6 need one answer from Aura first: how many repetitions clients start with.
2. Open the plan for sale, when the maintainer says so (design → D4).
3. The maintainer adds the button on the WordPress site. It must not go up before step 2.

**Non-goals**
- No content loading and no opening for sale in this change.
- No admin screen to open or close a variant.
- No demo clients on this variant. `scripts/seed-demo.ts` stays at 32 clients on the other ten.
- No change to the other ten variants, their prices, content or subscriptions, or to CuarentaMás Extra.
- No live-mode Stripe objects. Those are created at launch.

**Sensitive surface: yes — money (a new Stripe price) and a migration** (data only, no schema change). `/security-review` is required before the PR. **Fan-out: none.** **Money/people split:** no new figure. The existing ones pick up the variant by themselves once it has clients.

**Review rules touched:** 11 (migration applied and verified against the real database before merge), 1 (the Stripe secret stays in `.env.local`). Rules 7 and 8 were checked and do not apply: `avanzado` and `poco_tiempo` are already allowed values.

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `program-variant-catalog`: the list of CuarentaMás variants goes from five to six, and a variant closed for sale cannot be bought.

## Impact

- `supabase/migrations/028_add_esencial_avanzado_variant.sql` (new): one row in `program_variants`.
- Stripe test mode: one product and one price.
- `scripts/seed-stripe.ts`: one entry.
- Text that counts ten prices or variants: `CLAUDE.md`, and comments in `lib/webhooks/stripe-handlers.ts`, `scripts/seed-demo.ts` and `__tests__/webhooks.test.ts`.
- No component, route or type changes. Checkout, portal and admin read variants from the database.
