# Aura Maristany — Web Platform

Holistic health coaching for women 40+, sold as monthly subscriptions. Clients follow their training, nutrition and wellness program in a portal; Aura manages content, clients and payments in an admin panel.

Next.js (App Router) · TypeScript · Supabase · Stripe · Tailwind + shadcn/ui · deployed on Vercel.

## Run it locally

Requires Node 22.12+ and npm.

```bash
npm ci
cp .env.example .env.local   # then fill in the values
npm run dev                  # http://localhost:3000
```

To test checkout, forward Stripe webhooks in a second terminal and put the signing secret it prints in `STRIPE_WEBHOOK_SECRET`:

```bash
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

Never commit `.env.local` or real keys: this repository is public.

## Checks

CI runs these on every pull request:

```bash
npx tsc --noEmit
npm run lint
npm run test:run
npm run build
```

`main` deploys to the live demo. Every change goes through a branch and a pull request.

## Documentation

| Where | What |
|---|---|
| [`CLAUDE.md`](CLAUDE.md) | How we work: conventions, review rules, workflow |
| [`openspec/specs/`](openspec/specs) | What the system does today |
| [`docs/adr/`](docs/adr) | Why the main decisions were made |
| [`BACKLOG.md`](BACKLOG.md) | Pending work |
