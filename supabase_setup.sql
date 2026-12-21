-- ============================================================================
-- Om Medical Store — Secure Supabase Setup Script (RPC + pgcrypto + RLS)
-- Paste this ENTIRE script into Supabase -> SQL Editor -> New Query -> Run
-- Safe to re-run (uses IF NOT EXISTS / OR REPLACE / ON CONFLICT DO NOTHING).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Users (Owner & Field Representatives)
CREATE TABLE IF NOT EXISTS users (
    id              TEXT PRIMARY KEY,
    full_name       TEXT NOT NULL,
    username        TEXT NOT NULL UNIQUE,
    phone           TEXT NOT NULL UNIQUE,
    password_hash   TEXT NOT NULL,
    role            TEXT NOT NULL CHECK (role IN ('owner', 'rep')),
    territory       TEXT DEFAULT '',
    is_active       BOOLEAN NOT NULL DEFAULT true,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Server-side Login Sessions (no password hash ever leaves the DB)
CREATE TABLE IF NOT EXISTS app_sessions (
    token           TEXT PRIMARY KEY,
    user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at      TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '30 days'),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Partner Stores / Chemists
CREATE TABLE IF NOT EXISTS partner_stores (
    id              TEXT PRIMARY KEY,
    store_name      TEXT NOT NULL,
    contact_person  TEXT NOT NULL,
    phone           TEXT NOT NULL,
    area            TEXT NOT NULL,
    address         TEXT NOT NULL,
    dl_number       TEXT DEFAULT '',
    gstin           TEXT DEFAULT '',
    credit_limit    NUMERIC(12,2) NOT NULL DEFAULT 50000.00,
    assigned_rep_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    is_active       BOOLEAN NOT NULL DEFAULT true,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Medicines / Inventory
CREATE TABLE IF NOT EXISTS medicines (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    composition     TEXT DEFAULT '',
    manufacturer    TEXT NOT NULL,
    category        TEXT NOT NULL,
    pack_size       TEXT NOT NULL,
    batch_number    TEXT DEFAULT '',
    expiry_date     TEXT DEFAULT '',
    mrp             NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (mrp >= 0),
    ptr_rate        NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (ptr_rate >= 0),
    gst_percent     NUMERIC(5,2) NOT NULL DEFAULT 12.0 CHECK (gst_percent >= 0),
    scheme_note     TEXT DEFAULT '',
    stock_qty       INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
    reorder_level   INTEGER NOT NULL DEFAULT 20,
    is_active       BOOLEAN NOT NULL DEFAULT true,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Orders
CREATE TABLE IF NOT EXISTS orders (
    id              TEXT PRIMARY KEY,
    store_id        TEXT NOT NULL REFERENCES partner_stores(id),
    booked_by_id    TEXT NOT NULL REFERENCES users(id),
    status          TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'confirmed', 'dispatched', 'delivered', 'cancelled')),
    payment_mode    TEXT NOT NULL DEFAULT 'credit'
                    CHECK (payment_mode IN ('credit', 'upi', 'cash', 'cheque')),
    subtotal        NUMERIC(12,2) NOT NULL DEFAULT 0,
    discount_pct    NUMERIC(5,2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
    gst_amount      NUMERIC(12,2) NOT NULL DEFAULT 0,
    net_total       NUMERIC(12,2) NOT NULL DEFAULT 0,
    expected_date   TEXT DEFAULT '',
    notes           TEXT DEFAULT '',
    items_json      JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Store Settings
CREATE TABLE IF NOT EXISTS store_settings (
    id              INTEGER PRIMARY KEY CHECK (id = 1),
    name            TEXT NOT NULL DEFAULT 'Om Medical Store',
    tagline         TEXT DEFAULT 'Wholesale & Field Order Booking',
    phone           TEXT DEFAULT '+91 98200 11223',
    address         TEXT DEFAULT 'Main Market Road, Near City Hospital',
    dl_number       TEXT DEFAULT 'MH-THN-123456',
    gstin           TEXT DEFAULT '27AABCO1234F1Z5',
    next_order_num  INTEGER NOT NULL DEFAULT 1006,
    show_demo_creds BOOLEAN NOT NULL DEFAULT true,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_orders_store ON orders(store_id);
CREATE INDEX IF NOT EXISTS idx_orders_rep ON orders(booked_by_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_medicines_name ON medicines(name);
CREATE INDEX IF NOT EXISTS idx_partner_stores_area ON partner_stores(area);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON app_sessions(expires_at);

-- Lock down ALL tables directly via RLS (access ONLY through checked RPCs below)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE medicines ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE store_settings ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- Helper: Verify session token & return active user
-- ============================================================================
CREATE OR REPLACE FUNCTION oms_require_user(p_token TEXT)
RETURNS users
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_user users;
BEGIN
    IF p_token IS NULL OR length(trim(p_token)) = 0 THEN
        RAISE EXCEPTION 'Unauthorized: missing session token';
    END IF;

    SELECT u.* INTO v_user
    FROM app_sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = p_token
      AND s.expires_at > now()
      AND u.is_active = true;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Unauthorized: invalid or expired session';
    END IF;

    RETURN v_user;
END;
$$;

-- Helper: Safe public user JSON (never exposes password_hash)
CREATE OR REPLACE FUNCTION oms_user_json(u users)
RETURNS JSONB
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT jsonb_build_object(
        'id', u.id,
        'name', u.full_name,
        'username', u.username,
        'phone', u.phone,
        'role', u.role,
        'territory', COALESCE(u.territory, ''),
        'active', u.is_active
    );
$$;

-- ============================================================================
-- Auth RPCs
-- ============================================================================
CREATE OR REPLACE FUNCTION oms_login(p_identifier TEXT, p_password TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_ident TEXT := lower(trim(COALESCE(p_identifier, '')));
    v_digits TEXT := regexp_replace(v_ident, '\D', '', 'g');
    v_user users;
    v_token TEXT;
BEGIN
    SELECT * INTO v_user
    FROM users
    WHERE lower(username) = v_ident
       OR (length(v_digits) >= 6 AND regexp_replace(phone, '\D', '', 'g') = v_digits)
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'error', 'Invalid Login ID / phone or password.');
    END IF;

    IF v_user.password_hash <> crypt(COALESCE(p_password, ''), v_user.password_hash) THEN
        RETURN jsonb_build_object('ok', false, 'error', 'Invalid Login ID / phone or password.');
    END IF;

    IF NOT v_user.is_active THEN
        RETURN jsonb_build_object('ok', false, 'error', 'This account is paused by the owner.');
    END IF;

    -- Clean expired sessions occasionally
    DELETE FROM app_sessions WHERE expires_at < now();

    v_token := encode(gen_random_bytes(32), 'hex');
    INSERT INTO app_sessions (token, user_id, expires_at)
    VALUES (v_token, v_user.id, now() + interval '30 days');

    RETURN jsonb_build_object(
        'ok', true,
        'token', v_token,
        'user', oms_user_json(v_user)
    );
END;
$$;

CREATE OR REPLACE FUNCTION oms_logout(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
    DELETE FROM app_sessions WHERE token = p_token;
    RETURN jsonb_build_object('ok', true);
END;
$$;

-- Public login-screen metadata (store name & demo hint toggle only)
CREATE OR REPLACE FUNCTION oms_get_public_info()
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
    SELECT jsonb_build_object(
        'name', name,
        'tagline', tagline,
        'showDemoCreds', show_demo_creds
    )
    FROM store_settings
    WHERE id = 1;
$$;

-- Full authenticated state snapshot (role-scoped!)
CREATE OR REPLACE FUNCTION oms_get_state(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_user users := oms_require_user(p_token);
    v_settings store_settings;
    v_users JSONB;
    v_stores JSONB;
    v_meds JSONB;
    v_orders JSONB;
BEGIN
    SELECT * INTO v_settings FROM store_settings WHERE id = 1;

    IF v_user.role = 'owner' THEN
        SELECT COALESCE(jsonb_agg(oms_user_json(u) ORDER BY u.role DESC, u.full_name), '[]'::jsonb)
        INTO v_users FROM users u;
    ELSE
        -- Reps only see their own user record + owner name for slips
        SELECT COALESCE(jsonb_agg(oms_user_json(u)), '[]'::jsonb)
        INTO v_users FROM users u WHERE u.id = v_user.id OR u.role = 'owner';
    END IF;

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', s.id,
        'name', s.store_name,
        'contact', s.contact_person,
        'phone', s.phone,
        'area', s.area,
        'address', s.address,
        'dlNumber', COALESCE(s.dl_number, ''),
        'gstin', COALESCE(s.gstin, ''),
        'creditLimit', s.credit_limit,
        'repId', COALESCE(s.assigned_rep_id, ''),
        'active', s.is_active
    ) ORDER BY s.store_name), '[]'::jsonb)
    INTO v_stores FROM partner_stores s WHERE s.is_active = true;

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', m.id,
        'name', m.name,
        'composition', COALESCE(m.composition, ''),
        'manufacturer', m.manufacturer,
        'category', m.category,
        'packSize', m.pack_size,
        'batch', COALESCE(m.batch_number, ''),
        'expiry', COALESCE(m.expiry_date, ''),
        'mrp', m.mrp,
        'rate', m.ptr_rate,
        'gst', m.gst_percent,
        'scheme', COALESCE(m.scheme_note, ''),
        'stock', m.stock_qty,
        'reorderLevel', m.reorder_level
    ) ORDER BY m.name), '[]'::jsonb)
    INTO v_meds FROM medicines m WHERE m.is_active = true;

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', o.id,
        'storeId', o.store_id,
        'bookedById', o.booked_by_id,
        'status', o.status,
        'paymentMode', o.payment_mode,
        'subtotal', o.subtotal,
        'discountPct', o.discount_pct,
        'discountAmount', o.discount_amount,
        'gstAmount', o.gst_amount,
        'netTotal', o.net_total,
        'expectedDate', COALESCE(o.expected_date, ''),
        'notes', COALESCE(o.notes, ''),
        'items', o.items_json,
        'createdAt', o.created_at,
        'updatedAt', o.updated_at
    ) ORDER BY o.created_at DESC), '[]'::jsonb)
    INTO v_orders
    FROM orders o
    WHERE v_user.role = 'owner' OR o.booked_by_id = v_user.id;

    RETURN jsonb_build_object(
        'ok', true,
        'user', oms_user_json(v_user),
        'storeInfo', jsonb_build_object(
            'name', v_settings.name,
            'tagline', COALESCE(v_settings.tagline, ''),
            'phone', COALESCE(v_settings.phone, ''),
            'address', COALESCE(v_settings.address, ''),
            'dlNumber', COALESCE(v_settings.dl_number, ''),
            'gstin', COALESCE(v_settings.gstin, '')
        ),
        'showDemoCreds', v_settings.show_demo_creds,
        'nextOrderNum', v_settings.next_order_num,
        'users', v_users,
        'partnerStores', v_stores,
        'medicines', v_meds,
        'orders', v_orders
    );
