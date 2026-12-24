# Tasks

No `design.md`: there is no architectural choice.

## 1. Remove

- [x] 1.1 Save the CSS produced by `npm run build` before the change for comparison. Verify that the copy exists outside the repo.
- [x] 1.2 Search the whole repo, config files included, for each of the five packages and two components. Verify that only `package.json`, the lockfile, `tailwind.config.ts` and the two component files name them.
- [x] 1.3 Uninstall the five packages, remove the plugin from `tailwind.config.ts` and delete the two components. Verify that no other package changed version in the `package-lock.json` diff and that `npm ci` works.
- [x] 1.4 Delete `Exercise`, `pickAccessSubscriptionId` and `__tests__/progress-subscription.test.ts`, using `row?.id ?? null` in place. Verify with `npx tsc --noEmit`, and that no ADR names them.

## 2. Lint and docs

- [x] 2.1 Add `hooks scripts proxy.ts` to the lint script and update its comment in `CLAUDE.md`. Verify that `npm run lint` passes and fails on a temporary error in `hooks/`.
- [x] 2.2 Remove D42 and D43 from `BACKLOG.md`, including "Order of work". Verify that no reference to them remains there.

## 3. Verification

- [x] 3.1 Run `npx tsc --noEmit`, `npm run lint`, `npm run test:run` and `npm run build`. Verify that all pass, and that the new CSS differs from 1.1 only in rules from the removed plugin.
- [x] 3.2 In the built-in browser, open the login, Hoy, an admin table and an admin editor, at desktop size and at 375px, without saving anything. Verify that they look the same as on `main`.

## 4. PR handoff

- [ ] 4.1 Open the PR `chore: remove unused packages and components` from `task/remove-unused-packages`, with the package counts before and after and the silent-defect flag (**no**). Squash-merge on green CI and verify that Production deployed it.

## Workflow follow-up

- Archive with `/openspec-archive-change` on `chore/archive-remove-unused-packages`. There are no specs to sync.
