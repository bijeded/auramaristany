# Design

## Context

`program_variants` is the only list of plans. Checkout looks a variant up by slug and requires `is_active = true`, both on the page and in the payment route. The admin content screen and the portal do not read `is_active`. `stripe_price_id` is unique and cannot be null.

Migration 002 inserted the ten variants with placeholder price ids, and the real ids were written afterwards. They differ between test and live mode, so they are not in any migration.

## Goals / Non-Goals

**Goals:** the plan exists everywhere it has to, without being for sale before it has content.

**Non-Goals:** a general way to add variants from the admin. One new plan does not justify it.

## Decisions

**D1 — A migration inserts the variant, closed.** `028` inserts one row: id `00000000-0000-0000-0002-000000000011` (the next in the series), program CuarentaMás, level `avanzado`, `time_availability` `poco_tiempo` (the stored value of every Esencial variant), price 999.00, `stripe_price_id` `price_placeholder_11`, `is_active` false and no next rung. `on conflict (id) do nothing`, so a repeated run never overwrites the real price id or closes a plan that is already open. A migration rather than a manual insert, because a database rebuilt from the migrations must have all eleven.

**D2 — Stripe by a one-off command, not `seed-stripe.ts`.** That script creates a product and price for every variant, which would leave the other ten with duplicates. The command creates only this one, copying the script's values: `unit_amount` 99900, `mxn`, monthly, `variant_slug` and `variant_id` in the metadata of both. It refuses to run unless the key starts with `sk_test_`, and it uses an idempotency key, so a retry does not create a second price. It then writes the price id to the new row only. It is not committed. `seed-stripe.ts` does get the new entry, because at launch it creates all the live prices.

**D3 — The six months are created in the admin, not in the migration.** "Nueva serie" already creates a month and its position together. This also proves that the new variant works on the screen used to load its content. They stay as drafts until that content is published.

**D4 — Opening for sale is one update of `is_active`, done later and by hand.** It depends on Aura's content, not on code, and it must not happen on a merge. Before it: the six months are published with 28 days each, and the maintainer has said yes. After it: open the checkout address, continue to Stripe, confirm the name and $999, and go back without paying. A database rebuilt from the migrations has the plan closed, which is right, because it has no content either.

Alternative considered: insert it open and publish the address only when ready. Rejected, because anyone with the address could subscribe to an empty program.

## Risks / Trade-offs

- [The price shown and the price charged live in two places: `price_mxn` and Stripe] → Both are read back and compared before merge.
- [The variant is opened while its Stripe price is still the placeholder] → Payment would fail with an error and no charge. The price id is written and verified in this change, long before opening.
- [The WordPress button goes up before the plan is open] → It would show the not-found page. Called out in the PR.
- [The migration reaches the live demo before the PR merges] → The plan is closed and nothing in the deployed code depends on it. Aura would see a new, empty section on the content screen.

## Migration Plan

1. Apply `028` and verify it. 2. Create the Stripe price, write its id and verify it. 3. Create the six months. 4. Merge the script and text changes.

Rollback, while the plan has no clients: delete its months in the admin, delete the row in a new migration, and archive the Stripe product.
