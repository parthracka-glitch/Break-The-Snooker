-- BREAK – The Snook Cafe: Multi-Branch Isolation Migration (Katraj, Gangadham, Camp)
-- Safe & idempotent: run this in Supabase SQL Editor after full_schema_setup.sql

-- 1. Add branch_id column to all operational tables
ALTER TABLE public.game_tables ADD COLUMN IF NOT EXISTS branch_id TEXT NOT NULL DEFAULT 'katraj';
ALTER TABLE public.game_sessions ADD COLUMN IF NOT EXISTS branch_id TEXT NOT NULL DEFAULT 'katraj';
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS branch_id TEXT NOT NULL DEFAULT 'katraj';
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS branch_id TEXT NOT NULL DEFAULT 'katraj';
ALTER TABLE public.bills ADD COLUMN IF NOT EXISTS branch_id TEXT NOT NULL DEFAULT 'katraj';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS branch_id TEXT NOT NULL DEFAULT 'katraj';
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS branch_id TEXT NOT NULL DEFAULT 'katraj';

-- 2. Ensure extended table configuration columns exist on game_tables
ALTER TABLE public.game_tables ADD COLUMN IF NOT EXISTS short_code TEXT;
ALTER TABLE public.game_tables ADD COLUMN IF NOT EXISTS rate_per_minute NUMERIC;
ALTER TABLE public.game_tables ADD COLUMN IF NOT EXISTS min_minutes INTEGER DEFAULT 0;
ALTER TABLE public.game_tables ADD COLUMN IF NOT EXISTS current_session_id TEXT;
ALTER TABLE public.game_tables ADD COLUMN IF NOT EXISTS location_zone TEXT;

-- 3. Create branch indexes for fast isolated queries
CREATE INDEX IF NOT EXISTS idx_game_tables_branch ON public.game_tables (branch_id);
CREATE INDEX IF NOT EXISTS idx_game_sessions_branch ON public.game_sessions (branch_id);
CREATE INDEX IF NOT EXISTS idx_customers_branch ON public.customers (branch_id);
CREATE INDEX IF NOT EXISTS idx_bookings_branch ON public.bookings (branch_id);
CREATE INDEX IF NOT EXISTS idx_bills_branch ON public.bills (branch_id);
CREATE INDEX IF NOT EXISTS idx_orders_branch ON public.orders (branch_id);

-- 4. Ensure Realtime publication & REPLICA IDENTITY FULL for live multi-device DELETE/UPDATE sync
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOR tbl IN SELECT unnest(ARRAY['game_tables', 'game_sessions', 'customers', 'bookings', 'bills', 'orders'])
  LOOP
    BEGIN
      EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL', tbl);
    EXCEPTION
      WHEN undefined_table THEN NULL;
    END;
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    EXCEPTION
      WHEN duplicate_object THEN NULL;
      WHEN undefined_object THEN NULL;
    END;
  END LOOP;
END $$;
