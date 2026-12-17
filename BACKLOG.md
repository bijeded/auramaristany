# Backlog — Aura Maristany

Living list of **pending** work. **Each item has a stable ID** to launch it directly into the OpenSpec loop.

```
/openspec-propose "D44 — retry the two Stripe events that ignore DB failures"   # scope already clear
/openspec-explore "L9 — admin UI for prices"                                    # still needs defining
```

**When closing an item:** delete its row and section here. Closed work is not summarized here: the record is `openspec/changes/archive/`, `docs/adr/*.md`, git history, and the review rules in `CLAUDE.md`.

**Size:** `XS` ≈ under an hour · `S` ≈ hours · `M` ≈ a day · `L` ≈ several days.

---

## Order of work

| Step | Items | Waiting on |
|:--:|---|---|
| **1** | Fixes before launch, in this order: **D45** → **D44** → **D43 + D42** → **D46** → **D47** → **D36** | — |
| **2** | **L4** smoke test with Aura | Step 1 |
| **3** | **L6** demo data cleanup | L4 |
| **4** | **L11** turn the automated rules on, one at a time | L6 |
| **5** | **L1** Stripe live · **L3** onboarding questions · **L5** WhatsApp | Aura's answers (can land any time before step 6) |
| **6** | **L8** pre-launch verification | Everything above |
| **After launch** | **D38** · **D39** · **D40** · **L9** · **A13** · **D1** · **D3** · **D4** · **D5** | — |

---

## 1 · Fixes Before Launch

### D45 · Failed emails leave no trace — `XS`
Resend reports a rejected email by returning an error, not by throwing. `safeSend` (`lib/email/send.ts`) passes that error back, but the Stripe webhook ignores it, and `sendNewMessageEmailBatch` doesn't look at it at all. A wrong key or sender therefore fails silently. Log the error's name and message, never the recipient's address. (`String(error)` gives `[object Object]`.)

### D44 · Two Stripe events still ignore database failures — `S` · sensitive surface
`handleSubscriptionUpdated` and `handlePaymentFailed` (`lib/webhooks/stripe-handlers.ts`) log a failed read or write and answer 200, so the period, the status or `cancel_at_period_end` can stay out of date until the next event.
- **The case with no next event:** `updated` arrives with status `canceled` after a finished plan was stored as `completed`, and its read fails. It overwrites `completed` with `canceled`, and she loses the graduate access for good. `canceled` is final in Stripe, so this case can safely throw.
- **Why they can't all just throw:** each event carries a snapshot, and retrying an old one could undo a newer one (a client who already paid going back to `past_due`). Probable fix: fetch the current subscription from Stripe instead of trusting the event, then throw on failure.
- **Same file, also ignoring failures:** the automatic `pago_fallido` record when a subscription ends (can be lost or duplicated), and `getContactBySubscription` (the "subscription ended" and "payment failed" emails can be skipped).

### D43 + D42 · Invoice dates and revenue months in Mexico time — `S` + `S`
Both are the remainder of ADR 0007. Do them together and **before L6**: the demo invoices get deleted there, so little or nothing needs correcting.
- **D43:** `invoiceRecord` (`lib/webhooks/stripe-handlers.ts`) and `scripts/backfill-first-invoices.ts` store the UTC date of `invoice.created`, so a payment after 18:00 Mexico time is dated the next day in Ajustes and in admin.
- **D42:** "Ingresos por mes" (`lib/admin/finance-helpers.ts`) groups invoices and builds its list of months in UTC, so from 18:00 on the last day of a month the chart already shows the new one.

### D46 · Confirming the account in another browser gives no explanation — `S`
The confirmation link only signs her in on the browser where she registered. Opened elsewhere (registers on the computer, opens the email on the phone), the account is confirmed, but she lands on `/auth/login?error=callback_failed` and the page shows nothing about it. Show a message saying the account is confirmed and she can sign in, or use a `token_hash` link as the password reset does.

### D47 · 404 and error pages — `S`
`app/` has no `not-found.tsx`, `error.tsx` or `global-error.tsx`, so clients see Next's default pages. A closed or misspelled checkout address already leads to the default 404. Add pages with Aura's design, copy in Spanish, and a way back.

