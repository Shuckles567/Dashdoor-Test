# DashDoor complete live-demo deployment

This guide publishes the complete DashDoor application on the internet while keeping it a product demonstration:

- the React storefront and Express API are public;
- users, carts, products, orders, coupons, and gift cards use MongoDB;
- refresh-token rotation, rate limits, and featured-product caching use Redis;
- admin image uploads use Cloudinary;
- checkout uses a Stripe sandbox/test key;
- no real money moves and no physical products are shipped.

The recommended layout is one same-origin Render Web Service. Express serves both `/api/*` and the compiled React application. This keeps secure cookie authentication simpler than a split frontend/API deployment.

```mermaid
flowchart TD
    A[Browser] --> B[Render: React + Express]
    B --> C[MongoDB Atlas]
    B --> D[Upstash Redis]
    B --> E[Cloudinary]
    B --> F[Stripe sandbox]
    F -->|signed webhook| B
```

## 1. Accounts and software you need

Create accounts for:

- GitHub — source repository
- Render — Node web service
- MongoDB Atlas — database
- Upstash Redis — refresh-token/cache store
- Cloudinary — uploaded product images
- Stripe — sandbox/test checkout

Install locally:

- Node.js 20 or newer
- Git, or GitHub Desktop
- VS Code

From the project root—the folder containing `package.json`, `backend`, and `frontend`—check Node:

```powershell
node --version
```

If PowerShell blocks `npm.ps1`, use `npm.cmd` in every command below:

```powershell
npm.cmd install
npm.cmd install --prefix frontend
npm.cmd run build
```

Do not use `npm ci` unless you later commit lockfiles. This project currently has no lockfile.

## 2. Verify the production build locally

From the project root:

```powershell
npm.cmd install
npm.cmd install --prefix frontend
npm.cmd run build
```

A successful build creates `frontend/dist`. The folder is intentionally ignored by Git because Render rebuilds it.

## 3. Put the project in a private GitHub repository

Create a new empty private repository on GitHub. Do not initialize it with a README or `.gitignore`, because the project already contains both.

Then run from the project root:

```powershell
git init
git add .
git commit -m "Prepare DashDoor live demo"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
git push -u origin main
```

The existing `.gitignore` excludes `.env`, `.env.*`, `node_modules`, and `frontend/dist`. Verify that no secret is visible on GitHub before continuing.

## 4. Create MongoDB Atlas

### 4.1 Create the database deployment

1. Create an Atlas project.
2. Create a shared or dedicated MongoDB deployment.
3. Choose a region close to the Render region you plan to use.

### 4.2 Create an application database user

Atlas database users are separate from your normal Atlas login.

1. Open **Security → Database Access**.
2. Add a password-authenticated database user.
3. Grant read/write access to the `dashdoor` database, or use Atlas's read/write application role for the demo.
4. Save the username and password in a password manager.

### 4.3 Copy the connection string

Choose **Connect → Drivers → Node.js** and copy the SRV string. Add the database name `dashdoor`:

```text
mongodb+srv://DB_USER:DB_PASSWORD@YOUR_CLUSTER.mongodb.net/dashdoor?retryWrites=true&w=majority
```

If the password contains reserved URL characters, URL-encode it before inserting it into the URI. A malformed or unescaped password commonly looks like a network failure.

### 4.4 Network Access sequencing

Atlas accepts connections only from its IP access list. The recommended approach is:

1. create the Render service in step 9;
2. open the Render service's **Connect → Outbound** panel;
3. copy every Render outbound CIDR range;
4. add those ranges under Atlas **Security → Network Access**;
5. redeploy the Render service.

For local seeding later, use Atlas's **Add Current IP Address** temporarily, then remove that entry after seeding. Avoid leaving `0.0.0.0/0` permanently. If you use it briefly to get the first deployment running, replace it with Render's outbound ranges immediately afterward.

## 5. Create Upstash Redis

1. Create an Upstash Redis database near the Render region.
2. Open its connection details.
3. Copy the native TLS connection URL for Redis clients/ioredis. It looks like:

   ```text
   rediss://default:PASSWORD@HOST:PORT
   ```

4. Save it as `UPSTASH_REDIS_URL` later.

This project uses `ioredis`. Do not substitute `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`; those belong to Upstash's HTTP client and are not what this code reads.

Redis is required for:

