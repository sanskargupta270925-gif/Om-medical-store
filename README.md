# Om Medical Store — Field Representative Order Booking App

A free, zero-setup, mobile-friendly web application built for **Om Medical Store** so your **field representatives** and **owner** can book, track, and manage medicine orders for partner chemist stores.

## How to Run (100% Free, No Installation Needed)
1. Open the folder `c:\Users\Hp\Videos\Captures\om-medical-store`.
2. Double-click **[index.html](index.html)** — it opens directly in Chrome, Edge, or any modern browser.
3. Choose either **Owner / Admin** or any **Field Representative** account to start immediately.

> Works completely offline with no paid servers or software required. All changes are saved automatically in your browser.

## What's Included
- **Field Representative View (Mobile-first)**
  - Pick a partner store / chemist (with assigned stores shown first) or quick-add a new store
  - Search medicines by brand name, salt/composition, company, or category
  - Live stock status, MRP, wholesale PTR rate, GST%, and automatic **Free Scheme calculation** (e.g. `10+1`)
  - Fast cart review with % discount, payment mode (Credit/UPI/Cash/Cheque), expected delivery date, and order notes
  - Automatic order ID (`OMS-YYYY-XXXX`), stock deduction, printable **Order Slip**, and 1-tap **Share on WhatsApp**
  - Order history with status filters, cancel pending orders, and 1-tap reorder
- **Owner / Admin Dashboard**
  - KPI overview (Today's Revenue, Pending Approvals, Active Orders, Low Stock Alerts)
  - 7-day booking chart & Representative performance leaderboard
  - Full order management (`Pending → Confirmed → Dispatched → Delivered / Cancelled`) plus direct **Book Order** flow
  - Full medicine inventory management (add, edit, delete, quick `+10`/`-10` stock adjust, low stock alerts)
  - Partner store & field representative management
  - Backup & Export: download JSON backup, restore JSON backup, export Orders CSV & Inventory CSV
- **Files**
  - `index.html` — Application shell
  - `styles.css` — Responsive mobile + desktop + print styles
  - `app.js` — Complete booking, inventory, dashboard, WhatsApp share, and export logic
  - `data.js` — Sample starter medicines, stores, reps, and orders
  - `schema.sql` — Normalized PostgreSQL / SQLite database schema for when you want live multi-phone cloud sync later
  - `manifest.json` & `icon.svg` — Installable web app (PWA) metadata

## Taking It Online for Free (Optional Next Step)
Right now each browser stores its own local data. When you want all representatives on different phones to sync live with your owner dashboard for free:
1. Host this folder on **GitHub Pages**, **Netlify**, or **Vercel** (all have free tiers).
2. Load `schema.sql` into a free **Supabase** PostgreSQL database and connect it to `app.js`.
