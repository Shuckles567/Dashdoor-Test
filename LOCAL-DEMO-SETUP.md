# DashDoor local demo

This is the fastest way to run the storefront from VS Code. It uses the built-in demo data, so MongoDB, Redis, Cloudinary, Stripe, and a backend server are not required.

## 1. Open the project

Extract the ZIP, open the `redesigned-ecommerce` folder in VS Code, and open a terminal in that folder.

## 2. Install the frontend dependencies

```bash
cd frontend
npm install
```

## 3. Enable demo mode

Create `frontend/.env.local` with:

```env
VITE_DEMO_MODE=true
VITE_API_URL=/api
```

The frontend already defaults to demo mode, but this file makes the setting explicit.

## 4. Start the storefront

From the `frontend` folder:

```bash
npm run dev
```

Open the URL printed by Vite, usually `http://localhost:5173`.

## Demo values

- Coupon codes: `DASH10` and `TRADE15`
- Gift card: `DOOR50`
- Any email and password can sign in locally.
- An email beginning with `admin@` opens the demo Studio dashboard.
- Add more than $200 to the cart to see the simulated paid checkout and next-purchase reward coupon.

## What works without services

The demo includes categories, product browsing, search, cart updates, recommendations, coupons, gift cards, simulated checkout, success/cancel pages, admin product tools, analytics, and the Ask DashDoor navigator. Demo state is saved in your browser's local storage.

## Optional full local API demo

Use this only when MongoDB and Redis are available.

1. From the project root, install server dependencies:

   ```bash
   npm install
   npm install --prefix frontend
   ```

2. Copy `.env.example` to `.env` and provide `MONGO_URI`, `UPSTASH_REDIS_URL`, JWT secrets, Cloudinary credentials, and Stripe **test-mode** keys.

3. Set `frontend/.env.local` to:

   ```env
   VITE_DEMO_MODE=false
   VITE_API_URL=/api
   ```

4. Seed the catalog and admin account:

   ```bash
   npm run seed
   ```

5. Run two VS Code terminals:

   Terminal 1:

   ```bash
   npm run dev:server
   ```

   Terminal 2:

   ```bash
   npm run dev:client
   ```

Keep Stripe in test mode for this product demonstration. No physical products are shipped.
