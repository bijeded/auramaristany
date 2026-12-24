# Backlog — Aura Maristany

Living list of **pending** work. **Each item has a stable ID** to launch it directly into the OpenSpec loop.

```
/openspec-propose "L6 — demo data cleanup script"                              # scope already clear
/openspec-explore "L9 — admin UI for prices"                                    # still needs defining
```

**When closing an item:** delete its row and section here. Closed work is not summarized here: the record is `openspec/changes/archive/`, `docs/adr/*.md`, git history, and the review rules in `CLAUDE.md`.

**Size:** `XS` ≈ under an hour · `S` ≈ hours · `M` ≈ a day · `L` ≈ several days.

---

## Order of work

| Step | Items | Waiting on |
|:--:|---|---|
| **1** | **L4** smoke test with Aura | — |
| **2** | **L6** demo data cleanup | L4 |
| **3** | **L11** turn the automated rules on, one at a time | L6 |
| **4** | **L1** Stripe live · **L3** onboarding questions · **L5** WhatsApp | Aura's answers (can land any time before step 5) |
| **5** | **L8** pre-launch verification | Everything above |
| **After launch** | **A14** · **D49** · **D48** · **D38** · **D39** · **D40** · **L9** · **A13** · **D1** · **D3** · **D4** · **D5** | A14: Aura's answers |

---

## 1 · Launch

### L4 · E2E smoke test with Aura — `S`
Onboarding → test checkout (`4242 4242 4242 4242`) → portal → booking a call, plus an admin login, all with a new account. Registering and confirming from another device already works on the live site (2026-12-24); the rest has not been tested there.
- Pay on the live site, never on `localhost` (see L8 §7).
- The live site has no bookings yet. Only CuarentaMás has the booking block, on Monday to Wednesday of weeks 1 and 3, so use that program.

### L6 · Demo data cleanup — `S` · gates L11
Delete only client data (auth users, profiles, subscriptions, invoices, progress, messages, photos), keeping the admin and the catalog.
- 32 accounts are demo ones (`@test.aura.mx`). One other client account isn't: decide whether it goes too before running anything.
- ⚠ **Don't run `scripts/seed-demo.ts` for this.** It deletes every user, the admin included, and then creates the demo clients again. Its table order is a useful reference; the cleanup needs its own script.

### L11 · Turn the automated rules on — `S` · blocked by L6
Both rules ship with `is_active = false`. Turning one on mails every matching client the next morning, so do it one at a time.
- **`inactivity_nudge`:** it matches most demo clients, and their `@test.aura.mx` addresses don't exist. Turned on before L6, it would send a batch of hard bounces from a new sender.
- **`booking_reminder`:** only reaches CuarentaMás clients. Extra and Strong & Fit have no booking block.
- **First, confirm the cron runs.** A successful run logs nothing: look for `/api/cron/…` with status 200 and user agent `vercel-cron` in Vercel's request logs, which last about an hour on Hobby. `automated-messages` runs between 9:00 and 10:00 Mexico time, `purge-messages` between 21:00 and 22:00.
- **Then:** call `GET /api/cron/automated-messages?dryRun=1` with the `CRON_SECRET` bearer token, read the counts, and use the Activar button in `/admin/automated-messages`.
- **After the first one:** this path has never delivered a real message. Confirm a client gets the in-app message **and** the email, and that the next day's run re-sends **nothing**.

### L1 · Stripe LIVE + real prices — `M` · blocked (Aura's prices)
1. Give `scripts/seed-stripe.ts` a price per variant. Today it charges $999 for all 11 and its SQL updates only `stripe_price_id`, not `price_mxn`.
2. Create the 11 Products/Prices in live mode and update `program_variants`.
3. Switch the keys to `sk_live`/`pk_live` in Vercel.
4. Register the live webhook and its new `STRIPE_WEBHOOK_SECRET`. It needs **all five events:** `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated`, `customer.subscription.deleted`.