- hashed refresh-token storage and one-time token rotation;
- login/signup/refresh rate-limit counters;
- featured-product caching.

## 6. Create Cloudinary credentials

Create a Cloudinary account and copy these values from the product environment/API keys page:

```env
CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...
```

The API secret belongs only in Render's server environment. Never put it in GitHub or a `VITE_` variable. Cloudinary is required when an admin creates a product; the backend uploads the supplied HTTPS image/data URI and saves Cloudinary's secure URL.

## 7. Prepare Stripe sandbox/test mode

1. Create or open a Stripe sandbox/test environment.
2. Copy its secret key beginning with `sk_test_`.
3. Do not use `sk_live_` anywhere in this demo.
4. Do not enter a real card number into the demo.

The webhook signing secret is created after the Render URL exists, so leave `STRIPE_WEBHOOK_SECRET` unset during the first deployment.

For successful tests later, use:

```text
Card:   4242 4242 4242 4242
Expiry: any future date
CVC:    any 3 digits
ZIP:    any valid-looking value
```

## 8. Generate authentication secrets

Run this command twice and save the two different results:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Use one result for `ACCESS_TOKEN_SECRET` and the other for `REFRESH_TOKEN_SECRET`. Never reuse one value for both.

## 9. Create the Render Web Service

1. In Render, choose **New → Web Service**.
2. Connect the private GitHub repository.
3. Select branch `main`.
4. If `package.json` is at the GitHub repository root, leave **Root Directory** blank. If the uploaded repository wraps the app in a `redesigned-ecommerce` folder, set Root Directory to `redesigned-ecommerce` without a leading slash. Never set it to `frontend`.
5. Select the Node runtime.
6. Choose a region close to Atlas and Upstash.
7. Use these commands exactly:

   ```text
   Build Command: npm install && npm install --prefix frontend && npm run build
   Start Command: npm start
   Health Check Path: /api/health
   ```

Render supplies `PORT`; do not create a `PORT` environment variable. The server already reads the host-provided value.

The initial deploy might fail until Atlas allows Render's outbound addresses. That is expected: create the service, copy its outbound CIDRs into Atlas as described in step 4.4, then redeploy.

## 10. Add every Render environment variable

Add these under the service's environment settings before the successful production build:

```env
NODE_ENV=production

VITE_DEMO_MODE=false
VITE_API_URL=/api

MONGO_URI=mongodb+srv://DB_USER:DB_PASSWORD@YOUR_CLUSTER.mongodb.net/dashdoor?retryWrites=true&w=majority
UPSTASH_REDIS_URL=rediss://default:PASSWORD@HOST:PORT

ACCESS_TOKEN_SECRET=FIRST_RANDOM_SECRET
REFRESH_TOKEN_SECRET=SECOND_DIFFERENT_RANDOM_SECRET

CLOUDINARY_CLOUD_NAME=YOUR_CLOUD_NAME
CLOUDINARY_API_KEY=YOUR_API_KEY
CLOUDINARY_API_SECRET=YOUR_API_SECRET

STRIPE_SECRET_KEY=sk_test_YOUR_TEST_SECRET

CLIENT_URL=https://YOUR-SERVICE-NAME.onrender.com
ADDITIONAL_CLIENT_URL=
COOKIE_SAME_SITE=strict

ADMIN_NAME=DashDoor Demo Admin
ADMIN_EMAIL=YOUR_ADMIN_EMAIL
ADMIN_PASSWORD=YOUR_STRONG_UNIQUE_ADMIN_PASSWORD
SEED_RESET_ADMIN_PASSWORD=false
```

Critical details:

- `VITE_DEMO_MODE` must be the literal lowercase value `false`. Any other value makes the frontend use browser-only demo data.
- `VITE_` variables are compiled into the frontend at build time. Choose Render's rebuild/deploy option after changing them; a restart alone keeps the old bundle.
- `CLIENT_URL` must be the exact HTTPS origin, with no path and preferably no trailing slash.
- Do not put MongoDB, Redis, Cloudinary, JWT, Stripe, or admin secrets in `VITE_` variables. Every `VITE_` value is visible to browsers.
- Leave `ADDITIONAL_CLIENT_URL` empty for this same-origin deployment.
- Leave `STRIPE_WEBHOOK_SECRET` unset until step 13.

## 11. Complete the first successful deployment

