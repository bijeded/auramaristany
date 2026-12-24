# Design

## Context

See proposal.md for why. What shapes the approach, on Next 16.5.2:

- Next picks the closest `not-found.tsx` or `error.tsx` to the page that failed. The layout of that same folder stays; the root files replace everything except the root layout.
- An address that matches no route always uses the root `not-found.tsx`.
- `error.tsx` doesn't catch failures in the layout of its own folder: they go up one level. Failures in the root layout reach only `global-error.tsx`, which must bring its own `<html>`, styles and fonts.
- The root `not-found.tsx` is sent with every page, so Next recommends keeping it free of client code.
- `error.tsx` receives `retry`, which requests the page again, and `reset`, which only draws it again.
- `/` already leads each person to their place: it goes to sign-in, and the proxy sends whoever is signed in to their home.

## Goals / Non-Goals

**Goals:** one look for every case, and one way back that works for everyone.

**Non-Goals:** a page for each kind of error, or knowing who the person is on these pages.

## Decisions

### D1. One component, several small files

`StatusMessage` draws the card: title, text and buttons. A `fullScreen` option adds the background and the AURA name for pages outside the portal and the admin. It has no client code.

| File | Covers |
|---|---|
| `app/not-found.tsx` | Any unknown address |
| `app/(marketing)/checkout/[variantSlug]/not-found.tsx` | Unknown or closed program |
| `app/portal/not-found.tsx`, `app/admin/not-found.tsx` | Missing items, keeping the menu |
| `app/error.tsx` | Failures in checkout, sign-in, onboarding, and in the portal and admin layouts |
| `app/portal/error.tsx`, `app/admin/error.tsx` | Failures in their pages, keeping the menu |
| `app/global-error.tsx` | Failures in the root layout |

The text of the general notice and of the error is written once, in the shared component's folder; the files above only choose which one and whether it is full screen.

- *Only the three root files:* it works, but an admin who opens a deleted client loses the menu.

### D2. Going back always leads to `/`

The proxy already decides where each person goes. Working it out again here would need to read the session on pages that must work when reading fails.

From the 404 page it is a normal link without prefetch. From the error pages it is a full page load, so nothing from the failed page is reused.

### D3. "Intentar de nuevo" uses `retry`

`reset` would draw the same failed result again, because these pages are built on the server.

### D4. The checkout tells "doesn't exist" from "couldn't be read"

It reads the program with `maybeSingle()`: no row means it isn't available; an error is logged and thrown, and reaches `app/error.tsx`. `slug` is unique, so there is never more than one row.

### D5. Fonts and website address in one place each

- The fonts move from `app/layout.tsx` to their own file, because `global-error.tsx` needs them too. Without them, the font tokens in `globals.css` are invalid and the page falls back to the browser's default serif font.
- The address of Aura's website moves to a constant used by the checkout notice and by "Sin suscripción activa".

## Risks / Trade-offs

- **`next dev` covers these pages with its own error window** → they are checked on a production build.
- **No page fails by itself today, except the checkout with D4** → the others are checked with a temporary page that throws an error, deleted before the commit.
- **If the server can't run the app at all, Next serves a fixed page of its own, in English,** and `global-error.tsx` doesn't replace it (found during the checks) → accepted: replacing it needs a `pages/` folder beside `app/`, and it doesn't cover failures of our pages or layouts.
- **The root `error.tsx` can also appear when Supabase is down**, and going back leads to a sign-in that won't work either → trying again is the first button.
- **Failures are still invisible to us until someone reports them** → error tracking is L8 §3.
