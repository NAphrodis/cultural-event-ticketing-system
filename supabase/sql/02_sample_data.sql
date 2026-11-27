
-- =========================================================
-- PROJECT 74: CULTURAL EVENT TICKETING SYSTEM
-- File: 02_sample_data.sql
-- Purpose: Safely insert sample records without modifying
--          existing database records.
-- Database: Supabase PostgreSQL
--
-- Sample records:
-- 10 Events
-- 10 Tickets
--
-- Safety:
-- 1. Never updates or deletes existing records.
-- 2. Skips records that already exist and match exactly.
-- 3. Stops if an existing ID contains different data.
-- 4. Stops if a ticket code belongs to another ticket.
-- 5. Rolls back the entire transaction if validation fails.
--
-- Timezone: Africa/Kigali (UTC+02:00)
-- =========================================================

BEGIN;

DO $$

DECLARE
    -- Replace this placeholder with the existing
    -- Supabase Auth buyer UUID.
    v_buyer_id UUID := '<36d7bd42-4fec-4062-82f7-1fbc62c695bc>';

BEGIN

    -- =====================================================
    -- 1. VERIFY BUYER
    -- =====================================================

    IF NOT EXISTS (
        SELECT 1
        FROM auth.users
        WHERE id = v_buyer_id
    ) THEN
        RAISE EXCEPTION
            'Buyer ID does not exist in Supabase Auth.';
    END IF;


    -- =====================================================
    -- 2. INSERT SAMPLE EVENTS SAFELY
    -- =====================================================

    INSERT INTO public.events (
        id,
        title,
        capacity,
        price,
        start_datetime,
        end_datetime
    )
    VALUES

    (
        'e0000000-0000-4000-8000-000000000001',
        'Kigali Cultural Heritage Festival',
        500,
        5000.00,
        '2026-12-22 09:00:00+02:00',
        '2026-12-24 21:00:00+02:00'
    ),

    (
        'e0000000-0000-4000-8000-000000000002',
        'Intore Traditional Dance Night',
        200,
        3000.00,
        '2026-12-20 18:00:00+02:00',
        '2026-12-20 23:00:00+02:00'
    ),

    (
        'e0000000-0000-4000-8000-000000000003',
        'Rwandan Traditional Music Showcase',
        150,
        2500.00,
        '2027-01-08 16:00:00+02:00',
        '2027-01-08 22:00:00+02:00'
    ),

    (
        'e0000000-0000-4000-8000-000000000004',
        'Rwanda Cultural Food Festival',
        300,
        4000.00,
        '2026-12-27 10:00:00+02:00',
        '2026-12-28 19:00:00+02:00'
    ),

    (
        'e0000000-0000-4000-8000-000000000005',
        'Imigongo Art Exhibition',
        100,
        2000.00,
        '2026-12-17 09:00:00+02:00',
        '2026-12-19 18:00:00+02:00'
    ),

    (
        'e0000000-0000-4000-8000-000000000006',
        'Traditional Rwandan Wedding Exhibition',
        250,
        3500.00,
        '2027-01-12 09:00:00+02:00',
        '2027-01-14 18:00:00+02:00'
    ),

    (
        'e0000000-0000-4000-8000-000000000007',
        'Rwanda Cultural Storytelling Evening',
        120,
        1500.00,
        '2026-12-30 17:00:00+02:00',
        '2026-12-30 21:00:00+02:00'
    ),

    (
        'e0000000-0000-4000-8000-000000000008',
        'African Drumming and Dance Festival',
        400,
        4500.00,
        '2026-12-05 10:00:00+02:00',
        '2026-12-07 18:00:00+02:00'
    ),

    (
        'e0000000-0000-4000-8000-000000000009',
        'Rwandan Traditional Crafts Fair',
        180,
        2500.00,
        '2027-01-03 08:00:00+02:00',
        '2027-01-05 17:00:00+02:00'
    ),

    (
        'e0000000-0000-4000-8000-000000000010',
        'Cultural Heritage and History Exhibition',
        220,
        3000.00,
        '2026-12-12 08:30:00+02:00',
        '2026-12-15 17:00:00+02:00'
    )

    ON CONFLICT DO NOTHING;


    -- =====================================================
    -- 3. VERIFY ALL SAMPLE EVENTS
    -- =====================================================

    IF EXISTS (
        SELECT 1
        FROM (
            VALUES
            ('e0000000-0000-4000-8000-000000000001'::uuid,
             'Kigali Cultural Heritage Festival'::text, 500,
             5000.00::numeric,
             '2026-12-22 09:00:00+02:00'::timestamptz,
             '2026-12-24 21:00:00+02:00'::timestamptz),

            ('e0000000-0000-4000-8000-000000000002'::uuid,
             'Intore Traditional Dance Night', 200, 3000.00,
             '2026-12-20 18:00:00+02:00'::timestamptz,
             '2026-12-20 23:00:00+02:00'::timestamptz),

            ('e0000000-0000-4000-8000-000000000003'::uuid,
             'Rwandan Traditional Music Showcase', 150, 2500.00,
             '2027-01-08 16:00:00+02:00'::timestamptz,
             '2027-01-08 22:00:00+02:00'::timestamptz),

            ('e0000000-0000-4000-8000-000000000004'::uuid,
             'Rwanda Cultural Food Festival', 300, 4000.00,
             '2026-12-27 10:00:00+02:00'::timestamptz,
             '2026-12-28 19:00:00+02:00'::timestamptz),

            ('e0000000-0000-4000-8000-000000000005'::uuid,
             'Imigongo Art Exhibition', 100, 2000.00,
             '2026-12-17 09:00:00+02:00'::timestamptz,
             '2026-12-19 18:00:00+02:00'::timestamptz),

            ('e0000000-0000-4000-8000-000000000006'::uuid,
             'Traditional Rwandan Wedding Exhibition', 250, 3500.00,
             '2027-01-12 09:00:00+02:00'::timestamptz,
             '2027-01-14 18:00:00+02:00'::timestamptz),

            ('e0000000-0000-4000-8000-000000000007'::uuid,
             'Rwanda Cultural Storytelling Evening', 120, 1500.00,
             '2026-12-30 17:00:00+02:00'::timestamptz,
             '2026-12-30 21:00:00+02:00'::timestamptz),

            ('e0000000-0000-4000-8000-000000000008'::uuid,
             'African Drumming and Dance Festival', 400, 4500.00,
             '2026-12-05 10:00:00+02:00'::timestamptz,
             '2026-12-07 18:00:00+02:00'::timestamptz),

            ('e0000000-0000-4000-8000-000000000009'::uuid,
             'Rwandan Traditional Crafts Fair', 180, 2500.00,
             '2027-01-03 08:00:00+02:00'::timestamptz,
             '2027-01-05 17:00:00+02:00'::timestamptz),

            ('e0000000-0000-4000-8000-000000000010'::uuid,
             'Cultural Heritage and History Exhibition', 220, 3000.00,
             '2026-12-12 08:30:00+02:00'::timestamptz,
             '2026-12-15 17:00:00+02:00'::timestamptz)
        ) AS s(id, title, capacity, price, start_datetime, end_datetime)

        LEFT JOIN public.events e ON e.id = s.id

        WHERE
            e.id IS NULL
            OR e.title IS DISTINCT FROM s.title
            OR e.capacity IS DISTINCT FROM s.capacity
            OR e.price IS DISTINCT FROM s.price
            OR e.start_datetime IS DISTINCT FROM s.start_datetime
            OR e.end_datetime IS DISTINCT FROM s.end_datetime
    ) THEN
        RAISE EXCEPTION
            'Sample event conflict detected. Existing records were not modified.';
    END IF;


    -- =====================================================
    -- 4. INSERT SAMPLE TICKETS SAFELY
    -- =====================================================

    INSERT INTO public.tickets (
        id,
        event_id,
        buyer_id,
        code,
        scanned
    )
    VALUES

    (
        'a0000000-0000-4000-8000-000000000001',
        'e0000000-0000-4000-8000-000000000001',
        v_buyer_id,
        'SAMPLE-KCHF-001',
        FALSE
    ),

    (
        'a0000000-0000-4000-8000-000000000002',
        'e0000000-0000-4000-8000-000000000001',
        v_buyer_id,
        'SAMPLE-KCHF-002',
        FALSE
    ),

    (
        'a0000000-0000-4000-8000-000000000003',
        'e0000000-0000-4000-8000-000000000002',
        v_buyer_id,
        'SAMPLE-INT-001',
        FALSE
    ),

    (
        'a0000000-0000-4000-8000-000000000004',
        'e0000000-0000-4000-8000-000000000002',
        v_buyer_id,
        'SAMPLE-INT-002',
        FALSE
    ),

    (
        'a0000000-0000-4000-8000-000000000005',
        'e0000000-0000-4000-8000-000000000003',
        v_buyer_id,
        'SAMPLE-MUSIC-001',
        FALSE
    ),

    (
        'a0000000-0000-4000-8000-000000000006',
        'e0000000-0000-4000-8000-000000000004',
        v_buyer_id,
        'SAMPLE-FOOD-001',
        FALSE
    ),

    (
        'a0000000-0000-4000-8000-000000000007',
        'e0000000-0000-4000-8000-000000000005',
        v_buyer_id,
        'SAMPLE-ART-001',
        FALSE
    ),

    (
        'a0000000-0000-4000-8000-000000000008',
        'e0000000-0000-4000-8000-000000000006',
        v_buyer_id,
        'SAMPLE-WEDDING-001',
        FALSE
    ),

    (
        'a0000000-0000-4000-8000-000000000009',
        'e0000000-0000-4000-8000-000000000007',
        v_buyer_id,
        'SAMPLE-STORY-001',
        FALSE
    ),

    (
        'a0000000-0000-4000-8000-000000000010',
        'e0000000-0000-4000-8000-000000000008',
        v_buyer_id,
        'SAMPLE-DRUM-001',
        FALSE
    )

    ON CONFLICT DO NOTHING;


    -- =====================================================
    -- 5. VERIFY ALL SAMPLE TICKETS
    -- =====================================================

    IF EXISTS (
        SELECT 1
        FROM (
            VALUES
            ('a0000000-0000-4000-8000-000000000001'::uuid,
             'e0000000-0000-4000-8000-000000000001'::uuid,
             'SAMPLE-KCHF-001'::text),

            ('a0000000-0000-4000-8000-000000000002'::uuid,
             'e0000000-0000-4000-8000-000000000001'::uuid,
             'SAMPLE-KCHF-002'),

            ('a0000000-0000-4000-8000-000000000003'::uuid,
             'e0000000-0000-4000-8000-000000000002'::uuid,
             'SAMPLE-INT-001'),

            ('a0000000-0000-4000-8000-000000000004'::uuid,
             'e0000000-0000-4000-8000-000000000002'::uuid,
             'SAMPLE-INT-002'),

            ('a0000000-0000-4000-8000-000000000005'::uuid,
             'e0000000-0000-4000-8000-000000000003'::uuid,
             'SAMPLE-MUSIC-001'),

            ('a0000000-0000-4000-8000-000000000006'::uuid,
             'e0000000-0000-4000-8000-000000000004'::uuid,
             'SAMPLE-FOOD-001'),

            ('a0000000-0000-4000-8000-000000000007'::uuid,
             'e0000000-0000-4000-8000-000000000005'::uuid,
             'SAMPLE-ART-001'),

            ('a0000000-0000-4000-8000-000000000008'::uuid,
             'e0000000-0000-4000-8000-000000000006'::uuid,
             'SAMPLE-WEDDING-001'),

            ('a0000000-0000-4000-8000-000000000009'::uuid,
             'e0000000-0000-4000-8000-000000000007'::uuid,
             'SAMPLE-STORY-001'),

            ('a0000000-0000-4000-8000-000000000010'::uuid,
             'e0000000-0000-4000-8000-000000000008'::uuid,
             'SAMPLE-DRUM-001')
        ) AS s(id, event_id, code)

        LEFT JOIN public.tickets t ON t.id = s.id

        WHERE
            t.id IS NULL
            OR t.event_id IS DISTINCT FROM s.event_id
            OR t.buyer_id IS DISTINCT FROM v_buyer_id
            OR t.code IS DISTINCT FROM s.code
            OR t.scanned IS DISTINCT FROM FALSE
    ) THEN
        RAISE EXCEPTION
            'Sample ticket conflict detected. Existing records were not modified.';
    END IF;


    RAISE NOTICE
        'Sample data validation successful: 10 events and 10 tickets verified.';

END $$;

COMMIT;


-- =========================================================
-- END OF SAFE SAMPLE DATA SCRIPT
-- =========================================================
