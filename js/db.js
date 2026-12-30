/* ==========================================================================
   CUCI KARPET BANGKA — Unified Persistence Layer
   Supports:
   1. Supabase Cloud REST API (Multi-Device Online Mode)
   2. Local Python SQLite API (/api/*)
   3. LocalStorage Offline Fallback (so static preview / Netlify without Supabase works too)
   ========================================================================== */

const CKB_DB = (() => {
  const LS_STATE_KEY = "ckb_app_state_v1";
  const LS_CLOUD_KEY = "ckb_supabase_config_v1";

  let mode = "localStorage"; // 'supabase' | 'sqlite' | 'localStorage'
  let cloudConfig = loadCloudConfig();
  let state = {
    settings: structuredClone(CKB_CONFIG.DEFAULT_SETTINGS),
    customers: [],
    orders: [],
  };

  function loadCloudConfig() {
    try {
      const raw = localStorage.getItem(LS_CLOUD_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return { enabled: false, url: "", anonKey: "" };
  }

  function normalizeSupabaseUrl(rawUrl) {
    let u = String(rawUrl || "").trim().replace(/^["']|["']$/g, "");
    if (!u) return "";
    // If user copied Supabase Dashboard URL: https://supabase.com/dashboard/project/<ref>/...
    const dashMatch = u.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i);
    if (dashMatch) {
      return `https://${dashMatch[1]}.supabase.co`;
    }
    if (!/^https?:\/\//i.test(u)) {
      u = "https://" + u;
    }
    try {
      const parsed = new URL(u);
      // Always keep clean origin (strips accidental /rest/v1, /auth/v1, trailing paths)
      return parsed.origin;
    } catch (_) {
      return u.replace(/\/rest\/v1.*$/i, "").replace(/\/+$/, "");
    }
  }

  function saveCloudConfig(cfg) {
    const cleanUrl = normalizeSupabaseUrl(cfg.url);
    cloudConfig = {
      enabled: Boolean(cfg.enabled && cleanUrl && cfg.anonKey),
      url: cleanUrl,
      anonKey: String(cfg.anonKey || "").trim(),
    };
    localStorage.setItem(LS_CLOUD_KEY, JSON.stringify(cloudConfig));
  }

  function getCloudConfig() {
    return { ...cloudConfig };
  }

  function getMode() {
    return mode;
  }

  function getState() {
    return state;
  }

  function cacheToLocal() {
    try {
      localStorage.setItem(LS_STATE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn("LocalStorage quota warning:", e);
    }
  }

  const ORDER_DB_COLUMNS = [
    "id",
    "order_number",
    "customer_id",
    "customer_name",
    "customer_phone",
    "customer_address",
    "customer_landmark",
    "shareloc_url",
    "area",
    "order_type",
    "status",
    "estimated_carpet_count",
    "pickup_date",
    "pickup_time",
    "delivery_date",
    "delivery_time",
    "received_at",
    "due_date",
    "completed_at",
    "items",
    "photos",
    "is_measured",
    "subtotal",
    "discount_gmaps",
    "discount_gmaps_amount",
    "discount_manual",
    "delivery_fee",
    "total",
    "payment_status",
    "payment_method",
    "paid_amount",
    "paid_at",
    "notes",
    "warranty_count",
    "warranty_notes",
    "pickup_notified_at",
    "ready_notified_at",
    "status_history",
    "created_at",
    "updated_at",
  ];

  // Unpacks extended metadata (mushola/percent discount & free warranty claim) safely
  // from status_history so existing Supabase & SQLite schemas require zero migrations!
  function hydrateOrderMeta(rawOrder) {
    const o = { ...rawOrder };
    const hist = Array.isArray(o.status_history) ? o.status_history : [];
    const metaEntry = hist.find((h) => h && h.status === "__meta");
    const m = metaEntry?.meta || {};
    o.discount_percent = Number(o.discount_percent ?? m.discount_percent ?? 0) || 0;
    o.discount_percent_amount = Number(o.discount_percent_amount ?? m.discount_percent_amount ?? 0) || 0;
    o.discount_label = String(o.discount_label ?? m.discount_label ?? "");
    o.discount_nominal = Number(
      o.discount_nominal ??
        m.discount_nominal ??
        (o.discount_percent > 0 ? 0 : Number(o.discount_manual) || 0)
    ) || 0;
    o.is_warranty_order = Boolean(o.is_warranty_order ?? m.is_warranty_order ?? (o.payment_status === "warranty_free"));
    o.warranty_ref_order = String(o.warranty_ref_order ?? m.warranty_ref_order ?? "");
    o.warranty_reason = String(o.warranty_reason ?? m.warranty_reason ?? "");
    return o;
  }

  function packOrderForDb(order) {
    const hist = (Array.isArray(order.status_history) ? order.status_history : []).filter(
      (h) => !h || h.status !== "__meta"
    );
    const metaObj = {
      discount_percent: Number(order.discount_percent) || 0,
      discount_percent_amount: Number(order.discount_percent_amount) || 0,
      discount_label: String(order.discount_label || ""),
      discount_nominal: Number(order.discount_nominal) || 0,
      is_warranty_order: Boolean(order.is_warranty_order),
      warranty_ref_order: String(order.warranty_ref_order || ""),
      warranty_reason: String(order.warranty_reason || ""),
    };
    const packedHist = [...hist, { status: "__meta", at: order.updated_at || new Date().toISOString(), meta: metaObj }];
    const dbRow = {};
    for (const col of ORDER_DB_COLUMNS) {
      if (col === "status_history") dbRow[col] = packedHist;
      else if (order[col] !== undefined) dbRow[col] = order[col];
    }
    return dbRow;
  }

  function mergeSettings(rawSettings) {
    const def = structuredClone(CKB_CONFIG.DEFAULT_SETTINGS);
    if (!rawSettings) return def;
    return {
      business: { ...def.business, ...(rawSettings.business || {}) },
      shipping: { ...def.shipping, ...(rawSettings.shipping || {}) },
      security: { ...def.security, ...(rawSettings.security || {}) },
      catalog:
        Array.isArray(rawSettings.catalog) && rawSettings.catalog.length > 0
          ? rawSettings.catalog
          : def.catalog,
    };
  }

  // ---- Supabase REST helpers ----
  function buildSbHeaders(key, extra = {}) {
    const cleanKey = String(key || "").trim();
    const headers = {
      apikey: cleanKey,
      ...extra,
    };
    // Legacy JWT anon key (eyJ...) supports Bearer; new sb_publishable_ keys only use apikey header
    if (!cleanKey.startsWith("sb_publishable_")) {
      headers.Authorization = `Bearer ${cleanKey}`;
    }
    return headers;
  }

  async function sbFetch(table, method = "GET", body = null, query = "") {
    const url = `${cloudConfig.url}/rest/v1/${table}${query ? "?" + query : ""}`;
    const headers = buildSbHeaders(cloudConfig.anonKey, {
      "Content-Type": "application/json",
    });
    if (method === "POST") {
      headers["Prefer"] = "resolution=merge-duplicates,return=representation";
    }
    const resp = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!resp.ok) {
      const txt = await resp.text();
      throw new Error(`Supabase (${resp.status}): ${txt}`);
    }
    if (resp.status === 204) return null;
    const text = await resp.text();
    return text ? JSON.parse(text) : null;
  }

  async function testSupabaseConnection(url, anonKey) {
    const cleanUrl = normalizeSupabaseUrl(url);
    const cleanKey = String(anonKey || "").trim();
    if (!cleanUrl || !cleanUrl.includes(".supabase.co")) {
      throw new Error(
        "Project URL harus berformat https://xxxxx.supabase.co (ambil dari Supabase → Project Settings → Data API)."
      );
    }
    const resp = await fetch(`${cleanUrl}/rest/v1/ckb_settings?select=key&limit=1`, {
      headers: buildSbHeaders(cleanKey),
    });
    if (!resp.ok) {
      const txt = await resp.text();
      if (txt.includes("PGRST125")) {
        throw new Error(
          "Format Project URL tidak valid (PGRST125). Pastikan hanya https://xxxxx.supabase.co tanpa tambahan /rest/v1 di belakangnya."
        );
      }
      if (txt.includes("PGRST205") || txt.includes("42P01") || txt.includes("Could not find the table")) {
        throw new Error(
          "Koneksi Supabase berhasil, tapi tabel ckb_settings belum dibuat! Jalankan dulu isi file supabase-schema.sql di Supabase → SQL Editor."
        );
      }
      if (resp.status === 401 || txt.includes("Invalid API key")) {
        throw new Error(
          "Anon Public Key tidak valid (401). Salin ulang kunci 'anon public' (atau publishable key) dari Supabase → Project Settings → API Keys."
        );
      }
      throw new Error(`Gagal terhubung (${resp.status}): ${txt}`);
    }
    return cleanUrl;
  }

  // ---- Init & Load ----
  async function init() {
    // 1. Check URL query for quick cloud onboarding (?sb_url=...&sb_key=...)
    try {
      const params = new URLSearchParams(window.location.search);
      const qUrl = params.get("sb_url");
      const qKey = params.get("sb_key");
      if (qUrl && qKey) {
        saveCloudConfig({ enabled: true, url: qUrl, anonKey: qKey });
        // Clean sensitive key from address bar
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    } catch (_) {}

    // 2. Try Supabase if configured
    if (cloudConfig.enabled && cloudConfig.url && cloudConfig.anonKey) {
      try {
        const [setRows, custRows, ordRows] = await Promise.all([
          sbFetch("ckb_settings", "GET", null, "select=*"),
          sbFetch("ckb_customers", "GET", null, "select=*&order=updated_at.desc"),
          sbFetch("ckb_orders", "GET", null, "select=*&order=created_at.desc"),
        ]);
        const settingsMap = {};
        (setRows || []).forEach((r) => {
          settingsMap[r.key] = r.value;
        });
        state = {
          settings: mergeSettings(settingsMap),
          customers: custRows || [],
          orders: (ordRows || []).map(hydrateOrderMeta),
        };
        mode = "supabase";
        cacheToLocal();
        return state;
      } catch (e) {
        console.warn("Supabase unreachable, falling back:", e);
      }
    }

    // 3. Try Local Python SQLite API
    try {
      const resp = await fetch("/api/state", { cache: "no-store" });
      if (resp.ok) {
        const data = await resp.json();
        state = {
          settings: mergeSettings(data.settings),
          customers: data.customers || [],
          orders: (data.orders || []).map(hydrateOrderMeta),
        };
        mode = "sqlite";
        cacheToLocal();
        return state;
      }
    } catch (_) {
      // Static mode without Python server
    }

    // 4. LocalStorage Fallback
    mode = "localStorage";
    try {
      const cached = localStorage.getItem(LS_STATE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        state = {
          settings: mergeSettings(parsed.settings),
          customers: parsed.customers || [],
          orders: (parsed.orders || []).map(hydrateOrderMeta),
        };
        return state;
      }
    } catch (_) {}

    // Seed minimal demo data if completely empty in static localStorage mode
    state = {
      settings: structuredClone(CKB_CONFIG.DEFAULT_SETTINGS),
      customers: [],
      orders: [],
    };
    cacheToLocal();
    return state;
  }

  async function refresh() {
    return init();
  }

  // ---- CRUD: Customers ----
  async function saveCustomer(customer) {
    const ts = new Date().toISOString();
    const record = {
      id: customer.id || "cust-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      name: String(customer.name || "").trim(),
      phone: normalizePhoneWA(customer.phone),
      address: String(customer.address || "").trim(),
      landmark: String(customer.landmark || "").trim(),
      area: customer.area || "pangkalpinang",
      shareloc_url: String(customer.shareloc_url || "").trim(),
      shareloc_history: Array.isArray(customer.shareloc_history) ? customer.shareloc_history : [],
      notes: String(customer.notes || "").trim(),
      gmaps_reviewed: Boolean(customer.gmaps_reviewed),
      gmaps_discount_claimed: Boolean(customer.gmaps_discount_claimed),
      created_at: customer.created_at || ts,
      updated_at: ts,
    };

    // Auto-append new shareloc URL to history if unique
    if (record.shareloc_url) {
      const exists = record.shareloc_history.some(
        (h) => (h.url || "").trim() === record.shareloc_url
      );
      if (!exists) {
        record.shareloc_history = [
          {
            url: record.shareloc_url,
            label: record.landmark || record.address.slice(0, 36) || "Lokasi Pelanggan",
            savedAt: todayStr(0),
          },
          ...record.shareloc_history,
        ];
      }
    }

    if (mode === "supabase") {
      await sbFetch("ckb_customers", "POST", [record]);
    } else if (mode === "sqlite") {
      const resp = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(record),
      });
      if (!resp.ok) throw new Error("Gagal menyimpan pelanggan");
    }

    const idx = state.customers.findIndex((c) => c.id === record.id);
    if (idx >= 0) state.customers[idx] = record;
    else state.customers.unshift(record);

    // Automatically propagate updated customer name/phone (and address/shareloc on active orders)
    // to all linked orders so Pesanan, Kurir, Dashboard, & Nota always stay in sync!
    const updatedOrders = [];
    state.orders = state.orders.map((o) => {
      if (o.customer_id !== record.id) return o;
      const isActive = o.status !== "selesai";
      const next = {
        ...o,
        customer_name: record.name,
        customer_phone: record.phone,
        customer_address: isActive || !o.customer_address ? record.address : o.customer_address,
        customer_landmark: isActive || !o.customer_landmark ? record.landmark : o.customer_landmark,
        area: isActive ? record.area : o.area,
        shareloc_url: isActive || !o.shareloc_url ? record.shareloc_url : o.shareloc_url,
        updated_at: ts,
      };
      const changed =
        next.customer_name !== o.customer_name ||
        next.customer_phone !== o.customer_phone ||
        next.customer_address !== o.customer_address ||
        next.customer_landmark !== o.customer_landmark ||
        next.area !== o.area ||
        next.shareloc_url !== o.shareloc_url;
      if (changed) updatedOrders.push(next);
      return next;
    });

    if (updatedOrders.length > 0 && mode === "supabase") {
      await sbFetch("ckb_orders", "POST", updatedOrders.map(packOrderForDb));
    }

    cacheToLocal();
    return record;
  }

  async function deleteCustomer(customerId) {
    if (mode === "supabase") {
      await sbFetch("ckb_customers", "DELETE", null, `id=eq.${encodeURIComponent(customerId)}`);
    } else if (mode === "sqlite") {
      await fetch(`/api/customers/${encodeURIComponent(customerId)}`, { method: "DELETE" });
    }
    state.customers = state.customers.filter((c) => c.id !== customerId);
    state.orders = state.orders.filter((o) => o.customer_id !== customerId);
    cacheToLocal();
  }

  // ---- CRUD: Orders ----
  async function saveOrder(order) {
    const ts = new Date().toISOString();
    const record = hydrateOrderMeta({
      ...order,
      id: order.id || "ord-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      customer_phone: normalizePhoneWA(order.customer_phone),
      items: Array.isArray(order.items) ? order.items : [],
      photos: Array.isArray(order.photos) ? order.photos : [],
      status_history: Array.isArray(order.status_history) ? order.status_history : [],
      created_at: order.created_at || ts,
      updated_at: ts,
    });

    const dbPayload = packOrderForDb(record);

    if (mode === "supabase") {
      await sbFetch("ckb_orders", "POST", [dbPayload]);
    } else if (mode === "sqlite") {
      const resp = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dbPayload),
      });
      if (!resp.ok) throw new Error("Gagal menyimpan pesanan");
    }

    const idx = state.orders.findIndex((o) => o.id === record.id);
    if (idx >= 0) state.orders[idx] = record;
    else state.orders.unshift(record);
    cacheToLocal();
    return record;
  }

  async function deleteOrder(orderId) {
    if (mode === "supabase") {
      await sbFetch("ckb_orders", "DELETE", null, `id=eq.${encodeURIComponent(orderId)}`);
    } else if (mode === "sqlite") {
      await fetch(`/api/orders/${encodeURIComponent(orderId)}`, { method: "DELETE" });
    }
    state.orders = state.orders.filter((o) => o.id !== orderId);
    cacheToLocal();
  }

  // ---- Settings ----
  async function saveSettings(newSettings) {
    const merged = mergeSettings(newSettings);
    const ts = new Date().toISOString();

    if (mode === "supabase") {
      const rows = Object.entries(merged).map(([key, value]) => ({
        key,
        value,
        updated_at: ts,
      }));
      await sbFetch("ckb_settings", "POST", rows);
    } else if (mode === "sqlite") {
      const resp = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(merged),
      });
      if (!resp.ok) throw new Error("Gagal menyimpan pengaturan");
    }

    state.settings = merged;
    cacheToLocal();
    return merged;
  }

  async function pushStateObjToSupabase(targetState) {
    if (!cloudConfig.enabled) throw new Error("Konfigurasi Supabase belum aktif");
    const ts = new Date().toISOString();
    const settingRows = Object.entries(targetState.settings || {}).map(([key, value]) => ({
      key,
      value,
      updated_at: ts,
    }));
    if (settingRows.length > 0) {
      await sbFetch("ckb_settings", "POST", settingRows);
    }
    if ((targetState.customers || []).length > 0) {
      await sbFetch("ckb_customers", "POST", targetState.customers);
    }
    if ((targetState.orders || []).length > 0) {
      await sbFetch("ckb_orders", "POST", targetState.orders.map(packOrderForDb));
    }
    mode = "supabase";
    return true;
  }

  async function pushLocalStateToSupabase() {
    return pushStateObjToSupabase(state);
  }

  // Safe cloud activation: NEVER wipes local data when connecting to a brand-new empty Supabase!
  async function connectAndSyncSupabase(url, anonKey) {
    const cleanUrl = await testSupabaseConnection(url, anonKey);
    const localSnapshot = structuredClone(state);
    try {
      localStorage.setItem("ckb_app_backup_pre_cloud", JSON.stringify(localSnapshot));
    } catch (_) {}

    saveCloudConfig({ enabled: true, url: cleanUrl, anonKey });

    const [setRows, custRows, ordRows] = await Promise.all([
      sbFetch("ckb_settings", "GET", null, "select=*"),
      sbFetch("ckb_customers", "GET", null, "select=*&order=updated_at.desc"),
      sbFetch("ckb_orders", "GET", null, "select=*&order=created_at.desc"),
    ]);

    const cloudEmpty =
      (!custRows || custRows.length === 0) &&
      (!ordRows || ordRows.length === 0) &&
      (!setRows || setRows.length === 0);

    const localHasData =
      (localSnapshot.customers || []).length > 0 ||
      (localSnapshot.orders || []).length > 0 ||
      (localSnapshot.settings?.business?.bankAccounts || []).length > 0 ||
      Boolean(localSnapshot.settings?.business?.qrisImage);

    if (cloudEmpty && localHasData) {
      await pushStateObjToSupabase(localSnapshot);
      await init();
      return { uploadedLocal: true };
    }

    await init();
    return { uploadedLocal: false };
  }

  async function importBackup(jsonData, replace = true) {
    if (mode === "sqlite") {
      const resp = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...jsonData, replace }),
      });
      if (!resp.ok) throw new Error("Gagal impor backup");
      return init();
    }
    state = {
      settings: mergeSettings(jsonData.settings || state.settings),
      customers: jsonData.customers || [],
      orders: jsonData.orders || [],
    };
    if (mode === "supabase") {
      await pushLocalStateToSupabase();
    }
    cacheToLocal();
    return state;
  }

  async function clearAllOrdersAndCustomers() {
    if (mode === "sqlite") {
      await fetch("/api/clear-demo", { method: "POST", body: "{}" });
    } else if (mode === "supabase") {
      // Delete orders then customers
      for (const o of state.orders) {
        await sbFetch("ckb_orders", "DELETE", null, `id=eq.${encodeURIComponent(o.id)}`);
      }
      for (const c of state.customers) {
        await sbFetch("ckb_customers", "DELETE", null, `id=eq.${encodeURIComponent(c.id)}`);
      }
    }
    state.orders = [];
    state.customers = [];
    cacheToLocal();
    return state;
  }

  function generateOrderNumber(codePrefix = "CKB") {
    const today = todayStr(0).replace(/-/g, "");
    const prefix = `${codePrefix}-${today}-`;
    const nums = state.orders
      .filter((o) => String(o.order_number || "").startsWith(prefix))
      .map((o) => parseInt(o.order_number.slice(prefix.length), 10) || 0);
    const next = (nums.length ? Math.max(...nums) : 0) + 1;
    return `${prefix}${String(next).padStart(3, "0")}`;
  }

  return {
    init,
    refresh,
    getState,
    getMode,
    getCloudConfig,
    saveCloudConfig,
    testSupabaseConnection,
    connectAndSyncSupabase,
    pushLocalStateToSupabase,
    saveCustomer,
    deleteCustomer,
    saveOrder,
    deleteOrder,
    saveSettings,
    importBackup,
    clearAllOrdersAndCustomers,
    generateOrderNumber,
  };
})();
