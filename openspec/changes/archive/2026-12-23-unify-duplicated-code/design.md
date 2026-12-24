# Design

## Context

See proposal.md for the list. Two of the shared pieces carry rules whose failure no test in CI would show, so their shape is fixed here.

## Goals / Non-Goals

**Goals:** one source for each rule, with the same behavior.

**Non-Goals:** new abstractions for code that only looks similar.

## Decisions

**D1. The published-month lookup is one server-only function** that takes the caller's Supabase client and the content position, and returns the month's id or nothing. It filters `published` explicitly (rule 12). It takes a position, not a user, so it does not decide access: that stays in `subscription-access.ts` (rule 15).

**D2. One helper in `lib/supabase/` calls database functions.** It casts the client and calls `client.rpc(...)` on it, so the receiver is never lost, which is the failure behind rule 10. `types.ts` stays without `Functions`. Rule 10 then says "use the helper" instead of describing the cast. Alternative: keep the five casts. Rejected: each copy can reintroduce the failure.

**D3. The API routes use `requireAdmin()`** and turn its result into the same answers as today: 401 "No autenticado" and 403 "No autorizado". It needs to say which of the two failed; existing callers keep reading only `ok` and `error`.

**D4. `WorkoutView` keeps only `exercise_list` and `agendar`,** which need the client's progress and bookings, and passes every other type to `BlockView`.

**D5. The client list asks the database for the newest record per client** (newest first, limit one, inside each profile). If a read-only comparison shows any difference from today's dates, this item is dropped.

## Risks / Trade-offs

- [A component without `"use client"` is still sent if an interactive parent imports it] → Compare the build output; drop the item where nothing improves.
- [Two parallel reads instead of one read that can stop early] → When the first finds nothing, the second is wasted. It is a cheap indexed read. The access check on each stays the same.
