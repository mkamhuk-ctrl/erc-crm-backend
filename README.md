# ERC CRM — Shopify + Supabase Backend

Secure Next.js backend that syncs Shopify orders into Supabase for your ERC CRM.

---

## Folder Structure

```
erc-crm-backend/
├── pages/
│   └── api/
│       └── shopify/
│           ├── sync-orders.js          # POST — bulk sync Shopify → Supabase
│           ├── search-order.js         # GET  — search orders by id/mobile/email
│           └── webhook/
│               └── orders-create.js   # POST — Shopify webhook receiver
├── lib/
│   ├── logger.js                       # Winston structured logger
│   ├── shopify.js                      # Shopify Admin GraphQL client
│   ├── supabase.js                     # Supabase server-only client
│   ├── orderTransformer.js             # Maps Shopify order → Supabase row
│   └── ordersService.js                # Upsert logic (deduplication)
├── middleware/
│   └── auth.js                         # Bearer token auth for internal APIs
├── utils/
│   ├── webhookVerify.js                # HMAC signature verification
│   └── apiResponse.js                  # Standardised JSON response helpers
├── supabase-migration.sql              # Run this in Supabase SQL Editor first
├── .env.example                        # Copy to .env.local — fill in values
├── vercel.json                         # Vercel deployment config
└── next.config.js                      # Keeps secrets off the client bundle
```

---

## Step 1 — Supabase Table Setup

1. Go to your Supabase project → **SQL Editor**
2. Paste and run the full contents of `supabase-migration.sql`
3. Verify: **Table Editor** → you should see `public.orders` with all columns

---

## Step 2 — Shopify App Setup

### Create a Custom App

1. Go to **Shopify Admin** → Settings → Apps and sales channels → **Develop apps**
2. Click **Create an app** → give it a name (e.g. "ERC CRM Integration")
3. Under **Configuration** → Admin API scopes, enable:
   - `read_orders`
   - `write_orders` *(optional — only if you update orders from CRM)*
4. Click **Install app**
5. Copy the **Admin API access token** — this is your `SHOPIFY_ADMIN_ACCESS_TOKEN`
6. Copy the **API key** → `SHOPIFY_CLIENT_ID`
7. Copy the **API secret key** → `SHOPIFY_CLIENT_SECRET`

---

## Step 3 — Environment Variables

Copy `.env.example` to `.env.local` and fill in all values:

```bash
cp .env.example .env.local
```

```env
SHOPIFY_CLIENT_ID=           # From Shopify app credentials
SHOPIFY_CLIENT_SECRET=       # From Shopify app credentials
SHOPIFY_STORE_DOMAIN=        # e.g. your-store.myshopify.com  (no https://)
SHOPIFY_ADMIN_ACCESS_TOKEN=  # From Shopify app — starts with shpat_
SHOPIFY_WEBHOOK_SECRET=      # See Step 5 below
SHOPIFY_API_VERSION=2024-04

SUPABASE_URL=https://elofloyvkkvqglypmcvl.supabase.co
SUPABASE_SERVICE_ROLE_KEY=   # Supabase → Project Settings → API → service_role

API_SECRET_KEY=              # Generate: openssl rand -hex 32
```

> **Never commit `.env.local`** — it's in `.gitignore`.

---

## Step 4 — Local Development

```bash
npm install
npm run dev
# Server starts at http://localhost:3000
```

Test sync endpoint:

```bash
curl -X POST http://localhost:3000/api/shopify/sync-orders \
  -H "Authorization: Bearer YOUR_API_SECRET_KEY" \
  -H "Content-Type: application/json" \
  -d '{"mode":"recent","limit":10}'
```

Test search endpoint:

```bash
# By order ID
curl "http://localhost:3000/api/shopify/search-order?order_id=6001234567890" \
  -H "Authorization: Bearer YOUR_API_SECRET_KEY"

# By email
curl "http://localhost:3000/api/shopify/search-order?email=customer@example.com" \
  -H "Authorization: Bearer YOUR_API_SECRET_KEY"

# By mobile
curl "http://localhost:3000/api/shopify/search-order?mobile=+919876543210" \
  -H "Authorization: Bearer YOUR_API_SECRET_KEY"
```

---

## Step 5 — Shopify Webhook Setup

### Get your webhook URL

After Vercel deployment (Step 6), your webhook URL will be:

```
https://YOUR-VERCEL-DOMAIN.vercel.app/api/shopify/webhook/orders-create
```

### Register the webhook in Shopify

1. Go to **Shopify Admin** → Settings → Notifications → Webhooks
2. Click **Create webhook**
3. Event: **Order creation**
4. Format: **JSON**
5. URL: paste your webhook URL above
6. API version: `2024-04`
7. Click **Save**
8. Click the webhook → copy the **Signing secret** → this is your `SHOPIFY_WEBHOOK_SECRET`
9. Add this to your Vercel environment variables (see Step 6)

