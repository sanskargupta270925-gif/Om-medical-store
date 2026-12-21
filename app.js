// Om Medical Store — Field Representative Order Booking App
// Zero-dependency client-side app with localStorage persistence.

(function () {
  "use strict";

  const STORAGE_KEY = "oms_app_state_v1";
  const SESSION_KEY = "oms_session_v1";
  const OWNER_ONLY_VIEWS = ["dashboard", "orders", "inventory", "reps", "settings"];

  // Lightweight pure-JS SHA-256 so password hashing works identically on file:// and https://
  function sha256Hex(ascii) {
    function rightRotate(v, amt) { return (v >>> amt) | (v << (32 - amt)); }
    const mathPow = Math.pow;
    const maxWord = mathPow(2, 32);
    let result = "";
    const words = [];
    const bytes = unescape(encodeURIComponent(ascii));
    const bitLen = bytes.length * 8;
    const hash = [];
    const k = [];
    let primeCounter = 0;
    const isComposite = {};
    for (let cand = 2; primeCounter < 64; cand++) {
      if (!isComposite[cand]) {
        for (let i = 0; i < 313; i += cand) isComposite[i] = cand;
        hash[primeCounter] = (mathPow(cand, 0.5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(cand, 1 / 3) * maxWord) | 0;
      }
    }
    const msg = bytes + "\x80";
    let padLen = msg.length;
    while (padLen % 64 !== 56) padLen++;
    const padded = msg + "\x00".repeat(padLen - msg.length);
    for (let i = 0; i < padded.length; i++) {
      words[i >> 2] |= padded.charCodeAt(i) << ((3 - (i % 4)) * 8);
    }
    words[words.length] = (bitLen / maxWord) | 0;
    words[words.length] = bitLen | 0;
    for (let j = 0; j < words.length; ) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const s1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
        const ch = (e & hash[5]) ^ (~e & hash[6]);
        const temp1 = hash[7] + s1 + ch + k[i] + (w[i] = i < 16 ? w[i] : (
          w[i - 16] + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
          w[i - 7] + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
        ) | 0);
        const s0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
        const maj = (a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]);
        const temp2 = s0 + maj;
        hash.unshift((temp1 + temp2) | 0);
        hash[4] = (hash[4] + temp1) | 0;
        hash.pop();
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    for (let i = 0; i < 8; i++) {
      for (let j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? "0" : "") + b.toString(16);
      }
    }
    return result;
  }

  function hashPassword(password, salt) {
    return sha256Hex(`oms:${salt}:${password}`);
  }

  function makeUserSalt(user) {
    return user.id || user.username || "oms-user";
  }

  function verifyPassword(user, password) {
    if (!user || !password) return false;
    const salt = user.passSalt || makeUserSalt(user);
    return user.passwordHash === hashPassword(password, salt);
  }

  function normalizeUsername(raw) {
    return String(raw || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
  }

  function ensureUserCredentials(state) {
    let changed = false;
    if (typeof state.showDemoCreds !== "boolean") {
      state.showDemoCreds = true;
      changed = true;
    }
    state.users = (state.users || []).map(u => {
      const copy = { ...u };
      if (!copy.username) {
        copy.username = copy.role === "owner"
          ? "owner"
          : normalizeUsername((copy.name || "rep").split(/\s+/)[0]) || copy.id;
        changed = true;
      }
      if (!copy.passwordHash) {
        const initialPass = copy.defaultPass || (copy.role === "owner" ? "owner123" : "rep123");
        copy.passSalt = makeUserSalt(copy);
        copy.passwordHash = hashPassword(initialPass, copy.passSalt);
        delete copy.defaultPass;
        delete copy.pin;
        changed = true;
      }
      return copy;
    });
    return changed;
  }

  function saveSessionToken(userId, remember) {
    const payload = JSON.stringify({ userId, loggedInAt: new Date().toISOString() });
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
    if (remember) localStorage.setItem(SESSION_KEY, payload);
    else sessionStorage.setItem(SESSION_KEY, payload);
  }

  function clearSessionToken() {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
  }

  function readSessionUser() {
    try {
      const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const user = db.users.find(u => u.id === parsed?.userId && u.active !== false);
      return user || null;
    } catch {
      return null;
    }
  }
  const CATEGORIES = [
    "All",
    "Fever & Pain",
    "Antibiotics",
    "Gastro",
    "Allergy & Cold",
    "Diabetes",
    "Cardiac",
    "Vitamins",
    "Syrups"
  ];
  const STATUSES = ["pending", "confirmed", "dispatched", "delivered", "cancelled"];

  const ICONS = {
    dashboard: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>`,
    book: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/></svg>`,
    orders: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h4"/></svg>`,
    inventory: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="M3.27 6.96L12 12.01l8.73-5.05M12 22.08V12"/></svg>`,
    stores: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-6 9 6v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9z"/><path d="M9 21V12h6v9"/></svg>`,
    reps: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
    settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`
  };

  // Runtime state
  let db = loadState();
  let session = {
    user: null,
    view: "book",
    selectedStoreId: "",
    medSearch: "",
    medCategory: "All",
    orderFilterStatus: "all",
    orderFilterRep: "all",
    orderSearch: "",
    invSearch: "",
    invStockFilter: "all",
    storeSearch: "",
    cart: {}, // { [medicineId]: qty }
    cartDiscountPct: 0,
    cartPaymentMode: "credit",
    cartExpectedDate: defaultExpectedDate(),
    cartNotes: ""
  };

  // DOM helpers
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function inr(num) {
    const val = Number(num) || 0;
    return "₹" + val.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function inrShort(num) {
    const val = Number(num) || 0;
    return "₹" + val.toLocaleString("en-IN", { maximumFractionDigits: 0 });
  }

  function fmtDate(isoStr) {
    if (!isoStr) return "—";
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return isoStr;
    return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  }

  function fmtDateTime(isoStr) {
    if (!isoStr) return "—";
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return isoStr;
    return d.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function defaultExpectedDate() {
    const d = new Date(Date.now() + 86400000);
    return d.toISOString().slice(0, 10);
  }

  function initials(name) {
    return (name || "?")
      .split(/\s+/)
      .slice(0, 2)
      .map(w => w[0]?.toUpperCase() || "")
      .join("");
  }

  function parseFreeQty(scheme, qty) {
    if (!scheme || qty <= 0) return 0;
    const m = String(scheme).match(/(\d+)\s*\+\s*(\d+)/);
    if (!m) return 0;
    const buy = parseInt(m[1], 10);
    const free = parseInt(m[2], 10);
    if (!buy || !free) return 0;
    return Math.floor(qty / buy) * free;
  }

  function uid(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  }

  function loadSeedState() {
    const seed = window.OMS_SEED_DATA;
    const fresh = {
      storeInfo: JSON.parse(JSON.stringify(seed.storeInfo)),
      users: JSON.parse(JSON.stringify(seed.users)),
      partnerStores: JSON.parse(JSON.stringify(seed.partnerStores)),
      medicines: JSON.parse(JSON.stringify(seed.medicines)),
      orders: seed.buildInitialOrders(),
      nextOrderNum: 1006,
      showDemoCreds: true
    };
    ensureUserCredentials(fresh);
    return fresh;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.medicines && parsed.orders && parsed.partnerStores) {
          if (ensureUserCredentials(parsed)) saveState(parsed);
          return parsed;
        }
      }
    } catch (e) {
      console.warn("Could not read saved state, loading demo data.", e);
    }
    const fresh = loadSeedState();
    saveState(fresh);
    return fresh;
  }

  function saveState(state = db) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      toast("Storage is full — please export a backup.", "error");
    }
  }

  function toast(msg, type = "") {
    const wrap = $("#toast-container");
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  function getStore(id) {
    return db.partnerStores.find(s => s.id === id);
  }

  function getUser(id) {
    return db.users.find(u => u.id === id);
  }

  function getMed(id) {
    return db.medicines.find(m => m.id === id);
  }

  function computeCartTotals() {
    const items = [];
    let subtotal = 0;
    let totalUnits = 0;
    let totalFree = 0;
    const discountPct = Math.min(100, Math.max(0, Number(session.cartDiscountPct) || 0));

    Object.entries(session.cart).forEach(([medId, qty]) => {
      const q = parseInt(qty, 10) || 0;
      if (q <= 0) return;
      const med = getMed(medId);
      if (!med) return;
      const freeQty = parseFreeQty(med.scheme, q);
      const lineSub = +(med.rate * q).toFixed(2);
      const lineGst = +(lineSub * (1 - discountPct / 100) * ((Number(med.gst) || 0) / 100)).toFixed(2);
      subtotal += lineSub;
      totalUnits += q;
      totalFree += freeQty;
      items.push({
        med,
        qty: q,
        freeQty,
        lineSubtotal: lineSub,
        lineGst
      });
    });

    subtotal = +subtotal.toFixed(2);
    const discountAmount = +(subtotal * (discountPct / 100)).toFixed(2);
    const gstAmount = +items.reduce((s, i) => s + i.lineGst, 0).toFixed(2);
    const netTotal = +(subtotal - discountAmount + gstAmount).toFixed(2);

    return { items, subtotal, discountPct, discountAmount, gstAmount, netTotal, totalUnits, totalFree };
  }

  // ========== LOGIN SCREEN (ID & PASSWORD) ==========
  function renderLogin(errorMsg = "") {
    $("#login-store-name").textContent = db.storeInfo.name;
    $("#login-store-tagline").textContent = db.storeInfo.tagline;

    const errBox = $("#login-error");
    if (errorMsg) {
      errBox.textContent = errorMsg;
      errBox.classList.remove("hidden");
    } else {
      errBox.textContent = "";
      errBox.classList.add("hidden");
    }

    const demoBox = $("#demo-creds-box");
    const demoList = $("#demo-creds-list");
    if (demoBox && demoList) {
      if (db.showDemoCreds !== false) {
        demoBox.classList.remove("hidden");
        demoList.innerHTML = `
          <div class="demo-cred-row"><span><strong>Owner:</strong> ID <code>owner</code></span><span>Pass <code>owner123</code></span></div>
          <div class="demo-cred-row"><span><strong>Rep (Rajesh):</strong> ID <code>rajesh</code></span><span>Pass <code>rep123</code></span></div>
          <div class="demo-cred-row"><span><strong>Rep (Amit):</strong> ID <code>amit</code></span><span>Pass <code>rep123</code></span></div>
          <div class="demo-cred-row"><span><strong>Rep (Priya):</strong> ID <code>priya</code></span><span>Pass <code>rep123</code></span></div>
          <p class="muted-sm" style="margin:6px 0 0;">You can change all IDs &amp; passwords inside Owner → Settings / Reps, and hide this box.</p>
        `;
      } else {
        demoBox.classList.add("hidden");
      }
    }

    $("#login-screen").classList.remove("hidden");
    $("#app-shell").classList.add("hidden");
  }

  function attemptLogin(identifierRaw, password, remember) {
    const identifier = String(identifierRaw || "").trim().toLowerCase();
    const digitsOnly = identifier.replace(/\D/g, "");
    const user = db.users.find(u => {
      const uname = String(u.username || "").toLowerCase();
      const phone = String(u.phone || "").replace(/\D/g, "");
      return (uname && uname === identifier) || (digitsOnly && digitsOnly.length >= 6 && phone === digitsOnly);
    });

    if (!user || !verifyPassword(user, password)) {
      renderLogin("Invalid Login ID / phone or password. Please try again.");
      return;
    }
    if (user.active === false) {
      renderLogin("This account is paused by the owner. Please contact Om Medical Store.");
      return;
    }

    saveSessionToken(user.id, remember);
    const passInput = $("#login-password");
    if (passInput) passInput.value = "";
    loginAs(user);
    toast(`Welcome, ${user.name}!`, "success");
  }

  function logout() {
    clearSessionToken();
    session.user = null;
    session.cart = {};
    closeCartDrawer();
    closeModal();
    renderLogin();
  }

  function loginAs(user) {
    session.user = user;
    session.cart = {};
    session.cartDiscountPct = 0;
    session.cartNotes = "";
    session.cartExpectedDate = defaultExpectedDate();
    session.orderFilterStatus = "all";
    session.orderFilterRep = "all";
    session.orderSearch = "";
    session.medSearch = "";
    session.medCategory = "All";

    if (user.role === "owner") {
      session.view = "dashboard";
      session.selectedStoreId = db.partnerStores[0]?.id || "";
    } else {
      session.view = "book";
      const assigned = db.partnerStores.find(s => s.repId === user.id && s.active !== false);
      session.selectedStoreId = assigned?.id || db.partnerStores[0]?.id || "";
    }

    $("#login-screen").classList.add("hidden");
    $("#app-shell").classList.remove("hidden");
    renderShell();
    renderView();
  }

  // ========== SHELL & NAV ==========
  function getNavItems() {
    const pendingCount = db.orders.filter(o => o.status === "pending").length;
    if (session.user.role === "owner") {
      return [
        { id: "dashboard", label: "Dashboard", icon: "dashboard" },
        { id: "orders", label: "Orders", icon: "orders", badge: pendingCount || "" },
        { id: "book", label: "Book Order", icon: "book" },
        { id: "inventory", label: "Medicines", icon: "inventory" },
        { id: "stores", label: "Stores", icon: "stores" },
        { id: "reps", label: "Reps", icon: "reps" },
        { id: "settings", label: "Settings", icon: "settings" }
      ];
    }
    const myPending = db.orders.filter(o => o.bookedById === session.user.id && o.status === "pending").length;
    return [
      { id: "book", label: "Book Order", icon: "book" },
      { id: "my-orders", label: "My Orders", icon: "orders", badge: myPending || "" },
      { id: "stores", label: "Stores", icon: "stores" }
    ];
  }

  function renderShell() {
    $("#header-store-name").textContent = db.storeInfo.name;
    $("#header-role-badge").textContent = session.user.role === "owner" ? "Owner" : "Field Rep";
    $("#header-user-name").textContent = session.user.name;

    const navItems = getNavItems();
    $("#sidebar-nav").innerHTML = navItems
      .map(
        it => `
      <button class="nav-item ${session.view === it.id ? "active" : ""}" data-nav="${it.id}">
        ${ICONS[it.icon]}
        <span>${esc(it.label)}</span>
        ${it.badge ? `<span class="nav-badge">${it.badge}</span>` : ""}
      </button>`
      )
      .join("");

    // Keep mobile bottom nav concise (max 5 items)
    const mobileItems = session.user.role === "owner"
      ? navItems.filter(it => ["dashboard", "orders", "book", "inventory", "settings"].includes(it.id))
      : navItems;

    $("#bottom-nav").innerHTML = mobileItems
      .map(
        it => `
      <button class="bnav-item ${session.view === it.id ? "active" : ""}" data-nav="${it.id}">
        ${ICONS[it.icon]}
        <span>${esc(it.label)}</span>
      </button>`
      )
      .join("");

    updateCartIndicators();
  }

  function updateCartIndicators() {
    const { items, netTotal } = computeCartTotals();
    const count = items.length;
    const cartBtn = $("#header-cart-btn");
    const stickyBar = $("#sticky-cart-bar");

    $("#header-cart-count").textContent = count;
    if (count > 0 || session.view === "book") {
      cartBtn.classList.remove("hidden");
    } else {
      cartBtn.classList.add("hidden");
    }

    if (session.view === "book" && count > 0) {
      stickyBar.classList.remove("hidden");
      $("#sticky-cart-items").textContent = `${count} medicine${count === 1 ? "" : "s"} in order`;
      $("#sticky-cart-total").textContent = inr(netTotal);
    } else {
      stickyBar.classList.add("hidden");
    }
  }

  function navigate(viewId) {
    if (session.user?.role !== "owner" && OWNER_ONLY_VIEWS.includes(viewId)) {
      toast("Only the Owner can access that section.", "error");
      viewId = "book";
    }
    session.view = viewId;
    renderShell();
    renderView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderView() {
    if (session.user?.role !== "owner" && OWNER_ONLY_VIEWS.includes(session.view)) {
      session.view = "book";
    }
    const main = $("#app-main");
    switch (session.view) {
      case "dashboard":
        main.innerHTML = renderDashboardView();
        break;
      case "book":
        main.innerHTML = renderBookView();
        break;
      case "my-orders":
      case "orders":
        main.innerHTML = renderOrdersView(session.view === "my-orders");
        break;
      case "inventory":
        main.innerHTML = renderInventoryView();
        break;
      case "stores":
        main.innerHTML = renderStoresView();
        break;
      case "reps":
        main.innerHTML = renderRepsView();
        break;
      case "settings":
        main.innerHTML = renderSettingsView();
        break;
      default:
        main.innerHTML = renderBookView();
    }
    updateCartIndicators();
  }

  // ========== VIEW: BOOK ORDER ==========
  function renderBookView() {
    const activeStores = db.partnerStores.filter(s => s.active !== false);
    const isRep = session.user.role === "rep";
    const sortedStores = [...activeStores].sort((a, b) => {
      if (isRep) {
        const aMine = a.repId === session.user.id ? 0 : 1;
        const bMine = b.repId === session.user.id ? 0 : 1;
        if (aMine !== bMine) return aMine - bMine;
      }
      return a.name.localeCompare(b.name);
    });

    if (!session.selectedStoreId && sortedStores.length) {
      session.selectedStoreId = sortedStores[0].id;
    }

    const q = session.medSearch.trim().toLowerCase();
    const filteredMeds = db.medicines.filter(m => {
      if (session.medCategory !== "All" && m.category !== session.medCategory) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        (m.composition || "").toLowerCase().includes(q) ||
        (m.manufacturer || "").toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    });

    const selectedStore = getStore(session.selectedStoreId);

    return `
      <div class="page-header">
        <div>
          <h1>Book Medicine Order</h1>
          <p>${isRep ? "Select a partner store and add medicines to book on the spot." : "Place a booking on behalf of any partner store or walk-in chemist."}</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-soft btn-sm" data-open-store-modal="">+ Add Store</button>
        </div>
      </div>

      <div class="store-select-bar">
        <strong style="color:var(--primary-dark);white-space:nowrap;">Store:</strong>
        <select id="booking-store-select" class="select" aria-label="Select Partner Store">
          <option value="">-- Select Partner Store / Chemist --</option>
          ${sortedStores
            .map(
              s =>
                `<option value="${esc(s.id)}" ${s.id === session.selectedStoreId ? "selected" : ""}>
                  ${esc(s.name)} — ${esc(s.area)}${isRep && s.repId === session.user.id ? " (Assigned)" : ""}
                </option>`
            )
            .join("")}
        </select>
        ${
          selectedStore
            ? `<span class="muted-sm">${esc(selectedStore.contact)} · ${esc(selectedStore.phone)}</span>`
            : ""
        }
      </div>

      <div class="toolbar">
        <input id="med-search-input" class="input search-input" type="search" placeholder="Search medicine name, salt/composition, or company..." value="${esc(session.medSearch)}" />
      </div>

      <div class="chip-row">
        ${CATEGORIES.map(
          cat =>
            `<button class="chip ${session.medCategory === cat ? "active" : ""}" data-med-cat="${esc(cat)}">${esc(cat)}</button>`
        ).join("")}
      </div>

      ${
        filteredMeds.length === 0
          ? `<div class="empty-state"><strong>No medicines found</strong>Try another search word or clear the category filter.</div>`
          : `<div class="med-grid" id="med-grid">
              ${filteredMeds.map(renderMedicineCard).join("")}
            </div>`
      }
    `;
  }

  function renderMedicineCard(m) {
    const qty = parseInt(session.cart[m.id], 10) || 0;
    const isOut = m.stock <= 0;
    const isLow = m.stock > 0 && m.stock <= m.reorderLevel;
    const stockPill = isOut
      ? `<span class="pill pill-stock-out">Out of stock</span>`
      : isLow
      ? `<span class="pill pill-stock-low">Low: ${m.stock}</span>`
      : `<span class="pill pill-stock-ok">Stock: ${m.stock}</span>`;

    return `
      <div class="med-card ${qty > 0 ? "in-cart" : ""} ${isOut ? "out-of-stock" : ""}" data-med-card="${esc(m.id)}">
        <div class="med-head">
          <div style="min-width:0;">
            <h3 class="med-name">${esc(m.name)}</h3>
            <div class="med-comp">${esc(m.composition || m.category)}</div>
          </div>
          ${stockPill}
        </div>

        <div class="med-meta">
          <span class="meta-tag">${esc(m.manufacturer)}</span>
          <span class="meta-tag">${esc(m.packSize)}</span>
          <span class="meta-tag">GST ${m.gst}%</span>
          ${m.scheme ? `<span class="scheme-tag">Scheme ${esc(m.scheme)} Free</span>` : ""}
        </div>

        <div class="med-price-row">
          <div>
            <div class="price-rate">${inr(m.rate)}</div>
            <div class="price-mrp">MRP ${inr(m.mrp)} · Exp ${esc(m.expiry || "—")}</div>
          </div>

          <div>
            ${
              qty > 0
                ? `<div class="qty-stepper">
                    <button type="button" data-qty-dec="${esc(m.id)}" aria-label="Decrease quantity">&minus;</button>
                    <input type="number" min="0" max="${m.stock}" value="${qty}" data-qty-input="${esc(m.id)}" aria-label="Quantity" />
                    <button type="button" data-qty-inc="${esc(m.id)}" aria-label="Increase quantity">+</button>
                  </div>`
                : `<button class="btn btn-primary btn-sm" data-qty-add="${esc(m.id)}" ${isOut ? "disabled" : ""}>${isOut ? "Unavailable" : "+ Add"}</button>`
            }
          </div>
        </div>
      </div>
    `;
  }

  function setCartQty(medId, rawQty) {
    const med = getMed(medId);
    if (!med) return;
    let qty = parseInt(rawQty, 10);
    if (isNaN(qty) || qty <= 0) {
      delete session.cart[medId];
    } else {
      if (qty > med.stock) {
        qty = med.stock;
        toast(`Only ${med.stock} units available for ${med.name}.`, "error");
      }
      if (qty > 0) session.cart[medId] = qty;
      else delete session.cart[medId];
    }

    // Re-render card in place if visible so focus/scroll stays snappy
    const card = $(`[data-med-card="${medId}"]`);
    if (card) {
      card.outerHTML = renderMedicineCard(med);
    }
    updateCartIndicators();
  }

  // ========== CART DRAWER ==========
  function openCartDrawer() {
    renderCartDrawer();
    $("#cart-drawer-overlay").classList.remove("hidden");
  }

  function closeCartDrawer() {
    $("#cart-drawer-overlay").classList.add("hidden");
  }

  function renderCartDrawer() {
    const store = getStore(session.selectedStoreId);
    $("#cart-store-subtitle").textContent = store
      ? `${store.name} · ${store.area}`
      : "Please select a partner store first";

    const totals = computeCartTotals();
    const body = $("#cart-drawer-body");
    const footer = $("#cart-drawer-footer");

    if (totals.items.length === 0) {
      body.innerHTML = `<div class="empty-state"><strong>Your order cart is empty</strong>Add medicines from the catalog to place a booking.</div>`;
      footer.innerHTML = `<button class="btn btn-outline" data-close-drawer>Continue Browsing</button>`;
      return;
    }

    body.innerHTML = `
      <div class="form-field" style="margin-bottom:12px;">
        <label>Booking for Store</label>
        <select id="drawer-store-select" class="select">
          <option value="">-- Select Partner Store --</option>
          ${db.partnerStores
            .filter(s => s.active !== false)
            .map(
              s =>
                `<option value="${esc(s.id)}" ${s.id === session.selectedStoreId ? "selected" : ""}>${esc(s.name)} — ${esc(s.area)}</option>`
            )
            .join("")}
        </select>
      </div>

      <div style="margin-bottom:12px;">
        ${totals.items
          .map(
            ({ med, qty, freeQty, lineSubtotal }) => `
          <div class="cart-item">
            <div class="cart-item-top">
              <div>
                <strong>${esc(med.name)}</strong>
                <div class="muted-sm">${esc(med.packSize)} · Rate ${inr(med.rate)} · GST ${med.gst}%</div>
              </div>
              <button class="btn btn-danger-outline btn-sm" data-cart-remove="${esc(med.id)}" style="padding:2px 7px;">&times;</button>
            </div>
            <div class="cart-item-bottom">
              <div class="qty-stepper">
                <button type="button" data-cart-dec="${esc(med.id)}">&minus;</button>
                <input type="number" min="1" max="${med.stock}" value="${qty}" data-cart-input="${esc(med.id)}" />
                <button type="button" data-cart-inc="${esc(med.id)}">+</button>
              </div>
              <div class="text-right">
                <strong>${inr(lineSubtotal)}</strong>
                ${freeQty > 0 ? `<div class="scheme-tag" style="margin-top:2px;">+${freeQty} Free (${esc(med.scheme)})</div>` : ""}
              </div>
            </div>
          </div>`
          )
          .join("")}
      </div>

      <div class="form-grid" style="margin-top:10px;">
        <div class="form-field">
          <label>Discount (%)</label>
          <input id="cart-discount-input" class="input" type="number" min="0" max="50" step="0.5" value="${session.cartDiscountPct}" />
        </div>
        <div class="form-field">
          <label>Payment Mode</label>
          <select id="cart-payment-select" class="select">
            <option value="credit" ${session.cartPaymentMode === "credit" ? "selected" : ""}>Credit</option>
            <option value="upi" ${session.cartPaymentMode === "upi" ? "selected" : ""}>UPI</option>
            <option value="cash" ${session.cartPaymentMode === "cash" ? "selected" : ""}>Cash</option>
            <option value="cheque" ${session.cartPaymentMode === "cheque" ? "selected" : ""}>Cheque</option>
          </select>
        </div>
        <div class="form-field full">
          <label>Expected Delivery Date</label>
          <input id="cart-date-input" class="input" type="date" value="${esc(session.cartExpectedDate)}" />
        </div>
        <div class="form-field full">
          <label>Order Notes (optional)</label>
          <textarea id="cart-notes-input" class="textarea" rows="2" placeholder="Delivery slot, batch request, urgent flag...">${esc(session.cartNotes)}</textarea>
        </div>
      </div>

      <div class="totals-box">
        <div class="totals-line"><span>Total Paid Units (+ Free)</span><strong>${totals.totalUnits}${totals.totalFree ? ` (+${totals.totalFree})` : ""}</strong></div>
        <div class="totals-line"><span>Subtotal</span><span>${inr(totals.subtotal)}</span></div>
        ${totals.discountAmount > 0 ? `<div class="totals-line"><span>Discount (${totals.discountPct}%)</span><span>&minus;${inr(totals.discountAmount)}</span></div>` : ""}
        <div class="totals-line"><span>Estimated GST</span><span>+${inr(totals.gstAmount)}</span></div>
        <div class="totals-line grand"><span>Net Order Total</span><span>${inr(totals.netTotal)}</span></div>
      </div>
    `;

    footer.innerHTML = `
      <button class="btn btn-danger-outline btn-sm" id="clear-cart-btn">Clear</button>
      <button class="btn btn-primary" id="submit-order-btn" style="flex:1;">Confirm &amp; Book Order</button>
    `;
  }

  function submitOrder() {
    if (!session.selectedStoreId || !getStore(session.selectedStoreId)) {
      toast("Please select a partner store before booking.", "error");
      return;
    }
    const totals = computeCartTotals();
    if (totals.items.length === 0) {
      toast("Cart is empty.", "error");
      return;
    }

    // Re-check stock before finalizing
    for (const it of totals.items) {
      const med = getMed(it.med.id);
      if (!med || it.qty > med.stock) {
        toast(`Insufficient stock for ${it.med.name}.`, "error");
        return;
      }
    }

    const orderNum = db.nextOrderNum++;
    const year = new Date().getFullYear();
    const orderId = `OMS-${year}-${orderNum}`;
    const nowIso = new Date().toISOString();

    const order = {
      id: orderId,
      storeId: session.selectedStoreId,
      bookedById: session.user.id,
      status: session.user.role === "owner" ? "confirmed" : "pending",
      paymentMode: session.cartPaymentMode,
      subtotal: totals.subtotal,
      discountPct: totals.discountPct,
      discountAmount: totals.discountAmount,
      gstAmount: totals.gstAmount,
      netTotal: totals.netTotal,
      expectedDate: session.cartExpectedDate,
      notes: session.cartNotes.trim(),
      items: totals.items.map(({ med, qty, freeQty, lineSubtotal, lineGst }) => ({
        medicineId: med.id,
        name: med.name,
        packSize: med.packSize,
        qty,
        freeQty,
        rate: med.rate,
        gst: med.gst,
        lineSubtotal,
        lineGst
      })),
      createdAt: nowIso,
      updatedAt: nowIso
    };

    // Deduct stock
    order.items.forEach(it => {
      const med = getMed(it.medicineId);
      if (med) med.stock = Math.max(0, med.stock - it.qty);
    });

    db.orders.unshift(order);
    saveState();

    // Clear cart
    session.cart = {};
    session.cartDiscountPct = 0;
    session.cartNotes = "";
    session.cartExpectedDate = defaultExpectedDate();

    closeCartDrawer();
    renderShell();
    renderView();
    toast(`Order ${orderId} booked successfully!`, "success");
    openOrderSlipModal(orderId);
  }

  // ========== VIEW: ORDERS (REP & OWNER) ==========
  function renderOrdersView(onlyMine) {
    const isOwner = session.user.role === "owner";
    const baseOrders = onlyMine
      ? db.orders.filter(o => o.bookedById === session.user.id)
      : db.orders;

    const q = session.orderSearch.trim().toLowerCase();
    const filtered = baseOrders.filter(o => {
      if (session.orderFilterStatus !== "all" && o.status !== session.orderFilterStatus) return false;
      if (!onlyMine && session.orderFilterRep !== "all" && o.bookedById !== session.orderFilterRep) return false;
      if (!q) return true;
      const store = getStore(o.storeId);
      const rep = getUser(o.bookedById);
      return (
        o.id.toLowerCase().includes(q) ||
        (store?.name || "").toLowerCase().includes(q) ||
        (store?.area || "").toLowerCase().includes(q) ||
        (rep?.name || "").toLowerCase().includes(q)
      );
    });

    const totalVal = filtered.filter(o => o.status !== "cancelled").reduce((s, o) => s + o.netTotal, 0);

    return `
      <div class="page-header">
        <div>
          <h1>${onlyMine ? "My Booked Orders" : "All Store Orders"}</h1>
          <p>${filtered.length} order${filtered.length === 1 ? "" : "s"} · Active value ${inr(totalVal)}</p>
        </div>
        <div class="page-actions">
          ${isOwner && !onlyMine ? `<button class="btn btn-outline btn-sm" id="export-orders-csv-btn">Export CSV</button>` : ""}
          <button class="btn btn-primary btn-sm" data-nav="book">+ New Order</button>
        </div>
      </div>

      <div class="toolbar">
        <input id="order-search-input" class="input search-input" type="search" placeholder="Search order ID, store, area, or rep..." value="${esc(session.orderSearch)}" />
        <select id="order-status-filter" class="select">
          <option value="all" ${session.orderFilterStatus === "all" ? "selected" : ""}>All Statuses</option>
          ${STATUSES.map(st => `<option value="${st}" ${session.orderFilterStatus === st ? "selected" : ""}>${st[0].toUpperCase() + st.slice(1)}</option>`).join("")}
        </select>
        ${
          !onlyMine
            ? `<select id="order-rep-filter" class="select">
                <option value="all" ${session.orderFilterRep === "all" ? "selected" : ""}>All Staff</option>
                ${db.users.map(u => `<option value="${esc(u.id)}" ${session.orderFilterRep === u.id ? "selected" : ""}>${esc(u.name)} (${u.role})</option>`).join("")}
              </select>`
            : ""
        }
      </div>

      ${
        filtered.length === 0
          ? `<div class="empty-state"><strong>No matching orders</strong>Try changing your filters or book a new order.</div>`
          : `<div class="order-card-list">
              ${filtered.map(o => renderOrderCard(o, isOwner)).join("")}
            </div>`
      }
    `;
  }

  function renderOrderCard(o, isOwner) {
    const store = getStore(o.storeId);
    const rep = getUser(o.bookedById);
    const totalQty = o.items.reduce((s, i) => s + i.qty, 0);
    const nextAction = isOwner
      ? o.status === "pending"
        ? `<button class="btn btn-primary btn-sm" data-order-status="${esc(o.id)}|confirmed">Accept Order</button>`
        : o.status === "confirmed"
        ? `<button class="btn btn-soft btn-sm" data-order-status="${esc(o.id)}|dispatched">Mark Dispatched</button>`
        : o.status === "dispatched"
        ? `<button class="btn btn-soft btn-sm" data-order-status="${esc(o.id)}|delivered">Mark Delivered</button>`
        : ""
      : "";
    const canCancel = o.status === "pending" || (isOwner && o.status === "confirmed");

    return `
      <div class="order-row-card">
        <div class="order-row-top">
          <div>
            <strong>${esc(o.id)}</strong>
            <span class="pill pill-${esc(o.status)}" style="margin-left:6px;">${esc(o.status)}</span>
            <div style="font-weight:700;margin-top:3px;color:var(--primary-dark);">${esc(store?.name || "Unknown Store")}</div>
          </div>
          <div class="text-right">
            <strong style="font-size:17px;">${inr(o.netTotal)}</strong>
            <div class="muted-sm">${o.items.length} item${o.items.length === 1 ? "" : "s"} · ${totalQty} units</div>
          </div>
        </div>
        <div class="order-row-meta">
          <span>Booked by: <strong>${esc(rep?.name || "—")}</strong></span>
          <span>Date: ${fmtDateTime(o.createdAt)}</span>
          <span>Area: ${esc(store?.area || "—")}</span>
          <span>Payment: ${esc(o.paymentMode.toUpperCase())}</span>
          ${o.expectedDate ? `<span>Delivery: ${fmtDate(o.expectedDate)}</span>` : ""}
        </div>
        ${o.notes ? `<div class="muted-sm">Note: ${esc(o.notes)}</div>` : ""}
        <div class="order-row-actions">
          ${nextAction}
          <button class="btn btn-outline btn-sm" data-view-order="${esc(o.id)}">View Slip</button>
          <button class="btn btn-outline btn-sm" data-reorder="${esc(o.id)}">Reorder</button>
          <button class="btn btn-whatsapp btn-sm" data-wa-order="${esc(o.id)}">WhatsApp</button>
          ${canCancel ? `<button class="btn btn-danger-outline btn-sm" data-order-status="${esc(o.id)}|cancelled">Cancel</button>` : ""}
        </div>
      </div>
    `;
  }

  function updateOrderStatus(orderId, newStatus) {
    const order = db.orders.find(o => o.id === orderId);
    if (!order || order.status === newStatus) return;

    if (newStatus === "cancelled") {
      if (!confirm(`Cancel order ${order.id} and restore its stock?`)) return;
      order.items.forEach(it => {
        const med = getMed(it.medicineId);
        if (med) med.stock += it.qty;
      });
    }

    order.status = newStatus;
    order.updatedAt = new Date().toISOString();
    saveState();
    renderShell();
    renderView();
    toast(
      newStatus === "confirmed"
        ? `Order ${order.id} accepted! Slip opened for PDF / Print.`
        : `Order ${order.id} marked as ${newStatus}.`,
      "success"
    );
    if (newStatus === "confirmed") {
      openOrderSlipModal(order.id);
    }
  }

  function reorderIntoCart(orderId) {
    const order = db.orders.find(o => o.id === orderId);
    if (!order) return;
    session.selectedStoreId = order.storeId;
    session.cart = {};
    let skipped = 0;
    order.items.forEach(it => {
      const med = getMed(it.medicineId);
      if (med && med.stock > 0) {
        session.cart[med.id] = Math.min(it.qty, med.stock);
      } else {
        skipped++;
      }
    });
    session.cartDiscountPct = order.discountPct || 0;
    session.cartPaymentMode = order.paymentMode || "credit";
    navigate("book");
    toast(
      skipped > 0
        ? `Loaded order into cart (${skipped} out-of-stock item skipped).`
        : "Order loaded into cart. Review & confirm!",
      "success"
    );
  }

  function buildWhatsAppText(order) {
    const store = getStore(order.storeId);
    const rep = getUser(order.bookedById);
    const lines = [
      `*${db.storeInfo.name}* — Order Slip`,
      `Order ID: *${order.id}*`,
      `Status: ${order.status.toUpperCase()}`,
      `Store: ${store?.name || "—"} (${store?.area || ""})`,
      `Booked By: ${rep?.name || "—"}`,
      `Date: ${fmtDateTime(order.createdAt)}`,
      `Payment: ${order.paymentMode.toUpperCase()}`,
      `-----------------------`
    ];
    order.items.forEach((it, idx) => {
      lines.push(
        `${idx + 1}. ${it.name} — Qty: ${it.qty}${it.freeQty ? ` (+${it.freeQty} Free)` : ""} @ ${inr(it.rate)} = ${inr(it.lineSubtotal)}`
      );
    });
    lines.push(`-----------------------`);
    if (order.discountAmount > 0) lines.push(`Discount (${order.discountPct}%): -${inr(order.discountAmount)}`);
    lines.push(`GST: +${inr(order.gstAmount)}`);
    lines.push(`*Net Total: ${inr(order.netTotal)}*`);
    if (order.notes) lines.push(`Note: ${order.notes}`);
    return lines.join("\n");
  }

  function shareOrderWhatsApp(orderId) {
    const order = db.orders.find(o => o.id === orderId);
    if (!order) return;
    const text = buildWhatsAppText(order);
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  }

  // ========== VIEW: OWNER DASHBOARD ==========
  function renderDashboardView() {
    const todayStr = new Date().toISOString().slice(0, 10);
    const activeOrders = db.orders.filter(o => o.status !== "cancelled");
    const todayOrders = activeOrders.filter(o => (o.createdAt || "").slice(0, 10) === todayStr);
    const todayRevenue = todayOrders.reduce((s, o) => s + o.netTotal, 0);
    const pendingOrders = db.orders.filter(o => o.status === "pending");
    const lowStockMeds = db.medicines.filter(m => m.stock <= m.reorderLevel);

    // Last 7 days bar chart data
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("en-IN", { weekday: "short" });
      const val = activeOrders
        .filter(o => (o.createdAt || "").slice(0, 10) === key)
        .reduce((s, o) => s + o.netTotal, 0);
      days.push({ label, val });
    }
    const maxVal = Math.max(1000, ...days.map(d => d.val));

    // Rep leaderboard
    const repStats = db.users
      .filter(u => u.role === "rep")
      .map(u => {
        const os = activeOrders.filter(o => o.bookedById === u.id);
        return {
          user: u,
          count: os.length,
          total: os.reduce((s, o) => s + o.netTotal, 0)
        };
      })
      .sort((a, b) => b.total - a.total);
    const maxRepTotal = Math.max(1, ...repStats.map(r => r.total));

    // Status breakdown
    const statusCounts = STATUSES.map(st => ({
      st,
      count: db.orders.filter(o => o.status === st).length
    }));
    const totalCount = Math.max(1, db.orders.length);

    return `
      <div class="page-header">
        <div>
          <h1>Owner Dashboard</h1>
          <p>Live overview for ${esc(db.storeInfo.name)} · ${fmtDate(new Date().toISOString())}</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-outline btn-sm" data-nav="inventory">Manage Stock</button>
          <button class="btn btn-primary btn-sm" data-nav="book">+ Book Order</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card teal">
          <div class="kpi-label">Today's Revenue</div>
          <div class="kpi-value">${inrShort(todayRevenue)}</div>
          <div class="kpi-sub">${todayOrders.length} active booking${todayOrders.length === 1 ? "" : "s"} today</div>
        </div>
        <div class="kpi-card warn">
          <div class="kpi-label">Pending Approval</div>
          <div class="kpi-value">${pendingOrders.length}</div>
          <div class="kpi-sub">Waiting for confirmation</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Total Active Orders</div>
          <div class="kpi-value">${activeOrders.length}</div>
          <div class="kpi-sub">${inrShort(activeOrders.reduce((s, o) => s + o.netTotal, 0))} total value</div>
        </div>
        <div class="kpi-card ${lowStockMeds.length > 0 ? "danger" : ""}">
          <div class="kpi-label">Low / Out of Stock</div>
          <div class="kpi-value">${lowStockMeds.length}</div>
          <div class="kpi-sub">${db.medicines.length} medicines tracked</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-title-row">
            <h2>Last 7 Days Bookings</h2>
            <span class="muted-sm">Active order value</span>
          </div>
          <svg class="chart-svg" viewBox="0 0 420 180" role="img" aria-label="7-day bookings chart">
            ${days
              .map((d, i) => {
                const barH = Math.round((d.val / maxVal) * 120);
                const x = 18 + i * 57;
                const y = 142 - barH;
                return `
                <rect x="${x}" y="${y}" width="38" height="${Math.max(3, barH)}" rx="6" fill="${d.val > 0 ? "#0f766e" : "#e2e8f0"}"/>
                <text x="${x + 19}" y="${y - 6}" text-anchor="middle" font-size="10" fill="#475569" font-weight="600">${d.val > 0 ? "₹" + Math.round(d.val / 100) / 10 + "k" : ""}</text>
                <text x="${x + 19}" y="164" text-anchor="middle" font-size="11" fill="#64748b">${d.label}</text>`;
              })
              .join("")}
          </svg>
        </div>

        <div class="card">
          <div class="card-title-row">
            <h2>Representative Performance</h2>
            <button class="btn btn-outline btn-sm" data-nav="reps">View Team</button>
          </div>
          <div class="list-compact">
            ${repStats
              .map(
                r => `
              <div>
                <div style="display:flex;justify-content:space-between;font-size:13px;">
                  <strong>${esc(r.user.name)} <span class="muted-sm">(${esc(r.user.territory || "All")})</span></strong>
                  <span><strong>${inrShort(r.total)}</strong> · ${r.count} order${r.count === 1 ? "" : "s"}</span>
                </div>
                <div class="bar-track"><div class="bar-fill" style="width:${Math.round((r.total / maxRepTotal) * 100)}%"></div></div>
              </div>`
              )
              .join("")}
          </div>

          <div class="card-title-row" style="margin-top:18px;">
            <h3>Orders by Status</h3>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${statusCounts
              .map(
                s =>
                  `<span class="pill pill-${s.st}">${s.st}: ${s.count} (${Math.round((s.count / totalCount) * 100)}%)</span>`
              )
              .join("")}
          </div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-title-row">
            <h2>Pending Orders</h2>
            <button class="btn btn-outline btn-sm" data-nav="orders">All Orders</button>
          </div>
          ${
            pendingOrders.length === 0
              ? `<p class="muted-sm">All caught up! No pending orders right now.</p>`
              : `<div class="list-compact">
                  ${pendingOrders
                    .slice(0, 5)
                    .map(o => {
                      const st = getStore(o.storeId);
                      const rp = getUser(o.bookedById);
                      return `
                      <div class="list-row">
                        <div style="min-width:0;">
                          <strong>${esc(st?.name || "Store")}</strong>
                          <div class="muted-sm">${esc(o.id)} · ${esc(rp?.name || "—")} · ${inr(o.netTotal)}</div>
                        </div>
                        <div style="display:flex;gap:6px;flex-shrink:0;">
                          <button class="btn btn-primary btn-sm" data-order-status="${esc(o.id)}|confirmed">Confirm</button>
                          <button class="btn btn-outline btn-sm" data-view-order="${esc(o.id)}">View</button>
                        </div>
                      </div>`;
                    })
                    .join("")}
                </div>`
          }
        </div>

        <div class="card">
          <div class="card-title-row">
            <h2>Low Stock Alerts</h2>
            <button class="btn btn-outline btn-sm" data-nav="inventory">Restock</button>
          </div>
          ${
            lowStockMeds.length === 0
              ? `<p class="muted-sm">All medicines are adequately stocked.</p>`
              : `<div class="list-compact">
                  ${lowStockMeds
                    .slice(0, 6)
                    .map(
                      m => `
                    <div class="list-row">
                      <div style="min-width:0;">
                        <strong>${esc(m.name)}</strong>
                        <div class="muted-sm">${esc(m.manufacturer)} · Min ${m.reorderLevel}</div>
                      </div>
                      <div style="display:flex;align-items:center;gap:6px;">
                        <span class="pill ${m.stock <= 0 ? "pill-stock-out" : "pill-stock-low"}">${m.stock <= 0 ? "Out" : m.stock + " left"}</span>
                        <button class="btn btn-soft btn-sm" data-quick-stock="${esc(m.id)}|20">+20</button>
                      </div>
                    </div>`
                    )
                    .join("")}
                </div>`
          }
        </div>
      </div>
    `;
  }

  // ========== VIEW: INVENTORY (OWNER) ==========
  function renderInventoryView() {
    const q = session.invSearch.trim().toLowerCase();
    const filtered = db.medicines.filter(m => {
      if (session.invStockFilter === "low" && m.stock > m.reorderLevel) return false;
      if (session.invStockFilter === "out" && m.stock > 0) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        (m.composition || "").toLowerCase().includes(q) ||
        m.manufacturer.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    });

    return `
      <div class="page-header">
        <div>
          <h1>Medicine Inventory</h1>
          <p>${db.medicines.length} medicines · ${db.medicines.filter(m => m.stock <= m.reorderLevel).length} low/out of stock</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-outline btn-sm" id="export-inv-csv-btn">Export CSV</button>
          <button class="btn btn-primary btn-sm" data-open-med-modal="">+ Add Medicine</button>
        </div>
      </div>

      <div class="toolbar">
        <input id="inv-search-input" class="input search-input" type="search" placeholder="Search medicine, composition, company..." value="${esc(session.invSearch)}" />
        <select id="inv-stock-filter" class="select">
          <option value="all" ${session.invStockFilter === "all" ? "selected" : ""}>All Stock</option>
          <option value="low" ${session.invStockFilter === "low" ? "selected" : ""}>Low &amp; Out of Stock</option>
          <option value="out" ${session.invStockFilter === "out" ? "selected" : ""}>Out of Stock Only</option>
        </select>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Medicine</th>
              <th>Company / Pack</th>
              <th>Batch / Exp</th>
              <th class="text-right">MRP</th>
              <th class="text-right">PTR Rate</th>
              <th>Scheme</th>
              <th class="text-center">Stock</th>
              <th class="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${filtered
              .map(m => {
                const cls = m.stock <= 0 ? "pill-stock-out" : m.stock <= m.reorderLevel ? "pill-stock-low" : "pill-stock-ok";
                return `
                <tr>
                  <td>
                    <strong>${esc(m.name)}</strong>
                    <div class="muted-sm">${esc(m.composition || m.category)}</div>
                  </td>
                  <td>
                    ${esc(m.manufacturer)}
                    <div class="muted-sm">${esc(m.packSize)} · GST ${m.gst}%</div>
                  </td>
                  <td>
                    ${esc(m.batch || "—")}
                    <div class="muted-sm">Exp ${esc(m.expiry || "—")}</div>
                  </td>
                  <td class="text-right">${inr(m.mrp)}</td>
                  <td class="text-right"><strong>${inr(m.rate)}</strong></td>
                  <td>${m.scheme ? `<span class="scheme-tag">${esc(m.scheme)}</span>` : "—"}</td>
                  <td class="text-center">
                    <div style="display:inline-flex;align-items:center;gap:4px;">
                      <button class="btn btn-outline btn-sm" style="padding:2px 6px;" data-quick-stock="${esc(m.id)}|-10">-10</button>
                      <span class="pill ${cls}">${m.stock}</span>
                      <button class="btn btn-outline btn-sm" style="padding:2px 6px;" data-quick-stock="${esc(m.id)}|10">+10</button>
                    </div>
                  </td>
                  <td class="text-right" style="white-space:nowrap;">
                    <button class="btn btn-outline btn-sm" data-open-med-modal="${esc(m.id)}">Edit</button>
                    <button class="btn btn-danger-outline btn-sm" data-del-med="${esc(m.id)}">Del</button>
                  </td>
                </tr>`;
              })
              .join("")}
            ${filtered.length === 0 ? `<tr><td colspan="8" class="text-center muted">No medicines match this filter.</td></tr>` : ""}
          </tbody>
        </table>
      </div>
    `;
  }

  // ========== VIEW: STORES ==========
  function renderStoresView() {
    const isOwner = session.user.role === "owner";
    const q = session.storeSearch.trim().toLowerCase();
    const filtered = db.partnerStores.filter(s => {
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.contact.toLowerCase().includes(q) ||
        s.area.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q)
      );
    });

    return `
      <div class="page-header">
        <div>
          <h1>Partner Stores / Chemists</h1>
          <p>${db.partnerStores.length} stores registered across your routes</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-primary btn-sm" data-open-store-modal="">+ Add Partner Store</button>
        </div>
      </div>

      <div class="toolbar">
        <input id="store-search-input" class="input search-input" type="search" placeholder="Search store name, area, contact or phone..." value="${esc(session.storeSearch)}" />
      </div>

      <div class="grid-3">
        ${filtered
          .map(s => {
            const rep = getUser(s.repId);
            const orders = db.orders.filter(o => o.storeId === s.id && o.status !== "cancelled");
            const total = orders.reduce((sum, o) => sum + o.netTotal, 0);
            return `
            <div class="card" style="display:flex;flex-direction:column;gap:8px;">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                <div>
                  <strong style="font-size:15px;">${esc(s.name)}</strong>
                  <div class="muted-sm">${esc(s.area)}</div>
                </div>
                <span class="pill pill-confirmed">${orders.length} orders</span>
              </div>
              <div style="font-size:12.5px;">
                <div>Contact: <strong>${esc(s.contact)}</strong> · ${esc(s.phone)}</div>
                <div class="muted-sm">${esc(s.address)}</div>
                <div class="muted-sm">Rep: ${esc(rep?.name || "Unassigned")} · DL: ${esc(s.dlNumber || "—")}</div>
                <div class="muted-sm">Total Booked: <strong>${inr(total)}</strong> · Limit ${inrShort(s.creditLimit)}</div>
              </div>
              <div style="display:flex;gap:6px;margin-top:auto;padding-top:8px;border-top:1px dashed var(--border);">
                <button class="btn btn-primary btn-sm" style="flex:1;" data-book-for-store="${esc(s.id)}">Book Order</button>
                <button class="btn btn-outline btn-sm" data-open-store-modal="${esc(s.id)}">Edit</button>
                ${isOwner ? `<button class="btn btn-danger-outline btn-sm" data-del-store="${esc(s.id)}">Del</button>` : ""}
              </div>
            </div>`;
          })
          .join("")}
      </div>
    `;
  }

  // ========== VIEW: REPS (OWNER) ==========
  function renderRepsView() {
    const reps = db.users.filter(u => u.role === "rep");
    return `
      <div class="page-header">
        <div>
          <h1>Field Representatives</h1>
          <p>Manage your sales team and assigned routes</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-primary btn-sm" data-open-rep-modal="">+ Add Representative</button>
        </div>
      </div>

      <div class="grid-3">
        ${reps
          .map(r => {
            const orders = db.orders.filter(o => o.bookedById === r.id && o.status !== "cancelled");
            const val = orders.reduce((s, o) => s + o.netTotal, 0);
            const storeCount = db.partnerStores.filter(s => s.repId === r.id).length;
            return `
            <div class="card" style="display:flex;flex-direction:column;gap:10px;">
              <div style="display:flex;align-items:center;gap:10px;">
                <span class="avatar" style="width:42px;height:42px;font-size:15px;">${esc(initials(r.name))}</span>
                <div style="flex:1;min-width:0;">
                  <strong style="font-size:15px;">${esc(r.name)}</strong>
                  <div class="muted-sm">${esc(r.territory || "All Areas")}</div>
                </div>
                <span class="pill ${r.active !== false ? "pill-delivered" : "pill-cancelled"}">${r.active !== false ? "Active" : "Paused"}</span>
              </div>
              <div style="font-size:12.5px;">
                <div>Login ID: <code class="login-id-chip">${esc(r.username || "—")}</code></div>
                <div style="margin-top:4px;">Phone: <strong>${esc(r.phone)}</strong></div>
                <div class="muted-sm">${storeCount} assigned stores · ${orders.length} active orders</div>
                <div class="muted-sm">Total Booked: <strong>${inr(val)}</strong></div>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:auto;padding-top:8px;border-top:1px dashed var(--border);">
                <button class="btn btn-outline btn-sm" style="flex:1;" data-open-rep-modal="${esc(r.id)}">Edit / Password</button>
                <button class="btn btn-whatsapp btn-sm" data-share-rep="${esc(r.id)}">Share ID</button>
                <button class="btn btn-soft btn-sm" data-toggle-rep="${esc(r.id)}">${r.active !== false ? "Pause" : "Activate"}</button>
              </div>
            </div>`;
          })
          .join("")}
      </div>
    `;
  }

  // ========== VIEW: SETTINGS & BACKUP ==========
  function renderSettingsView() {
    const info = db.storeInfo;
    return `
      <div class="page-header">
        <div>
          <h1>Store Settings &amp; Data Backup</h1>
          <p>Update your medical store details shown on order slips, or export backups</p>
        </div>
      </div>

      <div class="grid-2">
        <form id="store-info-form" class="card">
          <div class="card-title-row"><h2>Medical Store Profile</h2></div>
          <div class="form-grid">
            <div class="form-field full">
              <label>Store Name</label>
              <input name="name" class="input" required value="${esc(info.name)}" />
            </div>
            <div class="form-field full">
              <label>Tagline</label>
              <input name="tagline" class="input" value="${esc(info.tagline || "")}" />
            </div>
            <div class="form-field">
              <label>Phone</label>
              <input name="phone" class="input" value="${esc(info.phone || "")}" />
            </div>
            <div class="form-field">
              <label>DL Number</label>
              <input name="dlNumber" class="input" value="${esc(info.dlNumber || "")}" />
            </div>
            <div class="form-field full">
              <label>Address</label>
              <input name="address" class="input" value="${esc(info.address || "")}" />
            </div>
            <div class="form-field full">
              <label>GSTIN</label>
              <input name="gstin" class="input" value="${esc(info.gstin || "")}" />
            </div>
          </div>
          <div style="margin-top:14px;">
            <button type="submit" class="btn btn-primary">Save Store Details</button>
          </div>
        </form>

        <form id="owner-auth-form" class="card">
          <div class="card-title-row"><h2>Owner Login &amp; Password</h2></div>
          <p class="muted-sm" style="margin:0 0 12px;">Change your owner Login ID or password anytime. Reps cannot view your dashboard or settings.</p>
          <div class="form-grid">
            <div class="form-field full">
              <label>Owner Login ID *</label>
              <input name="username" class="input" required value="${esc(session.user?.username || "owner")}" placeholder="e.g., owner" />
            </div>
            <div class="form-field full">
              <label>Current Password *</label>
              <input name="currentPassword" class="input" type="password" required placeholder="Enter current password to confirm" />
            </div>
            <div class="form-field">
              <label>New Password (optional)</label>
              <input name="newPassword" class="input" type="password" minlength="4" placeholder="Leave blank to keep same" />
            </div>
            <div class="form-field">
              <label>Confirm New Password</label>
              <input name="confirmPassword" class="input" type="password" minlength="4" placeholder="Re-type new password" />
            </div>
            <div class="form-field full">
              <label class="remember-row">
                <input name="showDemoCreds" type="checkbox" ${db.showDemoCreds !== false ? "checked" : ""} />
                <span>Show demo Login IDs hint on Login screen</span>
              </label>
            </div>
          </div>
          <div style="margin-top:14px;">
            <button type="submit" class="btn btn-primary">Update Login &amp; Password</button>
          </div>
        </form>

        <div class="card" style="display:flex;flex-direction:column;gap:12px;">
          <div class="card-title-row"><h2>Backup &amp; Export</h2></div>
          <p class="muted-sm" style="margin:0;">All data is stored right in your browser (localStorage) for free offline use. Download regular JSON backups so nothing is ever lost.</p>
          <button class="btn btn-soft btn-block" id="export-json-btn">Download Full Backup (.json)</button>
          <label class="btn btn-outline btn-block" style="cursor:pointer;">
            Restore Backup (.json)
            <input id="import-json-input" type="file" accept="application/json,.json" hidden />
          </label>
          <button class="btn btn-outline btn-block" id="export-orders-csv-btn">Export Orders Report (.csv)</button>
          <button class="btn btn-outline btn-block" id="export-inv-csv-btn">Export Medicine Stock (.csv)</button>
          <hr style="border:none;border-top:1px solid var(--border);margin:4px 0;" />
          <button class="btn btn-danger-outline btn-block" id="reset-demo-btn">Reset to Demo Sample Data</button>
          <div class="muted-sm" style="background:var(--surface-alt);padding:10px;border-radius:8px;border:1px solid var(--border);">
            <strong>Going online across multiple phones?</strong><br/>
            This folder also includes <code>schema.sql</code> ready for free cloud databases like Supabase or PostgreSQL when you want live multi-device sync.
          </div>
        </div>
      </div>
    `;
  }

  // ========== MODALS ==========
  function openModal(title, bodyHtml, footerHtml) {
    $("#modal-title").textContent = title;
    $("#modal-body").innerHTML = bodyHtml;
    $("#modal-footer").innerHTML = footerHtml || "";
    $("#modal-overlay").classList.remove("hidden");
  }

  function closeModal() {
    $("#modal-overlay").classList.add("hidden");
  }

  function openOrderSlipModal(orderId) {
    const order = db.orders.find(o => o.id === orderId);
    if (!order) return;
    const store = getStore(order.storeId);
    const rep = getUser(order.bookedById);

    const body = `
      <div class="slip">
        <div class="slip-head">
          <div>
            <h3>${esc(db.storeInfo.name)}</h3>
            <div class="muted-sm">${esc(db.storeInfo.address)} · Ph: ${esc(db.storeInfo.phone)}</div>
            <div class="muted-sm">DL: ${esc(db.storeInfo.dlNumber || "—")} · GSTIN: ${esc(db.storeInfo.gstin || "—")}</div>
          </div>
          <div class="text-right">
            <strong style="font-size:14px;">${esc(order.id)}</strong>
            <div style="margin-top:4px;"><span class="pill pill-${esc(order.status)}">${esc(order.status)}</span></div>
          </div>
        </div>

        <div class="slip-meta-grid">
          <div><strong>Partner Store:</strong> ${esc(store?.name || "—")}</div>
          <div><strong>Order Date:</strong> ${fmtDateTime(order.createdAt)}</div>
          <div><strong>Party DL / GSTIN:</strong> ${esc(store?.dlNumber || "—")} · ${esc(store?.gstin || "—")}</div>
          <div><strong>Booked By (Rep):</strong> ${esc(rep?.name || "—")} (${esc(rep?.username || "")})</div>
          <div><strong>Contact:</strong> ${esc(store?.contact || "—")} (${esc(store?.phone || "—")})</div>
          <div><strong>Payment / Delivery:</strong> ${esc(order.paymentMode.toUpperCase())} · ${fmtDate(order.expectedDate)}</div>
          <div style="grid-column:1 / -1;"><strong>Address:</strong> ${esc(store?.address || "—")}</div>
        </div>

        <div class="table-wrap" style="box-shadow:none;">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Medicine / Pack</th>
                <th>Batch / Exp</th>
                <th class="text-center">Qty (Free)</th>
                <th class="text-right">MRP</th>
                <th class="text-right">PTR Rate</th>
                <th class="text-right">GST</th>
                <th class="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${order.items
                .map((it, i) => {
                  const med = getMed(it.medicineId);
                  return `
                <tr>
                  <td>${i + 1}</td>
                  <td><strong>${esc(it.name)}</strong><div class="muted-sm">${esc(it.packSize)}</div></td>
                  <td>${esc(med?.batch || "—")}<div class="muted-sm">${esc(med?.expiry || "—")}</div></td>
                  <td class="text-center"><strong>${it.qty}</strong>${it.freeQty ? `<div class="muted-sm">+${it.freeQty} Free</div>` : ""}</td>
                  <td class="text-right">${med ? inr(med.mrp) : "—"}</td>
                  <td class="text-right">${inr(it.rate)}</td>
                  <td class="text-right">${it.gst}%</td>
                  <td class="text-right"><strong>${inr(it.lineSubtotal)}</strong></td>
                </tr>`;
                })
                .join("")}
            </tbody>
          </table>
        </div>

        <div class="totals-box">
          <div class="totals-line"><span>Subtotal</span><span>${inr(order.subtotal)}</span></div>
          ${order.discountAmount > 0 ? `<div class="totals-line"><span>Discount (${order.discountPct}%)</span><span>&minus;${inr(order.discountAmount)}</span></div>` : ""}
          <div class="totals-line"><span>GST</span><span>+${inr(order.gstAmount)}</span></div>
          <div class="totals-line grand"><span>Net Total</span><span>${inr(order.netTotal)}</span></div>
        </div>

        ${order.notes ? `<p class="muted-sm" style="margin-top:10px;"><strong>Notes:</strong> ${esc(order.notes)}</p>` : ""}
        <div class="slip-footer-note">Ready for entry in Marg ERP · Select "Save as PDF" in Print dialog to download PDF</div>
      </div>
    `;

    const footer = `
      <button class="btn btn-whatsapp btn-sm" data-wa-order="${esc(order.id)}">Share WhatsApp</button>
      <button class="btn btn-primary btn-sm" onclick="window.print()">Print / Save PDF</button>
      <button class="btn btn-outline btn-sm" data-close-modal>Done</button>
    `;

    openModal(`Order Slip — ${order.id}`, body, footer);
  }

  function openMedicineModal(medId) {
    const m = medId ? getMed(medId) : null;
    const body = `
      <form id="med-form" class="form-grid">
        <input type="hidden" name="id" value="${esc(m?.id || "")}" />
        <div class="form-field full">
          <label>Medicine Name *</label>
          <input name="name" class="input" required value="${esc(m?.name || "")}" placeholder="e.g., Dolo 650 Tablet" />
        </div>
        <div class="form-field full">
          <label>Composition / Generic Salt</label>
          <input name="composition" class="input" value="${esc(m?.composition || "")}" placeholder="e.g., Paracetamol 650mg" />
        </div>
        <div class="form-field">
          <label>Manufacturer / Company *</label>
          <input name="manufacturer" class="input" required value="${esc(m?.manufacturer || "")}" placeholder="e.g., Micro Labs" />
        </div>
        <div class="form-field">
          <label>Category *</label>
          <select name="category" class="select">
            ${CATEGORIES.filter(c => c !== "All")
              .map(c => `<option value="${esc(c)}" ${m?.category === c ? "selected" : ""}>${esc(c)}</option>`)
              .join("")}
          </select>
        </div>
        <div class="form-field">
          <label>Pack Size *</label>
          <input name="packSize" class="input" required value="${esc(m?.packSize || "10 Tabs/Strip")}" />
        </div>
        <div class="form-field">
          <label>Free Scheme (optional)</label>
          <input name="scheme" class="input" value="${esc(m?.scheme || "")}" placeholder="e.g., 10+1" />
        </div>
        <div class="form-field">
          <label>Batch Number</label>
          <input name="batch" class="input" value="${esc(m?.batch || "")}" />
        </div>
        <div class="form-field">
          <label>Expiry (YYYY-MM)</label>
          <input name="expiry" class="input" type="month" value="${esc(m?.expiry || "2028-06")}" />
        </div>
        <div class="form-field">
          <label>MRP (₹) *</label>
          <input name="mrp" class="input" type="number" step="0.01" min="0" required value="${m ? m.mrp : ""}" />
        </div>
        <div class="form-field">
          <label>PTR / Wholesale Rate (₹) *</label>
          <input name="rate" class="input" type="number" step="0.01" min="0" required value="${m ? m.rate : ""}" />
        </div>
        <div class="form-field">
          <label>GST (%)</label>
          <select name="gst" class="select">
            ${[0, 5, 12, 18]
              .map(g => `<option value="${g}" ${(m?.gst ?? 12) == g ? "selected" : ""}>${g}%</option>`)
              .join("")}
          </select>
        </div>
        <div class="form-field">
          <label>Stock Quantity *</label>
          <input name="stock" class="input" type="number" min="0" required value="${m ? m.stock : 50}" />
        </div>
        <div class="form-field full">
          <label>Low Stock Alert Threshold</label>
          <input name="reorderLevel" class="input" type="number" min="0" value="${m ? m.reorderLevel : 20}" />
        </div>
      </form>
    `;
    const footer = `
      <button class="btn btn-outline" data-close-modal>Cancel</button>
      <button class="btn btn-primary" type="submit" form="med-form">${m ? "Update Medicine" : "Add Medicine"}</button>
    `;
    openModal(m ? "Edit Medicine" : "Add New Medicine", body, footer);
  }

  function openStoreModal(storeId) {
    const s = storeId ? getStore(storeId) : null;
    const reps = db.users.filter(u => u.role === "rep");
    const defaultRep = s?.repId || (session.user.role === "rep" ? session.user.id : reps[0]?.id || "");
    const body = `
      <form id="store-form" class="form-grid">
        <input type="hidden" name="id" value="${esc(s?.id || "")}" />
        <div class="form-field full">
          <label>Partner Store / Chemist Name *</label>
          <input name="name" class="input" required value="${esc(s?.name || "")}" placeholder="e.g., Shree Ganesh Chemist" />
        </div>
        <div class="form-field">
          <label>Contact Person *</label>
          <input name="contact" class="input" required value="${esc(s?.contact || "")}" />
        </div>
        <div class="form-field">
          <label>Phone Number *</label>
          <input name="phone" class="input" required value="${esc(s?.phone || "")}" />
        </div>
        <div class="form-field">
          <label>Area / Route *</label>
          <input name="area" class="input" required value="${esc(s?.area || "")}" placeholder="e.g., North Zone" />
        </div>
        <div class="form-field">
          <label>Assigned Representative</label>
          <select name="repId" class="select">
            <option value="">Unassigned</option>
            ${reps.map(r => `<option value="${esc(r.id)}" ${defaultRep === r.id ? "selected" : ""}>${esc(r.name)}</option>`).join("")}
          </select>
        </div>
        <div class="form-field full">
          <label>Address *</label>
          <input name="address" class="input" required value="${esc(s?.address || "")}" />
        </div>
        <div class="form-field">
          <label>Drug License No.</label>
          <input name="dlNumber" class="input" value="${esc(s?.dlNumber || "")}" />
        </div>
        <div class="form-field">
          <label>GSTIN</label>
          <input name="gstin" class="input" value="${esc(s?.gstin || "")}" />
        </div>
        <div class="form-field full">
          <label>Credit Limit (₹)</label>
          <input name="creditLimit" class="input" type="number" min="0" value="${s ? s.creditLimit : 50000}" />
        </div>
      </form>
    `;
    const footer = `
      <button class="btn btn-outline" data-close-modal>Cancel</button>
      <button class="btn btn-primary" type="submit" form="store-form">${s ? "Update Store" : "Save Store"}</button>
    `;
    openModal(s ? "Edit Partner Store" : "Add Partner Store", body, footer);
  }

  function openRepModal(repId) {
    const r = repId ? getUser(repId) : null;
    const body = `
      <form id="rep-form" class="form-grid">
        <input type="hidden" name="id" value="${esc(r?.id || "")}" />
        <div class="form-field full">
          <label>Representative Name *</label>
          <input name="name" class="input" required value="${esc(r?.name || "")}" placeholder="e.g., Suresh Yadav" />
        </div>
        <div class="form-field">
          <label>Phone *</label>
          <input name="phone" class="input" required value="${esc(r?.phone || "")}" placeholder="10-digit mobile number" />
        </div>
        <div class="form-field">
          <label>Territory / Route</label>
          <input name="territory" class="input" value="${esc(r?.territory || "")}" placeholder="e.g., West Zone" />
        </div>
        <div class="form-field">
          <label>Login ID (Username) *</label>
          <input name="username" class="input" required value="${esc(r?.username || "")}" placeholder="e.g., suresh" />
        </div>
        <div class="form-field">
          <label>${r ? "Reset Password (optional)" : "Password *"}</label>
          <input name="password" class="input" type="password" ${r ? "" : "required"} minlength="4" placeholder="${r ? "Leave blank to keep same" : "Min 4 characters"}" />
        </div>
        <div class="form-field full">
          <div class="muted-sm">The representative can sign in using either their <strong>Login ID</strong> or <strong>Phone Number</strong> and this password.</div>
        </div>
      </form>
    `;
    const footer = `
      <button class="btn btn-outline" data-close-modal>Cancel</button>
      <button class="btn btn-primary" type="submit" form="rep-form">${r ? "Save Changes" : "Create Rep Login"}</button>
    `;
    openModal(r ? `Edit Rep — ${r.name}` : "Add Representative Login", body, footer);
  }

  // ========== EXPORTS ==========
  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function csvCell(v) {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  function exportOrdersCsv() {
    const headers = ["Order ID", "Date", "Store", "Area", "Booked By", "Status", "Payment", "Items", "Subtotal", "Discount", "GST", "Net Total", "Notes"];
    const rows = db.orders.map(o => [
      o.id,
      fmtDateTime(o.createdAt),
      getStore(o.storeId)?.name || "",
      getStore(o.storeId)?.area || "",
      getUser(o.bookedById)?.name || "",
      o.status,
      o.paymentMode,
      o.items.map(i => `${i.name} x${i.qty}`).join("; "),
      o.subtotal,
      o.discountAmount,
      o.gstAmount,
      o.netTotal,
      o.notes || ""
    ]);
    const csv = [headers, ...rows].map(r => r.map(csvCell).join(",")).join("\n");
    downloadFile(`om-medical-orders-${new Date().toISOString().slice(0, 10)}.csv`, csv, "text/csv;charset=utf-8");
    toast("Orders CSV exported.", "success");
  }

  function exportInventoryCsv() {
    const headers = ["Name", "Composition", "Company", "Category", "Pack Size", "Batch", "Expiry", "MRP", "PTR Rate", "GST%", "Scheme", "Stock", "Reorder Level"];
    const rows = db.medicines.map(m => [
      m.name, m.composition, m.manufacturer, m.category, m.packSize, m.batch, m.expiry, m.mrp, m.rate, m.gst, m.scheme, m.stock, m.reorderLevel
    ]);
    const csv = [headers, ...rows].map(r => r.map(csvCell).join(",")).join("\n");
    downloadFile(`om-medical-inventory-${new Date().toISOString().slice(0, 10)}.csv`, csv, "text/csv;charset=utf-8");
    toast("Inventory CSV exported.", "success");
  }

  // ========== EVENT DELEGATION ==========
  document.addEventListener("click", e => {
    const t = e.target;

    // Show/hide password toggle
    if (t.closest("#toggle-login-pass")) {
      const inp = $("#login-password");
      if (inp) {
        const isPass = inp.type === "password";
        inp.type = isPass ? "text" : "password";
        t.closest("#toggle-login-pass").textContent = isPass ? "Hide" : "Show";
      }
      return;
    }

    // Logout
    if (t.closest("#switch-user-btn")) {
      logout();
      return;
    }

    // Navigation
    const navBtn = t.closest("[data-nav]");
    if (navBtn) {
      navigate(navBtn.dataset.nav);
      return;
    }

    // Cart Drawer open/close
    if (t.closest("#header-cart-btn") || t.closest("#open-cart-btn")) {
      openCartDrawer();
      return;
    }
    if (t.closest("[data-close-drawer]") || t.id === "cart-drawer-overlay") {
      closeCartDrawer();
      return;
    }
    if (t.closest("[data-close-modal]") || t.id === "modal-overlay") {
      closeModal();
      return;
    }

    // Category filter chip
    const catChip = t.closest("[data-med-cat]");
    if (catChip) {
      session.medCategory = catChip.dataset.medCat;
      renderView();
      return;
    }

    // Medicine card qty actions
    const addBtn = t.closest("[data-qty-add]");
    if (addBtn) {
      setCartQty(addBtn.dataset.qtyAdd, 1);
      return;
    }
    const incBtn = t.closest("[data-qty-inc]");
    if (incBtn) {
      const id = incBtn.dataset.qtyInc;
      setCartQty(id, (parseInt(session.cart[id], 10) || 0) + 1);
      return;
    }
    const decBtn = t.closest("[data-qty-dec]");
    if (decBtn) {
      const id = decBtn.dataset.qtyDec;
      setCartQty(id, (parseInt(session.cart[id], 10) || 0) - 1);
      return;
    }

    // Cart drawer actions
    const cartInc = t.closest("[data-cart-inc]");
    if (cartInc) {
      const id = cartInc.dataset.cartInc;
      setCartQty(id, (parseInt(session.cart[id], 10) || 0) + 1);
      renderCartDrawer();
      return;
    }
    const cartDec = t.closest("[data-cart-dec]");
    if (cartDec) {
      const id = cartDec.dataset.cartDec;
      setCartQty(id, (parseInt(session.cart[id], 10) || 0) - 1);
      renderCartDrawer();
      return;
    }
    const cartRem = t.closest("[data-cart-remove]");
    if (cartRem) {
      setCartQty(cartRem.dataset.cartRemove, 0);
      renderCartDrawer();
      return;
    }
    if (t.closest("#clear-cart-btn")) {
      if (confirm("Clear all items from the current order cart?")) {
        session.cart = {};
        renderCartDrawer();
        renderView();
      }
      return;
    }
    if (t.closest("#submit-order-btn")) {
      submitOrder();
      return;
    }

    // Order actions
    const viewOrder = t.closest("[data-view-order]");
    if (viewOrder) {
      openOrderSlipModal(viewOrder.dataset.viewOrder);
      return;
    }
    const statusBtn = t.closest("[data-order-status]");
    if (statusBtn) {
      const [orderId, newStatus] = statusBtn.dataset.orderStatus.split("|");
      updateOrderStatus(orderId, newStatus);
      return;
    }
    const reorderBtn = t.closest("[data-reorder]");
    if (reorderBtn) {
      reorderIntoCart(reorderBtn.dataset.reorder);
      return;
    }
    const waBtn = t.closest("[data-wa-order]");
    if (waBtn) {
      shareOrderWhatsApp(waBtn.dataset.waOrder);
      return;
    }

    // Inventory actions
    const medModalBtn = t.closest("[data-open-med-modal]");
    if (medModalBtn) {
      openMedicineModal(medModalBtn.dataset.openMedModal);
      return;
    }
    const quickStock = t.closest("[data-quick-stock]");
    if (quickStock) {
      const [id, delta] = quickStock.dataset.quickStock.split("|");
      const med = getMed(id);
      if (med) {
        med.stock = Math.max(0, med.stock + parseInt(delta, 10));
        saveState();
        renderView();
        toast(`${med.name} stock updated to ${med.stock}.`, "success");
      }
      return;
    }
    const delMed = t.closest("[data-del-med]");
    if (delMed) {
      const med = getMed(delMed.dataset.delMed);
      if (med && confirm(`Delete "${med.name}" from inventory?`)) {
        db.medicines = db.medicines.filter(m => m.id !== med.id);
        delete session.cart[med.id];
        saveState();
        renderView();
        toast("Medicine removed.", "success");
      }
      return;
    }

    // Store actions
    const storeModalBtn = t.closest("[data-open-store-modal]");
    if (storeModalBtn) {
      openStoreModal(storeModalBtn.dataset.openStoreModal);
      return;
    }
    const bookForStore = t.closest("[data-book-for-store]");
    if (bookForStore) {
      session.selectedStoreId = bookForStore.dataset.bookForStore;
      navigate("book");
      return;
    }
    const delStore = t.closest("[data-del-store]");
    if (delStore) {
      const st = getStore(delStore.dataset.delStore);
      if (st && confirm(`Delete partner store "${st.name}"?`)) {
        db.partnerStores = db.partnerStores.filter(s => s.id !== st.id);
        saveState();
        renderView();
        toast("Store deleted.", "success");
      }
      return;
    }

    // Rep actions
    const repModalBtn = t.closest("[data-open-rep-modal]");
    if (repModalBtn) {
      openRepModal(repModalBtn.dataset.openRepModal);
      return;
    }
    const shareRep = t.closest("[data-share-rep]");
    if (shareRep) {
      const rep = getUser(shareRep.dataset.shareRep);
      if (rep) {
        const text = [
          `*${db.storeInfo.name}* — Rep Login Details`,
          `Name: ${rep.name}`,
          `Login ID: *${rep.username}*`,
          `Phone: ${rep.phone}`,
          `Area: ${rep.territory || "All Areas"}`,
          `Password: (ask Owner if forgotten)`
        ].join("\n");
        window.open(`https://wa.me/${String(rep.phone || "").replace(/\D/g, "")}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
      }
      return;
    }
    const toggleRep = t.closest("[data-toggle-rep]");
    if (toggleRep) {
      const rep = getUser(toggleRep.dataset.toggleRep);
      if (rep) {
        rep.active = rep.active === false ? true : false;
        saveState();
        renderView();
        toast(`${rep.name} marked ${rep.active ? "Active" : "Paused"}.`, "success");
      }
      return;
    }

    // Exports & Backup
    if (t.closest("#export-orders-csv-btn")) {
      exportOrdersCsv();
      return;
    }
    if (t.closest("#export-inv-csv-btn")) {
      exportInventoryCsv();
      return;
    }
    if (t.closest("#export-json-btn")) {
      downloadFile(
        `om-medical-backup-${new Date().toISOString().slice(0, 10)}.json`,
        JSON.stringify(db, null, 2),
        "application/json"
      );
      toast("Full backup downloaded.", "success");
      return;
    }
    if (t.closest("#reset-demo-btn")) {
      if (confirm("Reset all orders, stock, and stores back to demo sample data?")) {
        db = loadSeedState();
        saveState();
        session.cart = {};
        renderShell();
        renderView();
        toast("Demo data restored.", "success");
      }
      return;
    }
  });

  // Input & Change listeners
  document.addEventListener("input", e => {
    const t = e.target;

    if (t.id === "med-search-input") {
      session.medSearch = t.value;
      const pos = t.selectionStart;
      renderView();
      const el = $("#med-search-input");
      if (el) { el.focus(); el.setSelectionRange(pos, pos); }
      return;
    }
    if (t.id === "order-search-input") {
      session.orderSearch = t.value;
      const pos = t.selectionStart;
      renderView();
      const el = $("#order-search-input");
      if (el) { el.focus(); el.setSelectionRange(pos, pos); }
      return;
    }
    if (t.id === "inv-search-input") {
      session.invSearch = t.value;
      const pos = t.selectionStart;
      renderView();
      const el = $("#inv-search-input");
      if (el) { el.focus(); el.setSelectionRange(pos, pos); }
      return;
    }
    if (t.id === "store-search-input") {
      session.storeSearch = t.value;
      const pos = t.selectionStart;
      renderView();
      const el = $("#store-search-input");
      if (el) { el.focus(); el.setSelectionRange(pos, pos); }
      return;
    }

    if (t.id === "cart-discount-input") {
      session.cartDiscountPct = Math.min(100, Math.max(0, Number(t.value) || 0));
      const totals = computeCartTotals();
      const box = $(".totals-box", $("#cart-drawer-body"));
      if (box) {
        box.innerHTML = `
          <div class="totals-line"><span>Total Paid Units (+ Free)</span><strong>${totals.totalUnits}${totals.totalFree ? ` (+${totals.totalFree})` : ""}</strong></div>
          <div class="totals-line"><span>Subtotal</span><span>${inr(totals.subtotal)}</span></div>
          ${totals.discountAmount > 0 ? `<div class="totals-line"><span>Discount (${totals.discountPct}%)</span><span>&minus;${inr(totals.discountAmount)}</span></div>` : ""}
          <div class="totals-line"><span>Estimated GST</span><span>+${inr(totals.gstAmount)}</span></div>
          <div class="totals-line grand"><span>Net Order Total</span><span>${inr(totals.netTotal)}</span></div>
        `;
      }
      updateCartIndicators();
      return;
    }
    if (t.id === "cart-notes-input") {
      session.cartNotes = t.value;
      return;
    }
  });

  document.addEventListener("change", e => {
    const t = e.target;

    if (t.id === "booking-store-select" || t.id === "drawer-store-select") {
      session.selectedStoreId = t.value;
      if (t.id === "booking-store-select") renderView();
      else {
        const st = getStore(session.selectedStoreId);
        $("#cart-store-subtitle").textContent = st ? `${st.name} · ${st.area}` : "Please select a partner store first";
      }
      return;
    }
    if (t.id === "order-status-filter") {
      session.orderFilterStatus = t.value;
      renderView();
      return;
    }
    if (t.id === "order-rep-filter") {
      session.orderFilterRep = t.value;
      renderView();
      return;
    }
    if (t.id === "inv-stock-filter") {
      session.invStockFilter = t.value;
      renderView();
      return;
    }
    if (t.id === "cart-payment-select") {
      session.cartPaymentMode = t.value;
      return;
    }
    if (t.id === "cart-date-input") {
      session.cartExpectedDate = t.value;
      return;
    }
    if (t.dataset.qtyInput) {
      setCartQty(t.dataset.qtyInput, t.value);
      return;
    }
    if (t.dataset.cartInput) {
      setCartQty(t.dataset.cartInput, t.value);
      renderCartDrawer();
      return;
    }
    if (t.id === "import-json-input") {
      const file = t.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!parsed.medicines || !parsed.orders || !parsed.partnerStores || !parsed.users) {
            throw new Error("Invalid backup structure");
          }
          db = parsed;
          saveState();
          renderShell();
          renderView();
          toast("Backup restored successfully!", "success");
        } catch (err) {
          toast("Invalid backup JSON file.", "error");
        }
      };
      reader.readAsText(file);
      return;
    }
  });

  // Form submissions
  document.addEventListener("submit", e => {
    const form = e.target;

    if (form.id === "med-form") {
      e.preventDefault();
      const fd = new FormData(form);
      const id = String(fd.get("id") || "");
      const obj = {
        id: id || uid("med"),
        name: String(fd.get("name")).trim(),
        composition: String(fd.get("composition") || "").trim(),
        manufacturer: String(fd.get("manufacturer")).trim(),
        category: String(fd.get("category")),
        packSize: String(fd.get("packSize")).trim(),
        scheme: String(fd.get("scheme") || "").trim(),
        batch: String(fd.get("batch") || "").trim(),
        expiry: String(fd.get("expiry") || "").trim(),
        mrp: Number(fd.get("mrp")) || 0,
        rate: Number(fd.get("rate")) || 0,
        gst: Number(fd.get("gst")) || 0,
        stock: Math.max(0, parseInt(fd.get("stock"), 10) || 0),
        reorderLevel: Math.max(0, parseInt(fd.get("reorderLevel"), 10) || 0)
      };
      if (id) {
        const idx = db.medicines.findIndex(m => m.id === id);
        if (idx >= 0) db.medicines[idx] = obj;
      } else {
        db.medicines.unshift(obj);
      }
      saveState();
      closeModal();
      renderView();
      toast(id ? "Medicine updated." : "Medicine added.", "success");
      return;
    }

    if (form.id === "store-form") {
      e.preventDefault();
      const fd = new FormData(form);
      const id = String(fd.get("id") || "");
      const obj = {
        id: id || uid("st"),
        name: String(fd.get("name")).trim(),
        contact: String(fd.get("contact")).trim(),
        phone: String(fd.get("phone")).trim(),
        area: String(fd.get("area")).trim(),
        repId: String(fd.get("repId") || ""),
        address: String(fd.get("address")).trim(),
        dlNumber: String(fd.get("dlNumber") || "").trim(),
        gstin: String(fd.get("gstin") || "").trim(),
        creditLimit: Number(fd.get("creditLimit")) || 0,
        active: true
      };
      if (id) {
        const idx = db.partnerStores.findIndex(s => s.id === id);
        if (idx >= 0) db.partnerStores[idx] = obj;
      } else {
        db.partnerStores.unshift(obj);
        if (session.view === "book") session.selectedStoreId = obj.id;
      }
      saveState();
      closeModal();
      renderView();
      toast(id ? "Partner store updated." : "Partner store added.", "success");
      return;
    }

    if (form.id === "login-form") {
      e.preventDefault();
      const fd = new FormData(form);
      const remember = $("#login-remember")?.checked ?? true;
      attemptLogin(fd.get("username"), String(fd.get("password") || ""), remember);
      return;
    }

    if (form.id === "owner-auth-form") {
      e.preventDefault();
      const fd = new FormData(form);
      const owner = getUser(session.user?.id);
      if (!owner) return;
      const curPass = String(fd.get("currentPassword") || "");
      if (!verifyPassword(owner, curPass)) {
        toast("Current password is incorrect.", "error");
        return;
      }
      const newUsername = normalizeUsername(fd.get("username"));
      if (!newUsername) {
        toast("Please enter a valid Login ID (letters/numbers).", "error");
        return;
      }
      const clash = db.users.find(u => u.id !== owner.id && String(u.username || "").toLowerCase() === newUsername);
      if (clash) {
        toast(`Login ID "${newUsername}" is already used by ${clash.name}.`, "error");
        return;
      }
      const newPass = String(fd.get("newPassword") || "");
      const confirmPass = String(fd.get("confirmPassword") || "");
      if (newPass) {
        if (newPass.length < 4) {
          toast("New password must be at least 4 characters.", "error");
          return;
        }
        if (newPass !== confirmPass) {
          toast("New password and confirm password do not match.", "error");
          return;
        }
        owner.passSalt = makeUserSalt(owner);
        owner.passwordHash = hashPassword(newPass, owner.passSalt);
      }
      owner.username = newUsername;
      db.showDemoCreds = !!fd.get("showDemoCreds");
      session.user = owner;
      saveState();
      form.reset();
      renderView();
      toast("Owner login details updated!", "success");
      return;
    }

    if (form.id === "rep-form") {
      e.preventDefault();
      const fd = new FormData(form);
      const id = String(fd.get("id") || "");
      const username = normalizeUsername(fd.get("username"));
      const password = String(fd.get("password") || "");
      if (!username) {
        toast("Login ID is required (letters/numbers).", "error");
        return;
      }
      const clash = db.users.find(u => u.id !== id && String(u.username || "").toLowerCase() === username);
      if (clash) {
        toast(`Login ID "${username}" is already taken by ${clash.name}.`, "error");
        return;
      }
      if (id) {
        const rep = getUser(id);
        if (rep) {
          rep.name = String(fd.get("name")).trim();
          rep.phone = String(fd.get("phone")).trim();
          rep.territory = String(fd.get("territory") || "").trim();
          rep.username = username;
          if (password) {
            if (password.length < 4) {
              toast("Password must be at least 4 characters.", "error");
              return;
            }
            rep.passSalt = makeUserSalt(rep);
            rep.passwordHash = hashPassword(password, rep.passSalt);
          }
        }
      } else {
        if (password.length < 4) {
          toast("Password must be at least 4 characters.", "error");
          return;
        }
        const newId = uid("rep");
        db.users.push({
          id: newId,
          name: String(fd.get("name")).trim(),
          phone: String(fd.get("phone")).trim(),
          territory: String(fd.get("territory") || "").trim(),
          username,
          passSalt: newId,
          passwordHash: hashPassword(password, newId),
          role: "rep",
          active: true
        });
      }
      saveState();
      closeModal();
      renderView();
      toast(id ? "Representative login updated." : `Rep created! Login ID: ${username}`, "success");
      return;
    }

    if (form.id === "store-info-form") {
      e.preventDefault();
      const fd = new FormData(form);
      db.storeInfo = {
        name: String(fd.get("name")).trim(),
        tagline: String(fd.get("tagline") || "").trim(),
        phone: String(fd.get("phone") || "").trim(),
        dlNumber: String(fd.get("dlNumber") || "").trim(),
        address: String(fd.get("address") || "").trim(),
        gstin: String(fd.get("gstin") || "").trim()
      };
      saveState();
      renderShell();
      document.title = `${db.storeInfo.name} — Order Booking`;
      toast("Store details saved.", "success");
      return;
    }
  });

  // Boot app (restore signed-in session if active)
  const savedUser = readSessionUser();
  if (savedUser) {
    loginAs(savedUser);
  } else {
    renderLogin();
  }
})();
