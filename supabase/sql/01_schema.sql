
-- =========================================================
-- PROJECT 74: CULTURAL EVENT TICKETING SYSTEM
-- File: 01_schema.sql
-- Purpose: Create the required database tables and constraints
-- Database: Supabase PostgreSQL
-- =========================================================

BEGIN;

-- =========================================================
-- 1. EVENTS TABLE
-- =========================================================

CREATE TABLE public.events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    title TEXT NOT NULL,

    capacity INTEGER NOT NULL,

    price NUMERIC(10, 2) NOT NULL,

    image_url TEXT,

    start_datetime TIMESTAMPTZ NOT NULL,

    end_datetime TIMESTAMPTZ NOT NULL,

    CONSTRAINT events_title_not_blank
        CHECK (CHAR_LENGTH(BTRIM(title)) > 0),

    CONSTRAINT events_capacity_positive
        CHECK (capacity > 0),

    CONSTRAINT events_price_non_negative
        CHECK (price >= 0),

    CONSTRAINT events_valid_datetime_range
        CHECK (end_datetime > start_datetime)
);


-- =========================================================
-- 2. TICKETS TABLE
-- =========================================================

CREATE TABLE public.tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    event_id UUID NOT NULL,

    buyer_id UUID NOT NULL,

    code TEXT NOT NULL,

    scanned BOOLEAN NOT NULL DEFAULT FALSE,

    CONSTRAINT tickets_event_fk
        FOREIGN KEY (event_id)
        REFERENCES public.events(id)
        ON DELETE RESTRICT,

    CONSTRAINT tickets_buyer_fk
        FOREIGN KEY (buyer_id)
        REFERENCES auth.users(id)
        ON DELETE RESTRICT,

    CONSTRAINT tickets_code_unique
        UNIQUE (code),

    CONSTRAINT tickets_code_not_blank
        CHECK (CHAR_LENGTH(BTRIM(code)) > 0)
);


-- =========================================================
-- 3. INDEXES
-- =========================================================

CREATE INDEX tickets_event_id_idx
    ON public.tickets(event_id);

CREATE INDEX tickets_buyer_id_idx
    ON public.tickets(buyer_id);


-- =========================================================
-- 4. DATABASE SECURITY
-- =========================================================

ALTER TABLE public.events
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.tickets
    ENABLE ROW LEVEL SECURITY;

-- Only the trusted Django backend will access these tables.
REVOKE ALL PRIVILEGES
    ON TABLE public.events, public.tickets
    FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
    ON TABLE public.events, public.tickets
    TO service_role;


COMMIT;


-- =========================================================
-- END OF SCHEMA
-- =========================================================
