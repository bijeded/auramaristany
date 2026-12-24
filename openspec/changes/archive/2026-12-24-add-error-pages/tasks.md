# Tasks

## 1. Shared pieces

- [x] 1.1 Move the fonts from `app/layout.tsx` to their own file and Aura's website address to a constant, used in `app/portal/sin-suscripcion/page.tsx` (design D5). Verify that `npm run build` passes and that `grep -rn studiosdmm app components lib` finds only the constant.
- [x] 1.2 Write failing tests for the notices: the general one has its title and a link to `/`; the error one calls `retry` from "Intentar de nuevo" and goes back with a full load; an error with internal text and a `digest` shows neither. Verify that they fail because the components don't exist.
- [x] 1.3 Build `StatusMessage` and both notices (design D1, D2, D3). Copy in neutral Mexican Spanish, colors from tokens, buttons ≥48px, one `h1` per page. Verify that 1.2 passes.

## 2. Pages

- [x] 2.1 Add `not-found.tsx` and `error.tsx` in `app/`, `app/portal/` and `app/admin/`, and `app/global-error.tsx` with its own `<html lang="es">`, styles and fonts. Verify with a test that each `error.tsx` and `global-error.tsx` hides the error's text, and that `npm run build` passes.

## 3. Checkout

- [x] 3.1 Write failing tests for the checkout page: no program calls `notFound()`; a failed read throws and doesn't call it; the notice links to Aura's website. Verify that the second fails on the current code because it answers "not found".
- [x] 3.2 Read the program with `maybeSingle()` and throw on error (design D4), and add the checkout's `not-found.tsx`. Verify that 3.1 passes.

## 4. Documentation

- [x] 4.1 In `BACKLOG.md`: delete the D47 section, remove it from "Order of work" and from L8 §6, and use D36 in the example command. Add to L8 §1 that the website address must be `https://auramaristany.com`, naming the constant. Add to D48 the four pages that treat a failed read as "doesn't exist". Verify that `grep -n D47 BACKLOG.md` finds nothing.

## 5. Verification

- [x] 5.1 Run `npx tsc --noEmit`, `npm run lint`, `npm run test:run` and `npm run build`. Verify that all pass.
- [x] 5.2 Runtime check on a production build against a disposable local Supabase with this repo's migrations, in the built-in browser. Without a session: an unknown address, and an unknown and a closed checkout, all with status 404; the checkout with the database failing, then "Intentar de nuevo" with it working. As a client with a subscription and as an admin: an item that doesn't exist, with the menu; and going back leads to their home.
- [x] 5.3 In the same build, add a temporary page that throws an error in the portal, in the admin and outside both, and check the notice, the menu, the retry and that the error's text doesn't appear. Make the root layout fail in a temporary build to check `global-error`. Undo it all and verify with `git status` that nothing is left.
- [x] 5.4 Check every page at desktop size and at 375px. Verify no overflow and that the fonts are Oswald and Hind.

## 6. PR handoff

- [x] 6.1 Open the PR `feat(ui): add 404 and error pages` from `task/add-error-pages`. The body gives the evidence from 5.2 and 5.3, and the silent-defect flag (**none touched**; state whether `/code-review` ran). Squash-merge on green CI, and verify on the live site that an unknown address and an unknown checkout show the new pages with status 404.

## Workflow follow-up

- Archive with `/openspec-archive-change` on `chore/archive-add-error-pages`, syncing the new spec.