1. Open Render **Connect → Outbound** and add every listed CIDR to Atlas Network Access.
2. Save the environment values.
3. Choose **Clear build cache & deploy** if the first build used incorrect Vite values.
4. Watch the Render logs.

Healthy startup includes messages similar to:

```text
MongoDB connected: ...
DashDoor is running on http://localhost:10000
```

Open:

```text
https://YOUR-SERVICE-NAME.onrender.com/api/health
```

Expected response:

```json
{"status":"ok","service":"dashdoor-api"}
```

If the homepage works but displays the browser-only demo catalog, recheck `VITE_DEMO_MODE=false` and perform a full rebuild.

## 12. Seed products and the admin account

Seed only after `CLIENT_URL` is the final public URL because seeded product image URLs are built from it.

### Option A: Render shell

If your Render plan provides a shell, open it and run:

```bash
npm run seed
```

### Option B: seed from your Windows computer

1. Temporarily add your current public IP in Atlas Network Access.
2. Create a root `.env` file locally with only:

   ```env
   NODE_ENV=production
   MONGO_URI=YOUR_ATLAS_CONNECTION_STRING
   CLIENT_URL=https://YOUR-SERVICE-NAME.onrender.com
   ADMIN_NAME=DashDoor Demo Admin
   ADMIN_EMAIL=YOUR_ADMIN_EMAIL
   ADMIN_PASSWORD=YOUR_STRONG_UNIQUE_ADMIN_PASSWORD
   SEED_RESET_ADMIN_PASSWORD=false
   ```

3. From the project root, run:

   ```powershell
   npm.cmd install
   npm.cmd run seed
   ```

4. Confirm the terminal reports the admin and catalog creation/update.
5. Keep `.env` private or delete it after transferring the values to Render.
6. Remove your temporary local-IP entry from Atlas.

The seed is upsert-based: rerunning it updates the known products instead of duplicating them. If you later change the password of an already-created admin through the seed, set `SEED_RESET_ADMIN_PASSWORD=true` for one seed run, then immediately restore it to `false`.

The seed creates the admin and product catalog only. It does not create the browser-demo coupon codes or gift-card code.

## 13. Create the Stripe webhook

In the same Stripe sandbox/test environment that provided `sk_test_...`:

1. Open Stripe Workbench/Developers and create a webhook endpoint.
2. Use this URL:

   ```text
   https://YOUR-SERVICE-NAME.onrender.com/api/payments/webhook
   ```

3. Subscribe to:

   ```text
   checkout.session.completed
   checkout.session.async_payment_succeeded
   checkout.session.async_payment_failed
   checkout.session.expired
   ```

4. Reveal and copy that endpoint's signing secret beginning with `whsec_`.
5. Add it to Render:

   ```env
   STRIPE_WEBHOOK_SECRET=whsec_YOUR_ENDPOINT_SECRET
   ```

6. Redeploy the service.

Verify the webhook by completing a real Stripe test checkout from DashDoor. Generic Stripe test fixtures do not contain this application's `checkoutAttemptId`, `userId`, or matching MongoDB record, so a generic `checkout.session.completed` fixture can correctly fail even though the integration is configured. A DashDoor-created test Checkout Session is the meaningful end-to-end test.

The raw webhook route is already mounted before `express.json()`, which preserves Stripe's signed request bytes.

## 14. Authentication and refresh-token flow

Authentication is already implemented; deployment only supplies MongoDB, Redis, HTTPS, and the secrets.

```text
POST /api/auth/signup
POST /api/auth/login
POST /api/auth/logout
POST /api/auth/refresh-token
GET  /api/auth/profile
```

Flow:

1. Signup/login validates the credentials against MongoDB.
2. The server sets an HTTP-only access cookie valid for 15 minutes.
3. It sets an HTTP-only refresh cookie valid for 7 days.
4. A SHA-256 hash of the refresh token is stored in Redis with the token ID and TTL.
5. Protected routes verify the access cookie and load the user.
6. On `401`, `frontend/src/api.js` shares one refresh request across simultaneous failures.
7. The refresh endpoint consumes the old Redis record, rotates both tokens, and sets new cookies.
8. The frontend retries the original request once.
9. Logout removes the refresh record and clears both cookies.

