-- ============================================================================
-- BREAK – The Snook Cafe: Katraj Final Billing Configuration Migration
-- Scope: ONLY 'katraj' branch. 'gangadham' and 'camp' remain UNTOUCHED.
-- Safe & idempotent: additive only — never overwrites historical bills/sessions.
-- ============================================================================

BEGIN;

-- 1. Extend branches_config with explicit billing & operating-day configuration
ALTER TABLE IF EXISTS public.branches_config
  ADD COLUMN IF NOT EXISTS pool_rate_per_hour NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS snooker_rate_per_hour NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS billing_mode TEXT NOT NULL DEFAULT 'per_minute'
    CHECK (billing_mode IN ('per_minute', 'exact_seconds')),
  ADD COLUMN IF NOT EXISTS grace_period_seconds INTEGER NOT NULL DEFAULT 0
    CHECK (grace_period_seconds >= 0),
  ADD COLUMN IF NOT EXISTS operating_start_hour SMALLINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS operating_end_hour SMALLINT NOT NULL DEFAULT 24,
  ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'INR',
  ADD COLUMN IF NOT EXISTS precision_decimals SMALLINT NOT NULL DEFAULT 0
    CHECK (precision_decimals IN (0, 2)),
  ADD COLUMN IF NOT EXISTS counter_staff_count SMALLINT;

-- 2. Apply finalized configuration ONLY to Katraj (Gangadham & Camp untouched)
UPDATE public.branches_config
SET
  pool_rate_per_hour = 200.00,
  snooker_rate_per_hour = 300.00,
  billing_mode = 'exact_seconds',
  grace_period_seconds = 0,
  operating_start_hour = 12,     -- 12:00 PM
  operating_end_hour = 4,        -- 04:00 AM next calendar day
  timezone = 'Asia/Kolkata',
  currency = 'INR',
  precision_decimals = 2,
  counter_staff_count = 2
WHERE id = 'katraj';

-- 3. Update ONLY Katraj's existing 6 cue tables (reusing existing IDs tbl_p1..tbl_p3, tbl_s1..tbl_s3)
UPDATE public.game_tables
SET
  rate_per_hour = 200.00,
  rate_per_minute = 3.33,
  min_minutes = 0
WHERE branch_id = 'katraj' AND type = 'pool';

UPDATE public.game_tables
SET
  rate_per_hour = 300.00,
  rate_per_minute = 5.00,
  min_minutes = 0
WHERE branch_id = 'katraj' AND type = 'snooker';

-- 4. Additive historical snapshot columns on game_sessions and bills
--    (Preserves historical rate/mode permanently across future price updates)
ALTER TABLE IF EXISTS public.game_sessions
  ADD COLUMN IF NOT EXISTS billing_mode TEXT,
  ADD COLUMN IF NOT EXISTS grace_period_seconds INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS elapsed_seconds_billed INTEGER,
  ADD COLUMN IF NOT EXISTS table_charge_paise BIGINT;

ALTER TABLE IF EXISTS public.bills
  ADD COLUMN IF NOT EXISTS billing_mode TEXT,
  ADD COLUMN IF NOT EXISTS elapsed_seconds_billed INTEGER,
  ADD COLUMN IF NOT EXISTS table_rate_per_hour NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS operating_date DATE;

CREATE INDEX IF NOT EXISTS idx_bills_branch_operating_date
  ON public.bills (branch_id, operating_date);

-- 5. Deterministic server-side exact-seconds paise billing function
--    Formula matches frontend src/utils/timer.ts calculateExactSecondsChargePaise():
--      amount_paise = floor((elapsed_seconds * round(rate_per_hour * 100) + 1800) / 3600)
--    Examples:
--      Pool (200/hr):    900s -> 5000 (₹50.00), 1870s (31m10s) -> 10389 (₹103.89)
--      Snooker (300/hr): 900s -> 7500 (₹75.00), 1870s (31m10s) -> 15583 (₹155.83)
CREATE OR REPLACE FUNCTION public.calc_exact_seconds_paise(
  p_elapsed_seconds INTEGER,
  p_rate_per_hour NUMERIC
)
RETURNS BIGINT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN COALESCE(p_elapsed_seconds, 0) <= 0 OR COALESCE(p_rate_per_hour, 0) <= 0 THEN 0::BIGINT
    ELSE ((GREATEST(0, p_elapsed_seconds)::BIGINT * ROUND(GREATEST(0, p_rate_per_hour) * 100)::BIGINT + 1800) / 3600)::BIGINT
  END;
$$;

-- 6. Branch operating-day helper (Asia/Kolkata)
--    For Katraj: 00:00:00 through 04:00:00 IST belong to the PREVIOUS calendar day;
--                normal opening 12:00 PM onward belongs to the current calendar day.
--    For Gangadham & Camp: standard Asia/Kolkata calendar date.
CREATE OR REPLACE FUNCTION public.brk_operating_date(
  p_ts TIMESTAMPTZ,
  p_branch_id TEXT
)
RETURNS DATE
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_local TIMESTAMP;
BEGIN
  v_local := p_ts AT TIME ZONE 'Asia/Kolkata';
  IF p_branch_id = 'katraj' THEN
    IF EXTRACT(HOUR FROM v_local) < 4
       OR (EXTRACT(HOUR FROM v_local) = 4 AND EXTRACT(MINUTE FROM v_local) = 0 AND EXTRACT(SECOND FROM v_local) = 0) THEN
      RETURN (v_local::DATE - INTERVAL '1 day')::DATE;
    END IF;
  END IF;
  RETURN v_local::DATE;
END;
$$;

COMMIT;
