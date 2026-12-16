# Design

## Context

Variant names and slugs live in `program_variants`; every screen reads them from there. Subscriptions, the content curriculum and the Stripe webhook all reference the variant by id, never by name or slug. `program_series.title` is free text Aura can edit, and the old name is written inside 30 of the 60 titles. Stripe keeps its own copy of the product name.

## Goals / Non-Goals

**Goals:** one rename that leaves no copy of an old name in the database, Stripe or the scripts.

**Non-Goals:** removing the name from month titles, or deriving it. That would be a change to how Aura titles months.

## Decisions

**D1 — A migration, not a manual update.** Migration 002 seeds the old names, so a database rebuilt from the migrations needs the rename to follow. `026` runs in one transaction.

**D2 — Variants are matched by id; titles by replacing the old name inside the text.** The ids are fixed by 002. For titles, `replace(title, old, new)` touches only the name, so anything else Aura wrote in the title stays. None of the five old names is contained in another, so order does not matter, and running it twice changes nothing.

**D3 — Stripe is updated in place by a one-off command, not by re-running `seed-stripe.ts`.** That script creates new products and prices, which would detach the variants from the prices that the three real test subscriptions use. The command starts from the five `stripe_price_id` values in the database, finds each price's product, and updates name and metadata. It refuses to run unless the key starts with `sk_test_`. It is not committed: at launch, `seed-stripe.ts` creates the live products with the new names.

**D4 — No code is needed to switch slugs.** Checkout looks the slug up in the database, so the new addresses work, and the old ones stop, the moment the migration is applied. It does not depend on the deploy.

## Risks / Trade-offs

- [The migration takes effect in the live demo before the PR merges] → It is display text and five addresses, and nothing in the deployed code depends on the old values. Apply it right before the PR.
- [A checkout opened before the rename and paid after it] → The webhook uses `variant_id`, so the subscription is created correctly. Only "back" from Stripe would reach a retired address.
- [WordPress buttons still point to the old addresses] → They would show the not-found page. Called out in the PR handoff for the maintainer.

## Migration Plan

1. Apply `026`, then verify it. 2. Update Stripe, then verify it. 3. Merge the scripts and fixtures.

Rollback: the same statements with old and new swapped, in a new migration, and the same Stripe command with the old values.
