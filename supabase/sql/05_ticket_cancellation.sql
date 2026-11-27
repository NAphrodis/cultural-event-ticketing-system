
-- =========================================================
-- PROJECT 74: CULTURAL EVENT TICKETING SYSTEM
-- File: 05_ticket_cancellation.sql
-- Purpose: Add ticket cancellation support safely
-- Database: Supabase PostgreSQL
--
-- IMPORTANT:
-- 1. Preserve all existing ticket records.
-- 2. Existing tickets remain ACTIVE.
-- 3. Cancellation is a soft update, not deletion.
-- 4. Only ACTIVE tickets consume event capacity.
-- =========================================================

BEGIN;


-- =========================================================
-- 1. ADD TICKET STATUS
-- =========================================================

ALTER TABLE public.tickets
ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'ACTIVE';


-- =========================================================
-- 2. ADD CANCELLATION TIMESTAMP
-- =========================================================

ALTER TABLE public.tickets
ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;


-- =========================================================
-- 3. ENFORCE VALID TICKET STATUS
-- =========================================================

DO $migration$
BEGIN

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint
        WHERE conname = 'tickets_status_valid'
          AND conrelid = 'public.tickets'::pg_catalog.regclass
    ) THEN

        ALTER TABLE public.tickets
        ADD CONSTRAINT tickets_status_valid
        CHECK (status IN ('ACTIVE', 'CANCELLED'));

    END IF;

END;
$migration$;


-- =========================================================
-- 4. ENFORCE STATUS AND TIMESTAMP CONSISTENCY
-- =========================================================

DO $migration$
BEGIN

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint
        WHERE conname = 'tickets_cancellation_consistency'
          AND conrelid = 'public.tickets'::pg_catalog.regclass
    ) THEN

        ALTER TABLE public.tickets
        ADD CONSTRAINT tickets_cancellation_consistency
        CHECK (
            (status = 'ACTIVE' AND cancelled_at IS NULL)
            OR
            (status = 'CANCELLED' AND cancelled_at IS NOT NULL)
        );

    END IF;

END;
$migration$;


-- =========================================================
-- 5. INDEX ACTIVE TICKETS BY EVENT
-- =========================================================

CREATE INDEX IF NOT EXISTS idx_tickets_active_event
ON public.tickets (event_id)
WHERE status = 'ACTIVE';


COMMIT;


-- =========================================================
-- END OF TICKET CANCELLATION SCHEMA MIGRATION
-- =========================================================
