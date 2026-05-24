# Codera Module: Stripe Payments

Accept payments, manage subscriptions, and handle Stripe webhooks.

## Quick Start

1. Create a new module from this template in the Codera dashboard
2. Clone your new repository
3. Install dependencies: `npm install`
4. Build: `npm run build`
5. Push changes to trigger a build on Codera

## Project Structure

```
src/
  handlers/     — Lambda handler source files
  shared/       — shared utilities (response helpers, error handling)
codera-module.yaml  — module manifest
openapi.yaml        — OpenAPI 3.0 specification
```

## Endpoints

- `POST /payments/checkout` — Create checkout session
- `GET /payments/subscription` — Get subscription status
- `POST /payments/subscription/cancel` — Cancel subscription
- `GET /payments/history` — Payment history
- `POST /payments/webhook` — Stripe webhook receiver
- `GET /payments/config` — Public config (publishable key)

## Configuration

- `stripe_secret_key` (secret, required) — Your Stripe secret key (starts with sk_live_ or sk_test_)
- `stripe_webhook_secret` (secret, required) — Webhook endpoint signing secret (starts with whsec_)
- `stripe_publishable_key` (string, required) — Your Stripe publishable key (starts with pk_live_ or pk_test_)
