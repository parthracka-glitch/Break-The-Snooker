-- ============================================================================
-- BREAK – The Snook Cafe: KATRAJ TEMPORARY CLOUD PILOT
-- Verification, Provisioning Template & Pre-Cleanup Export Guide
-- ============================================================================
-- Status: PREPARED FOR OWNER APPROVAL (NOT EXECUTED)
--
-- EXACT MIGRATION ORDER ON A BRAND-NEW DEDICATED SUPABASE PILOT PROJECT:
--   1. supabase/full_schema_setup.sql
--   2. supabase/migrations/202612230001_super_admin_3branch_rbac.sql
--   3. supabase/migrations/202612240001_katraj_exact_billing.sql
--
-- WARNING: Do NOT run legacy UUID migrations 0001..0018 on this pilot DB;
-- they create UUID-typed tables (e.g., `sessions`) incompatible with
-- src/services/db.ts (`game_tables`, `game_sessions`, TEXT IDs, branch_id TEXT).
--
-- MULTI-BRANCH NOTE (POST-PILOT):
-- full_schema_setup.sql defines single-column primary keys (`id text PRIMARY KEY`)
-- on game_tables and menu_items. That is safe for the Katraj-only pilot.
-- Before enabling Gangadham & Camp on the same cloud DB simultaneously,
-- migrate those primary keys to composite (id, branch_id) or branch-prefixed IDs.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- SECTION A: READ-ONLY VERIFICATION CHECKS (run after applying steps 1–3)
-- ----------------------------------------------------------------------------

-- 1. Verify exact 3 branches preserved (no duplicates)
SELECT id, code, name, pool_rate_per_hour, snooker_rate_per_hour,
       billing_mode, grace_period_seconds, operating_start_hour, operating_end_hour,
       timezone, currency, precision_decimals, counter_staff_count
FROM public.branches_config
ORDER BY id;

-- 2. Verify Katraj's 6 existing cue tables (tbl_p1..tbl_p3 ₹200/hr, tbl_s1..tbl_s3 ₹300/hr, min_minutes = 0)
SELECT id, branch_id, name, short_code, type, rate_per_hour, rate_per_minute, min_minutes, location_zone
FROM public.game_tables
WHERE branch_id = 'katraj'
ORDER BY id;

-- 3. Verify exact-seconds paise billing & operating-day SQL functions
SELECT
  public.calc_exact_seconds_paise(900, 200)  AS pool_15m_paise,      -- expect 5000  (₹50.00)
  public.calc_exact_seconds_paise(1870, 200) AS pool_31m10s_paise,   -- expect 10389 (₹103.89)
  public.calc_exact_seconds_paise(900, 300)  AS snooker_15m_paise,   -- expect 7500  (₹75.00)
  public.calc_exact_seconds_paise(1870, 300) AS snooker_31m10s_paise,-- expect 15583 (₹155.83)
  public.brk_operating_date('2026-12-24T18:45:00Z'::timestamptz, 'katraj') AS opdate_0015_ist, -- expect 2026-12-24
  public.brk_operating_date('2026-12-24T22:30:00Z'::timestamptz, 'katraj') AS opdate_0400_ist, -- expect 2026-12-24
  public.brk_operating_date('2026-12-24T22:30:01Z'::timestamptz, 'katraj') AS opdate_040001_ist; -- expect 2026-12-25

-- 4. Verify Realtime publication includes operational tables
SELECT schemaname, tablename
FROM pg_publication_tables
WHERE pubname = 'supabase_realtime'
ORDER BY tablename;

-- ----------------------------------------------------------------------------
-- SECTION B: STAFF PROVISIONING TEMPLATE (replace placeholders securely; NEVER commit PINs!)
-- Generate each salted PBKDF2-SHA256 digest (100,000 iterations) offline first:
--   hash format: 'pbkdf2$100000$<hex-digest>', salt format: '<32-char-hex-salt>'
-- ----------------------------------------------------------------------------
/*
INSERT INTO public.admin_accounts (id, username, display_name, role, branch_id, designation, pin_hash, pin_salt, active)
VALUES
  ('usr-admin-01',     'owner',          'Main Owner',       'super_admin',  NULL,     'Owner & Super Admin',    '<OWNER_PBKDF2_HASH>',  '<OWNER_SALT>',  true),
  ('usr-katraj-admin', 'katraj_admin',   'Katraj Manager',   'branch_admin', 'katraj', 'Branch Admin · Katraj',  '<KADM_PBKDF2_HASH>',   '<KADM_SALT>',   true),
  ('usr-staff-01',     'katraj_staff',   'Katraj Steward 1', 'staff',        'katraj', 'Counter Staff 1 · Katraj','<KS1_PBKDF2_HASH>',   '<KS1_SALT>',    true),
  ('usr-staff-02',     'katraj_staff_2', 'Katraj Steward 2', 'staff',        'katraj', 'Counter Staff 2 · Katraj','<KS2_PBKDF2_HASH>',   '<KS2_SALT>',    true)
ON CONFLICT (id) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  role         = EXCLUDED.role,
  branch_id    = EXCLUDED.branch_id,
  active       = EXCLUDED.active;
*/

-- ----------------------------------------------------------------------------
-- SECTION C: PRE-CLEANUP EXPORT QUERIES (run BEFORE owner-approved cleanup)
-- In Supabase Dashboard -> SQL Editor, run each query and click "Download CSV"
-- (or use pg_dump with --data-only --column-inserts against the pilot DB).
-- Do NOT delete records automatically after 3 days.
-- ----------------------------------------------------------------------------

-- Export Katraj bills & payments
SELECT * FROM public.bills WHERE branch_id = 'katraj' ORDER BY created_at;

-- Export Katraj sessions
SELECT * FROM public.game_sessions WHERE branch_id = 'katraj' ORDER BY start_time;

-- Export Katraj cafe & POS orders (excluding internal __TCN_MENU_CONFIG__ config rows if desired)
SELECT * FROM public.orders WHERE branch_id = 'katraj' ORDER BY created_at;

-- Export Katraj customers
SELECT * FROM public.customers WHERE branch_id = 'katraj' ORDER BY created_at;

-- Export Katraj bookings
SELECT * FROM public.bookings WHERE branch_id = 'katraj' ORDER BY created_at;

-- Export Katraj audit trail
SELECT * FROM public.audit_logs WHERE branch_id IN ('katraj', 'all') ORDER BY created_at;