END;
$$;

-- ============================================================================
-- Order RPCs (atomic stock check & deduction!)
-- ============================================================================
CREATE OR REPLACE FUNCTION oms_create_order(
    p_token TEXT,
    p_store_id TEXT,
    p_payment_mode TEXT,
    p_discount_pct NUMERIC,
    p_expected_date TEXT,
    p_notes TEXT,
    p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_user users := oms_require_user(p_token);
    v_disc NUMERIC := GREATEST(0, LEAST(100, COALESCE(p_discount_pct, 0)));
    v_next_num INTEGER;
    v_order_id TEXT;
    v_item JSONB;
    v_med medicines;
    v_qty INTEGER;
    v_free INTEGER;
    v_line_sub NUMERIC(12,2);
    v_line_gst NUMERIC(12,2);
    v_subtotal NUMERIC(12,2) := 0;
    v_gst_total NUMERIC(12,2) := 0;
    v_disc_amt NUMERIC(12,2);
    v_net NUMERIC(12,2);
    v_out_items JSONB := '[]'::jsonb;
    v_scheme_buy INTEGER;
    v_scheme_free INTEGER;
    v_m TEXT[];
    v_status TEXT;
BEGIN
    IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
        RETURN jsonb_build_object('ok', false, 'error', 'Order cart is empty.');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM partner_stores WHERE id = p_store_id AND is_active = true) THEN
        RETURN jsonb_build_object('ok', false, 'error', 'Selected partner store not found.');
    END IF;

    -- Lock & validate each medicine stock atomically
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_qty := GREATEST(0, COALESCE((v_item->>'qty')::INTEGER, 0));
        IF v_qty <= 0 THEN CONTINUE; END IF;

        SELECT * INTO v_med FROM medicines WHERE id = v_item->>'medicineId' AND is_active = true FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Medicine not found: %', v_item->>'medicineId';
        END IF;
        IF v_med.stock_qty < v_qty THEN
            RAISE EXCEPTION 'Only % units left for %', v_med.stock_qty, v_med.name;
        END IF;

        v_free := 0;
        v_m := regexp_match(COALESCE(v_med.scheme_note, ''), '(\d+)\s*\+\s*(\d+)');
        IF v_m IS NOT NULL THEN
            v_scheme_buy := v_m[1]::INTEGER;
            v_scheme_free := v_m[2]::INTEGER;
            IF v_scheme_buy > 0 AND v_scheme_free > 0 THEN
                v_free := (v_qty / v_scheme_buy) * v_scheme_free;
            END IF;
        END IF;

        v_line_sub := round(v_med.ptr_rate * v_qty, 2);
        v_line_gst := round(v_line_sub * (1 - v_disc / 100.0) * (v_med.gst_percent / 100.0), 2);
        v_subtotal := v_subtotal + v_line_sub;
        v_gst_total := v_gst_total + v_line_gst;

        UPDATE medicines SET stock_qty = stock_qty - v_qty, updated_at = now() WHERE id = v_med.id;

        v_out_items := v_out_items || jsonb_build_array(jsonb_build_object(
            'medicineId', v_med.id,
            'name', v_med.name,
            'packSize', v_med.pack_size,
            'qty', v_qty,
            'freeQty', v_free,
            'rate', v_med.ptr_rate,
            'gst', v_med.gst_percent,
            'lineSubtotal', v_line_sub,
            'lineGst', v_line_gst
        ));
    END LOOP;

    IF jsonb_array_length(v_out_items) = 0 THEN
        RETURN jsonb_build_object('ok', false, 'error', 'No valid items in order.');
    END IF;

    UPDATE store_settings
    SET next_order_num = next_order_num + 1, updated_at = now()
    WHERE id = 1
    RETURNING next_order_num - 1 INTO v_next_num;

    v_order_id := 'OMS-' || to_char(now(), 'YYYY') || '-' || v_next_num::TEXT;
    v_disc_amt := round(v_subtotal * (v_disc / 100.0), 2);
    v_net := round(v_subtotal - v_disc_amt + v_gst_total, 2);
    v_status := CASE WHEN v_user.role = 'owner' THEN 'confirmed' ELSE 'pending' END;

    INSERT INTO orders (
        id, store_id, booked_by_id, status, payment_mode,
        subtotal, discount_pct, discount_amount, gst_amount, net_total,
        expected_date, notes, items_json
    ) VALUES (
        v_order_id, p_store_id, v_user.id, v_status,
        CASE WHEN p_payment_mode IN ('credit','upi','cash','cheque') THEN p_payment_mode ELSE 'credit' END,
        v_subtotal, v_disc, v_disc_amt, v_gst_total, v_net,
        COALESCE(p_expected_date, ''), COALESCE(trim(p_notes), ''), v_out_items
    );

    RETURN jsonb_build_object('ok', true, 'orderId', v_order_id, 'status', v_status);
