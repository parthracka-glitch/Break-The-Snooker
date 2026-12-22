-- ============================================================================
-- TCN OPERATIONS SUITE - BATCH 3B: ADDITIVE INTEGRITY & ATOMIC RPCS
-- Status: PREPARED FOR OWNER APPROVAL (NOT EXECUTED)
-- Classification: ADDITIVE-MIGRATION / DATA-AFFECTING (No DROP/TRUNCATE/DELETE)
-- ============================================================================
-- PREREQUISITE:
-- 1. Export full database backup before applying (Supabase Dashboard -> Backups
--    or pg_dump with --clean --if-exists).
-- 2. Run pre-flight duplicate checks in docs/audit/DB_MIGRATION_RUNBOOK.md.
-- ============================================================================

BEGIN;

-- 1. Ensure all extended columns expected by src/services/db.ts exist (F-11)
ALTER TABLE public.game_tables ADD COLUMN IF NOT EXISTS short_code text;
ALTER TABLE public.game_tables ADD COLUMN IF NOT EXISTS rate_per_minute numeric(10,4);
ALTER TABLE public.game_tables ADD COLUMN IF NOT EXISTS min_minutes numeric DEFAULT 0;
ALTER TABLE public.game_tables ADD COLUMN IF NOT EXISTS current_session_id text;
ALTER TABLE public.game_tables ADD COLUMN IF NOT EXISTS location_zone text;

-- Backfill derived rate_per_minute ONLY where NULL and rate_per_hour is present
UPDATE public.game_tables
SET rate_per_minute = ROUND((rate_per_hour / 60.0)::numeric, 2)
WHERE rate_per_minute IS NULL
  AND rate_per_hour IS NOT NULL;

ALTER TABLE public.bills ADD COLUMN IF NOT EXISTS updated_at timestamptz;

-- 2. Non-destructive query performance indexes (safe to run live)
CREATE INDEX IF NOT EXISTS idx_game_sessions_table_status
  ON public.game_sessions(table_id, status);

CREATE INDEX IF NOT EXISTS idx_bills_settled_at
  ON public.bills(settled_at DESC);

CREATE INDEX IF NOT EXISTS idx_bills_customer_phone
  ON public.bills(customer_phone)
  WHERE customer_phone IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_table_status
  ON public.orders(table_id, status);

-- 3. Additive safety constraints (NOT VALID preserves existing historical rows)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_customers_wallet_non_negative'
  ) THEN
    ALTER TABLE public.customers
      ADD CONSTRAINT chk_customers_wallet_non_negative
      CHECK (wallet_balance >= 0) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_bills_final_total_non_negative'
  ) THEN
    ALTER TABLE public.bills
      ADD CONSTRAINT chk_bills_final_total_non_negative
      CHECK (final_total >= 0) NOT VALID;
  END IF;
END $$;

-- 4. Atomic sequence-backed invoice numbering helper (F-15 mitigation)
CREATE SEQUENCE IF NOT EXISTS public.tcn_invoice_seq START WITH 1001 INCREMENT BY 1;

-- Synchronize sequence past any numeric suffix currently in public.bills
DO $$
DECLARE
  v_max_suffix bigint;
BEGIN
  SELECT COALESCE(MAX((regexp_match(invoice_number, '(\d+)$'))[1]::bigint), 1000)
    INTO v_max_suffix
    FROM public.bills
   WHERE invoice_number ~ '\d+$';

  IF v_max_suffix >= 1000 THEN
    PERFORM setval('public.tcn_invoice_seq', v_max_suffix + 1, false);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.rpc_next_invoice_number()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seq bigint;
  v_year text;
BEGIN
  v_seq := nextval('public.tcn_invoice_seq');
  v_year := to_char(CURRENT_DATE, 'YYYY');
  RETURN 'TCN-' || v_year || '-' || v_seq::text;
END;
$$;

-- 5. Atomic row-locked wallet deduction RPC (F-17 race mitigation)
CREATE OR REPLACE FUNCTION public.rpc_deduct_wallet_safe(
  p_customer_id text,
  p_amount numeric,
  p_bill_id text DEFAULT NULL
)
RETURNS TABLE (
  ok boolean,
  new_balance numeric,
  message text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance numeric;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN QUERY SELECT false, NULL::numeric, 'Deduction amount must be positive';
    RETURN;
  END IF;

  SELECT wallet_balance
    INTO v_balance
    FROM public.customers
   WHERE id = p_customer_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::numeric, 'Customer profile not found';
    RETURN;
  END IF;

  IF COALESCE(v_balance, 0) < p_amount THEN
    RETURN QUERY SELECT false, v_balance, 'Insufficient wallet balance';
    RETURN;
  END IF;

  UPDATE public.customers
     SET wallet_balance = COALESCE(wallet_balance, 0) - p_amount
   WHERE id = p_customer_id
   RETURNING wallet_balance INTO v_balance;

  RETURN QUERY SELECT true, v_balance, COALESCE(p_bill_id, 'Wallet debited safely');
END;
$$;

COMMIT;

-- ============================================================================
-- OPTIONAL STEP (RUN ONLY AFTER ZERO DUPLICATES CONFIRMED IN RUNBOOK):
-- CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS idx_bills_invoice_number_unique
--   ON public.bills(invoice_number)
--   WHERE invoice_number IS NOT NULL AND invoice_number <> '';
-- ============================================================================
