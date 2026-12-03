https://dashdoor-test.onrender.com/shop
# DashDoor Commerce

## Included

- Responsive storefront with categories, search, cart, coupons, gift cards, recommendations, success/cancel states, and persisted demo data.
- Hosted Stripe Checkout using prices loaded from MongoDB rather than prices supplied by the browser. The public demo should use Stripe test keys: orders are database records only and no physical products are shipped.
- A paid-order workflow with idempotent Stripe webhooks, order snapshots, coupon and gift-card reservations, and cart cleanup.
- A one-time 10% next-purchase coupon issued only after a cart subtotal strictly greater than $200 is paid.
- Access/refresh-token authentication in HTTP-only cookies, Redis-backed refresh rotation, role-protected admin APIs, origin checks, and rate limiting.
- Admin product creation, feature/unfeature, delete, gift-card issuing, live metrics, and an accessible SVG revenue line chart.
- Random product recommendations from MongoDB.
- A bottom-right “Ask DashDoor” store navigator that routes plain-language questions without an AI key or external service.
- Optimized WebP lifestyle imagery for the hero, interior category, and patio/editorial views in `frontend/public`.

## Fastest preview (no services or keys)

For the complete hosted product-demo deployment, follow [LIVE-DEMO-DEPLOYMENT.md](./LIVE-DEMO-DEPLOYMENT.md). For a browser-only local preview, follow [LOCAL-DEMO-SETUP.md](./LOCAL-DEMO-SETUP.md).

The frontend defaults to demo mode when `VITE_DEMO_MODE` is omitted or set to `true`.

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

Open the URL Vite prints, usually `http://localhost:5173`.

Useful preview values:

- Coupon: `DASH10` or `TRADE15`
- Gift card: `DOOR50`
- Any email/password signs in locally; an address beginning with `admin@` gets the demo admin role.
- `/admin` is directly available in demo mode.

Demo checkout simulates a confirmed payment so the UI can be reviewed. For a public product demo with the full backend enabled, use the live API setup below but keep Stripe in test mode and do not connect any shipping or fulfillment provider.

## Live local setup

### 1. Prerequisites

- Node.js 20 or newer
- MongoDB (local or Atlas)
- Redis (local or Upstash)
- A Cloudinary account
- A Stripe account and the Stripe CLI for webhook testing

### 2. Configure the server

From the project root:

```bash
cp .env.example .env
```

Fill in every secret in `.env`. Generate independent JWT secrets, for example:

```bash
openssl rand -hex 32
openssl rand -hex 32
```

Keep `CLIENT_URL=http://localhost:5173` during local development.

### 3. Switch the frontend to live mode

Create `frontend/.env.local`:

```dotenv
VITE_DEMO_MODE=false
VITE_API_URL=/api
```

The Vite dev server proxies `/api` to `http://localhost:5000`.

### 4. Install dependencies and seed the catalog

```bash
npm install
npm install --prefix frontend
npm run seed
```

`npm run seed` upserts the door catalog and the admin defined by `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ADMIN_NAME`. It does not print the password. To intentionally replace an existing seeded admin password, temporarily set `SEED_RESET_ADMIN_PASSWORD=true` and run the seed again.

### 5. Start both development servers

Terminal 1:

```bash
npm run dev:server
```

Terminal 2:

```bash
npm run dev:client
```

Sign in with the seeded admin account to open the Studio dashboard.

### 6. Forward Stripe webhooks

In a third terminal:

```bash
stripe login
stripe listen --forward-to localhost:5000/api/payments/webhook
```

Copy the `whsec_...` secret printed by Stripe into `STRIPE_WEBHOOK_SECRET`, then restart the server. In Stripe test mode, use card `4242 4242 4242 4242`, any future expiry, any CVC, and any postal code.

## How payment and promotions work

1. The browser sends only product IDs, quantities, and optional promotion codes.
2. The API reloads products and prices from MongoDB.
3. A user-owned coupon and gift-card balance are reserved for that checkout attempt.
4. Stripe Checkout collects the remaining card amount. A gift card that covers the full amount completes through the same server fulfillment path without creating a Stripe charge.
5. A verified webhook creates the order idempotently, redeems the reserved promotion value, removes purchased products from the cart, and records analytics.
6. If the authoritative pre-discount subtotal is greater than $200 and paid tender was used, the server issues a one-time 10% coupon for the next purchase.
7. Canceled or expired sessions release reserved coupons and gift-card funds.

The success page also verifies the Stripe session for the signed-in owner, so refreshing it is safe.

## Admin workflows

- `Overview`: live revenue, orders, customers, product count, and a seven-day trend.
- `Products`: add a door, feature/unfeature it, or delete it.
- `Analytics`: daily paid revenue and order counts in a responsive line chart.
- `Gift cards`: issue cards and review remaining balances. The full gift-card code is returned only once when issued; store or deliver it securely.

## Production deployment

The simplest and most reliable deployment is one Node service that serves both the API and the compiled frontend.

1. Set the server environment variables from `.env.example` on the host.
2. Set `NODE_ENV=production`, `CLIENT_URL=https://your-domain.example`, and `VITE_DEMO_MODE=false` in the build environment.
3. Install both dependency sets:

   ```bash
   npm install
   npm install --prefix frontend
   ```

4. Build and start:

   ```bash
   npm run build
   npm start
   ```

5. Add `https://your-domain.example/api/payments/webhook` as a Stripe webhook endpoint for at least:
   - `checkout.session.completed`
   - `checkout.session.async_payment_succeeded`
   - `checkout.session.async_payment_failed`
   - `checkout.session.expired`
6. Run `npm run seed` once with a strong production `ADMIN_PASSWORD`.

For split frontend/API hosting, set `VITE_API_URL` to the API origin, add the frontend origin to `CLIENT_URL` or `ADDITIONAL_CLIENT_URL`, use HTTPS, and choose an appropriate `COOKIE_SAME_SITE` value. Same-origin hosting is preferred because browser third-party-cookie policies can still block cross-site sessions.

## Important files

- `frontend/src/App.jsx`: demo/live orchestration and commerce state
- `frontend/src/components/QuestionAssistant.jsx`: question-to-route navigator
- `frontend/src/pages/AdminPage.jsx`: admin workflows
- `backend/services/checkout.service.js`: pricing, promotion reservations, fulfillment, and reward rules
- `backend/controllers/payment.controller.js`: checkout/status endpoints and Stripe webhook
- `backend/scripts/seed.js`: catalog and first-admin bootstrap