END;
$$;

CREATE OR REPLACE FUNCTION oms_update_order_status(p_token TEXT, p_order_id TEXT, p_new_status TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_user users := oms_require_user(p_token);
    v_order orders;
    v_item JSONB;
BEGIN
    IF p_new_status NOT IN ('pending','confirmed','dispatched','delivered','cancelled') THEN
        RETURN jsonb_build_object('ok', false, 'error', 'Invalid status.');
    END IF;

    SELECT * INTO v_order FROM orders WHERE id = p_order_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'error', 'Order not found.');
    END IF;

    IF v_user.role <> 'owner' THEN
        IF NOT (v_order.booked_by_id = v_user.id AND v_order.status = 'pending' AND p_new_status = 'cancelled') THEN
            RETURN jsonb_build_object('ok', false, 'error', 'Only the owner can update this order status.');
        END IF;
    END IF;

    IF v_order.status = p_new_status THEN
        RETURN jsonb_build_object('ok', true);
    END IF;

    -- Restore stock when cancelling a non-cancelled order
    IF p_new_status = 'cancelled' AND v_order.status <> 'cancelled' THEN
        FOR v_item IN SELECT * FROM jsonb_array_elements(v_order.items_json)
        LOOP
            UPDATE medicines
            SET stock_qty = stock_qty + COALESCE((v_item->>'qty')::INTEGER, 0), updated_at = now()
            WHERE id = v_item->>'medicineId';
        END LOOP;
    END IF;

    UPDATE orders SET status = p_new_status, updated_at = now() WHERE id = p_order_id;
    RETURN jsonb_build_object('ok', true);
