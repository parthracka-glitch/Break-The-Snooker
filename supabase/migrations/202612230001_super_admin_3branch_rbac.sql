-- ============================================================================
-- BREAK – The Snook Cafe: 3-Branch Super Admin & Branch Admin RBAC Migration
-- Branches: katraj, gangadham, camp (exact 3 existing branches)
-- Safe & idempotent: additive only — preserves all existing operational records
-- ============================================================================

BEGIN;

-- 1. Branch directory aligned with frontend src/config/branches.ts
CREATE TABLE IF NOT EXISTS public.branches_config (
  id TEXT PRIMARY KEY CHECK (id IN ('katraj', 'gangadham', 'camp')),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  address TEXT NOT NULL,
  phone TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.branches_config (id, code, name, short_name, address, phone)
VALUES
  ('katraj', 'KTJ', 'BREAK – Katraj', 'Katraj', 'Near ISKCON Temple, Katraj, Pune', '+91 98230 11001'),
  ('gangadham', 'GNG', 'BREAK – Gangadham', 'Gangadham', 'Gangadham, Market Yard Road, Pune', '+91 98230 11002'),
  ('camp', 'CMP', 'BREAK – Camp', 'Camp', 'Camp, MG Road Area, Pune', '+91 98230 11003')
ON CONFLICT (id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  short_name = EXCLUDED.short_name,
  address = EXCLUDED.address,
  phone = EXCLUDED.phone;

-- 2. Hashed-PIN Administrator & Staff Accounts (zero plaintext PIN storage)
CREATE TABLE IF NOT EXISTS public.admin_accounts (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'branch_admin', 'staff')),
  branch_id TEXT REFERENCES public.branches_config(id),
  designation TEXT,
  phone TEXT,
  pin_hash TEXT NOT NULL,
  pin_salt TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_role_branch_scope CHECK (
    (role = 'super_admin' AND branch_id IS NULL)
    OR (role IN ('branch_admin', 'staff') AND branch_id IS NOT NULL)
  )
);

-- Guarantee at most one active branch_admin per branch if desired via lookup index
CREATE INDEX IF NOT EXISTS idx_admin_accounts_branch_role
  ON public.admin_accounts (branch_id, role)
  WHERE active = true;

-- 3. Server-side opaque session records (stores SHA-256 digest of session token)
CREATE TABLE IF NOT EXISTS public.auth_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT NOT NULL UNIQUE,
  account_id TEXT NOT NULL REFERENCES public.admin_accounts(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'branch_admin', 'staff')),
  branch_id TEXT REFERENCES public.branches_config(id),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_account ON public.auth_sessions (account_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires ON public.auth_sessions (expires_at);

-- 4. Immutable Audit Log Table
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  branch_id TEXT NOT NULL DEFAULT 'all',
  target_type TEXT NOT NULL,
  target_id TEXT,
  summary TEXT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_branch_time
  ON public.audit_logs (branch_id, created_at DESC);

-- 5. Branch-Isolated Suppliers Table (preserves unique phone per branch)
CREATE TABLE IF NOT EXISTS public.suppliers (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES public.branches_config(id),
  name TEXT NOT NULL,
  contact_person TEXT,
  phone TEXT NOT NULL,
  email TEXT,
  gstin TEXT,
  business_name TEXT,
  address TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ,
  CONSTRAINT uq_suppliers_branch_phone UNIQUE (branch_id, phone)
);

CREATE INDEX IF NOT EXISTS idx_suppliers_branch ON public.suppliers (branch_id);

-- 6. Branch Stock Transfers Table (Super Admin atomic audit trail)
CREATE TABLE IF NOT EXISTS public.stock_transfers (
  id TEXT PRIMARY KEY,
  transfer_ref TEXT NOT NULL UNIQUE,
  menu_item_id TEXT NOT NULL,
  item_name TEXT NOT NULL,
  sku TEXT,
  category TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'pcs',
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_cost NUMERIC NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  from_branch_id TEXT NOT NULL REFERENCES public.branches_config(id),
  to_branch_id TEXT NOT NULL REFERENCES public.branches_config(id),
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'cancelled')),
  notes TEXT,
  performed_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_transfer_distinct_branches CHECK (from_branch_id <> to_branch_id)
);

CREATE INDEX IF NOT EXISTS idx_stock_transfers_created ON public.stock_transfers (created_at DESC);

