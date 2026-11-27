
-- =========================================================
-- PROJECT 74: CULTURAL EVENT TICKETING SYSTEM
-- File: 03_atomic_ticket_sale.sql
-- Purpose: Perform an atomic ticket sale
-- Database: Supabase PostgreSQL
--
-- FEATURES:
-- 1. Validate event and buyer identifiers.
-- 2. Lock the event row.
-- 3. Check whether the event has already ended.
-- 4. Count only ACTIVE tickets for capacity.
-- 5. Generate a unique ticket code.
-- 6. Insert a new ACTIVE ticket.
-- 7. Prevent overselling during concurrent purchases.
-- 8. Allow purchases before and during the event.
-- 9. Return complete ticket information.
-- =========================================================

BEGIN;


-- =========================================================
-- 1. RECREATE ATOMIC TICKET SALE FUNCTION
-- =========================================================

DROP FUNCTION IF EXISTS public.sell_ticket(UUID, UUID);


CREATE FUNCTION public.sell_ticket(
    p_event_id UUID,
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

AS $function$

DECLARE

    v_capacity INTEGER;
    v_end_datetime TIMESTAMPTZ;
    v_tickets_sold BIGINT;

    v_ticket_id UUID;
    v_ticket_code TEXT;

BEGIN

    -- =====================================================
    -- A. VALIDATE INPUT
    -- =====================================================

    IF p_event_id IS NULL THEN

        RAISE EXCEPTION 'EVENT_ID_REQUIRED'
            USING ERRCODE = '22004';

    END IF;


    IF p_buyer_id IS NULL THEN

        RAISE EXCEPTION 'BUYER_ID_REQUIRED'
            USING ERRCODE = '22004';

    END IF;


    -- =====================================================
    -- B. FIND AND LOCK EVENT
    -- =====================================================

    SELECT
        e.capacity,
        e.end_datetime

    INTO
        v_capacity,
        v_end_datetime

    FROM public.events AS e

    WHERE e.id = p_event_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION 'EVENT_NOT_FOUND'
            USING ERRCODE = 'P0002';

    END IF;


    -- =====================================================
    -- C. CHECK EVENT END TIME
    -- =====================================================

    -- Purchases are allowed before and during the event.
    -- Purchases are prohibited after the event has ended.

    IF pg_catalog.clock_timestamp() >= v_end_datetime THEN

        RAISE EXCEPTION 'EVENT_ALREADY_ENDED'
            USING ERRCODE = 'P0004';

    END IF;


    -- =====================================================
    -- D. COUNT ACTIVE TICKETS
    -- =====================================================

    SELECT
        pg_catalog.COUNT(*)

    INTO
        v_tickets_sold

    FROM public.tickets AS t

    WHERE t.event_id = p_event_id
      AND t.status = 'ACTIVE';


    -- =====================================================
    -- E. CHECK EVENT CAPACITY
    -- =====================================================

    IF v_tickets_sold >= v_capacity THEN

        RAISE EXCEPTION 'EVENT_SOLD_OUT'
            USING ERRCODE = 'P0001';

    END IF;


    -- =====================================================
    -- F. GENERATE UNIQUE TICKET CODE
    -- =====================================================

    v_ticket_code :=
        'TKT-' ||
        pg_catalog.UPPER(
            pg_catalog.REPLACE(
                pg_catalog.gen_random_uuid()::TEXT,
                '-',
                ''
            )
        );


    -- =====================================================
    -- G. INSERT NEW TICKET
    -- =====================================================

    INSERT INTO public.tickets (
        event_id,
        buyer_id,
        code,
        scanned
    )

    VALUES (
        p_event_id,
        p_buyer_id,
        v_ticket_code,
        FALSE
    )

    RETURNING id INTO v_ticket_id;


    -- =====================================================
    -- H. RETURN PURCHASED TICKET
    -- =====================================================

    RETURN QUERY

    SELECT
        v_ticket_id,
        p_event_id,
        p_buyer_id,
        v_ticket_code,
        FALSE,
        'ACTIVE'::TEXT,
        NULL::TIMESTAMPTZ;

END;

$function$;


-- =========================================================
-- 2. RESTRICT FUNCTION EXECUTION PRIVILEGES
-- =========================================================

REVOKE ALL

ON FUNCTION public.sell_ticket(UUID, UUID)

FROM PUBLIC;


REVOKE ALL

ON FUNCTION public.sell_ticket(UUID, UUID)

FROM anon, authenticated;


-- Only trusted Django backend service can execute this function.

GRANT EXECUTE

ON FUNCTION public.sell_ticket(UUID, UUID)

TO service_role;


COMMIT;


-- =========================================================
-- END OF ATOMIC TICKET SALE FUNCTION
-- =========================================================
