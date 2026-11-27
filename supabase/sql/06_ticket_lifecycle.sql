
BEGIN;

-- =========================================================
-- 06: TICKET LIFECYCLE
-- Handles ticket cancellation and scanning atomically.
--
-- Lock order:
--   1. Event row
--   2. Ticket row
--
-- This keeps purchase, cancellation and scanning operations
-- consistent and prevents conflicting lifecycle actions.
-- =========================================================


-- =========================================================
-- 1. CANCEL TICKET
-- =========================================================

DROP FUNCTION IF EXISTS public.cancel_ticket(UUID, UUID);

CREATE FUNCTION public.cancel_ticket(
    p_ticket_id UUID,
    p_buyer_id UUID
)
RETURNS TABLE (
    ticket_id UUID,
    event_id UUID,
    buyer_id UUID,
    ticket_code TEXT,
    scanned BOOLEAN,
    status TEXT,
    cancelled_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_event_id UUID;
    v_ticket_event_id UUID;
    v_ticket_buyer_id UUID;
    v_ticket_code TEXT;
    v_scanned BOOLEAN;
    v_status TEXT;
    v_cancelled_at TIMESTAMPTZ;
    v_start_datetime TIMESTAMPTZ;
    v_now TIMESTAMPTZ;
BEGIN
    -- Validate required identifiers.
    IF p_ticket_id IS NULL OR p_buyer_id IS NULL THEN
        RAISE EXCEPTION 'Ticket ID and buyer ID are required.'
            USING ERRCODE = '22004';
    END IF;

    -- Resolve the event ID without locking the ticket.
    SELECT t.event_id
    INTO v_event_id
    FROM public.tickets AS t
    WHERE t.id = p_ticket_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Ticket was not found.'
            USING ERRCODE = 'P0002';
    END IF;

    -- Lock event first.
    SELECT e.start_datetime
    INTO v_start_datetime
    FROM public.events AS e
    WHERE e.id = v_event_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Event was not found.'
            USING ERRCODE = 'P0002';
    END IF;

    -- Lock ticket second.
    SELECT
        t.event_id,
        t.buyer_id,
        t.code,
        t.scanned,
        t.status,
        t.cancelled_at
    INTO
        v_ticket_event_id,
        v_ticket_buyer_id,
        v_ticket_code,
        v_scanned,
        v_status,
        v_cancelled_at
    FROM public.tickets AS t
    WHERE t.id = p_ticket_id
    FOR UPDATE;

    IF NOT FOUND OR v_ticket_event_id <> v_event_id THEN
        RAISE EXCEPTION 'Ticket was not found.'
            USING ERRCODE = 'P0002';
    END IF;

    -- Enforce ticket ownership.
    IF v_ticket_buyer_id <> p_buyer_id THEN
        RAISE EXCEPTION 'Ticket does not belong to this buyer.'
            USING ERRCODE = 'P0008';
    END IF;

    -- A cancelled ticket cannot be cancelled again.
    IF v_status = 'CANCELLED' THEN
        RAISE EXCEPTION 'Ticket has already been cancelled.'
            USING ERRCODE = 'P0007';
    END IF;

    -- A scanned ticket cannot be cancelled.
    IF v_scanned = TRUE THEN
        RAISE EXCEPTION 'A scanned ticket cannot be cancelled.'
            USING ERRCODE = 'P0006';
    END IF;

    -- Check the actual time after acquiring both locks.
    -- clock_timestamp() avoids relying on transaction start time.
    v_now := pg_catalog.clock_timestamp();

    -- Cancellation is prohibited once the event has started.
    IF v_now >= v_start_datetime THEN
        RAISE EXCEPTION 'Ticket cancellation is no longer allowed because the event has started.'
            USING ERRCODE = 'P0005';
    END IF;

    -- Soft cancellation: preserve the ticket record.
    UPDATE public.tickets AS t
    SET
        status = 'CANCELLED',
        cancelled_at = v_now
    WHERE t.id = p_ticket_id
    RETURNING
        t.event_id,
        t.buyer_id,
        t.code,
        t.scanned,
        t.status,
        t.cancelled_at
    INTO
        v_ticket_event_id,
        v_ticket_buyer_id,
        v_ticket_code,
        v_scanned,
        v_status,
        v_cancelled_at;

    RETURN QUERY
    SELECT
        p_ticket_id,
        v_ticket_event_id,
        v_ticket_buyer_id,
        v_ticket_code,
        v_scanned,
        v_status,
        v_cancelled_at;
END;
$$;


-- =========================================================
-- 2. SCAN TICKET
-- =========================================================

DROP FUNCTION IF EXISTS public.scan_ticket(TEXT);

CREATE FUNCTION public.scan_ticket(
    p_ticket_code TEXT
)
RETURNS TABLE (
    ticket_id UUID,
    event_id UUID,
    buyer_id UUID,
    ticket_code TEXT,
    scanned BOOLEAN,
    status TEXT,
    cancelled_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_ticket_id UUID;
    v_event_id UUID;
    v_ticket_event_id UUID;
    v_buyer_id UUID;
    v_ticket_code TEXT;
    v_scanned BOOLEAN;
    v_status TEXT;
    v_cancelled_at TIMESTAMPTZ;
BEGIN
    -- Validate required ticket code.
    IF p_ticket_code IS NULL OR pg_catalog.btrim(p_ticket_code) = '' THEN
        RAISE EXCEPTION 'Ticket code is required.'
            USING ERRCODE = '22004';
    END IF;

    -- Resolve ticket and event IDs without locking the ticket.
    SELECT
        t.id,
        t.event_id
    INTO
        v_ticket_id,
        v_event_id
    FROM public.tickets AS t
    WHERE t.code = p_ticket_code;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Ticket was not found.'
            USING ERRCODE = 'P0002';
    END IF;

    -- Lock event first.
    PERFORM 1
    FROM public.events AS e
    WHERE e.id = v_event_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Event was not found.'
            USING ERRCODE = 'P0002';
    END IF;

    -- Lock ticket second.
    SELECT
        t.event_id,
        t.buyer_id,
        t.code,
        t.scanned,
        t.status,
        t.cancelled_at
    INTO
        v_ticket_event_id,
        v_buyer_id,
        v_ticket_code,
        v_scanned,
        v_status,
        v_cancelled_at
    FROM public.tickets AS t
    WHERE t.id = v_ticket_id
    FOR UPDATE;

    IF NOT FOUND OR v_ticket_event_id <> v_event_id
       OR v_ticket_code <> p_ticket_code THEN
        RAISE EXCEPTION 'Ticket was not found.'
            USING ERRCODE = 'P0002';
    END IF;

    -- Cancelled tickets cannot be scanned.
    IF v_status = 'CANCELLED' THEN
        RAISE EXCEPTION 'A cancelled ticket cannot be scanned.'
            USING ERRCODE = 'P0007';
    END IF;

    -- A ticket can only be scanned once.
    IF v_scanned = TRUE THEN
        RAISE EXCEPTION 'Ticket has already been scanned.'
            USING ERRCODE = 'P0006';
    END IF;

    -- Mark ticket as scanned.
    UPDATE public.tickets AS t
    SET scanned = TRUE
    WHERE t.id = v_ticket_id
    RETURNING
        t.event_id,
        t.buyer_id,
        t.code,
        t.scanned,
        t.status,
        t.cancelled_at
    INTO
        v_ticket_event_id,
        v_buyer_id,
        v_ticket_code,
        v_scanned,
        v_status,
        v_cancelled_at;

    RETURN QUERY
    SELECT
        v_ticket_id,
        v_ticket_event_id,
        v_buyer_id,
        v_ticket_code,
        v_scanned,
        v_status,
        v_cancelled_at;
END;
$$;


-- =========================================================
-- 3. FUNCTION PERMISSIONS
-- Only the backend service role may execute these functions.
-- =========================================================

REVOKE ALL ON FUNCTION public.cancel_ticket(UUID, UUID)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.scan_ticket(TEXT)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.cancel_ticket(UUID, UUID)
TO service_role;

GRANT EXECUTE ON FUNCTION public.scan_ticket(TEXT)
TO service_role;


COMMIT;
