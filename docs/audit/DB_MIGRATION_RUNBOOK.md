# Database Migration & Security Hardening Runbook (Batches 2B & 3B)

> **Audit Safety Status:** Neither SQL migration in `supabase/migrations/` has been executed against production. All schema changes follow `expand -> migrate -> contract`, contain zero `DROP TABLE` / `TRUNCATE` / destructive `DELETE` statements, and require explicit owner backup + verification before running.

---

## Target Confirmation Check (Mandatory Before Running Anything)

1. Confirm target Supabase project ref matches the intended venue database in **Supabase Dashboard → Project Settings → General**.
2. Export a full logical backup **before** opening the SQL Editor:
   - Option A (Dashboard): **Database → Backups / Export** (or CSV export of `bills`, `customers`, `bookings`, `game_sessions`, `game_tables`, `orders`, `menu_items`).
   - Option B (CLI against your backup destination):
     ```bash
     pg_dump "<DIRECT_POSTGRES_URI>" --format=custom --no-owner --no-privileges -f "tcn_pre_migration_$(date +%Y%m%d_%H%M).dump"
     ```

---

## Stage 1 — Batch 3B: Pre-Flight Duplicate Audit & Additive Integrity (`202612160001_additive_integrity.sql`)

### 1.1 Read-Only Dry-Run Pre-Checks

Run these read-only queries first in SQL Editor:

```sql
-- Check if duplicate invoice numbers currently exist (required before adding UNIQUE index for F-15)
SELECT invoice_number, COUNT(*) AS occurrences, array_agg(id) AS bill_ids
FROM public.bills
WHERE invoice_number IS NOT NULL AND invoice_number <> ''
GROUP BY invoice_number
HAVING COUNT(*) > 1;

-- Check if any existing wallets or bills violate non-negative bounds
SELECT id, name, wallet_balance FROM public.customers WHERE wallet_balance < 0;
SELECT id, invoice_number, final_total FROM public.bills WHERE final_total < 0;
```

### 1.2 Apply Additive Integrity Migration

Run [`supabase/migrations/202612160001_additive_integrity.sql`](file:///e:/The-Q-Nation/supabase/migrations/202612160001_additive_integrity.sql) inside Supabase SQL Editor.

What it applies safely:
- Ensures `short_code`, `rate_per_minute`, `min_minutes`, `current_session_id`, `location_zone` exist on `public.game_tables` (`F-11`) and `updated_at` exists on `public.bills`.
- Adds B-tree query indexes on `game_sessions`, `bills`, and `orders`.
- Adds `NOT VALID` non-negative check constraints (`chk_customers_wallet_non_negative`, `chk_bills_final_total_non_negative`).
- Creates atomic `public.rpc_next_invoice_number()` (`tcn_invoice_seq`) and `public.rpc_deduct_wallet_safe(...)` (`FOR UPDATE` row lock for `F-17`).

### 1.3 Guarded Invoice Uniqueness Step (Only if Query 1.1 Returns 0 Rows)

```sql
CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS idx_bills_invoice_number_unique
  ON public.bills(invoice_number)
  WHERE invoice_number IS NOT NULL AND invoice_number <> '';
```

*(If duplicates exist in Query 1.1, resolve those historical rows first by appending `-DUP2` with owner approval before creating the unique index.)*

### 1.4 Rollback SQL for Batch 3B

```sql
BEGIN;
  DROP INDEX IF EXISTS public.idx_bills_invoice_number_unique;
  DROP FUNCTION IF EXISTS public.rpc_deduct_wallet_safe(text, numeric, text);
  DROP FUNCTION IF EXISTS public.rpc_next_invoice_number();
  DROP SEQUENCE IF EXISTS public.tcn_invoice_seq;
  ALTER TABLE public.customers DROP CONSTRAINT IF EXISTS chk_customers_wallet_non_negative;
  ALTER TABLE public.bills DROP CONSTRAINT IF EXISTS chk_bills_final_total_non_negative;
  DROP INDEX IF EXISTS public.idx_orders_table_status;
  DROP INDEX IF EXISTS public.idx_bills_customer_phone;
  DROP INDEX IF EXISTS public.idx_bills_settled_at;
  DROP INDEX IF EXISTS public.idx_game_sessions_table_status;
COMMIT;
```

*(Notice `game_tables` extended columns and `bills.updated_at` are backward-compatible additions and do not need to be dropped on rollback.)*

---

## Stage 2 — Batch 2B: Supabase Auth & RLS Hardening (`202612160002_auth_rls_hardening.sql`)

### 2.1 Expand Phase (Zero Downtime)

1. Run [`supabase/migrations/202612160002_auth_rls_hardening.sql`](file:///e:/The-Q-Nation/supabase/migrations/202612160002_auth_rls_hardening.sql). This creates `public.tcn_staff_profiles` and helper functions (`tcn_is_active_operator`, `tcn_is_admin`) **without** breaking existing terminal traffic.
2. In **Supabase Dashboard → Authentication → Users**, create accounts for Admin and Staff terminals and insert their UUIDs into `public.tcn_staff_profiles`.
3. Update frontend `AuthContext` + Edge verification to exchange operator login for a Supabase Auth JWT session (and remove client-side anonymous access where desired).
4. Once all terminals sign in with `authenticated` JWTs, execute the **Contract Phase** commented block at the bottom of `202612160002_auth_rls_hardening.sql`.

### 2.2 Rollback SQL for Batch 2B Contract Phase

If a terminal lacks an `authenticated` session after locking down policies, restore temporary authenticated/public policy parity immediately:

```sql
BEGIN;
  DROP POLICY IF EXISTS "Admins delete bills" ON public.bills;
  DROP POLICY IF EXISTS "Admins update/delete bills" ON public.bills;
  DROP POLICY IF EXISTS "Operators insert bills" ON public.bills;
  DROP POLICY IF EXISTS "Operators create & read bills" ON public.bills;
  CREATE POLICY "Public full access bills" ON public.bills FOR ALL TO public USING (true) WITH CHECK (true);
COMMIT;
```
