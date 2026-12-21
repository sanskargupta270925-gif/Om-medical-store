-- ============================================================================
-- Om Medical Store - Field Representative Order Booking App
-- Relational Database Schema (PostgreSQL / SQLite compatible)
-- ============================================================================

-- 1. Users (Owner & Field Representatives)
CREATE TABLE users (
    id              TEXT PRIMARY KEY,
    full_name       TEXT NOT NULL,
    phone           TEXT NOT NULL UNIQUE,
    email           TEXT UNIQUE,
    password_hash   TEXT NOT NULL,
    role            TEXT NOT NULL CHECK (role IN ('owner', 'rep')),
    territory       TEXT,                       -- Assigned route/area for reps
    is_active       INTEGER NOT NULL DEFAULT 1, -- 1 = active, 0 = inactive
    created_at      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Partner Stores / Chemists (visited by reps)
CREATE TABLE partner_stores (
    id              TEXT PRIMARY KEY,
    store_name      TEXT NOT NULL,
    contact_person  TEXT NOT NULL,
    phone           TEXT NOT NULL,
    area            TEXT NOT NULL,
    address         TEXT NOT NULL,
    dl_number       TEXT,                       -- Drug License Number
    gstin           TEXT,                       -- GST Identification Number
    credit_limit    REAL NOT NULL DEFAULT 50000.00,
    assigned_rep_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    is_active       INTEGER NOT NULL DEFAULT 1,
    created_at      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. Medicines / Product Catalog
CREATE TABLE medicines (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    composition     TEXT,                       -- Generic salt / formula
    manufacturer    TEXT NOT NULL,
    category        TEXT NOT NULL,
    pack_size       TEXT NOT NULL,              -- e.g., '10 Tabs/Strip', '100ml Bottle'
    batch_number    TEXT,
    expiry_date     TEXT,                       -- YYYY-MM
    mrp             REAL NOT NULL CHECK (mrp >= 0),
    ptr_rate        REAL NOT NULL CHECK (ptr_rate >= 0), -- Wholesale Price to Retailer
    gst_percent     REAL NOT NULL DEFAULT 12.0 CHECK (gst_percent >= 0),
    scheme_note     TEXT,                       -- e.g., '10+1 Free'
    stock_qty       INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
    reorder_level   INTEGER NOT NULL DEFAULT 20,
    is_active       INTEGER NOT NULL DEFAULT 1,
    updated_at      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 4. Orders (booked by Reps or Owner on behalf of partner stores)
CREATE TABLE orders (
    id              TEXT PRIMARY KEY,           -- e.g., 'OMS-2026-1001'
    store_id        TEXT NOT NULL REFERENCES partner_stores(id),
    booked_by_id    TEXT NOT NULL REFERENCES users(id),
    status          TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'confirmed', 'dispatched', 'delivered', 'cancelled')),
    payment_mode    TEXT NOT NULL DEFAULT 'credit'
                    CHECK (payment_mode IN ('credit', 'upi', 'cash', 'cheque')),
    subtotal        REAL NOT NULL DEFAULT 0.00,
    discount_pct    REAL NOT NULL DEFAULT 0.00 CHECK (discount_pct >= 0 AND discount_pct <= 100),
    discount_amount REAL NOT NULL DEFAULT 0.00,
    gst_amount      REAL NOT NULL DEFAULT 0.00,
    net_total       REAL NOT NULL DEFAULT 0.00,
    expected_date   TEXT,
    notes           TEXT,
    created_at      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 5. Order Line Items
CREATE TABLE order_items (
    id              TEXT PRIMARY KEY,
    order_id        TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    medicine_id     TEXT NOT NULL REFERENCES medicines(id),
    medicine_name   TEXT NOT NULL,              -- Snapshot at booking time
    pack_size       TEXT NOT NULL,
    qty             INTEGER NOT NULL CHECK (qty > 0),
    free_qty        INTEGER NOT NULL DEFAULT 0,
    unit_rate       REAL NOT NULL,
    gst_percent     REAL NOT NULL,
    line_subtotal   REAL NOT NULL,
    line_gst        REAL NOT NULL,
    line_total      REAL NOT NULL
);

-- 6. Order Status History (Audit Trail)
CREATE TABLE order_status_logs (
    id              TEXT PRIMARY KEY,
    order_id        TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    changed_by_id   TEXT NOT NULL REFERENCES users(id),
    old_status      TEXT,
    new_status      TEXT NOT NULL,
    note            TEXT,
    changed_at      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Helpful Indexes for fast search & reporting
CREATE INDEX idx_medicines_name ON medicines(name);
CREATE INDEX idx_medicines_category ON medicines(category);
CREATE INDEX idx_stores_area ON partner_stores(area);
CREATE INDEX idx_stores_rep ON partner_stores(assigned_rep_id);
CREATE INDEX idx_orders_store ON orders(store_id);
CREATE INDEX idx_orders_rep ON orders(booked_by_id);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_created_at ON orders(created_at);
CREATE INDEX idx_order_items_order ON order_items(order_id);