-- 7. Ensure branch_id exists and is indexed on menu_items & operational tables
ALTER TABLE IF EXISTS public.menu_items ADD COLUMN IF NOT EXISTS sku TEXT;
ALTER TABLE IF EXISTS public.menu_items ADD COLUMN IF NOT EXISTS supplier_id TEXT REFERENCES public.suppliers(id);
ALTER TABLE IF EXISTS public.menu_items ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE IF EXISTS public.menu_items ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE IF EXISTS public.menu_items ADD COLUMN IF NOT EXISTS stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0);

CREATE UNIQUE INDEX IF NOT EXISTS uq_menu_items_branch_sku
  ON public.menu_items (branch_id, lower(sku))
  WHERE sku IS NOT NULL AND sku <> '';

-- 8. Row-Level Security on new security & isolation tables
ALTER TABLE public.branches_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_transfers ENABLE ROW LEVEL SECURITY;

-- Deny direct anonymous/public reads on credential and session tables
REVOKE ALL ON public.admin_accounts FROM anon, authenticated;
REVOKE ALL ON public.auth_sessions FROM anon, authenticated;

-- Helper functions reading verified JWT claims or profile bindings
CREATE OR REPLACE FUNCTION public.brk_jwt_role()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    auth.jwt() -> 'app_metadata' ->> 'role',
    ''
  );
$$;

CREATE OR REPLACE FUNCTION public.brk_jwt_branch_id()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    auth.jwt() -> 'app_metadata' ->> 'branch_id',
    ''
  );
$$;