The frontend uses native `fetch`, not Axios. Its `apiRequest` wrapper is the equivalent of an Axios request/response-interceptor setup: it includes cookies, catches `401`, deduplicates refresh calls, and retries once. Axios is not installed and is not required for deployment. JavaScript cannot read the HTTP-only cookies, which is intentional.

With this same-origin HTTPS layout, keep:

```env
COOKIE_SAME_SITE=strict
VITE_API_URL=/api
```

## 15. Authorization and application routes

Public routes include product listing, categories, featured products, recommendations, and `/api/health`.

Customer-authenticated routes include the cart, coupon validation, gift-card balance, checkout creation, success verification, and cancellation.

Admin-only routes include product creation/feature/delete, analytics, gift-card issuing/listing/disable, and the Studio dashboard. A normal customer should receive `403` for admin APIs.

## 16. Payment flow and payment routes

```text
POST /api/payments/create-checkout-session  authenticated
POST /api/payments/checkout-success         authenticated
POST /api/payments/cancel                   authenticated
POST /api/payments/webhook                  Stripe signature required
```

Payment behavior:

1. The browser sends product IDs, quantities, and optional coupon/gift-card codes.
2. The backend reloads every product and price from MongoDB; browser-supplied prices are not trusted.
3. Coupon and gift-card value is reserved for the checkout attempt.
4. The browser supplies an idempotency key so duplicate clicks reuse the attempt.
5. Stripe Checkout handles the remaining test card amount.
6. The webhook or owner-verified success endpoint confirms the Stripe Session and amount.
7. Fulfillment is idempotent: the server writes one order, commits promotion reservations, clears purchased cart items, and updates analytics.
8. Canceled/expired sessions release reservations.

The refreshed project uses a one-hour Checkout Session window. This avoids Stripe's minimum-expiration timing edge case while keeping the database, promotion reservations, and Stripe expiration aligned.

## 17. Coupons and gift cards in live API mode

The local browser demo's `DASH10`, `TRADE15`, and `DOOR50` values are not seeded into MongoDB.

Use the real demo workflow instead:

1. Sign in with the seeded admin account.
2. Open **Studio → Gift cards**.
3. Issue a gift card and copy its full code immediately. The complete code is returned only once.
4. Sign out and use a separate customer account to validate/redeem it.
5. Complete a Stripe test-mode order whose authoritative pre-discount subtotal is strictly greater than `$200`.
6. After verified payment, that customer receives a one-time 10% `NEXT10-...` coupon for the next order.

No real value is created: gift-card balances, revenue, and orders are demonstration records in MongoDB/Stripe sandbox.

## 18. Complete end-to-end test

Run these checks in order:

- [ ] `/api/health` returns `200` JSON.
- [ ] The storefront catalog comes from MongoDB.
- [ ] A customer can sign up, refresh the page, and remain signed in.
- [ ] The customer's cart survives page refreshes.
- [ ] The seeded admin can sign in and open `/admin`.
- [ ] A normal customer cannot access admin functions.
- [ ] Admin product creation uploads an image to Cloudinary.
- [ ] Feature/unfeature and delete update the catalog/cache.
- [ ] The admin can issue a gift card and copy its one-time full code.
- [ ] A customer can apply the gift card.
- [ ] A cart strictly over `$200` opens Stripe sandbox Checkout.
- [ ] `4242 4242 4242 4242` completes the test payment.
- [ ] The success page states that no physical item ships.
- [ ] Stripe webhook delivery returns `2xx` for the DashDoor checkout.
- [ ] One Order and CheckoutAttempt appear in Atlas.
- [ ] Purchased cart items are cleared.
- [ ] The customer receives a `NEXT10-...` reward coupon.
- [ ] The next checkout can redeem that coupon once.
- [ ] Admin analytics show the test order and revenue.
- [ ] Canceling a separate checkout preserves the cart and releases reservations.

To observe refresh-token behavior, remain signed in until the 15-minute access cookie expires. The next protected request should show `/api/auth/refresh-token` followed by one successful retry in the browser Network panel.

## 19. Optional custom domain

After the `onrender.com` deployment works:

1. Add the custom domain in Render.
2. Add Render's required DNS records at the registrar.
3. Wait for Render to verify the domain and issue HTTPS.
4. Change `CLIENT_URL` to the exact custom HTTPS origin.
5. Rebuild/redeploy.
6. Create/update the Stripe webhook to use the custom-domain URL and install its new `whsec_` value.
7. Rerun the seed so product asset URLs use the final domain.

