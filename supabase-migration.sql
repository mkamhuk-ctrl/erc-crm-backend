-- ============================================================
-- ERC CRM — Supabase Orders Table Migration
-- Run this in your Supabase SQL Editor before deploying
-- ============================================================

-- 1. Create orders table
CREATE TABLE IF NOT EXISTS public.orders (
  id                  BIGSERIAL PRIMARY KEY,
  order_id            TEXT NOT NULL,
  shopify_order_name  TEXT,                     -- e.g. "#1001"
  customer_name       TEXT,
  mobile              TEXT,
  email               TEXT,
  product_name        TEXT,
  sku                 TEXT,
  size                TEXT,
  quantity            INTEGER DEFAULT 1,
  payment_status      TEXT,
  fulfillment_status  TEXT DEFAULT 'unfulfilled',
  order_date          TIMESTAMPTZ,
  address             TEXT,
  total_amount        NUMERIC(12, 2) DEFAULT 0,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Composite unique constraint to prevent duplicates on upsert
--    One row per (order_id + SKU). If an order has multiple line items
--    with the same SKU (unusual but possible), they'll be merged.
ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_order_id_sku_key;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_order_id_sku_key UNIQUE (order_id, sku);

-- 3. Indexes for fast search
CREATE INDEX IF NOT EXISTS idx_orders_order_id   ON public.orders (order_id);
CREATE INDEX IF NOT EXISTS idx_orders_email      ON public.orders (email);
CREATE INDEX IF NOT EXISTS idx_orders_mobile     ON public.orders (mobile);
CREATE INDEX IF NOT EXISTS idx_orders_order_date ON public.orders (order_date DESC);

-- 4. Auto-update updated_at on every change
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_updated_at ON public.orders;

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- 5. Row Level Security — service role bypasses RLS by default,
--    but we set a policy so anon/authenticated roles can't read orders.
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

-- Only the service role (your backend) can access orders
-- (service role bypasses RLS automatically; this blocks all other roles)
DROP POLICY IF EXISTS "No direct access" ON public.orders;
CREATE POLICY "No direct access"
  ON public.orders
  FOR ALL
  USING (false);

-- ============================================================
-- DONE. Verify with:  SELECT * FROM public.orders LIMIT 5;
-- ============================================================