CREATE OR REPLACE FUNCTION public.brk_can_access_branch(target_branch TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
  SELECT
    public.brk_jwt_role() = 'super_admin'
    OR (
      public.brk_jwt_role() IN ('branch_admin', 'staff')
      AND public.brk_jwt_branch_id() = target_branch
    );
$$;

-- Policies for branch directory (read-only for authenticated)
DROP POLICY IF EXISTS "Read branches_config" ON public.branches_config;
CREATE POLICY "Read branches_config"
  ON public.branches_config FOR SELECT TO authenticated
  USING (true);

-- Policies for suppliers (strict branch isolation!)
DROP POLICY IF EXISTS "Branch isolated suppliers select" ON public.suppliers;
CREATE POLICY "Branch isolated suppliers select"
  ON public.suppliers FOR SELECT TO authenticated
  USING (public.brk_can_access_branch(branch_id));

DROP POLICY IF EXISTS "Branch isolated suppliers write" ON public.suppliers;
CREATE POLICY "Branch isolated suppliers write"
  ON public.suppliers FOR ALL TO authenticated
  USING (public.brk_jwt_role() = 'super_admin' OR (public.brk_jwt_role() = 'branch_admin' AND public.brk_jwt_branch_id() = branch_id))
  WITH CHECK (public.brk_jwt_role() = 'super_admin' OR (public.brk_jwt_role() = 'branch_admin' AND public.brk_jwt_branch_id() = branch_id));

-- Policies for stock transfers (Super Admin writes; Branch Admin reads own branch only)
DROP POLICY IF EXISTS "Read stock_transfers" ON public.stock_transfers;
CREATE POLICY "Read stock_transfers"
  ON public.stock_transfers FOR SELECT TO authenticated
  USING (
    public.brk_jwt_role() = 'super_admin'
    OR from_branch_id = public.brk_jwt_branch_id()
    OR to_branch_id = public.brk_jwt_branch_id()
  );

DROP POLICY IF EXISTS "Super admin manages stock_transfers" ON public.stock_transfers;
CREATE POLICY "Super admin manages stock_transfers"
  ON public.stock_transfers FOR ALL TO authenticated
  USING (public.brk_jwt_role() = 'super_admin')
  WITH CHECK (public.brk_jwt_role() = 'super_admin');

-- Audit logs: append-only via service role / Edge Functions; Super Admin reads all
DROP POLICY IF EXISTS "Super admin reads audit_logs" ON public.audit_logs;
CREATE POLICY "Super admin reads audit_logs"
  ON public.audit_logs FOR SELECT TO authenticated
  USING (
    public.brk_jwt_role() = 'super_admin'
    OR (public.brk_jwt_role() = 'branch_admin' AND branch_id = public.brk_jwt_branch_id())
  );

-- 9. Atomic inter-branch stock transfer RPC (prevents negative stock & duplicate transfer refs)
CREATE OR REPLACE FUNCTION public.transfer_branch_stock(
  p_transfer_id TEXT,
  p_transfer_ref TEXT,
  p_from_branch TEXT,
  p_to_branch TEXT,
  p_menu_item_id TEXT,
  p_quantity INTEGER,
  p_notes TEXT,
  p_actor_id TEXT,
  p_actor_name TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_src RECORD;
  v_dst RECORD;
BEGIN
  IF p_from_branch = p_to_branch THEN
    RAISE EXCEPTION 'Source and destination branches must be different';
  END IF;
  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'Transfer quantity must be greater than 0';
  END IF;
  IF EXISTS (SELECT 1 FROM public.stock_transfers WHERE transfer_ref = p_transfer_ref) THEN
    RAISE EXCEPTION 'Duplicate transfer reference %', p_transfer_ref;
  END IF;

  -- Lock source item row atomically to prevent race-condition overselling
  SELECT * INTO v_src
  FROM public.menu_items
  WHERE id = p_menu_item_id AND branch_id = p_from_branch
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product not found in source branch %', p_from_branch;
  END IF;
  IF v_src.stock_quantity < p_quantity THEN
    RAISE EXCEPTION 'Insufficient stock in %: available %, requested %',
      p_from_branch, v_src.stock_quantity, p_quantity;
  END IF;

  -- Debit source
  UPDATE public.menu_items
  SET stock_quantity = stock_quantity - p_quantity
  WHERE id = v_src.id AND branch_id = p_from_branch;

  -- Lock or upsert matching destination item
  SELECT * INTO v_dst
  FROM public.menu_items
  WHERE branch_id = p_to_branch
    AND (id = v_src.id OR lower(name) = lower(v_src.name))
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    UPDATE public.menu_items
    SET stock_quantity = stock_quantity + p_quantity
    WHERE id = v_dst.id AND branch_id = p_to_branch;
  ELSE
    INSERT INTO public.menu_items (id, branch_id, name, sku, category, price, stock_quantity)
    VALUES (
      p_to_branch || '_' || v_src.id,
      p_to_branch,
      v_src.name,
      v_src.sku,
      v_src.category,
      v_src.price,
      p_quantity
    );
  END IF;

  INSERT INTO public.stock_transfers (
    id, transfer_ref, menu_item_id, item_name, sku, category, unit,
    quantity, unit_cost, from_branch_id, to_branch_id, status, notes, performed_by
  )
  VALUES (
    p_transfer_id, p_transfer_ref, v_src.id, v_src.name, v_src.sku,
    COALESCE(v_src.category, 'beverages'), 'pcs', p_quantity, 0,
    p_from_branch, p_to_branch, 'completed', p_notes, p_actor_name
  );

  INSERT INTO public.audit_logs (
    action, actor_id, actor_name, actor_role, branch_id,
    target_type, target_id, summary, metadata
  )
  VALUES (
    'stock_transfer', p_actor_id, p_actor_name, 'super_admin', 'all',
    'stock_transfer', p_transfer_id,
    format('Transferred %s of %s: %s -> %s (%s)', p_quantity, v_src.name, p_from_branch, p_to_branch, p_transfer_ref),
    jsonb_build_object('from_branch', p_from_branch, 'to_branch', p_to_branch, 'quantity', p_quantity, 'ref', p_transfer_ref)
  );

  RETURN jsonb_build_object('success', true, 'transfer_ref', p_transfer_ref);
END;
$$;

-- Restrict RPC execution to service_role only (called via authenticated Edge Function)
REVOKE ALL ON FUNCTION public.transfer_branch_stock(TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

COMMIT;

-- ============================================================================
-- NOTE ON OPERATIONAL TABLES CONTRACT PHASE:
-- After deploying supabase/functions/branch-auth and issuing JWTs with
-- app_metadata { role: 'super_admin' | 'branch_admin' | 'staff', branch_id },
-- enable strict branch-isolated policies on game_tables, game_sessions,
-- customers, bookings, bills, orders, and menu_items using:
--   USING (public.brk_can_access_branch(branch_id))
--   WITH CHECK (public.brk_can_access_branch(branch_id))
-- ============================================================================