**Decision:** when to open CuarentaMás Esencial Avanzado for sale. It was created closed (migration 028). Opening it means setting `is_active`, checking the name and price at checkout, and adding the WordPress button.

### L3 · Onboarding question set — `S` · blocked (Aura defines them)
Aura loads her real questions from `/admin/onboarding-settings`, replacing the 2 test ones.

### L5 · Real WhatsApp — `S` · blocked (Aura's number)
Replace the test number in `NEXT_PUBLIC_AURA_WHATSAPP`, then redeploy.

### L8 · Pre-launch verification — `M` · at the end
The full pass before opening to real clients. Runs **once**, not per PR. Classify every finding: **BLOCKER** (must not launch) · **WARNING** (fix before or shortly after) · **NOTE** (post-launch). Finish with an explicit `READY TO LAUNCH: YES/NO`.

**1 · Environment, config, dependencies**
- Every variable in `CLAUDE.md` → "Environment variables" is set in Vercel Production with its **live** value, and `DEV_DATE` is absent. A changed variable only applies after a redeploy.
- **Aura's website address** is `https://auramaristany.com`. Today `AURA_SITE_URL` (`lib/site.ts`) is the demo site; clients reach it from "Sin suscripción activa" and from a checkout that isn't available.
- `npm audit` has no high or critical findings. Document the ones with no fix as NOTES.
- CI was green on the last PR (it doesn't run on `main`), and gitleaks has scanned the **full history** at least once (the per-PR scan only sees new commits).
- **Supabase email templates:** two links in Authentication → Email Templates live outside the repo:
  - "Reset password": `{{ .SiteURL }}/auth/reset-password/update?token_hash={{ .TokenHash }}`. With the default link, nobody can reset a password.
  - "Confirm signup": `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&redirect_to={{ .RedirectTo }}`. With the default link, an account can only be confirmed smoothly in the browser that registered.
- **Admin password:** a new, strong one that isn't written in any file.

**2 · Performance + accessibility**
- Lighthouse on the critical flow: Performance ≥75 · Accessibility ≥90 · Best Practices ≥90 · SEO ≥80. Below threshold = WARNING; Performance <50 = BLOCKER. Record the numbers as the baseline.
- On the real UI: keyboard reachable, visible focus, logical order, no traps · labels on icon-only controls · contrast measured against the actual track (ADR 0005) · form errors announced, not color-only · tap targets ≥44px (except the documented 32px `kg | lb`).

**3 · Error tracking** — there is **none**. Wire something up (trigger a test error, confirm it lands, set a spike alert), or accept as a WARNING that production failures stay invisible until Aura reports them.

**4 · Database** — every migration applied to Production, and a Supabase backup taken **before** launch.

**5 · Security** — HTTPS enforced · auth on every route holding client data · no public admin/debug route · no verbose errors to the client (rule 6) · rate limiting on the auth endpoints · CORS not `*` · CSP moved to a **nonce-based** `script-src`/`style-src` (today both keep `'unsafe-inline'`).

**6 · Domain and routing** — `app.auramaristany.com` resolves · SSL valid for more than 30 days · 404 and error pages still appear.

**7 · Smoke test in Production** (human step) — the full client flow on the live config, **with a real account, not a seed one**.
- **Pay on the live site, not on `localhost`.** In test mode, Stripe sends each event to both, and they share a database. Only the first to save the subscription sends the welcome email, so a local server, where email is off, can silently cancel it.
- **Check that emails reach the inbox, not spam,** in Gmail and Hotmail: account confirmation, welcome and password reset. The welcome email has landed in Hotmail's spam; SPF, DKIM and DMARC exist, so the likely cause is a new sender. If it still happens, read `Authentication-Results` in the message source.
- **Trigger a failed payment, then let the subscription end,** and confirm that the "payment failed" and "subscription ended" emails arrive. Both were tested locally, never through real delivery.

**8 · Operational readiness** — the rollback path is understood, uptime alerting exists, and the deploy process is written in `CLAUDE.md`.

---

## 2 · After Launch

### A14 · Add and remove clients, and offline payments — `L` · blocked (Aura's answers)
Let Aura add and remove clients from the admin, and record payments made outside the app. Move it before launch if she needs it from day one.
- **Decided:** an offline client is a Stripe subscription that sends an invoice instead of charging a card. "Registrar pago" marks the invoice as paid in Stripe, so the existing webhook records it and advances the month. Removing a client who never paid deletes them; one who paid is cancelled and keeps their history.
- **Aura decides:** monthly or occasional, days to pay, how long an unpaid client keeps access, whether a cancellation is immediate, and whether clients get Stripe's monthly invoice email.

### L9 · Admin UI for plans/prices? — `L` · decision pending
Build a UI to manage variants and prices, or keep the script + SQL. Script + SQL stays until decided.

### A13 · Automated-message builder (own triggers) — `L` · Aura's request
Let Aura **create** automated messages, not just edit the two existing ones.
- **Why it's big:** the database row is only the *copy*; the **trigger is code** (`lib/cron/notice-rules.ts`). A new row would never send. Aura would have to author the trigger (window opens / N days inactive / N days before renewal / day N of the period), with a dedupe strategy per trigger, a preview and a test send.
- **Risk:** it lets Aura schedule mail to every client with no code review, so it needs its own guardrails.
- **When:** after the two existing rules have run in production and Aura asks for a third.

### Technical debt

| ID | Item | Size | Note |
|----|------|:----:|------|
| **D38** | Text contrast outside the status badges | S | **Chips**, which need only `...BADGE_TONE.lavender`: `--lavanda-dark` on `--lavanda-tint` is 4.19:1 (`SubscriptionCard`, `WorkoutView`, `HistoryDayView`, and the published and "Compartida en N" chips in `SeriesAccordion`); "Pilares del mes" in `SeriesAccordion` is 3.92:1. **Raw hex:** `#3a8c60` in `PerformanceTab` (3.63:1 on its tint), `WorkoutView`, `ExerciseListBlock` and `ExerciseListLogged` becomes `--exito-text`. **Needs a decision on `--lavanda` itself:** white on it is 3.06:1 (every main button, `.pill.active`, the portal nav and message counters). |
| **D39** | Two `react-hooks/set-state-in-effect` exceptions | S | `AutomatedMessagesEditor.tsx` and `OnboardingBuilder.tsx` copy saved server data into local state inside an effect. Rewriting them changes how both editors behave after a save. Rewrite without the effect and delete the exceptions. |
| **D40** | React logs a CSP error in `next dev` | XS | React's development build uses `eval()`, which the CSP in `next.config.mjs` blocks. Production is not affected. Add `'unsafe-eval'` to `script-src` only in development, or settle it with the nonce-based CSP (L8 §5). |
| **D48** | Operations that ignore a failed call | S | Deleting one photo (`app/api/portal/photos/[id]`, `app/api/admin/clients/[clientId]/photos/[photoId]`) answers "ok" even if the file or its record was not deleted. `create-checkout` creates a second Stripe customer if reading the profile fails. Four pages answer "not found" when the read fails: a message, a day in the history, and a client or program in the admin. |
| **D49** | Unclear answers before confirming the account | S | Signing in with the right password before confirming says "Correo o contraseña incorrectos"; Supabase returns `email_not_confirmed`, so it can say so and offer another link. Registering again before confirming sends a new link but silently keeps the first password. |
| **D4** | 250-photo cap not race-safe | S | Acceptable for a single user. |
| **D5** | `getSentMessages` loads all `message_recipients` | S | Scaling concern; fine for now. |
| **D1** | Admin notes on the day's log | M | Let Aura write a note on a day a client logged. |
| **D3** | Newsletter sign-up on subscribing | M | Send each new subscriber to Aura's newsletter through Zapier. |