Keep frontend and API on the same custom origin so `COOKIE_SAME_SITE=strict` remains appropriate.

## 20. Troubleshooting

| Symptom | Most likely cause | Fix |
|---|---|---|
| Site shows fake browser demo data | `VITE_DEMO_MODE` missing/not exactly `false`, or changed without rebuild | Set it to lowercase `false`, then clear build cache and deploy |
| Build cannot find Vite | Frontend dependencies were not installed | Use the exact build command containing `npm install --prefix frontend` |
| Build runs from the wrong package | Render Root Directory points at `frontend` or the wrong folder | Use blank for repo root, or `redesigned-ecommerce` if nested |
| Server exits with Mongo timeout | Atlas IP access list or URI is wrong | Add every Render outbound CIDR; verify URI and URL-encoded password |
| Seed cannot connect | Your computer is not allowlisted | Temporarily add the current IP in Atlas |
| Catalog is empty | Seed has not run | Run `npm run seed` after setting final `CLIENT_URL` |
| Redis logs connection errors | REST URL/token was used instead of native Redis TLS URL | Use the full `rediss://...` ioredis URL |
| Login returns `500` | Redis/JWT/Mongo configuration failure | Check Render logs and all three dependencies/secrets |
| Login works but cookies are absent | Wrong origin, HTTP, or split-host cookie settings | Use the same HTTPS origin and `COOKIE_SAME_SITE=strict` |
| `403 Request origin is not allowed` | `CLIENT_URL` does not exactly match the browser origin | Correct protocol/domain and remove paths |
| Checkout redirects to the wrong site | `CLIENT_URL` is stale | Update it, redeploy, and retest |
| Stripe checkout complains about expiration | An older project copy still uses a 30-minute precomputed TTL | Use the refreshed project or set `CHECKOUT_TTL_SECONDS` to `60 * 60` |
| Stripe webhook returns `400` | Wrong endpoint `whsec_`, wrong sandbox, or altered raw body | Copy the secret from this exact endpoint/environment; keep raw route before JSON |
| Generic Stripe fixture returns `500` | Fixture has no matching DashDoor attempt metadata | Test with a checkout created inside DashDoor |
| Product creation fails | Cloudinary credentials or image URL is invalid | Verify all three Cloudinary values and use HTTPS image input |
| Admin password does not change after reseeding | Existing admin password is preserved | Set reset flag true for one seed, run it, then restore false |
| Lost gift-card code | Full code is intentionally returned once | Issue a new demo gift card and save the code immediately |
| PowerShell says scripts are disabled | `npm.ps1` is blocked | Use `npm.cmd`, or process-scope execution-policy bypass |

## 21. Important project files

- `backend/server.js` — middleware order, routes, webhook raw body, production static hosting
- `backend/controllers/auth.controller.js` — login/signup/logout and rotating cookie tokens
- `backend/middleware/auth.middleware.js` — protected/admin route authorization
- `backend/services/checkout.service.js` — canonical pricing, reservations, Stripe, fulfillment, rewards
- `backend/controllers/payment.controller.js` — success/cancel handlers and webhook
- `backend/scripts/seed.js` — initial products and admin account
- `frontend/src/api.js` — fetch-based refresh/retry interceptor equivalent
- `frontend/src/App.jsx` — live/demo orchestration and login state
- `.env.example` and `frontend/.env.example` — configuration references

## Official references

- Render Node deployment: https://render.com/docs/deploy-node-express-app
- Render environment variables: https://render.com/docs/configure-environment-variables
- Render outbound IPs: https://render.com/docs/outbound-ip-addresses
- MongoDB Atlas connection: https://www.mongodb.com/docs/atlas/driver-connection/
- MongoDB Atlas IP access lists: https://www.mongodb.com/docs/atlas/security/ip-access-list/
- Upstash native Redis clients/ioredis: https://upstash.com/docs/redis/howto/connect-client
- Cloudinary credentials: https://cloudinary.com/documentation/developer_onboarding_faq_find_credentials
- Stripe sandbox testing: https://docs.stripe.com/testing/overview
- Stripe webhooks: https://docs.stripe.com/webhooks
- Stripe Checkout Session creation: https://docs.stripe.com/api/checkout/sessions/create
