# Design

## Context

`cardio_zone2` is a block type with empty content. The allowed types live in a `CHECK` on `program_day_blocks` (last set in migration 013) and another on `program_pillar_blocks` (004). In code they are written by hand in four places: `content-validation.ts`, `BlockListEditor.tsx`, `lib/content/queries.ts` and `lib/admin/queries.ts`. The last one already lacks `agendar`. See proposal.md for the motivation.

## Goals / Non-Goals

**Goals:** one calculator implementation for both zones, and one list of block types.

**Non-Goals:** making the two database constraints equal, or restyling the calculator.

## Decisions

**D1. A new block type, `cardio_zone3`.** It follows the existing pattern, and each zone is its own entry in "Agregar bloque".
- *Rejected: a `zone` setting inside `cardio_zone2`.* It avoids the migration, but a block named "zone2" could mean Zona 3, and a reader that ignores the setting would silently show the wrong range.

**D2. One calculator, with the zone as a parameter.** `lib/content/cardio.ts` holds one table with each zone's lower and upper percentage. The range and the marked part of the bar both come from it, so they cannot disagree. `CardioZone2Block` becomes `CardioZoneBlock`, and the admin notice takes the zone the same way. The whole-number arithmetic stays, because 175 × 0.7 in floating point rounds to the wrong beat.
- *Rejected: copying the Zona 2 component.* Every later fix would have to be made twice.

**D3. One exported `BLOCK_TYPES` in `lib/content/block-types.ts`.** The type is derived from it, and the validator, the editor's palette and both query files use it. `types.ts` declares the column as plain text, so there is no union to derive from there. Labels and icons stay keyed by that type, so a block type without a label fails the typecheck. This also adds the missing `agendar` to the admin type.

**D4. Migration 027 widens both constraints.** Days and pilares share the editor, so both must accept the block. Each constraint keeps its current values and adds `cardio_zone3`. The constraint names are read from the database first, because the one on pilares was created without an explicit name.

**D5. Migration first, then code, then content.** The current app never writes the new type, so the wider constraint is safe on its own. The content waits for the deploy, because the current portal shows nothing for a type it does not know.

## Risks / Trade-offs

- [A client enters her age twice on a day with both zones] → Accepted: it matches the Zona 2 calculator. Sharing the age can be added later without touching stored content.
- [The Zona 2 calculator is live and gets refactored] → Its expected values in the tests do not change, and it is checked in the browser.
- [Rollback after the content is added] → Reverting the code hides the block without breaking the day. The constraint can stay wide.

## Migration Plan

1. Apply 027 and verify both constraints in the real database.
2. Check the new version locally, then merge.
3. After the deploy, add the heading and the calculator to the 8 cardio days of Mes 2.
