# Proposal

## Why

Mes 2 of CuarentaMás Esencial Principiante prescribes cardio intervals in Zona 2 and Zona 3. Aura asks for the client to see her range for both, from her age, without seeing the formula. The app only has the Zona 2 calculator, so today a client gets no numbers for Zona 3.

## What Changes

**In the portal**
- A "Calculadora Cardio Zona 3", the same as the Zona 2 one: the client enters her age and sees her range in "pulsaciones por minuto", with the zone marked on the bar. The range is 70% to 80% of 220 minus her age.
- Both calculators get a 44px age field (today it is shorter) whose label is tied to it, so two on one page can be told apart by a screen reader.

**In the admin editor**
- "Calculadora Cardio Zona 3" appears in "Agregar bloque", for days and for pilares. Like Zona 2, it has nothing to configure.

**In the content**
- The 8 cardio days of Mes 2 (Miércoles and Sábado, 4 weeks) get a "Cardio zona 3" heading and the calculator, right after Zona 2. They keep their current status, draft or published.

**Non-goals**
- No change to the Zona 2 range or its wording.
- The two calculators do not share the age: each one asks for it, and neither stores it.
- No other zones, and no configurable percentages.
- "Agendar llamada" in pilares stays as it is. The editor offers it there, but according to the migrations the database refuses it. That is an existing defect, for a separate fix.

**Sensitive surface: a migration.** It widens two `CHECK` constraints. No auth, RLS, service-role, webhook or money change. `/security-review` is required. **Silent-defect surface: yes** (migration, `CHECK`, block type union), so `/code-review` is required. **Fan-out: a content update** of 8 days. **Money/people split:** not affected.

**Review rules touched:** 4 (the server validates the block type), 7 (type and `CHECK` change together), 8 (block types come from one constant), 11 (the migration is applied and verified before merge).

## Capabilities

### New Capabilities

- `portal-cardio-calculator`: the heart-rate range a client sees for a cardio zone, from her age. It covers Zona 2, which had no spec, and Zona 3.

### Modified Capabilities

- `admin-content-authoring`: Aura can place a calculator for either zone in a day or a pilar.

## Impact

- Portal: `lib/content/cardio.ts`, `components/portal/blocks/CardioZone2Block.tsx` (becomes one component for both zones), `BlockView.tsx`, `components/portal/WorkoutView.tsx`.
- Admin: `components/admin/BlockListEditor.tsx`, `components/admin/blocks/CardioZone2BlockEditor.tsx`, `lib/admin/content-validation.ts`.
- Types: the block type lists in `lib/admin/queries.ts` and `lib/content/queries.ts`.
- Database: migration `027`, on `program_day_blocks` and `program_pillar_blocks`.
