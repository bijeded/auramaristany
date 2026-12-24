# Proposal

## Why

When an address doesn't exist or a page fails, clients see Next's default pages: in English, without Aura's design and with no way back. It already happens with a misspelled checkout address or a program that is closed for sale, which is where a new client can arrive from the website. This is item D47, needed before launch.

Found while planning: if the database fails while the checkout loads, the client also gets a 404. She would read that the program isn't available when it is.

## What Changes

**When something doesn't exist**

- Any unknown address shows "No encontramos esta página", with a button to go back.
- An unknown or closed checkout shows "Este programa no está disponible", with a button to Aura's website to choose another.
- Inside the portal and the admin, a message, day, client or program that doesn't exist shows the same notice without losing the menu.

**When a page fails**

- The person sees "Algo salió mal", a button to try again and another to go back. Inside the portal and the admin, the menu stays.
- If the whole app fails, a page with the same look appears.
- The error's text is never shown.

**Checkout**

- If the program can't be read, the client sees the error page, where she can try again, instead of "no está disponible".

**One more fix the checkout page needs**

- The address of Aura's website is written once and shared with the "Sin suscripción activa" screen. Today that screen links to the demo website (`demo.studiosdmm.com.mx/aura`), and the launch checklist doesn't mention it. This change keeps the demo address and adds a check to `BACKLOG.md` (L8): at launch it becomes `https://auramaristany.com`.

**Non-goals**

- Error tracking or alerts (L8 §3).
- Other pages that treat a failed read as "it doesn't exist": a message, a day in the history, and a client or program in the admin. They are added to D48 in `BACKLOG.md`. Their notice says "no encontramos", which is also true when the read fails.
- Keeping the menu for a misspelled address inside the portal or the admin, such as `/portal/hoyy`. It shows the general page, which leads back.
- Changing the address of Aura's website to `https://auramaristany.com`, which happens at launch.
- Next's own page for when the server can't run the app at all (see design, Risks).
- Loading states.

## Capabilities

### New Capabilities

- `error-pages`: what a person sees when an address doesn't exist or a page fails, and how they get back.

### Modified Capabilities

None.

## Impact

- **New:** `not-found.tsx` and `error.tsx` in `app/`, `app/portal/` and `app/admin/`; `app/global-error.tsx`; a `not-found.tsx` for the checkout; one shared component; and tests.
- **Changed:** the checkout page (how it reads the program), `app/portal/sin-suscripcion/page.tsx` and `app/layout.tsx` (only to share the website address and the fonts), and `BACKLOG.md`.
- **No** migration, new dependencies, environment variables or configuration.
- **Sensitive surface:** none. The checkout change only affects reading the program to display it, not the payment. No fan-out.
- **Silent-defect surface:** none.
- **Review rules touched:** 6 (no internal error text reaches the client).
- **Money or people figures:** none.
