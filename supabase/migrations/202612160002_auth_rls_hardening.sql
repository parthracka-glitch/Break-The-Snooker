-- ============================================================================
-- TCN OPERATIONS SUITE - BATCH 2B: EXPAND-STAGE AUTH & RLS HARDENING
-- Status: PREPARED FOR OWNER APPROVAL (NOT EXECUTED)
-- Classification: DATA-AFFECTING / AUTH TRANSITION (Expand-Only Phase)
-- ============================================================================
-- IMPORTANT DEPLOYMENT SAFETY WARNING:
-- Do NOT drop existing "Public full access *" policies until AFTER all active
-- counter terminals sign in through Supabase Auth (Email/Password or PIN->JWT)
-- and their Auth UUIDs exist in public.tcn_staff_profiles.
-- Dropping public policies before client JWT login will lock out live terminals.
-- ============================================================================

BEGIN;

-- 1. EXPAND: Role mapping table bound to Supabase Auth users
CREATE TABLE IF NOT EXISTS public.tcn_staff_profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin', 'staff')),
  display_name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.tcn_staff_profiles ENABLE ROW LEVEL SECURITY;

-- Users can read their own profile role
DROP POLICY IF EXISTS "Read own staff profile" ON public.tcn_staff_profiles;
CREATE POLICY "Read own staff profile"
  ON public.tcn_staff_profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- 2. Role lookup helpers for RLS policies
CREATE OR REPLACE FUNCTION public.tcn_is_active_operator()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tcn_staff_profiles
    WHERE user_id = auth.uid()
      AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.tcn_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tcn_staff_profiles
    WHERE user_id = auth.uid()
      AND role = 'admin'
      AND is_active = true
  );
$$;

-- 3. Restrict direct anonymous enumeration of staff profiles
REVOKE ALL ON public.tcn_staff_profiles FROM anon;

COMMIT;

-- ============================================================================
-- CONTRACT PHASE (RUN ONLY AFTER FRONTEND USES SUPABASE AUTH JWT SESSIONS):
-- Uncomment and apply in a second maintenance window once every terminal
-- signs in via Supabase Auth (verified active_count > 0 in tcn_staff_profiles).
-- ============================================================================
-- BEGIN;
--   DROP POLICY IF EXISTS "Public full access game_tables" ON public.game_tables;
--   CREATE POLICY "Operators read game_tables" ON public.game_tables
--     FOR SELECT TO authenticated USING (public.tcn_is_active_operator());
--   CREATE POLICY "Operators update live table state" ON public.game_tables
--     FOR UPDATE TO authenticated USING (public.tcn_is_active_operator()) WITH CHECK (public.tcn_is_active_operator());
--   CREATE POLICY "Admins manage game_tables" ON public.game_tables
--     FOR ALL TO authenticated USING (public.tcn_is_admin()) WITH CHECK (public.tcn_is_admin());
--
--   DROP POLICY IF EXISTS "Public full access bills" ON public.bills;
--   CREATE POLICY "Operators create & read bills" ON public.bills
--     FOR SELECT TO authenticated USING (public.tcn_is_active_operator());
--   CREATE POLICY "Operators insert bills" ON public.bills
--     FOR INSERT TO authenticated WITH CHECK (public.tcn_is_active_operator());
--   CREATE POLICY "Admins update/delete bills" ON public.bills
--     FOR UPDATE TO authenticated USING (public.tcn_is_admin()) WITH CHECK (public.tcn_is_admin());
--   CREATE POLICY "Admins delete bills" ON public.bills
--     FOR DELETE TO authenticated USING (public.tcn_is_admin());
-- COMMIT;