END;
$$;

-- ============================================================================
-- Medicine RPCs (Owner Only)
-- ============================================================================
CREATE OR REPLACE FUNCTION oms_save_medicine(p_token TEXT, p_med JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_user users := oms_require_user(p_token);
    v_id TEXT;
BEGIN
    IF v_user.role <> 'owner' THEN
        RETURN jsonb_build_object('ok', false, 'error', 'Only the owner can edit medicines.');
    END IF;

    v_id := COALESCE(NULLIF(trim(p_med->>'id'), ''), 'med-' || encode(gen_random_bytes(4), 'hex'));

    INSERT INTO medicines (
        id, name, composition, manufacturer, category, pack_size,
        batch_number, expiry_date, mrp, ptr_rate, gst_percent, scheme_note,
        stock_qty, reorder_level, is_active, updated_at
    ) VALUES (
        v_id,
        trim(p_med->>'name'),
        COALESCE(trim(p_med->>'composition'), ''),
        trim(p_med->>'manufacturer'),
        COALESCE(trim(p_med->>'category'), 'General'),
        trim(p_med->>'packSize'),
        COALESCE(trim(p_med->>'batch'), ''),
        COALESCE(trim(p_med->>'expiry'), ''),
        GREATEST(0, COALESCE((p_med->>'mrp')::NUMERIC, 0)),
        GREATEST(0, COALESCE((p_med->>'rate')::NUMERIC, 0)),
        GREATEST(0, COALESCE((p_med->>'gst')::NUMERIC, 12)),
        COALESCE(trim(p_med->>'scheme'), ''),
        GREATEST(0, COALESCE((p_med->>'stock')::INTEGER, 0)),
        GREATEST(0, COALESCE((p_med->>'reorderLevel')::INTEGER, 20)),
        true,
        now()
    )
    ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        composition = EXCLUDED.composition,
        manufacturer = EXCLUDED.manufacturer,
        category = EXCLUDED.category,
        pack_size = EXCLUDED.pack_size,
        batch_number = EXCLUDED.batch_number,
        expiry_date = EXCLUDED.expiry_date,
        mrp = EXCLUDED.mrp,
        ptr_rate = EXCLUDED.ptr_rate,
        gst_percent = EXCLUDED.gst_percent,
        scheme_note = EXCLUDED.scheme_note,
        stock_qty = EXCLUDED.stock_qty,
        reorder_level = EXCLUDED.reorder_level,
        is_active = true,
        updated_at = now();

    RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION oms_adjust_stock(p_token TEXT, p_med_id TEXT, p_delta INTEGER)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_user users := oms_require_user(p_token);
    v_stock INTEGER;
BEGIN
    IF v_user.role <> 'owner' THEN
        RETURN jsonb_build_object('ok', false, 'error', 'Only the owner can adjust stock.');
    END IF;
    UPDATE medicines
    SET stock_qty = GREATEST(0, stock_qty + p_delta), updated_at = now()
    WHERE id = p_med_id
    RETURNING stock_qty INTO v_stock;
    RETURN jsonb_build_object('ok', true, 'stock', v_stock);
END;
$$;

CREATE OR REPLACE FUNCTION oms_delete_medicine(p_token TEXT, p_med_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_user users := oms_require_user(p_token);
BEGIN
    IF v_user.role <> 'owner' THEN
        RETURN jsonb_build_object('ok', false, 'error', 'Only the owner can delete medicines.');
    END IF;
    UPDATE medicines SET is_active = false, updated_at = now() WHERE id = p_med_id;
    RETURN jsonb_build_object('ok', true);
END;
$$;

-- ============================================================================
-- Partner Store RPCs
-- ============================================================================
CREATE OR REPLACE FUNCTION oms_save_store(p_token TEXT, p_store JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_user users := oms_require_user(p_token);
    v_id TEXT;
    v_rep_id TEXT := NULLIF(trim(COALESCE(p_store->>'repId', '')), '');
BEGIN
    v_id := COALESCE(NULLIF(trim(p_store->>'id'), ''), 'st-' || encode(gen_random_bytes(4), 'hex'));
    IF v_user.role <> 'owner' AND v_rep_id IS NULL THEN
        v_rep_id := v_user.id;
    END IF;

    INSERT INTO partner_stores (
        id, store_name, contact_person, phone, area, address,
        dl_number, gstin, credit_limit, assigned_rep_id, is_active
    ) VALUES (
        v_id,
        trim(p_store->>'name'),
        trim(p_store->>'contact'),
        trim(p_store->>'phone'),
        trim(p_store->>'area'),
        trim(p_store->>'address'),
        COALESCE(trim(p_store->>'dlNumber'), ''),
        COALESCE(trim(p_store->>'gstin'), ''),
        GREATEST(0, COALESCE((p_store->>'creditLimit')::NUMERIC, 50000)),
        v_rep_id,
        true
    )
    ON CONFLICT (id) DO UPDATE SET
        store_name = EXCLUDED.store_name,
        contact_person = EXCLUDED.contact_person,
        phone = EXCLUDED.phone,
        area = EXCLUDED.area,
        address = EXCLUDED.address,
        dl_number = EXCLUDED.dl_number,
        gstin = EXCLUDED.gstin,
        credit_limit = EXCLUDED.credit_limit,
        assigned_rep_id = EXCLUDED.assigned_rep_id,
        is_active = true;

    RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION oms_delete_store(p_token TEXT, p_store_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_user users := oms_require_user(p_token);
BEGIN
    IF v_user.role <> 'owner' THEN
        RETURN jsonb_build_object('ok', false, 'error', 'Only the owner can delete stores.');
    END IF;
    UPDATE partner_stores SET is_active = false WHERE id = p_store_id;
    RETURN jsonb_build_object('ok', true);
END;
$$;

-- ============================================================================
-- Rep & Settings RPCs (Owner Only)
-- ============================================================================
CREATE OR REPLACE FUNCTION oms_save_rep(p_token TEXT, p_rep JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_user users := oms_require_user(p_token);
    v_id TEXT := NULLIF(trim(COALESCE(p_rep->>'id', '')), '');
    v_username TEXT := lower(regexp_replace(trim(COALESCE(p_rep->>'username', '')), '[^a-zA-Z0-9._-]', '', 'g'));
    v_password TEXT := COALESCE(p_rep->>'password', '');
BEGIN
    IF v_user.role <> 'owner' THEN
        RETURN jsonb_build_object('ok', false, 'error', 'Only the owner can manage representatives.');
    END IF;
    IF length(v_username) < 2 THEN
        RETURN jsonb_build_object('ok', false, 'error', 'Login ID must be at least 2 characters.');
    END IF;

    IF EXISTS (SELECT 1 FROM users WHERE lower(username) = v_username AND id <> COALESCE(v_id, '')) THEN
        RETURN jsonb_build_object('ok', false, 'error', 'Login ID is already taken.');
    END IF;

    IF v_id IS NULL THEN
        IF length(v_password) < 4 THEN
            RETURN jsonb_build_object('ok', false, 'error', 'Password must be at least 4 characters.');
        END IF;
        v_id := 'rep-' || encode(gen_random_bytes(4), 'hex');
        INSERT INTO users (id, full_name, username, phone, password_hash, role, territory, is_active)
        VALUES (
            v_id,
            trim(p_rep->>'name'),
            v_username,
            trim(p_rep->>'phone'),
            crypt(v_password, gen_salt('bf')),
            'rep',
            COALESCE(trim(p_rep->>'territory'), ''),
            true
        );
    ELSE
        UPDATE users SET
            full_name = trim(p_rep->>'name'),
            username = v_username,
            phone = trim(p_rep->>'phone'),
            territory = COALESCE(trim(p_rep->>'territory'), ''),
            password_hash = CASE WHEN length(v_password) >= 4 THEN crypt(v_password, gen_salt('bf')) ELSE password_hash END
        WHERE id = v_id AND role = 'rep';
    END IF;

    RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION oms_toggle_rep(p_token TEXT, p_rep_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_user users := oms_require_user(p_token);
    v_active BOOLEAN;
BEGIN
    IF v_user.role <> 'owner' THEN
        RETURN jsonb_build_object('ok', false, 'error', 'Only the owner can pause/activate reps.');
    END IF;
    UPDATE users SET is_active = NOT is_active WHERE id = p_rep_id AND role = 'rep' RETURNING is_active INTO v_active;
    IF v_active = false THEN
        DELETE FROM app_sessions WHERE user_id = p_rep_id;
    END IF;
    RETURN jsonb_build_object('ok', true, 'active', v_active);
END;
$$;

CREATE OR REPLACE FUNCTION oms_update_store_settings(p_token TEXT, p_info JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_user users := oms_require_user(p_token);
BEGIN
    IF v_user.role <> 'owner' THEN
        RETURN jsonb_build_object('ok', false, 'error', 'Only the owner can update store settings.');
    END IF;
    UPDATE store_settings SET
        name = trim(p_info->>'name'),
        tagline = COALESCE(trim(p_info->>'tagline'), ''),
        phone = COALESCE(trim(p_info->>'phone'), ''),
        address = COALESCE(trim(p_info->>'address'), ''),
        dl_number = COALESCE(trim(p_info->>'dlNumber'), ''),
        gstin = COALESCE(trim(p_info->>'gstin'), ''),
        updated_at = now()
    WHERE id = 1;
    RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION oms_update_owner_auth(
    p_token TEXT,
    p_current_password TEXT,
    p_new_username TEXT,
    p_new_password TEXT,
    p_show_demo_creds BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_user users := oms_require_user(p_token);
    v_uname TEXT := lower(regexp_replace(trim(COALESCE(p_new_username, '')), '[^a-zA-Z0-9._-]', '', 'g'));
BEGIN
    IF v_user.role <> 'owner' THEN
        RETURN jsonb_build_object('ok', false, 'error', 'Only the owner can update owner credentials.');
    END IF;
    IF v_user.password_hash <> crypt(COALESCE(p_current_password, ''), v_user.password_hash) THEN
        RETURN jsonb_build_object('ok', false, 'error', 'Current password is incorrect.');
    END IF;
    IF length(v_uname) < 2 THEN
        RETURN jsonb_build_object('ok', false, 'error', 'Login ID must be at least 2 characters.');
    END IF;
    IF EXISTS (SELECT 1 FROM users WHERE lower(username) = v_uname AND id <> v_user.id) THEN
        RETURN jsonb_build_object('ok', false, 'error', 'Login ID is already taken.');
    END IF;

    UPDATE users SET
        username = v_uname,
        password_hash = CASE WHEN length(COALESCE(p_new_password, '')) >= 4 THEN crypt(p_new_password, gen_salt('bf')) ELSE password_hash END
    WHERE id = v_user.id;

    UPDATE store_settings SET show_demo_creds = COALESCE(p_show_demo_creds, false), updated_at = now() WHERE id = 1;
    RETURN jsonb_build_object('ok', true, 'username', v_uname);
END;
$$;

-- ============================================================================
-- Seed Starter Data (Safe to re-run — skips existing rows)
-- ============================================================================
INSERT INTO store_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

INSERT INTO users (id, full_name, username, phone, password_hash, role, territory, is_active) VALUES
  ('owner-1', 'Om Medical Owner', 'owner',  '9820011223', crypt('owner123', gen_salt('bf')), 'owner', 'Head Office',    true),
  ('rep-1',   'Rajesh Kumar',     'rajesh', '9811122334', crypt('rep123',   gen_salt('bf')), 'rep',   'North Zone',     true),
  ('rep-2',   'Amit Verma',       'amit',   '9822233445', crypt('rep123',   gen_salt('bf')), 'rep',   'Central Market', true),
  ('rep-3',   'Priya Sharma',     'priya',  '9833344556', crypt('rep123',   gen_salt('bf')), 'rep',   'East Highway',   true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO partner_stores (id, store_name, contact_person, phone, area, address, dl_number, gstin, credit_limit, assigned_rep_id) VALUES
  ('st-1', 'Shree Ganesh Chemist',       'Mahesh Patel', '9845011220', 'North Zone',     'Shop 4, Station Road, Sector 2',         'DL-N-4021', '27ABCPS1122K1Z1', 50000,  'rep-1'),
  ('st-2', 'LifeCare Medical & General', 'Suresh Nair',  '9845022331', 'North Zone',     'Plot 12, Shanti Nagar Crossing',         'DL-N-4088', '27ABCPL2233M1Z4', 75000,  'rep-1'),
  ('st-3', 'Apex Pharma Hub',            'Deepak Joshi', '9845033442', 'Central Market', '18, Main Bazaar, Opp. Civil Hospital',   'DL-C-5102', '27ABCPA3344P1Z8', 100000, 'rep-2'),
  ('st-4', 'Janata Drug House',          'Ramesh Gupta', '9845044553', 'Central Market', 'Near Bus Stand, Shop 9',                 'DL-C-5190', '27ABCPJ4455Q1Z2', 40000,  'rep-2'),
  ('st-5', 'New Wellness Pharmacy',      'Anita Desai',  '9845055664', 'East Highway',   'Sunrise Plaza, Ground Floor, NH-4',      'DL-E-6204', '27ABCPW5566R1Z9', 60000,  'rep-3'),
  ('st-6', 'HealthFirst Medicos',        'Vikram Singh', '9845066775', 'East Highway',   'Metro Complex, Gate 2',                  'DL-E-6271', '27ABCPH6677S1Z6', 55000,  'rep-3')
ON CONFLICT (id) DO NOTHING;

INSERT INTO medicines (id, name, composition, manufacturer, category, pack_size, batch_number, expiry_date, mrp, ptr_rate, gst_percent, scheme_note, stock_qty, reorder_level) VALUES
  ('med-1',  'Dolo 650 Tablet',      'Paracetamol 650mg',                          'Micro Labs',     'Fever & Pain',   '15 Tabs/Strip', 'DL26A1', '2028-04', 34.00,  25.50,  12, '10+1', 240, 50),
  ('med-2',  'Augmentin 625 Duo',    'Amoxycillin 500mg + Clavulanic Acid 125mg',  'GSK',            'Antibiotics',    '10 Tabs/Strip', 'AG26B4', '2027-11', 204.50, 158.00, 12, '',     85,  25),
  ('med-3',  'Pan-D Capsule',        'Pantoprazole 40mg + Domperidone 30mg',       'Alkem Labs',     'Gastro',         '15 Caps/Strip', 'PD26C2', '2028-02', 219.00, 162.00, 12, '10+2', 130, 30),
  ('med-4',  'Azithral 500 Tablet',  'Azithromycin 500mg',                         'Alembic',        'Antibiotics',    '5 Tabs/Strip',  'AZ26A9', '2027-09', 131.50, 99.00,  12, '10+1', 16,  25),
  ('med-5',  'Montair LC Tablet',    'Montelukast 10mg + Levocetirizine 5mg',      'Cipla',          'Allergy & Cold', '15 Tabs/Strip', 'ML26D3', '2028-01', 315.00, 238.00, 12, '',     64,  20),
  ('med-6',  'Glycomet-GP 1',        'Glimepiride 1mg + Metformin 500mg',          'USV',            'Diabetes',       '15 Tabs/Strip', 'GG26E1', '2028-06', 186.00, 141.00, 12, '20+1', 92,  20),
  ('med-7',  'Telma 40 Tablet',      'Telmisartan 40mg',                           'Glenmark',       'Cardiac',        '15 Tabs/Strip', 'TM26F7', '2028-03', 245.00, 186.00, 12, '',     12,  20),
  ('med-8',  'Shelcal 500 Tablet',   'Calcium 500mg + Vitamin D3 250IU',           'Torrent Pharma', 'Vitamins',       '15 Tabs/Strip', 'SC26G5', '2028-08', 144.00, 108.00, 12, '10+1', 175, 30),
  ('med-9',  'Ascoril LS Syrup',     'Ambroxol + Levosalbutamol + Guaiphenesin',   'Glenmark',       'Syrups',         '100ml Bottle',  'AL26H2', '2027-10', 146.00, 109.50, 12, '12+1', 54,  20),
  ('med-10', 'Combiflam Tablet',     'Ibuprofen 400mg + Paracetamol 325mg',        'Sanofi',         'Fever & Pain',   '20 Tabs/Strip', 'CF26J4', '2028-05', 48.00,  36.00,  12, '10+1', 190, 40),
  ('med-11', 'Becosules Capsules',   'B-Complex Forte + Vitamin C',                'Pfizer',         'Vitamins',       '20 Caps/Strip', 'BC26K8', '2027-12', 60.50,  46.00,  12, '',     210, 35),
  ('med-12', 'Allegra 120mg Tablet', 'Fexofenadine 120mg',                         'Sanofi',         'Allergy & Cold', '10 Tabs/Strip', 'FL26L1', '2028-02', 249.00, 189.00, 12, '',     0,   15),
  ('med-13', 'Digene Gel Mint',      'Antacid & Anti-Gas Liquid',                  'Abbott',         'Gastro',         '200ml Bottle',  'DG26M6', '2028-07', 168.00, 128.00, 12, '10+1', 72,  18),
  ('med-14', 'Crocin Advance 500',   'Paracetamol 500mg Optizorb',                 'Haleon',         'Fever & Pain',   '20 Tabs/Strip', 'CA26N3', '2028-09', 24.00,  18.20,  12, '',     15,  30)
ON CONFLICT (id) DO NOTHING;

-- Grant execute permissions on RPC functions to anon/authenticated roles
GRANT EXECUTE ON FUNCTION oms_get_public_info() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION oms_login(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION oms_logout(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION oms_get_state(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION oms_create_order(TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION oms_update_order_status(TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION oms_save_medicine(TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION oms_adjust_stock(TEXT, TEXT, INTEGER) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION oms_delete_medicine(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION oms_save_store(TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION oms_delete_store(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION oms_save_rep(TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION oms_toggle_rep(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION oms_update_store_settings(TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION oms_update_owner_auth(TEXT, TEXT, TEXT, TEXT, BOOLEAN) TO anon, authenticated;