### Alternative — Register via API

```bash
curl -X POST "https://YOUR-STORE.myshopify.com/admin/api/2024-04/webhooks.json" \
  -H "X-Shopify-Access-Token: YOUR_ADMIN_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "webhook": {
      "topic": "orders/create",
      "address": "https://YOUR-VERCEL-DOMAIN.vercel.app/api/shopify/webhook/orders-create",
      "format": "json",
      "api_version": "2024-04"
    }
  }'
```

---

## Step 6 — Vercel Deployment

### 6a. Push to GitHub

```bash
git init
git add .
git commit -m "Initial commit: ERC CRM backend"
git remote add origin https://github.com/YOUR_USERNAME/erc-crm-backend.git
git push -u origin main
```

### 6b. Import to Vercel

1. Go to [vercel.com](https://vercel.com) → **Add New Project**
2. Import your GitHub repository
3. Framework: **Next.js** (auto-detected)
4. Click **Deploy** (first deploy may fail — that's OK, add env vars next)

### 6c. Add Environment Variables in Vercel

1. Vercel project → **Settings** → **Environment Variables**
2. Add each variable from your `.env.local`:
   - `SHOPIFY_CLIENT_ID`
   - `SHOPIFY_CLIENT_SECRET`
   - `SHOPIFY_STORE_DOMAIN`
   - `SHOPIFY_ADMIN_ACCESS_TOKEN`
   - `SHOPIFY_WEBHOOK_SECRET`
   - `SHOPIFY_API_VERSION` = `2024-04`
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `API_SECRET_KEY`
3. Set environment: **Production** + **Preview** + **Development**
4. Click **Save** → go to **Deployments** → **Redeploy**

### 6d. Set region (optional, for low latency from India)

`vercel.json` is already set to `"regions": ["bom1"]` (Mumbai).

---

## API Reference

### POST `/api/shopify/sync-orders`

Fetch Shopify orders and upsert into Supabase.

**Headers:** `Authorization: Bearer <API_SECRET_KEY>`

**Body (optional):**
```json
{ "mode": "recent", "limit": 50 }
// or
{ "mode": "full" }   // syncs ALL orders (use carefully on large stores)
```

**Response:**
```json
{
  "success": true,
  "message": "Sync complete. 120 rows upserted.",
  "ordersProcessed": 50,
  "rowsUpserted": 120,
  "errors": 0,
  "durationMs": 3421
}
```

---

### GET `/api/shopify/search-order`

Search orders by `order_id`, `mobile`, or `email`.

**Headers:** `Authorization: Bearer <API_SECRET_KEY>`

**Query params** (at least one required):
- `order_id` — Shopify numeric order ID
- `mobile` — customer phone number
- `email` — customer email

**Response:**
```json
{
  "success": true,
  "count": 2,
  "orders": [
    {
      "id": 1,
      "order_id": "6001234567890",
      "customer_name": "Rahul Sharma",
      "mobile": "+919876543210",
      "email": "rahul@example.com",
      "product_name": "Classic White Kurta",
      "sku": "KUR-WHT-M",
      "size": "M",
      "quantity": 1,
      "payment_status": "paid",
      "fulfillment_status": "fulfilled",
      "order_date": "2024-05-01T10:30:00Z",
      "address": "123 MG Road, Mumbai, Maharashtra, India, 400001",
      "total_amount": 1299.00,
      "created_at": "2024-05-01T10:31:00Z",
      "updated_at": "2024-05-01T10:31:00Z"
    }
  ]
}
```

---

### POST `/api/shopify/webhook/orders-create`

Receives Shopify webhook. **No Bearer token** — secured by HMAC signature.

Shopify calls this automatically when a new order is placed.

---

## Security Architecture

| Layer | Mechanism |
|-------|-----------|
| Internal APIs | Bearer token (`API_SECRET_KEY`) |
| Webhook | HMAC-SHA256 signature verification |
| Supabase | Service role key — server-only, never on client |
| Shopify secrets | Server-only env vars, never in client bundle |
| Database | Row Level Security enabled — only service role can access |

---

## Deduplication Logic

- Supabase has a `UNIQUE(order_id, sku)` constraint
- All syncs use `upsert` with `onConflict: 'order_id,sku'`
- Existing rows are **updated** (not skipped) on re-sync
- `updated_at` is automatically set via a database trigger

---

## Scheduled Sync (Recommended)

Set up a Vercel Cron Job to auto-sync every hour:

Add to `vercel.json`:
```json
{
  "crons": [
    {
      "path": "/api/shopify/sync-orders",
      "schedule": "0 * * * *"
    }
  ]
}
```

Create a `GET` handler in `sync-orders.js` for the cron (add `GET` support alongside `POST`).