### D36 · `for all using (is_admin())` without `with check` on four tables — `XS` · sensitive surface
`profiles_admin_insert_update_delete`, `invoices_admin_write`, `subscription_events_admin_only`, `message_recipients_admin_write` (migration 001). Equivalent in practice (Postgres falls back to `using`), but against rule 3 / D20. Ships on its own. Same fix as migration 022: `alter policy … with check (is_admin())`.

---

## 2 · Launch

### L4 · E2E smoke test with Aura — `S`
Real registration → email confirmation → onboarding → test checkout (`4242 4242 4242 4242`) → portal, plus an admin login. Onboarding through to the portal has not been tested on the live site yet.
- Pay on the live site, never on `localhost` (see L8 §7).
- Until D46 ships, open the confirmation email in the browser used to register.

### L6 · Demo data cleanup — `S` · gates L11
Delete only client data (auth users, profiles, subscriptions, invoices, progress, messages, photos), keeping the admin and the catalog.
- ⚠ **Don't run `scripts/seed-demo.ts` for this.** It deletes every user, the admin included, and then creates the demo clients again. Its table order is a useful reference; the cleanup needs its own script.

### L11 · Turn the automated rules on — `S` · blocked by L6
Both rules ship with `is_active = false`. Turning one on mails every matching client the next morning, so do it one at a time.
- **`inactivity_nudge`:** it matches most demo clients, and their `@test.aura.mx` addresses don't exist. Turned on before L6, it would send a batch of hard bounces from a new sender.
- **`booking_reminder`:** needs `agendar` blocks in weeks 1 and 3. CuarentaMás has them; Extra and Strong & Fit don't, so their clients get no reminder.
- **First, confirm the cron runs.** No scheduled run has been confirmed on Next 16. A successful run logs nothing: look for `/api/cron/…` with status 200 and user agent `vercel-cron` in Vercel's request logs, which last about an hour on Hobby. `automated-messages` runs between 9:00 and 10:00 Mexico time, `purge-messages` between 21:00 and 22:00.
- **Then:** call `GET /api/cron/automated-messages?dryRun=1` with the `CRON_SECRET` bearer token, read the counts, and use the Activar button in `/admin/automated-messages`.
- **After the first one:** this path has never delivered a real message. Confirm a client gets the in-app message **and** the email, and that the next day's run re-sends **nothing**.

### L1 · Stripe LIVE + real prices — `M` · blocked (Aura's prices)
1. Give `scripts/seed-stripe.ts` a price per variant. Today it charges $999 for all 11 and its SQL updates only `stripe_price_id`, not `price_mxn`.
2. Create the 11 Products/Prices in live mode and update `program_variants`.
3. Switch the keys to `sk_live`/`pk_live` in Vercel.
4. Register the live webhook and its new `STRIPE_WEBHOOK_SECRET`. It needs **all five events:** `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated`, `customer.subscription.deleted`.

**Decision:** when to open CuarentaMás Esencial Avanzado for sale. It was created closed (migration 028). Opening it means setting `is_active`, checking the name and price at checkout, and adding the WordPress button.

### L3 · Onboarding question set — `S` · blocked (Aura defines them)
Aura loads her real questions from `/admin/onboarding-settings`, replacing the 3 test ones.

### L5 · Real WhatsApp — `S` · blocked (Aura's number)
Replace the test number in `NEXT_PUBLIC_AURA_WHATSAPP`, then redeploy.

### L8 · Pre-launch verification — `M` · at the end
The full pass before opening to real clients. Runs **once**, not per PR. Classify every finding: **BLOCKER** (must not launch) · **WARNING** (fix before or shortly after) · **NOTE** (post-launch). Finish with an explicit `READY TO LAUNCH: YES/NO`.

