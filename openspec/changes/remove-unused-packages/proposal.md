# Proposal

## Why

Five packages and two component files are used nowhere. They bring in half of the production packages (491 today, 242 without them, counted from `package-lock.json`), and each one is installed on every build and checked by every security audit.

## What Changes

- Remove the packages `react-hook-form`, `@hookform/resolvers`, `shadcn` (a command-line tool), `tw-animate-css` and `tailwindcss-animate`. The last one is only registered in `tailwind.config.ts`; the app uses only Tailwind's own `animate-spin` and `animate-pulse`.
- Delete `components/ui/form.tsx` and `components/ui/card.tsx`, which nothing imports.
- Delete the unused `Exercise` type (`lib/content/queries.ts:22`) and `pickAccessSubscriptionId` (`lib/content/queries.ts:354`), a one-line helper used once, together with its test.
- `npm run lint` also covers `hooks/`, `scripts/` and `proxy.ts`. They already pass; today nothing checks them.
- Remove D42 and D43 from `BACKLOG.md`: PR 135 shipped both.

**Non-goals**

- Upgrading any package.
- Linting `__tests__/`: its 27 findings are unused arguments in fakes.
- Removing exports used only inside their own file, or `lib/ui/contrast.ts`, which exists for the contrast tests.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. Nothing the app does changes, so `skip_specs` is set.

## Impact

- **Code:** `package.json`, `package-lock.json`, `tailwind.config.ts`, `lib/content/queries.ts`, two deleted components, one deleted test.
- **Docs:** `BACKLOG.md`, and the lint comment in `CLAUDE.md`.
- **Sensitive surface:** no. No fan-out.
- **Silent-defect surface:** no.
- **Review rules touched:** 20 (removed exports named in ADRs).
