
-- =========================================================
-- PROJECT 74: CULTURAL EVENT TICKETING SYSTEM
-- File: 04_update_event.sql
-- Purpose: Safely update event details, dates and capacity
-- Database: Supabase PostgreSQL
--
-- FEATURES:
-- 1. Validate event identifier.
-- 2. Validate title, capacity and price.
-- 3. Validate event start and end datetimes.
-- 4. Lock the event row.
-- 5. Prevent capacity from going below ACTIVE tickets.
-- 6. Preserve existing values when parameters are NULL.
-- 7. Update event fields atomically.
-- 8. Return updated event details, including datetimes.
-- 9. Exclude CANCELLED tickets from capacity usage.
-- =========================================================

BEGIN;


-- =========================================================
-- 1. REMOVE OLD FOUR-ARGUMENT FUNCTION IF IT EXISTS
-- =========================================================

-- The previous version accepted only four arguments.
-- Remove it to prevent an outdated overloaded function
-- from remaining available alongside the six-argument version.

DROP FUNCTION IF EXISTS public.update_event(
    UUID,
    TEXT,
    INTEGER,
    NUMERIC
);


-- =========================================================
-- 2. CREATE UPDATED EVENT FUNCTION
-- =========================================================

CREATE OR REPLACE FUNCTION public.update_event(
    p_event_id UUID,
    p_title TEXT,
    p_new_capacity INTEGER,
    p_price NUMERIC,
    p_start_datetime TIMESTAMPTZ,
    p_end_datetime TIMESTAMPTZ
)

RETURNS TABLE (
    id UUID,
    title TEXT,
    capacity INTEGER,
    price NUMERIC,
    start_datetime TIMESTAMPTZ,
    end_datetime TIMESTAMPTZ
)

LANGUAGE plpgsql

SECURITY INVOKER

SET search_path = ''

AS $function$

DECLARE

    v_tickets_sold BIGINT;

    v_current_start_datetime TIMESTAMPTZ;
    v_current_end_datetime TIMESTAMPTZ;

    v_effective_start_datetime TIMESTAMPTZ;
    v_effective_end_datetime TIMESTAMPTZ;

BEGIN

    -- =====================================================
    -- A. VALIDATE EVENT IDENTIFIER
    -- =====================================================

    IF p_event_id IS NULL THEN

        RAISE EXCEPTION 'EVENT_ID_REQUIRED'
            USING ERRCODE = '22004';

    END IF;


    -- =====================================================
    -- B. VALIDATE CAPACITY
    -- =====================================================

    IF p_new_capacity IS NOT NULL
       AND p_new_capacity < 1 THEN

        RAISE EXCEPTION 'CAPACITY_MUST_BE_POSITIVE'
            USING ERRCODE = '22023';

    END IF;


    -- =====================================================
    -- C. VALIDATE TITLE
    -- =====================================================

    IF p_title IS NOT NULL
       AND pg_catalog.BTRIM(p_title) = '' THEN

        RAISE EXCEPTION 'EVENT_TITLE_REQUIRED'
            USING ERRCODE = '22023';

    END IF;


    -- =====================================================
    -- D. VALIDATE PRICE
    -- =====================================================

    IF p_price IS NOT NULL
       AND p_price < 0 THEN

        RAISE EXCEPTION 'PRICE_CANNOT_BE_NEGATIVE'
            USING ERRCODE = '22023';

    END IF;


    -- =====================================================
    -- E. LOCK EVENT ROW AND READ CURRENT DATETIMES
    -- =====================================================

    SELECT
        e.start_datetime,
        e.end_datetime

    INTO
        v_current_start_datetime,
        v_current_end_datetime

    FROM public.events AS e

    WHERE e.id = p_event_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION 'EVENT_NOT_FOUND'
            USING ERRCODE = 'P0002';

    END IF;


    -- =====================================================
    -- F. VALIDATE EFFECTIVE EVENT DATETIME RANGE
    -- =====================================================

    -- NULL parameters preserve the existing datetime values.
    -- Validate the final combination, not only supplied values.

    v_effective_start_datetime :=
        COALESCE(
            p_start_datetime,
            v_current_start_datetime
        );

    v_effective_end_datetime :=
        COALESCE(
            p_end_datetime,
            v_current_end_datetime
        );


    IF v_effective_end_datetime <= v_effective_start_datetime THEN

        RAISE EXCEPTION 'INVALID_EVENT_DATETIME_RANGE'
            USING ERRCODE = '22023';

    END IF;


    -- =====================================================
    -- G. CHECK CAPACITY AGAINST ACTIVE TICKETS
    -- =====================================================

    IF p_new_capacity IS NOT NULL THEN

        SELECT
            pg_catalog.COUNT(*)

        INTO
            v_tickets_sold

        FROM public.tickets AS t

        WHERE t.event_id = p_event_id
          AND t.status = 'ACTIVE';


        IF p_new_capacity < v_tickets_sold THEN

            RAISE EXCEPTION 'CAPACITY_BELOW_TICKETS_SOLD'
                USING ERRCODE = 'P0003';

        END IF;

    END IF;


    -- =====================================================
    -- H. UPDATE EVENT FIELDS ATOMICALLY
    -- =====================================================

    RETURN QUERY

    UPDATE public.events AS e

    SET
        title = COALESCE(p_title, e.title),

        capacity = COALESCE(
            p_new_capacity,
            e.capacity
        ),

        price = COALESCE(
            p_price,
            e.price
        ),

        start_datetime = COALESCE(
            p_start_datetime,
            e.start_datetime
        ),

        end_datetime = COALESCE(
            p_end_datetime,
            e.end_datetime
        )

    WHERE e.id = p_event_id

    RETURNING
        e.id,
        e.title,
        e.capacity,
        e.price,
        e.start_datetime,
        e.end_datetime;


END;

$function$;


-- =========================================================
-- 3. RESTRICT FUNCTION EXECUTION PRIVILEGES
-- =========================================================

REVOKE ALL

ON FUNCTION public.update_event(
    UUID,
    TEXT,
    INTEGER,
    NUMERIC,
    TIMESTAMPTZ,
    TIMESTAMPTZ
)

FROM PUBLIC;


REVOKE ALL

ON FUNCTION public.update_event(
    UUID,
    TEXT,
    INTEGER,
    NUMERIC,
    TIMESTAMPTZ,
    TIMESTAMPTZ
)

FROM anon, authenticated;


-- Only trusted backend service can call this function.

GRANT EXECUTE

ON FUNCTION public.update_event(
    UUID,
    TEXT,
    INTEGER,
    NUMERIC,
    TIMESTAMPTZ,
    TIMESTAMPTZ
)

TO service_role;


COMMIT;


-- =========================================================
-- END OF UPDATED EVENT FUNCTION
-- =========================================================