**1 · Environment, config, dependencies**
- Every variable in `CLAUDE.md` → "Environment variables" is set in Vercel Production with its **live** value, and `DEV_DATE` is absent. A changed variable only applies after a redeploy.
- `npm audit` has no high or critical findings. Document the ones with no fix as NOTES.
- CI is green on the current `main` commit, and gitleaks has scanned the **full history** at least once (the per-PR scan only sees new commits).
- **Supabase email template:** the link in Authentication → Email Templates → "Reset password" is still `{{ .SiteURL }}/auth/reset-password/update?token_hash={{ .TokenHash }}`. It lives outside the repo; with the default link, nobody can reset a password.
- **Admin password:** a new, strong one that isn't written in any file.

**2 · Performance + accessibility**
- Lighthouse on the critical flow: Performance ≥75 · Accessibility ≥90 · Best Practices ≥90 · SEO ≥80. Below threshold = WARNING; Performance <50 = BLOCKER. Record the numbers as the baseline.
- On the real UI: keyboard reachable, visible focus, logical order, no traps · labels on icon-only controls · contrast measured against the actual track (ADR 0005) · form errors announced, not color-only · tap targets ≥44px (except the documented 32px `kg | lb`).

**3 · Error tracking** — there is **none**. Wire something up (trigger a test error, confirm it lands, set a spike alert), or accept as a WARNING that production failures stay invisible until Aura reports them.

**4 · Database** — every migration applied to Production, and a Supabase backup taken **before** launch.

**5 · Security** — HTTPS enforced · auth on every route holding client data · no public admin/debug route · no verbose errors to the client (rule 6) · rate limiting on the auth endpoints · CORS not `*` · CSP moved to a **nonce-based** `script-src`/`style-src` (today both keep `'unsafe-inline'`).

**6 · Domain and routing** — `app.auramaristany.com` resolves · SSL valid for more than 30 days · 404 and 500 render real pages (D47).

**7 · Smoke test in Production** (human step) — the full client flow on the live config, **with a real account, not a seed one**.
- **Pay on the live site, not on `localhost`.** In test mode, Stripe sends each event to both, and they share a database. Only the first to save the subscription sends the welcome email, so a local server, where email is off, can silently cancel it.
- **Check that emails reach the inbox, not spam,** in Gmail and Hotmail: account confirmation, welcome and password reset. The welcome email has landed in Hotmail's spam; SPF, DKIM and DMARC exist, so the likely cause is a new sender. If it still happens, read `Authentication-Results` in the message source.
- **Trigger a failed payment** and confirm the "payment failed" email arrives. It has never been tested on the live site.

**8 · Operational readiness** — the rollback path is understood, uptime alerting exists, and the deploy process is written in `CLAUDE.md`.

---

## 3 · After Launch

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
| **D38** | Text contrast outside the status badges | S | **Chips**, which need only `...BADGE_TONE.lavender` / `.success`: `--lavanda-dark` on `--lavanda-tint` is 4.19:1 (`SubscriptionCard`, `WorkoutView`, `HistoryDayView`, "Compartida en N" in `SeriesAccordion`); "Pilares del mes" in `SeriesAccordion` is 3.92:1; the habit counter in `PerformanceTab` is 3.63:1. **Buttons and counters**, which need a decision on `--lavanda` itself: white on it is 3.06:1 (`.pill.active`, the portal nav and message counters). **Raw hex:** `#3a8c60` in `PerformanceTab`, `WorkoutView`, `ExerciseListBlock` and `ExerciseListLogged` should be a token (D23). Also: icon tiles on tinted squares. |
| **D39** | Two `react-hooks/set-state-in-effect` exceptions | S | `AutomatedMessagesEditor.tsx` and `OnboardingBuilder.tsx` copy saved server data into local state inside an effect. Rewriting them changes how both editors behave after a save. Rewrite without the effect and delete the exceptions. |
| **D40** | React logs a CSP error in `next dev` | XS | React's development build uses `eval()`, which the CSP in `next.config.mjs` blocks. Production is not affected. Add `'unsafe-eval'` to `script-src` only in development, or settle it with the nonce-based CSP (L8 §5). |
| **D4** | 250-photo cap not race-safe | S | Acceptable for a single user. |
| **D5** | `getSentMessages` loads all `message_recipients` | S | Scaling concern; fine for now. |
| **D1** | Admin notes on the day's log | M | Deferred from Phase 3. |
| **D3** | Zapier on-subscribe | M | Deferred from Phase 4. |
