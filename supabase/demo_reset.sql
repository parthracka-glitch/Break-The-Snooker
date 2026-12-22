-- BREAK – The Snook Cafe: Post-Demo Reset Script
-- Run this in Supabase SQL Editor after your 3-4 day client demo to clear demo transactions
-- while keeping your schema, indexes, and table setup ready for production onboarding.

DELETE FROM public.bills;
DELETE FROM public.bookings;
DELETE FROM public.game_sessions;
DELETE FROM public.customers;
DELETE FROM public.orders WHERE destination <> 'system_config';

-- Reset all tables across Katraj, Gangadham, and Camp back to 'available'
UPDATE public.game_tables
SET status = 'available',
    current_session_id = NULL;
