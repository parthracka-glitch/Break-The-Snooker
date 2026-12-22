-- Migration: 0018_editable_bills_updated_at.sql
-- Purpose: Support full in-place bill/invoice editing with updated_at audit timestamp
-- Safely handles both the consolidated `public.bills` table and normalized `public.pos_bills` table.

DO $$
BEGIN
  IF to_regclass('public.bills') IS NOT NULL THEN
    ALTER TABLE public.bills
      ADD COLUMN IF NOT EXISTS items jsonb DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS updated_at timestamptz;
  END IF;

  IF to_regclass('public.pos_bills') IS NOT NULL THEN
    ALTER TABLE public.pos_bills
      ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();
  END IF;
END $$;
