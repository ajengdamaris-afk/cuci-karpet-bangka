/* ==========================================================================
   CUCI KARPET BANGKA — Main Operational Application Controller
   ========================================================================== */

const App = (() => {
  let currentView = "dashboard";
  let pinBuffer = "";

  // Filter states
  const filters = {
    orderQuery: "",
    orderChip: "all",
    scheduleChip: "all",
    customerQuery: "",
    reportPeriod: "month",
  };

  // Temporary draft states for modals
  let newOrderDraft = null;
  let activeOrderDraft = null;

  // ==================== UTILITIES ====================
  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function toast(msg, type = "info") {
    const stack = document.getElementById("toast-stack");
    const el = document.createElement("div");
    el.className = `toast toast--${type}`;
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.25s ease";
      setTimeout(() => el.remove(), 260);
    }, 3200);
  }

  function compressImageFile(file, maxSize = 900, quality = 0.72) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Gagal membaca file gambar"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Format gambar tidak didukung"));
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxSize || h > maxSize) {
            if (w >= h) {
              h = Math.round((h * maxSize) / w);
              w = maxSize;
            } else {
              w = Math.round((w * maxSize) / h);
              h = maxSize;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function openLightbox(src, caption = "") {
    const lb = document.getElementById("lightbox");
    document.getElementById("lightbox-img").src = src;
    document.getElementById("lightbox-cap").textContent = caption;
    lb.classList.remove("hidden");
  }

  function closeLightbox() {
    document.getElementById("lightbox").classList.add("hidden");
  }

  function openModal(html, size = "", opts = {}) {
    const root = document.getElementById("modal-root");
    const existingBackdrop = document.getElementById("active-modal-backdrop");
    const prevScrollTop = opts.preserveScroll
      ? document.querySelector("#active-modal-backdrop .modal-body")?.scrollTop || 0
      : 0;

    if (existingBackdrop && opts.preserveScroll) {
      const box = existingBackdrop.querySelector(".modal-box");
      if (box) {
        box.className = `modal-box ${size ? "modal-box--" + size : ""}`;
        box.style.animation = "none";
        box.innerHTML = html;
      } else {
        root.innerHTML = `
          <div class="modal-backdrop" id="active-modal-backdrop">
            <div class="modal-box ${size ? "modal-box--" + size : ""}" role="dialog" aria-modal="true" style="animation:none;">
              ${html}
            </div>
          </div>
        `;
      }
      const newBody = document.querySelector("#active-modal-backdrop .modal-body");
      if (newBody) {
        newBody.scrollTop = prevScrollTop;
        if (opts.scrollToSelector) {
          const targetEl = newBody.querySelector(opts.scrollToSelector);
          if (targetEl) {
            setTimeout(() => targetEl.scrollIntoView({ behavior: "smooth", block: "nearest" }), 40);
          }
        }
      }
      return;
    }

    root.innerHTML = `
      <div class="modal-backdrop" id="active-modal-backdrop">
        <div class="modal-box ${size ? "modal-box--" + size : ""}" role="dialog" aria-modal="true">
          ${html}
        </div>
      </div>
    `;
    const backdrop = document.getElementById("active-modal-backdrop");
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal();
    });
  }

  function closeModal() {
    document.getElementById("modal-root").innerHTML = "";
    newOrderDraft = null;
    activeOrderDraft = null;
  }

  function calcItemsPricing(
    items,
    area,
    orderType,
    discountGmaps,
    discountManual,
    settings,
    manualFeeOverride = null,
    opts = {}
  ) {
    const isWarranty = Boolean(opts.isWarrantyOrder);
    if (isWarranty) {
      return {
        subtotal: 0,
        discGmapsAmt: 0,
        discPctAmt: 0,
        discNominalAmt: 0,
        discManualAmt: 0,
        deliveryFee: 0,
        total: 0,
      };
    }
    const subtotal = (items || []).reduce((sum, it) => sum + (Number(it.subtotal) || 0), 0);
    const discGmapsAmt = discountGmaps ? Math.round(subtotal * 0.1) : 0;
    const discPct = Math.min(100, Math.max(0, Number(opts.discountPercent) || 0));
    const discPctAmt = discPct > 0 ? Math.round(subtotal * (discPct / 100)) : 0;
    const discNominalAmt = Math.max(0, Number(opts.discountNominal ?? discountManual) || 0);
    const discManualAmt = discPctAmt + discNominalAmt;
    let deliveryFee = 0;

    if (orderType === "pickup") {
      if (manualFeeOverride !== null && manualFeeOverride !== undefined && manualFeeOverride !== "") {
        deliveryFee = Math.max(0, Number(manualFeeOverride) || 0);
      } else if (area === "luar_pangkalpinang") {
        const minOrder = Number(settings.shipping.outsideMinOrder) || 0;
        const stdFee = Number(settings.shipping.outsideFee) || 0;
        deliveryFee = subtotal > 0 && subtotal >= minOrder ? 0 : stdFee;
      } else {
        deliveryFee = 0;
      }
    }

    const total = Math.max(0, subtotal - discGmapsAmt - discManualAmt + deliveryFee);
    return { subtotal, discGmapsAmt, discPctAmt, discNominalAmt, discManualAmt, deliveryFee, total };
  }

  function waLinkAttrs(phone, message) {
    const waApp = CKB_DB.getState().settings?.business?.waApp || "business";
    const href = buildWALink(phone, message, waApp);
    const isIntent = href.startsWith("intent://");
    return `href="${href}"${isIntent ? "" : ' target="_blank" rel="noopener"'}`;
  }

  function openWaLink(phone, message) {
    const waApp = CKB_DB.getState().settings?.business?.waApp || "business";
    const href = buildWALink(phone, message, waApp);
    if (href.startsWith("intent://")) {
      window.location.href = href;
    } else {
      window.open(href, "_blank", "noopener");
    }
  }

  // ==================== PIN SECURITY GATE ====================
  function showPinOverlay() {
    const { settings } = CKB_DB.getState();
    const sec = settings.security || { pinEnabled: true, pin: "1234", pinIsDefault: true };
    if (!sec.pinEnabled) {
      document.getElementById("pin-overlay").classList.add("hidden");
      return;
    }
    pinBuffer = "";
    renderPinDots();
    document.getElementById("pin-error").textContent = "";
    const hint = document.getElementById("pin-default-hint");
    if (sec.pinIsDefault && sec.pin === "1234") hint.classList.remove("hidden");
    else hint.classList.add("hidden");
    document.getElementById("pin-overlay").classList.remove("hidden");
  }

  function renderPinDots() {
    const { settings } = CKB_DB.getState();
    const targetLen = Math.max(4, String(settings.security?.pin || "1234").length);
    const dotsEl = document.getElementById("pin-dots");
    let html = "";
    for (let i = 0; i < targetLen; i++) {
      html += `<span class="pin-dot ${i < pinBuffer.length ? "filled" : ""}"></span>`;
    }
    dotsEl.innerHTML = html;
  }

  function handlePinSubmit() {
    const { settings } = CKB_DB.getState();
    const expected = String(settings.security?.pin || "1234");
    if (pinBuffer === expected) {
      sessionStorage.setItem("ckb_unlocked", "1");
      document.getElementById("pin-overlay").classList.add("hidden");
      pinBuffer = "";
      toast("Akses internal dibuka", "success");
    } else {
      document.getElementById("pin-error").textContent = "PIN salah. Silakan coba lagi.";
      pinBuffer = "";
      renderPinDots();
    }
  }

  function bindPinEvents() {
    const pad = document.getElementById("pin-pad");
    pad.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      const digit = btn.dataset.digit;
      const action = btn.dataset.action;
      const { settings } = CKB_DB.getState();
      const expectedLen = String(settings.security?.pin || "1234").length;

      if (digit !== undefined) {
        if (pinBuffer.length < 8) {
          pinBuffer += digit;
          document.getElementById("pin-error").textContent = "";
          renderPinDots();
          if (pinBuffer.length === expectedLen) {
            setTimeout(handlePinSubmit, 120);
          }
        }
      } else if (action === "clear") {
        pinBuffer = pinBuffer.slice(0, -1);
        renderPinDots();
      } else if (action === "submit") {
        handlePinSubmit();
      }
    });

    document.addEventListener("keydown", (e) => {
      const overlay = document.getElementById("pin-overlay");
      if (overlay.classList.contains("hidden")) return;
      if (e.key >= "0" && e.key <= "9") {
        const { settings } = CKB_DB.getState();
        const expectedLen = String(settings.security?.pin || "1234").length;
        if (pinBuffer.length < 8) {
          pinBuffer += e.key;
          document.getElementById("pin-error").textContent = "";
          renderPinDots();
          if (pinBuffer.length === expectedLen) setTimeout(handlePinSubmit, 100);
        }
      } else if (e.key === "Backspace") {
        pinBuffer = pinBuffer.slice(0, -1);
        renderPinDots();
      } else if (e.key === "Enter") {
        handlePinSubmit();
      }
    });
  }

  // ==================== NAVIGATION & SYNC BADGE ====================
  function updateSyncBadge() {
    const mode = CKB_DB.getMode();
    const dot = document.getElementById("sync-dot");
    const txt = document.getElementById("sync-status-text");
    dot.className = "sync-dot";
    if (mode === "supabase") {
      dot.classList.add("cloud");
      txt.textContent = "Online Cloud (Supabase)";
    } else if (mode === "sqlite") {
      txt.textContent = "Server Lokal (SQLite)";
    } else {
      dot.classList.add("offline");
      txt.textContent = "Penyimpanan Browser";
    }
  }

  function updateNavBadges() {
    const { orders, customers, settings } = CKB_DB.getState();
    const slaDays = settings.business.slaDays || 7;
    const activeOrders = orders.filter((o) => o.status !== "selesai");
    const urgentSla = activeOrders.filter((o) => {
      const d = calcOrderDuration(o, slaDays);
      return d.level === "warn" || d.level === "danger";
    });
    const courierActive = orders.filter(
      (o) =>
        o.order_type === "pickup" &&
        ["menunggu_jemput", "dijemput", "siap_antar", "sedang_diantar"].includes(o.status)
    );

    const dropoffUnnotified = orders.filter(
      (o) => o.order_type === "dropoff" && o.status === "siap_diambil" && !o.ready_notified_at
    );

    const slaEl = document.getElementById("nav-badge-sla");
    if (urgentSla.length > 0) {
      slaEl.textContent = urgentSla.length;
      slaEl.classList.remove("hidden");
    } else {
      slaEl.classList.add("hidden");
    }
    document.getElementById("nav-badge-orders").textContent = activeOrders.length;
    document.getElementById("nav-badge-schedule").textContent = courierActive.length;
    document.getElementById("nav-badge-customers").textContent = customers.length;

    const bellEl = document.getElementById("topbar-bell-count");
    const totalAlerts = urgentSla.length + dropoffUnnotified.length;
    if (bellEl) {
      if (totalAlerts > 0) {
        bellEl.textContent = totalAlerts;
        bellEl.classList.remove("hidden");
      } else {
        bellEl.classList.add("hidden");
      }
    }

    const mnavSch = document.getElementById("mnav-badge-schedule");
    if (mnavSch) {
      if (courierActive.length > 0) {
        mnavSch.textContent = courierActive.length;
        mnavSch.classList.remove("hidden");
      } else {
        mnavSch.classList.add("hidden");
      }
    }
  }

  function switchView(view) {
    currentView = view;
    document.querySelectorAll("#sidebar-nav .nav-item, #mobile-nav .mobile-nav-btn").forEach((el) => {
      el.classList.toggle("active", el.dataset.view === view);
    });

    const biz = CKB_DB.getState().settings?.business || CKB_CONFIG.DEFAULT_SETTINGS.business;
    const titles = {
      dashboard: ["Halo, Tim Cuci Karpet", biz.address || "Jl. Hotel Ranggi No.9A, Pangkal Pinang"],
      orders: ["Daftar Pesanan", "Kelola pesanan Antar-Jemput & Datang Langsung"],
      schedule: ["Jadwal Antar-Jemput", "Chat WA Business, buka Shareloc & update kurir"],
      customers: ["Histori Pelanggan", "Database pelanggan, Shareloc & riwayat order"],
      reports: ["Laporan Usaha", "Rekap omzet, piutang belum lunas & ekspor CSV"],
      settings: ["Pengaturan & Cloud", "Rekening BCA/QRIS, daftar harga, PIN & sinkronisasi"],
    };
    const [t, s] = titles[view] || titles.dashboard;
    document.getElementById("topbar-title").textContent = t;
    document.getElementById("topbar-sub").textContent = s;

    renderCurrentView();
  }

  function renderCurrentView() {
    updateSyncBadge();
    updateNavBadges();
    const container = document.getElementById("main-content");
    if (currentView === "dashboard") renderDashboard(container);
    else if (currentView === "orders") renderOrders(container);
    else if (currentView === "schedule") renderSchedule(container);
    else if (currentView === "customers") renderCustomers(container);
    else if (currentView === "reports") renderReports(container);
    else if (currentView === "settings") renderSettings(container);
  }

  // ==================== VIEW 1: DASHBOARD (PINTEREST ROYAL-BLUE CLEAN STYLE) ====================
  function renderDashboard(container) {
    const { orders, customers, settings } = CKB_DB.getState();
    const slaDays = settings.business.slaDays || 7;
    const today = todayStr(0);
    const thisMonthPrefix = today.slice(0, 7);

    const active = orders.filter((o) => o.status !== "selesai");
    const activePickup = active.filter((o) => o.order_type === "pickup").length;
    const activeDropoff = active.filter((o) => o.order_type === "dropoff").length;

    const courierActive = orders.filter(
      (o) =>
        o.order_type === "pickup" &&
        ["menunggu_jemput", "dijemput", "siap_antar", "sedang_diantar"].includes(o.status)
    );
    const countJemput = courierActive.filter((o) => ["menunggu_jemput", "dijemput"].includes(o.status)).length;
    const countAntar = courierActive.filter((o) => ["siap_antar", "sedang_diantar"].includes(o.status)).length;

    const monthPaid = orders.filter(
      (o) => !o.is_warranty_order && o.payment_status === "paid" && String(o.paid_at || o.created_at).startsWith(thisMonthPrefix)
    );
    const omzetBulan = monthPaid.reduce((s, o) => s + (Number(o.total) || 0), 0);

    const unpaidMeasured = orders.filter(
      (o) => !o.is_warranty_order && o.is_measured && o.payment_status !== "paid"
    );
    const totalUnpaid = unpaidMeasured.reduce((s, o) => s + (Number(o.total) || 0), 0);

    const dropoffReadyToNotify = orders.filter(
      (o) => o.order_type === "dropoff" && o.status === "siap_diambil"
    );

    const slaSorted = [...active]
      .map((o) => ({ order: o, sla: calcOrderDuration(o, slaDays) }))
      .sort((a, b) => b.sla.days - a.sla.days);

    container.innerHTML = `
      <!-- ROYAL BLUE HERO SUMMARY BANNER -->
      <section class="hero-banner">
        <div class="hero-main">
          <div class="hero-eyebrow">Omzet Lunas Bulan Ini</div>
          <div class="hero-amount">${formatRupiah(omzetBulan)}</div>
          <div class="hero-meta-row">
            <span class="hero-pill">${active.length} Pesanan Aktif</span>
            <span class="hero-pill">Belum Bayar ${formatRupiah(totalUnpaid)}</span>
          </div>
        </div>
        <div class="hero-right">
          <button type="button" class="hero-cta-pill" id="dash-hero-new">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
            <span>Pesanan Baru</span>
          </button>
          <div class="hero-mini-stats">
            <span><strong>${activePickup}</strong> Antar-Jemput</span>
            <span><strong>${activeDropoff}</strong> Datang Langsung</span>
          </div>
        </div>
      </section>

      <!-- 4 AIRY QUICK ACTION TILES -->
      <section class="quick-tiles">
        <button type="button" class="quick-tile" id="qt-new-order">
          <div class="quick-tile-icon qt--blue">
            <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>
          </div>
          <div class="quick-tile-title">Pesan Baru</div>
          <div class="quick-tile-sub">Entri cepat</div>
        </button>

        <button type="button" class="quick-tile" id="qt-schedule">
          <div class="quick-tile-icon qt--sky">
            <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 17h4V5H2v12h3"/><path d="M14 9h4l4 4v4h-3"/><circle cx="7.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></svg>
          </div>
          <div class="quick-tile-title">Kurir (${courierActive.length})</div>
          <div class="quick-tile-sub">${countJemput} jemput · ${countAntar} antar</div>
        </button>

        <button type="button" class="quick-tile" id="qt-customers">
          <div class="quick-tile-icon qt--purple">
            <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          </div>
          <div class="quick-tile-title">Pelanggan</div>
          <div class="quick-tile-sub">${customers.length} tersimpan</div>
        </button>

        <button type="button" class="quick-tile" id="qt-reports">
          <div class="quick-tile-icon qt--green">
            <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" x2="18" y1="20" y2="10"/><line x1="12" x2="12" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="14"/></svg>
          </div>
          <div class="quick-tile-title">Laporan</div>
          <div class="quick-tile-sub">Omzet &amp; CSV</div>
        </button>
      </section>

      <!-- SOFT BLUE / MINT HIGHLIGHT STRIP -->
      ${
        dropoffReadyToNotify.length > 0
          ? dropoffReadyToNotify
              .map(
                (o) => `
              <div class="feature-strip feature-strip--wa">
                <div class="feature-strip-left">
                  <div class="feature-strip-icon">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
                  </div>
                  <div>
                    <div class="feature-strip-title">Siap Diambil — ${esc(o.customer_name)} (${esc(getShortTagCode(o))})</div>
                    <div class="feature-strip-sub">
                      ${formatRupiah(o.total)} · ${
                        o.ready_notified_at
                          ? `Sudah dinotifikasi ${formatDateID(o.ready_notified_at, true)}`
                          : "Belum dikirim notifikasi WA siap diambil"
                      }
                    </div>
                  </div>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                  <button type="button" class="btn btn-wa btn-sm btn-pill" data-notify-pickup="${esc(o.id)}">Kirim Notif WA</button>
                  <button type="button" class="btn btn-secondary btn-sm btn-pill" data-open-order="${esc(o.id)}">Detail</button>
                </div>
              </div>
            `
              )
              .join("")
          : `
            <div class="feature-strip">
              <div class="feature-strip-left">
                <div class="feature-strip-icon">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 17h4V5H2v12h3"/><path d="M14 9h4l4 4v4h-3"/><circle cx="7.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></svg>
                </div>
                <div>
                  <div class="feature-strip-title">Gratis Antar-Jemput Pangkal Pinang</div>
                  <div class="feature-strip-sub">${countJemput} jadwal jemput &amp; ${countAntar} siap antar menunggu kurir</div>
                </div>
              </div>
              <button type="button" class="btn btn-primary btn-sm btn-pill" id="dash-strip-schedule">Buka Jadwal →</button>
            </div>
          `
      }

      <!-- AIRY 2-COLUMN SPLIT: MONITOR DURASI + AGENDA KURIR -->
      <div class="dashboard-split">
        <div>
          <div class="section-head">
            <h2 class="section-title">Monitor Durasi (${slaDays} Hari)</h2>
            <button type="button" class="section-link" id="dash-go-orders">Lihat Semua →</button>
          </div>
          <div class="clean-list-card">
            ${
              slaSorted.length === 0
                ? `<div class="empty-state">
                    <div class="empty-title">Belum ada pesanan aktif</div>
                    <div class="empty-sub">Klik "+ Pesanan Baru" untuk mulai mencatat pesanan karpet.</div>
                  </div>`
                : slaSorted
                    .map(({ order: o, sla }) => {
                      const st = getStatusMeta(o.status, o.order_type);
                      const tagCode = getShortTagCode(o);
                      const avatarCls = o.is_warranty_order
                        ? "qt--purple"
                        : sla.level === "danger"
                        ? "badge--red"
                        : sla.level === "warn"
                        ? "qt--amber"
                        : "qt--blue";
                      const dayColor =
                        sla.level === "danger"
                          ? "var(--red-600)"
                          : sla.level === "warn"
                          ? "var(--amber-600)"
                          : "var(--cobalt-500)";
                      return `
                        <div class="clean-row" data-open-order="${esc(o.id)}">
                          <div class="clean-row-avatar ${avatarCls}">
                            <span>${esc(tagCode)}</span>
                          </div>
                          <div class="clean-row-body">
                            <div class="clean-row-title">
                              <span>${esc(o.customer_name)}</span>
                              ${o.is_warranty_order ? `<span class="badge badge--purple">Garansi</span>` : ""}
                            </div>
                            <div class="clean-row-sub">
                              ${o.order_type === "pickup" ? "Antar-Jemput" : "Datang Langsung"} · ${esc(st.label)}
                            </div>
                            <div class="sla-bar-track">
                              <div class="sla-bar-fill sla-bar-fill--${sla.level}" style="width:${sla.pct}%"></div>
                            </div>
                          </div>
                          <div class="clean-row-right">
                            <div class="clean-row-val">
                              ${
                                o.is_warranty_order
                                  ? `<span style="color:var(--purple-600);">GRATIS</span>`
                                  : o.is_measured
                                  ? formatRupiah(o.total)
                                  : `<span style="color:var(--amber-600); font-size:13px;">Belum Ukur</span>`
                              }
                            </div>
                            <div class="clean-row-meta" style="color:${dayColor}; font-weight:700;">
                              ${esc(sla.shortLabel || sla.label)}
                            </div>
                          </div>
                        </div>
                      `;
                    })
                    .join("")
            }
          </div>
        </div>

        <div>
          <div class="section-head">
            <h2 class="section-title">Agenda Antar-Jemput</h2>
            <button type="button" class="section-link" id="dash-go-schedule">Mode Kurir →</button>
          </div>
          ${renderDashAgenda(orders, settings)}
        </div>
      </div>
    `;

    container.querySelectorAll("[data-open-order]").forEach((el) => {
      el.addEventListener("click", () => openOrderDetailModal(el.dataset.openOrder));
    });
    container.querySelectorAll("[data-notify-pickup]").forEach((el) => {
      el.addEventListener("click", () => sendDropoffReadyNotification(el.dataset.notifyPickup));
    });

    const heroNew = document.getElementById("dash-hero-new");
    if (heroNew) heroNew.addEventListener("click", () => openNewOrderModal());
    document.getElementById("qt-new-order").addEventListener("click", () => openNewOrderModal());
    document.getElementById("qt-schedule").addEventListener("click", () => switchView("schedule"));
    document.getElementById("qt-customers").addEventListener("click", () => switchView("customers"));
    document.getElementById("qt-reports").addEventListener("click", () => switchView("reports"));

    const stripSch = document.getElementById("dash-strip-schedule");
    if (stripSch) stripSch.addEventListener("click", () => switchView("schedule"));
    const goOrd = document.getElementById("dash-go-orders");
    if (goOrd) goOrd.addEventListener("click", () => switchView("orders"));
    const goSch = document.getElementById("dash-go-schedule");
    if (goSch) goSch.addEventListener("click", () => switchView("schedule"));
  }

  function renderDashAgenda(orders, settings) {
    const courierOrders = orders
      .filter(
        (o) =>
          o.order_type === "pickup" &&
          ["menunggu_jemput", "dijemput", "siap_antar", "sedang_diantar"].includes(o.status)
      )
      .slice(0, 6);

    if (courierOrders.length === 0) {
      return `
        <div class="clean-list-card">
          <div class="empty-state">
            <div class="empty-title">Jadwal kurir kosong</div>
            <div class="empty-sub">Semua jadwal jemput &amp; antar sudah selesai.</div>
          </div>
        </div>
      `;
    }

    return `<div class="clean-list-card">
      ${courierOrders
        .map((o) => {
          const isJemput = ["menunggu_jemput", "dijemput"].includes(o.status);
          const dateLabel = isJemput ? o.pickup_date : o.delivery_date;
          const timeLabel = isJemput ? o.pickup_time : o.delivery_time;
          const waMsg = isJemput
            ? WA_TEMPLATES.kurirJemput(o, settings.business)
            : WA_TEMPLATES.kurirAntar(o, settings.business);
          return `
            <div class="clean-row" style="cursor:default; align-items:flex-start;">
              <div class="clean-row-avatar ${isJemput ? "qt--blue" : "qt--green"}">
                <span>${esc(getShortTagCode(o))}</span>
              </div>
              <div class="clean-row-body">
                <div class="clean-row-title">
                  <span>${esc(o.customer_name)}</span>
                  <span class="badge ${isJemput ? "badge--blue" : "badge--green"}">${isJemput ? "Jemput" : "Antar"}</span>
                </div>
                <div class="clean-row-sub">${esc(o.customer_address || "-")}</div>
                <div style="font-size:12px; color:var(--ink-500); margin-top:4px;">
                  ${dateLabel ? formatDateID(dateLabel) : "Fleksibel"}${timeLabel ? " · Pukul " + esc(timeLabel) : ""}
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px;">
                  <a class="btn btn-wa btn-sm btn-pill" ${waLinkAttrs(o.customer_phone, waMsg)}>Chat WA</a>
                  ${
                    o.shareloc_url
                      ? `<a class="btn btn-soft btn-sm btn-pill" href="${esc(o.shareloc_url)}" target="_blank" rel="noopener">Shareloc</a>`
                      : ""
                  }
                  <button type="button" class="btn btn-ghost btn-sm" data-open-order="${esc(o.id)}">Detail</button>
                </div>
              </div>
            </div>
          `;
        })
        .join("")}
    </div>`;
  }

  // ==================== VIEW 2: ORDERS LIST ====================
  function renderOrders(container) {
    const { orders, settings } = CKB_DB.getState();
    const slaDays = settings.business.slaDays || 7;
    const q = filters.orderQuery.toLowerCase();

    const filtered = orders.filter((o) => {
      if (q) {
        const tagCode = getShortTagCode(o);
        const tagCompact = tagCode.replace(/-/g, "");
        const shortName = getShortCustomerName(o.customer_name);
        const hay = `${tagCode} ${tagCompact} ${shortName} ${o.order_number} ${o.customer_name} ${o.customer_phone} ${o.customer_address}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filters.orderChip === "active") return o.status !== "selesai";
      if (filters.orderChip === "pickup") return o.order_type === "pickup";
      if (filters.orderChip === "dropoff") return o.order_type === "dropoff";
      if (filters.orderChip === "unmeasured") return !o.is_warranty_order && !o.is_measured && o.status !== "selesai";
      if (filters.orderChip === "siap_diambil") return o.status === "siap_diambil";
      if (filters.orderChip === "unpaid") return !o.is_warranty_order && o.payment_status !== "paid" && o.is_measured;
      if (filters.orderChip === "warranty") return Boolean(o.is_warranty_order) || o.status === "garansi_cuci_ulang" || o.warranty_count > 0;
      if (filters.orderChip === "done") return o.status === "selesai";
      return true;
    });

    const chips = [
      ["all", "Semua"],
      ["active", "Aktif"],
      ["pickup", "Antar-Jemput"],
      ["dropoff", "Datang Langsung"],
      ["unmeasured", "Belum Diukur"],
      ["siap_diambil", "Siap Diambil"],
      ["unpaid", "Belum Bayar"],
      ["warranty", "Garansi"],
      ["done", "Selesai"],
    ];

    container.innerHTML = `
      <div class="filter-bar">
        <input type="search" id="order-search-input" class="search-input" placeholder="Cari kode tag (misal 29-01), nama pelanggan, no. nota, WA, atau alamat..." value="${esc(filters.orderQuery)}" />
        <div class="chip-group">
          ${chips
            .map(
              ([k, lbl]) =>
                `<button type="button" class="chip ${filters.orderChip === k ? "active" : ""}" data-chip="${k}">${lbl}</button>`
            )
            .join("")}
        </div>
      </div>

      <div class="panel desktop-table-only">
        <div class="table-wrap">
          ${
            filtered.length === 0
              ? `<div class="empty-state">
                  <div class="empty-icon">🧺</div>
                  <div class="empty-title">Tidak ada pesanan yang cocok</div>
                  <div class="empty-sub">Coba ubah filter pencarian atau buat pesanan baru.</div>
                  <button type="button" class="btn btn-primary btn-sm" id="empty-new-order">＋ Pesanan Baru</button>
                </div>`
              : `<table class="data-table">
                  <thead>
                    <tr>
                      <th>Kode Tag &amp; Nota</th>
                      <th>Pelanggan</th>
                      <th>Skema</th>
                      <th>Status &amp; Foto</th>
                      <th>Durasi (${slaDays} Hr)</th>
                      <th>Total &amp; Bayar</th>
                      <th style="text-align:right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${filtered
                      .map((o) => {
                        const st = getStatusMeta(o.status, o.order_type);
                        const sla = calcOrderDuration(o, slaDays);
                        const slaBadge =
                          sla.level === "done"
                            ? `<span class="badge badge--green">Selesai</span>`
                            : `<span class="badge badge--${
                                sla.level === "danger" ? "red" : sla.level === "warn" ? "amber" : "slate"
                              }">${esc(sla.shortLabel || sla.label)}</span>`;
                        return `
                          <tr data-row-order="${esc(o.id)}">
                            <td>
                              <div style="display:flex; align-items:center; gap:6px; margin-bottom:4px;">
                                <span class="tag-code-pill ${o.is_warranty_order ? "tag-code-pill--garansi" : ""}">${esc(getShortTagCode(o))}</span>
                              </div>
                              <div class="mono" style="font-size:11.5px; font-weight:700; color:var(--cobalt-600);">${esc(o.order_number)}</div>
                              <div style="font-size:11.5px; color:var(--ink-500);">${formatDateID(o.created_at)}</div>
                            </td>
                            <td>
                              <div style="font-weight:700;">${esc(o.customer_name)}</div>
                              <div style="font-size:12.5px; color:var(--ink-500);">${esc(formatPhoneDisplay(o.customer_phone))}</div>
                            </td>
                            <td>
                              <span class="type-pill type-pill--${o.order_type}">
                                ${o.order_type === "pickup" ? "Antar-Jemput" : "Datang Langsung"}
                              </span>
                              ${
                                o.area === "luar_pangkalpinang"
                                  ? `<div style="font-size:11.5px; color:var(--amber-600); font-weight:700; margin-top:4px;">Luar Pangkal Pinang</div>`
                                  : ""
                              }
                            </td>
                            <td>
                              <span class="badge badge--${st.color}">${esc(st.label)}</span>
                              <div style="font-size:12px; color:var(--ink-500); margin-top:4px;">
                                ${(o.photos || []).length} foto · ${
                                  o.is_measured ? `${(o.items || []).length} item` : `Est. ${o.estimated_carpet_count || 1} karpet`
                                }
                              </div>
                            </td>
                            <td>${slaBadge}</td>
                            <td>
                              ${
                                o.is_warranty_order
                                  ? `<div style="font-weight:800; color:var(--purple-600);">Rp 0 (GRATIS)</div>
                                     <span class="badge badge--purple" style="margin-top:4px;">Garansi Cuci Ulang</span>`
                                  : o.is_measured
                                  ? `<div style="font-weight:800;">${formatRupiah(o.total)}</div>
                                     <span class="badge ${o.payment_status === "paid" ? "badge--green" : "badge--amber"}" style="margin-top:4px;">
                                       ${o.payment_status === "paid" ? "Lunas · " + (o.payment_method || "").toUpperCase() : "Belum Bayar"}
                                     </span>`
                                  : `<span class="badge badge--amber">Menunggu Ukur</span>`
                              }
                            </td>
                            <td style="text-align:right; white-space:nowrap;">
                              <button type="button" class="btn btn-soft btn-sm" data-btn-tag="${esc(o.id)}" title="Lihat &amp; Cetak Tag Karpet">Tag</button>
                              <button type="button" class="btn btn-secondary btn-sm" data-btn-nota="${esc(o.id)}">Nota</button>
                              <button type="button" class="btn btn-primary btn-sm" data-btn-detail="${esc(o.id)}">Detail</button>
                            </td>
                          </tr>
                        `;
                      })
                      .join("")}
                  </tbody>
                </table>`
          }
        </div>
      </div>

      <!-- CLEAN FINORA-STYLE MOBILE CARD LIST FOR HP / APK -->
      <div class="clean-list-card mobile-cards-only">
        ${
          filtered.length === 0
            ? `<div class="empty-state">
                <div class="empty-title">Tidak ada pesanan yang cocok</div>
                <div class="empty-sub">Coba ubah filter atau tambah pesanan baru.</div>
                <button type="button" class="btn btn-primary btn-sm btn-pill" id="empty-new-order-mob">＋ Pesanan Baru</button>
              </div>`
            : filtered
                .map((o) => {
                  const st = getStatusMeta(o.status, o.order_type);
                  const sla = calcOrderDuration(o, slaDays);
                  const tagCode = getShortTagCode(o);
                  const avatarCls = o.is_warranty_order
                    ? "qt--purple"
                    : o.order_type === "pickup"
                    ? "qt--blue"
                    : "qt--green";
                  return `
                    <div class="clean-row" data-row-order="${esc(o.id)}">
                      <div class="clean-row-avatar ${avatarCls}">${esc(tagCode)}</div>
                      <div class="clean-row-body">
                        <div class="clean-row-title">
                          <span>${esc(o.customer_name)}</span>
                        </div>
                        <div class="clean-row-sub">
                          ${esc(st.label)} · ${o.order_type === "pickup" ? "Antar-Jemput" : "Datang Langsung"}
                        </div>
                        <div style="display:flex; gap:6px; margin-top:8px;">
                          <button type="button" class="btn btn-soft btn-sm btn-pill" data-btn-tag="${esc(o.id)}">Tag</button>
                          <button type="button" class="btn btn-secondary btn-sm btn-pill" data-btn-nota="${esc(o.id)}">Nota</button>
                        </div>
                      </div>
                      <div class="clean-row-right">
                        <div class="clean-row-val">
                          ${
                            o.is_warranty_order
                              ? `<span style="color:var(--purple-600);">GRATIS</span>`
                              : o.is_measured
                              ? formatRupiah(o.total)
                              : `<span style="color:var(--amber-600); font-size:12.5px;">Ukur dulu</span>`
                          }
                        </div>
                        <div class="clean-row-meta">
                          ${sla.level === "done" ? "Selesai" : esc(sla.shortLabel || sla.label)}
                        </div>
                      </div>
                    </div>
                  `;
                })
                .join("")
        }
      </div>
    `;

    const searchInput = document.getElementById("order-search-input");
    searchInput.addEventListener("input", (e) => {
      filters.orderQuery = e.target.value;
      renderOrders(container);
      const nextInput = document.getElementById("order-search-input");
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
      }
    });

    container.querySelectorAll("[data-chip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        filters.orderChip = btn.dataset.chip;
        renderOrders(container);
      });
    });

    container.querySelectorAll("[data-row-order]").forEach((row) => {
      row.addEventListener("click", (e) => {
        if (e.target.closest("button")) return;
        openOrderDetailModal(row.dataset.rowOrder);
      });
    });

    container.querySelectorAll("[data-btn-detail]").forEach((btn) => {
      btn.addEventListener("click", () => openOrderDetailModal(btn.dataset.btnDetail));
    });
    container.querySelectorAll("[data-btn-tag]").forEach((btn) => {
      btn.addEventListener("click", () => openCarpetTagModal(btn.dataset.btnTag));
    });
    container.querySelectorAll("[data-btn-nota]").forEach((btn) => {
      btn.addEventListener("click", () => openNotaModal(btn.dataset.btnNota));
    });
    const emptyBtn = document.getElementById("empty-new-order");
    if (emptyBtn) emptyBtn.addEventListener("click", () => openNewOrderModal());
    const emptyMobBtn = document.getElementById("empty-new-order-mob");
    if (emptyMobBtn) emptyMobBtn.addEventListener("click", () => openNewOrderModal());
  }

  // ==================== VIEW 3: COURIER SCHEDULE (ANTAR-JEMPUT) ====================
  function renderSchedule(container) {
    const { orders, settings } = CKB_DB.getState();
    const today = todayStr(0);

    let list = orders.filter(
      (o) =>
        o.order_type === "pickup" &&
        ["menunggu_jemput", "dijemput", "siap_antar", "sedang_diantar"].includes(o.status)
    );

    if (filters.scheduleChip === "today") {
      list = list.filter((o) => {
        const isJ = ["menunggu_jemput", "dijemput"].includes(o.status);
        const dt = isJ ? o.pickup_date : o.delivery_date;
        return dt === today || (!dt && o.status === "siap_antar");
      });
    } else if (filters.scheduleChip === "jemput") {
      list = list.filter((o) => ["menunggu_jemput", "dijemput"].includes(o.status));
    } else if (filters.scheduleChip === "antar") {
      list = list.filter((o) => ["siap_antar", "sedang_diantar"].includes(o.status));
    }

    list.sort((a, b) => {
      const aDate = ["menunggu_jemput", "dijemput"].includes(a.status) ? a.pickup_date : a.delivery_date;
      const bDate = ["menunggu_jemput", "dijemput"].includes(b.status) ? b.pickup_date : b.delivery_date;
      const aTime = ["menunggu_jemput", "dijemput"].includes(a.status) ? a.pickup_time : a.delivery_time;
      const bTime = ["menunggu_jemput", "dijemput"].includes(b.status) ? b.pickup_time : b.delivery_time;
      return `${aDate || "9999"} ${aTime || "99"}`.localeCompare(`${bDate || "9999"} ${bTime || "99"}`);
    });

    const dropoffReady = orders.filter((o) => o.order_type === "dropoff" && o.status === "siap_diambil");

    container.innerHTML = `
      <div class="filter-bar">
        <div class="chip-group">
          <button type="button" class="chip ${filters.scheduleChip === "all" ? "active" : ""}" data-sch-chip="all">Semua Aktif</button>
          <button type="button" class="chip ${filters.scheduleChip === "today" ? "active" : ""}" data-sch-chip="today">Hari Ini</button>
          <button type="button" class="chip ${filters.scheduleChip === "jemput" ? "active" : ""}" data-sch-chip="jemput">📥 Jemput Saja</button>
          <button type="button" class="chip ${filters.scheduleChip === "antar" ? "active" : ""}" data-sch-chip="antar">📤 Antar Saja</button>
        </div>
      </div>

      ${
        list.length === 0
          ? `<div class="panel"><div class="empty-state">
              <div class="empty-icon">🚚</div>
              <div class="empty-title">Tidak ada jadwal antar-jemput pada filter ini</div>
              <div class="empty-sub">Semua tugas kurir sudah beres atau belum ada jadwal masuk.</div>
            </div></div>`
          : `<div class="schedule-grid">
              ${list
                .map((o) => {
                  const isJemput = ["menunggu_jemput", "dijemput"].includes(o.status);
                  const st = getStatusMeta(o.status, o.order_type);
                  const schedDate = isJemput ? o.pickup_date : o.delivery_date;
                  const schedTime = isJemput ? o.pickup_time : o.delivery_time;
                  const waText = isJemput
                    ? WA_TEMPLATES.kurirJemput(o, settings.business)
                    : WA_TEMPLATES.kurirAntar(o, settings.business);

                  let nextBtn = "";
                  if (o.status === "menunggu_jemput") {
                    nextBtn = `<button type="button" class="btn btn-primary btn-full" data-courier-next="${esc(o.id)}" data-next="dijemput">✅ Tandai Sudah Dijemput</button>`;
                  } else if (o.status === "dijemput") {
                    nextBtn = `<button type="button" class="btn btn-primary btn-full" data-open-order="${esc(o.id)}">📏 Sampai Workshop → Foto &amp; Ukur</button>`;
                  } else if (o.status === "siap_antar") {
                    nextBtn = `<button type="button" class="btn btn-success btn-full" data-courier-next="${esc(o.id)}" data-next="sedang_diantar">🚚 Mulai Antar ke Pelanggan</button>`;
                  } else if (o.status === "sedang_diantar") {
                    nextBtn = o.is_warranty_order
                      ? `<button type="button" class="btn btn-success btn-full" data-courier-warranty-done="${esc(o.id)}">✅ Selesai Antar Garansi (Gratis)</button>`
                      : `<button type="button" class="btn btn-success btn-full" data-courier-finish="${esc(o.id)}">💰 Selesai Diantar &amp; Catat Bayar</button>`;
                  }

                  return `
                    <article class="courier-card ${isJemput ? "courier-card--pickup" : "courier-card--delivery"}">
                      <div class="courier-top">
                        <div>
                          <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap; margin-bottom:5px;">
                            <span class="tag-code-pill ${o.is_warranty_order ? "tag-code-pill--garansi" : ""}">🏷️ ${esc(getShortTagCode(o))}</span>
                            <span class="badge ${isJemput ? "badge--blue" : "badge--green"}">
                              ${isJemput ? "📥 JEMPUT" : "📤 ANTAR"}
                            </span>
                            ${o.is_warranty_order ? `<span class="badge badge--purple">🛡️ GARANSI GRATIS</span>` : ""}
                            <span class="badge badge--${st.color}">${esc(st.label)}</span>
                            ${
                              o.area === "luar_pangkalpinang"
                                ? `<span class="badge badge--amber">Luar PKP</span>`
                                : ""
                            }
                          </div>
                          <div style="font-size:16px; font-weight:800;">${esc(o.customer_name)}</div>
                          <div class="mono" style="font-size:12px; color:var(--ink-500);">${esc(o.order_number)} • ${esc(formatPhoneDisplay(o.customer_phone))}</div>
                        </div>
                        <div style="text-align:right;">
                          <div class="courier-time">${esc(schedTime || "Fleksibel")}</div>
                          <div style="font-size:12px; color:var(--ink-500);">${schedDate ? formatDateID(schedDate) : "Atur jam"}</div>
                        </div>
                      </div>

                      <div class="courier-addr">
                        <strong>📍 Alamat:</strong> ${esc(o.customer_address || "-")}<br />
                        ${o.customer_landmark ? `<strong>Patokan:</strong> ${esc(o.customer_landmark)}<br />` : ""}
                        ${
                          o.is_warranty_order
                            ? `<strong>Garansi Cuci Ulang:</strong> <span style="color:var(--purple-600); font-weight:800;">GRATIS (Rp 0)</span>${o.warranty_reason ? ` — <em>${esc(o.warranty_reason)}</em>` : ""}`
                            : isJemput
                            ? `<strong>Estimasi:</strong> ${o.estimated_carpet_count || 1} karpet (diukur setelah sampai workshop)`
                            : `<strong>Tagihan:</strong> ${
                                o.payment_status === "paid"
                                  ? `<span style="color:var(--green-600); font-weight:800;">LUNAS</span>`
                                  : `<span style="color:var(--amber-600); font-weight:800;">${formatRupiah(o.total)} (Bayar saat diantar)</span>`
                              }`
                        }
                      </div>

                      <div class="courier-actions">
                        <a class="btn btn-wa" ${waLinkAttrs(o.customer_phone, waText)}>
                          💬 Chat WA ${isJemput ? "Jemput" : "Antar"}
                        </a>
                        ${
                          o.shareloc_url
                            ? `<a class="btn btn-secondary" href="${esc(o.shareloc_url)}" target="_blank" rel="noopener">📍 Buka Shareloc</a>`
                            : `<button type="button" class="btn btn-secondary" data-open-order="${esc(o.id)}">📍 Isi Shareloc</button>`
                        }
                        ${nextBtn}
                      </div>
                    </article>
                  `;
                })
                .join("")}
            </div>`
      }

      ${
        dropoffReady.length > 0
          ? `
        <div class="panel" style="margin-top:22px;">
          <div class="panel-head">
            <h2 class="panel-title">🏠 Datang Langsung — Siap Diambil Pelanggan (${dropoffReady.length})</h2>
          </div>
          <div class="panel-body" style="display:flex; flex-direction:column; gap:10px;">
            ${dropoffReady
              .map(
                (o) => `
              <div class="alert-box alert-box--wa">
                <div>
                  <strong>${esc(o.customer_name)}</strong> (${esc(o.order_number)}) — Total <strong>${formatRupiah(o.total)}</strong>
                  <div style="font-size:12px;">
                    ${
                      o.ready_notified_at
                        ? `✅ Notifikasi WA sudah dikirim (${formatDateID(o.ready_notified_at, true)})`
                        : "Belum dikirim notifikasi WA siap diambil"
                    }
                  </div>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                  <button type="button" class="btn btn-wa btn-sm" data-notify-pickup="${esc(o.id)}">💬 Kirim Notif WA</button>
                  ${
                    o.is_warranty_order
                      ? `<button type="button" class="btn btn-success btn-sm" data-courier-warranty-done="${esc(o.id)}">✅ Selesai Diambil (Garansi)</button>`
                      : `<button type="button" class="btn btn-success btn-sm" data-courier-finish="${esc(o.id)}">✅ Sudah Diambil &amp; Bayar</button>`
                  }
                </div>
              </div>
            `
              )
              .join("")}
          </div>
        </div>
      `
          : ""
      }
    `;

    container.querySelectorAll("[data-sch-chip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        filters.scheduleChip = btn.dataset.schChip;
        renderSchedule(container);
      });
    });

    container.querySelectorAll("[data-open-order]").forEach((btn) => {
      btn.addEventListener("click", () => openOrderDetailModal(btn.dataset.openOrder));
    });

    container.querySelectorAll("[data-courier-next]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const orderId = btn.dataset.courierNext;
        const nextStatus = btn.dataset.next;
        await quickUpdateStatus(orderId, nextStatus);
      });
    });

    container.querySelectorAll("[data-courier-finish]").forEach((btn) => {
      btn.addEventListener("click", () => openQuickPaymentCompleteModal(btn.dataset.courierFinish));
    });

    container.querySelectorAll("[data-courier-warranty-done]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const orderId = btn.dataset.courierWarrantyDone;
        const order = CKB_DB.getState().orders.find((x) => x.id === orderId);
        if (!order) return;
        const ts = new Date().toISOString();
        await CKB_DB.saveOrder({
          ...order,
          status: "selesai",
          completed_at: ts,
          payment_status: "warranty_free",
          total: 0,
          status_history: [
            ...(order.status_history || []),
            { status: "selesai", at: ts, note: "Cuci Ulang Garansi selesai (GRATIS)" },
          ],
        });
        toast(`Garansi ${order.order_number} selesai & diterima pelanggan! 🛡️`, "success");
        renderCurrentView();
      });
    });

    container.querySelectorAll("[data-notify-pickup]").forEach((btn) => {
      btn.addEventListener("click", () => sendDropoffReadyNotification(btn.dataset.notifyPickup));
    });
  }

  // ==================== VIEW 4: CUSTOMERS CRM & HISTORY ====================
  function renderCustomers(container) {
    const { customers, orders } = CKB_DB.getState();
    const q = filters.customerQuery.toLowerCase();

    const statsByCust = {};
    orders.forEach((o) => {
      if (!statsByCust[o.customer_id]) {
        statsByCust[o.customer_id] = { count: 0, spent: 0, lastDate: "", sqm: 0 };
      }
      const st = statsByCust[o.customer_id];
      st.count += 1;
      if (o.is_measured) st.spent += Number(o.total) || 0;
      if (!st.lastDate || o.created_at > st.lastDate) st.lastDate = o.created_at;
      (o.items || []).forEach((it) => {
        if (it.mode === "sqm") st.sqm += (Number(it.area) || 0) * (Number(it.qty) || 1);
      });
    });

    const filtered = customers.filter((c) => {
      if (!q) return true;
      return `${c.name} ${c.phone} ${c.address} ${c.landmark}`.toLowerCase().includes(q);
    });

    container.innerHTML = `
      <div class="filter-bar">
        <input type="search" id="cust-search-input" class="search-input" placeholder="Cari nama pelanggan, nomor WA, alamat, atau patokan..." value="${esc(filters.customerQuery)}" />
        <button type="button" class="btn btn-primary" id="btn-add-customer">＋ Pelanggan Baru</button>
      </div>

      <div class="panel desktop-table-only">
        <div class="table-wrap">
          ${
            filtered.length === 0
              ? `<div class="empty-state">
                  <div class="empty-title">Belum ada data pelanggan</div>
                  <div class="empty-sub">Pelanggan otomatis tersimpan setiap kali kamu membuat pesanan baru.</div>
                </div>`
              : `<table class="data-table">
                  <thead>
                    <tr>
                      <th>Pelanggan</th>
                      <th>Alamat &amp; Shareloc</th>
                      <th>Riwayat Order</th>
                      <th>Status Promo</th>
                      <th style="text-align:right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${filtered
                      .map((c) => {
                        const st = statsByCust[c.id] || { count: 0, spent: 0, lastDate: "", sqm: 0 };
                        const shareCount = (c.shareloc_history || []).length;
                        return `
                          <tr data-row-cust="${esc(c.id)}">
                            <td>
                              <div style="font-weight:700;">${esc(c.name)}</div>
                              <div style="font-size:12.5px; color:var(--ink-500);">${esc(formatPhoneDisplay(c.phone))}</div>
                              ${
                                st.count >= 2
                                  ? `<span class="badge badge--blue" style="margin-top:4px;">Repeat (${st.count}×)</span>`
                                  : ""
                              }
                            </td>
                            <td>
                              <div style="font-size:13.5px; max-width:300px;">${esc(c.address || "-")}</div>
                              <div style="font-size:12px; color:var(--ink-500); margin-top:3px;">
                                ${c.area === "luar_pangkalpinang" ? "Luar Pangkal Pinang" : "Pangkal Pinang"}
                                ${shareCount > 0 ? ` · ${shareCount} Shareloc` : ""}
                              </div>
                            </td>
                            <td>
                              <div style="font-weight:800;">${st.count} pesanan · ${formatRupiah(st.spent)}</div>
                              <div style="font-size:12px; color:var(--ink-500);">
                                ${st.lastDate ? "Terakhir " + formatDateID(st.lastDate) : "Belum ada transaksi"}
                              </div>
                            </td>
                            <td>
                              ${
                                c.gmaps_discount_claimed
                                  ? `<span class="badge badge--green">Diskon GMaps Diklaim</span>`
                                  : c.gmaps_reviewed
                                  ? `<span class="badge badge--amber">Siap Klaim 10%</span>`
                                  : `<span class="badge badge--slate">Belum Review</span>`
                              }
                            </td>
                            <td style="text-align:right; white-space:nowrap;">
                              <button type="button" class="btn btn-soft btn-sm" data-cust-detail="${esc(c.id)}">Histori</button>
                              <button type="button" class="btn btn-primary btn-sm" data-cust-order="${esc(c.id)}">＋ Pesan</button>
                            </td>
                          </tr>
                        `;
                      })
                      .join("")}
                  </tbody>
                </table>`
          }
        </div>
      </div>

      <div class="clean-list-card mobile-cards-only">
        ${
          filtered.length === 0
            ? `<div class="empty-state">
                <div class="empty-title">Belum ada data pelanggan</div>
                <div class="empty-sub">Pelanggan otomatis tersimpan saat buat pesanan.</div>
              </div>`
            : filtered
                .map((c) => {
                  const st = statsByCust[c.id] || { count: 0, spent: 0, lastDate: "", sqm: 0 };
                  const init = getShortCustomerName(c.name).slice(0, 2);
                  return `
                    <div class="clean-row" data-row-cust="${esc(c.id)}">
                      <div class="clean-row-avatar qt--blue" style="font-family:var(--font-sans); font-size:14px;">${esc(init)}</div>
                      <div class="clean-row-body">
                        <div class="clean-row-title">${esc(c.name)}</div>
                        <div class="clean-row-sub">${esc(formatPhoneDisplay(c.phone))} · ${st.count} pesanan</div>
                      </div>
                      <div class="clean-row-right">
                        <div class="clean-row-val">${formatRupiah(st.spent)}</div>
                        <button type="button" class="btn btn-soft btn-sm btn-pill" style="margin-top:4px;" data-cust-order="${esc(c.id)}">＋ Pesan</button>
                      </div>
                    </div>
                  `;
                })
                .join("")
        }
      </div>
    `;

    const searchInput = document.getElementById("cust-search-input");
    searchInput.addEventListener("input", (e) => {
      filters.customerQuery = e.target.value;
      renderCustomers(container);
      const next = document.getElementById("cust-search-input");
      if (next) {
        next.focus();
        next.setSelectionRange(next.value.length, next.value.length);
      }
    });

    document.getElementById("btn-add-customer").addEventListener("click", () => openCustomerModal(null));
    container.querySelectorAll("[data-row-cust]").forEach((row) => {
      row.addEventListener("click", (e) => {
        if (e.target.closest("button")) return;
        openCustomerModal(row.dataset.rowCust);
      });
    });
    container.querySelectorAll("[data-cust-detail]").forEach((btn) => {
      btn.addEventListener("click", () => openCustomerModal(btn.dataset.custDetail));
    });
    container.querySelectorAll("[data-cust-order]").forEach((btn) => {
      btn.addEventListener("click", () => openNewOrderModal(btn.dataset.custOrder));
    });
  }

  // ==================== VIEW 5: REPORTS & CSV EXPORT ====================
  function renderReports(container) {
    const { orders, customers } = CKB_DB.getState();
    const today = todayStr(0);
    const monthPrefix = today.slice(0, 7);
    const d30 = todayStr(-30);

    const periodOrders = orders.filter((o) => {
      const dt = String(o.created_at || "").slice(0, 10);
      if (filters.reportPeriod === "month") return dt.startsWith(monthPrefix);
      if (filters.reportPeriod === "30d") return dt >= d30;
      return true;
    });

    const paidOrders = periodOrders.filter((o) => !o.is_warranty_order && o.payment_status === "paid");
    const unpaidOrders = periodOrders.filter((o) => !o.is_warranty_order && o.is_measured && o.payment_status !== "paid");
    const warrantyOrdersCount = periodOrders.filter((o) => o.is_warranty_order).length;
    const revenuePaid = paidOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
    const totalUnpaid = unpaidOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);

    let totalSqm = 0;
    let totalCarpets = 0;
    periodOrders.forEach((o) => {
      (o.items || []).forEach((it) => {
        totalCarpets += Number(it.qty) || 1;
        if (it.mode === "sqm") totalSqm += (Number(it.area) || 0) * (Number(it.qty) || 1);
      });
    });

    const byPay = { cash: 0, transfer: 0, qris: 0 };
    paidOrders.forEach((o) => {
      if (byPay[o.payment_method] !== undefined) byPay[o.payment_method] += Number(o.total) || 0;
    });
    const maxPay = Math.max(1, byPay.cash, byPay.transfer, byPay.qris);

    const pickupCount = periodOrders.filter((o) => o.order_type === "pickup").length;
    const dropoffCount = periodOrders.filter((o) => o.order_type === "dropoff").length;

    container.innerHTML = `
      <div class="filter-bar" style="justify-content:space-between;">
        <div class="chip-group">
          <button type="button" class="chip ${filters.reportPeriod === "month" ? "active" : ""}" data-rep-p="month">Bulan Ini</button>
          <button type="button" class="chip ${filters.reportPeriod === "30d" ? "active" : ""}" data-rep-p="30d">30 Hari Terakhir</button>
          <button type="button" class="chip ${filters.reportPeriod === "all" ? "active" : ""}" data-rep-p="all">Semua Waktu</button>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-export-orders-csv">⬇️ Ekspor Pesanan (CSV/Excel)</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-export-cust-csv">⬇️ Ekspor Pelanggan (CSV)</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Omzet Lunas</span><span class="kpi-icon kpi-icon--green">💵</span></div>
          <div class="kpi-value">${formatRupiah(revenuePaid)}</div>
          <div class="kpi-sub">${paidOrders.length} pesanan sudah lunas</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Piutang Belum Bayar</span><span class="kpi-icon kpi-icon--amber">⏳</span></div>
          <div class="kpi-value">${formatRupiah(totalUnpaid)}</div>
          <div class="kpi-sub">${unpaidOrders.length} pesanan menunggu pelunasan</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Total Pesanan</span><span class="kpi-icon kpi-icon--blue">🧾</span></div>
          <div class="kpi-value">${periodOrders.length}</div>
          <div class="kpi-sub">${pickupCount} Antar-Jemput • ${dropoffCount} Datang Langsung${warrantyOrdersCount > 0 ? ` • ${warrantyOrdersCount} Garansi Gratis` : ""}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Volume Karpet</span><span class="kpi-icon kpi-icon--aqua">📐</span></div>
          <div class="kpi-value">${totalSqm.toFixed(1)} m²</div>
          <div class="kpi-sub">${totalCarpets} unit karpet terukur • ${customers.length} total pelanggan</div>
        </div>
      </div>

      <div class="dashboard-split">
        <div class="panel">
          <div class="panel-head"><h2 class="panel-title">💳 Ringkasan Metode Pembayaran (Lunas)</h2></div>
          <div class="panel-body">
            <div class="bar-chart">
              ${[
                ["Cash (Tunai)", byPay.cash],
                ["Transfer Bank", byPay.transfer],
                ["QRIS", byPay.qris],
              ]
                .map(
                  ([lbl, val]) => `
                <div class="bar-row">
                  <span style="font-weight:700;">${lbl}</span>
                  <div class="bar-track"><div class="bar-fill" style="width:${Math.round((val / maxPay) * 100)}%"></div></div>
                  <span style="text-align:right; font-weight:800;">${formatRupiah(val)}</span>
                </div>
              `
                )
                .join("")}
            </div>
          </div>
        </div>

        <div class="panel">
          <div class="panel-head"><h2 class="panel-title">⏳ Daftar Tagihan Belum Bayar (${unpaidOrders.length})</h2></div>
          <div class="panel-body">
            ${
              unpaidOrders.length === 0
                ? `<div class="empty-state" style="padding:18px;">Semua pesanan terukur sudah lunas! 🎉</div>`
                : `<div class="sla-list">
                    ${unpaidOrders
                      .map(
                        (o) => `
                      <div class="sla-item" data-open-order="${esc(o.id)}">
                        <div class="sla-top" style="margin-bottom:2px;">
                          <strong>${esc(o.customer_name)}</strong>
                          <strong style="color:var(--amber-600);">${formatRupiah(o.total)}</strong>
                        </div>
                        <div class="sla-meta">
                          <span>${esc(o.order_number)} • ${getStatusMeta(o.status, o.order_type).label}</span>
                          <span>${o.order_type === "pickup" ? "Antar-Jemput" : "Datang Langsung"}</span>
                        </div>
                      </div>
                    `
                      )
                      .join("")}
                  </div>`
            }
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll("[data-rep-p]").forEach((btn) => {
      btn.addEventListener("click", () => {
        filters.reportPeriod = btn.dataset.repP;
        renderReports(container);
      });
    });

    container.querySelectorAll("[data-open-order]").forEach((el) => {
      el.addEventListener("click", () => openOrderDetailModal(el.dataset.openOrder));
    });

    document.getElementById("btn-export-orders-csv").addEventListener("click", () => exportOrdersCSV(periodOrders));
    document.getElementById("btn-export-cust-csv").addEventListener("click", () => exportCustomersCSV(customers));
  }

  function downloadCSV(filename, headers, rows) {
    const csvEscape = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [headers.map(csvEscape).join(","), ...rows.map((r) => r.map(csvEscape).join(","))];
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    toast(`File ${filename} berhasil diunduh`, "success");
  }

  function exportOrdersCSV(orders) {
    const headers = [
      "No Nota",
      "Tanggal Masuk",
      "Estimasi Selesai",
      "Pelanggan",
      "WhatsApp",
      "Skema",
      "Wilayah",
      "Status",
      "Subtotal",
      "Diskon GMaps 10%",
      "Diskon Manual",
      "Ongkir",
      "Total",
      "Status Bayar",
      "Metode Bayar",
      "Garansi",
    ];
    const rows = orders.map((o) => [
      o.order_number,
      formatDateID(o.created_at),
      formatDateID(o.due_date),
      o.customer_name,
      o.customer_phone,
      o.order_type === "pickup" ? "Antar-Jemput" : "Datang Langsung",
      o.area === "luar_pangkalpinang" ? "Luar Pangkal Pinang" : "Pangkal Pinang",
      getStatusMeta(o.status, o.order_type).label,
      o.subtotal,
      o.discount_gmaps_amount,
      o.discount_manual,
      o.delivery_fee,
      o.total,
      o.payment_status === "paid" ? "Lunas" : "Belum Bayar",
      o.payment_method || "-",
      o.warranty_count || 0,
    ]);
    downloadCSV(`Laporan-Pesanan-CKB-${todayStr(0)}.csv`, headers, rows);
  }

  function exportCustomersCSV(customers) {
    const headers = ["Nama", "WhatsApp", "Wilayah", "Alamat", "Patokan", "Shareloc Terakhir", "Review GMaps", "Catatan"];
    const rows = customers.map((c) => [
      c.name,
      c.phone,
      c.area === "luar_pangkalpinang" ? "Luar Pangkal Pinang" : "Pangkal Pinang",
      c.address,
      c.landmark,
      c.shareloc_url,
      c.gmaps_reviewed ? "Ya" : "Belum",
      c.notes,
    ]);
    downloadCSV(`Data-Pelanggan-CKB-${todayStr(0)}.csv`, headers, rows);
  }

  // ==================== VIEW 6: SETTINGS & CLOUD SYNC ====================
  function renderSettings(container) {
    const { settings } = CKB_DB.getState();
    const biz = settings.business;
    const ship = settings.shipping;
    const sec = settings.security;
    const cloud = CKB_DB.getCloudConfig();

    container.innerHTML = `
      <!-- 1. Rekening Transfer & QRIS -->
      <div class="panel">
        <div class="panel-head">
          <h2 class="panel-title">💳 Rekening Transfer &amp; QRIS (Tampil di Nota Digital)</h2>
          <button type="button" class="btn btn-primary btn-sm" id="btn-add-bank">＋ Tambah Rekening</button>
        </div>
        <div class="panel-body">
          <div id="bank-list" style="display:flex; flex-direction:column; gap:10px; margin-bottom:18px;">
            ${
              (biz.bankAccounts || []).length === 0
                ? `<div class="alert-box alert-box--info"><div>Belum ada nomor rekening tersimpan. Klik <strong>"+ Tambah Rekening"</strong> untuk menambahkan rekening BCA / BRI / Mandiri agar otomatis tampil di Nota Digital &amp; pesan WA.</div></div>`
                : (biz.bankAccounts || [])
                    .map(
                      (acc, idx) => `
                  <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:11px 14px; border:1px solid var(--border); border-radius:12px; background:var(--bg-subtle);">
                    <div>
                      <strong>${esc(acc.bank)}</strong> — <span class="mono" style="font-weight:700;">${esc(acc.number)}</span>
                      <div style="font-size:12px; color:var(--ink-500);">a.n. ${esc(acc.holder)}</div>
                    </div>
                    <button type="button" class="btn btn-danger btn-sm" data-del-bank="${idx}">Hapus</button>
                  </div>
                `
                    )
                    .join("")
            }
          </div>

          <div style="border-top:1px solid var(--border); padding-top:16px;">
            <div class="form-label" style="margin-bottom:8px;">Gambar QRIS Pembayaran (Opsional)</div>
            <div style="display:flex; align-items:center; gap:16px; flex-wrap:wrap;">
              ${
                biz.qrisImage
                  ? `<img src="${biz.qrisImage}" alt="QRIS" style="width:110px; height:110px; object-fit:contain; border:1px solid var(--border); border-radius:12px; background:#fff; padding:4px;" />`
                  : `<div style="width:110px; height:110px; border:2px dashed var(--border-strong); border-radius:12px; display:flex; align-items:center; justify-content:center; font-size:12px; color:var(--ink-400); text-align:center;">Belum ada<br/>QRIS</div>`
              }
              <div style="flex:1; min-width:220px;">
                <input type="file" id="qris-file-input" accept="image/*" class="hidden" />
                <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
                  <button type="button" class="btn btn-secondary btn-sm" id="btn-upload-qris">📷 Upload Gambar QRIS</button>
                  ${biz.qrisImage ? `<button type="button" class="btn btn-danger btn-sm" id="btn-remove-qris">Hapus QRIS</button>` : ""}
                </div>
                <input type="text" id="qris-note-input" class="form-control" placeholder="Nama merchant QRIS (misal: Cuci Karpet Bangka)" value="${esc(biz.qrisNote || "")}" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 2. Daftar Harga Karpet -->
      <div class="panel">
        <div class="panel-head">
          <h2 class="panel-title">🏷️ Daftar Harga Cuci Karpet (Kombinasi per m² &amp; Ukuran Standar)</h2>
          <button type="button" class="btn btn-primary btn-sm" id="btn-add-catalog">＋ Tambah Layanan</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Nama Jenis / Ukuran Karpet</th>
                <th>Mode Hitung</th>
                <th>Harga</th>
                <th>Keterangan</th>
                <th style="text-align:right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${(settings.catalog || [])
                .map(
                  (c, idx) => `
                <tr style="cursor:default;">
                  <td><strong>${esc(c.name)}</strong></td>
                  <td><span class="badge ${c.mode === "sqm" ? "badge--blue" : "badge--teal"}">${c.mode === "sqm" ? "Per m² (P × L)" : "Satuan / Ukuran Standar"}</span></td>
                  <td style="font-weight:800;">${formatRupiah(c.price)} / ${esc(c.unit || (c.mode === "sqm" ? "m²" : "pcs"))}</td>
                  <td style="font-size:12.5px; color:var(--ink-500);">${esc(c.desc || "-")}</td>
                  <td style="text-align:right; white-space:nowrap;">
                    <button type="button" class="btn btn-secondary btn-sm" data-edit-cat="${idx}">Edit</button>
                    <button type="button" class="btn btn-danger btn-sm" data-del-cat="${idx}">Hapus</button>
                  </td>
                </tr>
              `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>

      <!-- 3. Aturan Ongkir & Profil Usaha -->
      <div class="dashboard-split">
        <div class="panel">
          <div class="panel-head"><h2 class="panel-title">🏪 Profil Usaha &amp; Info Nota</h2></div>
          <div class="panel-body">
            <form id="form-biz-settings" class="form-grid">
              <div class="form-group">
                <label class="form-label">Nama Usaha</label>
                <input class="form-control" name="name" value="${esc(biz.name)}" required />
              </div>
              <div class="form-group">
                <label class="form-label">Nomor WhatsApp Admin</label>
                <input class="form-control" name="phoneDisplay" value="${esc(biz.phoneDisplay)}" required />
              </div>
              <div class="form-group span-2">
                <label class="form-label">Alamat Workshop</label>
                <input class="form-control" name="address" value="${esc(biz.address)}" required />
              </div>
              <div class="form-group">
                <label class="form-label">Sosial Media</label>
                <input class="form-control" name="social" value="${esc(biz.social)}" />
              </div>
              <div class="form-group">
                <label class="form-label">Aplikasi WhatsApp di HP Android</label>
                <select class="form-control" name="waApp">
                  <option value="business" ${(biz.waApp || "business") === "business" ? "selected" : ""}>WhatsApp Business (Rekomendasi)</option>
                  <option value="standard" ${biz.waApp === "standard" ? "selected" : ""}>WhatsApp Biasa / Standar</option>
                </select>
                <div class="form-hint">Di HP Android langsung membuka WhatsApp Business (di PC/iPhone ikut akun WA Web yang login).</div>
              </div>
              <div class="form-group">
                <label class="form-label">Target Durasi Pengerjaan (Hari)</label>
                <input type="number" min="1" max="30" class="form-control" name="slaDays" value="${esc(biz.slaDays || 7)}" />
              </div>
              <div class="form-group span-2">
                <label class="form-label">Teks Garansi Bersih (di Nota)</label>
                <input class="form-control" name="warrantyText" value="${esc(biz.warrantyText)}" />
              </div>
              <div class="form-group span-2">
                <label class="form-label">Teks Promo Review Google Maps (di Nota)</label>
                <textarea class="form-control" name="reviewPromoText">${esc(biz.reviewPromoText)}</textarea>
              </div>
              <div class="form-group">
                <label class="form-label">Min. Order Gratis Ongkir (Luar PKP)</label>
                <input type="number" step="5000" class="form-control" name="outsideMinOrder" value="${esc(ship.outsideMinOrder)}" />
              </div>
              <div class="form-group">
                <label class="form-label">Ongkir Default Luar Pangkal Pinang</label>
                <input type="number" step="5000" class="form-control" name="outsideFee" value="${esc(ship.outsideFee)}" />
              </div>
              <div class="form-group span-2" style="align-items:flex-end;">
                <button type="submit" class="btn btn-primary">💾 Simpan Profil &amp; Aturan Ongkir</button>
              </div>
            </form>
          </div>
        </div>

        <div style="display:flex; flex-direction:column; gap:20px;">
          <!-- 4. Keamanan PIN -->
          <div class="panel" style="margin-bottom:0;">
            <div class="panel-head"><h2 class="panel-title">🔒 Keamanan PIN Akses Internal</h2></div>
            <div class="panel-body">
              <form id="form-pin-settings" class="form-grid">
                <div class="form-group span-2">
                  <label style="display:flex; align-items:center; gap:8px; font-weight:700; font-size:13.5px; cursor:pointer;">
                    <input type="checkbox" name="pinEnabled" ${sec.pinEnabled ? "checked" : ""} />
                    Aktifkan layar kunci PIN saat membuka aplikasi
                  </label>
                </div>
                <div class="form-group span-2">
                  <label class="form-label">PIN Baru (4–6 digit angka)</label>
                  <input type="password" inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" class="form-control" name="newPin" placeholder="Kosongkan jika tidak ganti PIN (saat ini ${sec.pinIsDefault ? "masih 1234" : "sudah diatur"})" />
                </div>
                <div class="form-group span-2" style="align-items:flex-end;">
                  <button type="submit" class="btn btn-primary btn-sm">🔐 Simpan Pengaturan PIN</button>
                </div>
              </form>
            </div>
          </div>

          <!-- 5. Online Multi-Perangkat (Supabase) -->
          <div class="panel" style="margin-bottom:0;">
            <div class="panel-head"><h2 class="panel-title">☁️ Mode Online Multi-Perangkat (Supabase Gratis)</h2></div>
            <div class="panel-body">
              <p style="font-size:12.5px; color:var(--ink-500); margin-top:0; line-height:1.5;">
                Supaya HP Kurir, HP Owner, dan Laptop Admin bisa membuka &amp; sinkronisasi data bareng-bareng 24 jam secara gratis, tempelkan <strong>Project URL</strong> &amp; <strong>Anon Key</strong> dari Supabase (panduan lengkap ada di file <code>DEPLOY-ONLINE.md</code>).
              </p>
              <form id="form-cloud-settings" class="form-grid">
                <div class="form-group span-2">
                  <label class="form-label">Supabase Project URL</label>
                  <input class="form-control" name="sbUrl" placeholder="https://xxxxx.supabase.co" value="${esc(cloud.url)}" />
                </div>
                <div class="form-group span-2">
                  <label class="form-label">Supabase Anon Public Key</label>
                  <input class="form-control" name="sbKey" placeholder="eyJhbGciOi..." value="${esc(cloud.anonKey)}" />
                </div>
                <div class="form-group span-2" style="flex-direction:row; flex-wrap:wrap; gap:8px;">
                  <button type="submit" class="btn btn-primary btn-sm">☁️ Tes &amp; Aktifkan Cloud</button>
                  ${
                    cloud.enabled
                      ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-push-cloud">⬆️ Upload Data Lokal ke Cloud</button>
                         <button type="button" class="btn btn-secondary btn-sm" id="btn-copy-setup-link">🔗 Salin Link Setup HP Kurir</button>
                         <button type="button" class="btn btn-danger btn-sm" id="btn-disable-cloud">Matikan Cloud</button>`
                      : ""
                  }
                </div>
              </form>
            </div>
          </div>

          <!-- 6. Backup & Reset -->
          <div class="panel" style="margin-bottom:0;">
            <div class="panel-head"><h2 class="panel-title">💾 Backup Data &amp; Reset</h2></div>
            <div class="panel-body" style="display:flex; gap:8px; flex-wrap:wrap;">
              <button type="button" class="btn btn-secondary btn-sm" id="btn-backup-json">⬇️ Download Backup JSON</button>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-restore-json">⬆️ Restore Backup JSON</button>
              <input type="file" id="restore-json-input" accept=".json" class="hidden" />
              <button type="button" class="btn btn-danger btn-sm" id="btn-clear-demo">🗑️ Kosongkan Semua Data Contoh</button>
            </div>
          </div>
        </div>
      </div>
    `;

    // Bank & QRIS events
    document.getElementById("btn-add-bank").addEventListener("click", () => openBankAccountModal());
    container.querySelectorAll("[data-del-bank]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const idx = Number(btn.dataset.delBank);
        const st = structuredClone(CKB_DB.getState().settings);
        st.business.bankAccounts.splice(idx, 1);
        await CKB_DB.saveSettings(st);
        toast("Rekening dihapus", "success");
        renderSettings(container);
      });
    });

    document.getElementById("btn-upload-qris").addEventListener("click", () => {
      document.getElementById("qris-file-input").click();
    });
    document.getElementById("qris-file-input").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await compressImageFile(file, 650, 0.85);
        const st = structuredClone(CKB_DB.getState().settings);
        st.business.qrisImage = dataUrl;
        st.business.qrisNote = document.getElementById("qris-note-input").value.trim();
        await CKB_DB.saveSettings(st);
        toast("Gambar QRIS tersimpan & akan tampil di Nota Digital", "success");
        renderSettings(container);
      } catch (err) {
        toast(err.message, "error");
      }
    });
    const remQris = document.getElementById("btn-remove-qris");
    if (remQris) {
      remQris.addEventListener("click", async () => {
        const st = structuredClone(CKB_DB.getState().settings);
        st.business.qrisImage = "";
        await CKB_DB.saveSettings(st);
        toast("Gambar QRIS dihapus", "success");
        renderSettings(container);
      });
    }
    document.getElementById("qris-note-input").addEventListener("change", async (e) => {
      const st = structuredClone(CKB_DB.getState().settings);
      st.business.qrisNote = e.target.value.trim();
      await CKB_DB.saveSettings(st);
      toast("Label QRIS disimpan", "success");
    });

    // Catalog events
    document.getElementById("btn-add-catalog").addEventListener("click", () => openCatalogItemModal(null));
    container.querySelectorAll("[data-edit-cat]").forEach((btn) => {
      btn.addEventListener("click", () => openCatalogItemModal(Number(btn.dataset.editCat)));
    });
    container.querySelectorAll("[data-del-cat]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Hapus layanan ini dari daftar harga?")) return;
        const st = structuredClone(CKB_DB.getState().settings);
        st.catalog.splice(Number(btn.dataset.delCat), 1);
        await CKB_DB.saveSettings(st);
        toast("Layanan dihapus dari daftar harga", "success");
        renderSettings(container);
      });
    });

    // Biz & Shipping form
    document.getElementById("form-biz-settings").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const st = structuredClone(CKB_DB.getState().settings);
      st.business.name = fd.get("name").trim();
      st.business.phoneDisplay = fd.get("phoneDisplay").trim();
      st.business.phone = normalizePhoneWA(st.business.phoneDisplay);
      st.business.address = fd.get("address").trim();
      st.business.social = fd.get("social").trim();
      st.business.waApp = fd.get("waApp") || "business";
      st.business.slaDays = Math.max(1, Number(fd.get("slaDays")) || 7);
      st.business.warrantyText = fd.get("warrantyText").trim();
      st.business.reviewPromoText = fd.get("reviewPromoText").trim();
      st.shipping.outsideMinOrder = Math.max(0, Number(fd.get("outsideMinOrder")) || 0);
      st.shipping.outsideFee = Math.max(0, Number(fd.get("outsideFee")) || 0);
      await CKB_DB.saveSettings(st);
      toast("Profil usaha & aturan ongkir disimpan!", "success");
      renderSettings(container);
    });

    // PIN form
    document.getElementById("form-pin-settings").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const st = structuredClone(CKB_DB.getState().settings);
      st.security.pinEnabled = fd.get("pinEnabled") === "on";
      const newPin = String(fd.get("newPin") || "").trim();
      if (newPin) {
        if (!/^\d{4,6}$/.test(newPin)) {
          toast("PIN harus berupa 4 hingga 6 digit angka", "error");
          return;
        }
        st.security.pin = newPin;
        st.security.pinIsDefault = false;
      }
      await CKB_DB.saveSettings(st);
      toast("Pengaturan PIN berhasil disimpan!", "success");
      renderSettings(container);
    });

    // Cloud form
    document.getElementById("form-cloud-settings").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const sbUrl = fd.get("sbUrl").trim();
      const sbKey = fd.get("sbKey").trim();
      if (!sbUrl || !sbKey) {
        toast("Isi Supabase Project URL dan Anon Key terlebih dahulu", "warn");
        return;
      }
      try {
        const res = await CKB_DB.connectAndSyncSupabase(sbUrl, sbKey);
        toast(
          res.uploadedLocal
            ? "Terhubung ke Supabase & seluruh data lokal otomatis diunggah ke Cloud!"
            : "Berhasil terhubung ke Supabase Cloud! Mode Online aktif.",
          "success"
        );
        renderCurrentView();
      } catch (err) {
        toast(err.message, "error");
      }
    });

    const pushBtn = document.getElementById("btn-push-cloud");
    if (pushBtn) {
      pushBtn.addEventListener("click", async () => {
        try {
          await CKB_DB.pushLocalStateToSupabase();
          toast("Seluruh data lokal berhasil diunggah ke Supabase Cloud!", "success");
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }

    const copyLinkBtn = document.getElementById("btn-copy-setup-link");
    if (copyLinkBtn) {
      copyLinkBtn.addEventListener("click", async () => {
        const cfg = CKB_DB.getCloudConfig();
        const url = `${window.location.origin}${window.location.pathname}?sb_url=${encodeURIComponent(cfg.url)}&sb_key=${encodeURIComponent(cfg.anonKey)}`;
        await navigator.clipboard.writeText(url);
        toast("Link setup cepat disalin! Kirim ke HP Kurir/Owner untuk langsung konek.", "success");
      });
    }

    const disCloudBtn = document.getElementById("btn-disable-cloud");
    if (disCloudBtn) {
      disCloudBtn.addEventListener("click", async () => {
        CKB_DB.saveCloudConfig({ enabled: false, url: "", anonKey: "" });
        await CKB_DB.init();
        toast("Mode Cloud dimatikan, kembali ke penyimpanan lokal", "info");
        renderCurrentView();
      });
    }

    // Backup / Restore / Clear
    document.getElementById("btn-backup-json").addEventListener("click", () => {
      const data = CKB_DB.getState();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Backup-CuciKarpetBangka-${todayStr(0)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      toast("File backup JSON diunduh", "success");
    });

    document.getElementById("btn-restore-json").addEventListener("click", () => {
      document.getElementById("restore-json-input").click();
    });
    document.getElementById("restore-json-input").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const txt = await file.text();
        const parsed = JSON.parse(txt);
        if (!confirm("Timpa data saat ini dengan file backup?")) return;
        await CKB_DB.importBackup(parsed, true);
        toast("Backup berhasil dipulihkan!", "success");
        renderCurrentView();
      } catch (err) {
        toast("File backup tidak valid: " + err.message, "error");
      }
    });

    document.getElementById("btn-clear-demo").addEventListener("click", async () => {
      if (!confirm("Hapus SEMUA data pesanan & pelanggan contoh untuk mulai bersih? (Pengaturan & daftar harga tetap aman)")) return;
      await CKB_DB.clearAllOrdersAndCustomers();
      toast("Data contoh dikosongkan. Siap digunakan untuk operasional asli!", "success");
      renderCurrentView();
    });
  }

  function openBankAccountModal() {
    openModal(
      `
      <div class="modal-head">
        <h3 class="modal-title">Tambah Rekening Transfer</h3>
        <button type="button" class="modal-close" id="m-close">×</button>
      </div>
      <form id="form-add-bank">
        <div class="modal-body form-grid">
          <div class="form-group">
            <label class="form-label">Nama Bank</label>
            <input class="form-control" name="bank" placeholder="Contoh: BCA / BRI / Mandiri / BSI" required />
          </div>
          <div class="form-group">
            <label class="form-label">Nomor Rekening</label>
            <input class="form-control" name="number" placeholder="Contoh: 1234567890" required />
          </div>
          <div class="form-group span-2">
            <label class="form-label">Atas Nama</label>
            <input class="form-control" name="holder" placeholder="Contoh: Cuci Karpet Bangka" required />
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-secondary" id="m-cancel">Batal</button>
          <button type="submit" class="btn btn-primary">Simpan Rekening</button>
        </div>
      </form>
      `,
      "sm"
    );
    document.getElementById("m-close").addEventListener("click", closeModal);
    document.getElementById("m-cancel").addEventListener("click", closeModal);
    document.getElementById("form-add-bank").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const st = structuredClone(CKB_DB.getState().settings);
      if (!Array.isArray(st.business.bankAccounts)) st.business.bankAccounts = [];
      st.business.bankAccounts.push({
        bank: fd.get("bank").trim(),
        number: fd.get("number").trim(),
        holder: fd.get("holder").trim(),
      });
      await CKB_DB.saveSettings(st);
      closeModal();
      toast("Rekening berhasil ditambahkan!", "success");
      renderCurrentView();
    });
  }

  function openCatalogItemModal(editIndex) {
    const { settings } = CKB_DB.getState();
    const item =
      editIndex !== null && editIndex !== undefined
        ? settings.catalog[editIndex]
        : { id: "cat-" + Date.now(), name: "", mode: "sqm", price: 15000, unit: "m²", desc: "" };

    openModal(
      `
      <div class="modal-head">
        <h3 class="modal-title">${editIndex !== null ? "Edit Harga Layanan" : "Tambah Layanan Karpet"}</h3>
        <button type="button" class="modal-close" id="m-close">×</button>
      </div>
      <form id="form-catalog-item">
        <div class="modal-body form-grid">
          <div class="form-group span-2">
            <label class="form-label">Nama Jenis / Ukuran Karpet</label>
            <input class="form-control" name="name" value="${esc(item.name)}" placeholder="Contoh: Karpet Bulu Tebal / Ukuran L (200x300)" required />
          </div>
          <div class="form-group">
            <label class="form-label">Cara Hitung Harga</label>
            <select class="form-control" name="mode">
              <option value="sqm" ${item.mode === "sqm" ? "selected" : ""}>Per m² (Panjang × Lebar)</option>
              <option value="unit" ${item.mode === "unit" ? "selected" : ""}>Satuan / Ukuran Standar (pcs)</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Harga (Rp)</label>
            <input type="number" step="1000" min="0" class="form-control" name="price" value="${esc(item.price)}" required />
          </div>
          <div class="form-group span-2">
            <label class="form-label">Keterangan Singkat</label>
            <input class="form-control" name="desc" value="${esc(item.desc || "")}" placeholder="Catatan bahan / ukuran" />
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-secondary" id="m-cancel">Batal</button>
          <button type="submit" class="btn btn-primary">Simpan Layanan</button>
        </div>
      </form>
      `,
      "sm"
    );
    document.getElementById("m-close").addEventListener("click", closeModal);
    document.getElementById("m-cancel").addEventListener("click", closeModal);
    document.getElementById("form-catalog-item").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const mode = fd.get("mode");
      const updated = {
        id: item.id,
        name: fd.get("name").trim(),
        mode,
        price: Math.max(0, Number(fd.get("price")) || 0),
        unit: mode === "sqm" ? "m²" : "pcs",
        desc: fd.get("desc").trim(),
      };
      const st = structuredClone(CKB_DB.getState().settings);
      if (editIndex !== null && editIndex !== undefined) st.catalog[editIndex] = updated;
      else st.catalog.push(updated);
      await CKB_DB.saveSettings(st);
      closeModal();
      toast("Daftar harga diperbarui!", "success");
      renderCurrentView();
    });
  }

  // ==================== MODAL: NEW ORDER ====================
  function openNewOrderModal(prefillCustomerId = null) {
    const { customers, settings } = CKB_DB.getState();
    const preCust = prefillCustomerId ? customers.find((c) => c.id === prefillCustomerId) : null;

    newOrderDraft = {
      order_type: "pickup",
      customer_id: preCust?.id || "",
      customer_name: preCust?.name || "",
      customer_phone: preCust?.phone || "",
      customer_address: preCust?.address || "",
      customer_landmark: preCust?.landmark || "",
      area: preCust?.area || "pangkalpinang",
      shareloc_url: preCust?.shareloc_url || "",
      pickup_date: todayStr(0),
      pickup_time: "10:00",
      estimated_carpet_count: 1,
      discount_gmaps: false,
      discount_percent: 0,
      discount_label: "",
      discount_nominal: 0,
      is_warranty_order: false,
      warranty_ref_order: "",
      warranty_reason: "",
      notes: "",
      measureNow: false,
      photos: [],
      items: [],
    };

    renderNewOrderModal();
  }

  function renderNewOrderModal(renderOpts = {}) {
    const { customers, settings } = CKB_DB.getState();
    const d = newOrderDraft;
    const isPickup = d.order_type === "pickup";
    const isGaransi = Boolean(d.is_warranty_order);
    const pricing = calcItemsPricing(d.items, d.area, d.order_type, d.discount_gmaps, 0, settings, null, {
      discountPercent: d.discount_percent,
      discountNominal: d.discount_nominal,
      isWarrantyOrder: isGaransi,
    });
    const isMusholaPreset = Number(d.discount_percent) === 10 && /mushola|masjid/i.test(d.discount_label || "");

    const buildNoPricingHtml = () => {
      const p = calcItemsPricing(d.items, d.area, d.order_type, d.discount_gmaps, 0, settings, null, {
        discountPercent: d.discount_percent,
        discountNominal: d.discount_nominal,
        isWarrantyOrder: Boolean(d.is_warranty_order),
      });
      if (d.is_warranty_order) {
        return `<div style="font-size:13px; color:#5b21b6; font-weight:700;">🛡️ Klaim Garansi Bersih — Pencucian Ulang &amp; Antar-Jemput Gratis</div>
                <div style="font-size:18px; font-weight:800; color:#6d28d9;">Total: Rp 0 (GRATIS)</div>`;
      }
      return `<div style="font-size:13px; color:var(--ink-500);">
                Subtotal: <strong>${formatRupiah(p.subtotal)}</strong>
                ${p.discGmapsAmt > 0 ? ` • Diskon GMaps: <strong style="color:var(--green-600);">-${formatRupiah(p.discGmapsAmt)}</strong>` : ""}
                ${p.discPctAmt > 0 ? ` • ${esc(d.discount_label || "Diskon Khusus")} (${d.discount_percent}%): <strong style="color:var(--green-600);">-${formatRupiah(p.discPctAmt)}</strong>` : ""}
                ${d.order_type === "pickup" ? ` • Ongkir: <strong>${p.deliveryFee > 0 ? formatRupiah(p.deliveryFee) : "GRATIS"}</strong>` : ""}
              </div>
              <div style="font-size:18px; font-weight:800; color:var(--cobalt-600);">Total: ${formatRupiah(p.total)}</div>`;
    };

    openModal(
      `
      <div class="modal-head">
        <h3 class="modal-title">＋ Entri Pesanan Baru</h3>
        <button type="button" class="modal-close" id="m-close">×</button>
      </div>
      <div class="modal-body">
        <div class="seg-cards">
          <button type="button" class="seg-card ${isPickup ? "active" : ""}" data-set-type="pickup">
            <div class="seg-card-title">🚚 Antar-Jemput (Via WA / Kurir)</div>
            <div class="seg-card-sub">Dijemput kurir → diukur &amp; dihitung harga setelah sampai workshop</div>
          </button>
          <button type="button" class="seg-card ${!isPickup ? "active" : ""}" data-set-type="dropoff">
            <div class="seg-card-title">🏠 Datang Langsung (Ke Lokasi)</div>
            <div class="seg-card-sub">Pelanggan antar ke workshop → langsung foto, ukur &amp; kirim nota</div>
          </button>
        </div>

        <div class="form-grid">
          <div class="form-group span-2 autocomplete-wrap">
            <label class="form-label">Cari Pelanggan Lama / Ketik Nama Pelanggan Baru *</label>
            <input class="form-control" id="no-cust-name" value="${esc(d.customer_name)}" placeholder="Ketik nama atau nomor WA untuk auto-isi histori..." autocomplete="off" />
            <div id="no-autocomplete" class="autocomplete-list hidden"></div>
            ${
              d.customer_id
                ? `<div class="form-hint" style="color:var(--green-600); font-weight:600;">✅ Terhubung dengan histori pelanggan lama (Shareloc &amp; alamat otomatis terisi)</div>`
                : `<div class="form-hint">Pelanggan baru akan otomatis disimpan ke Histori Pelanggan.</div>`
            }
          </div>

          <div class="form-group">
            <label class="form-label">Nomor WhatsApp *</label>
            <input class="form-control" id="no-cust-phone" value="${esc(d.customer_phone)}" placeholder="0812xxxxxxxx" />
          </div>

          <div class="form-group">
            <label class="form-label">Wilayah</label>
            <select class="form-control" id="no-area">
              <option value="pangkalpinang" ${d.area === "pangkalpinang" ? "selected" : ""}>Pangkal Pinang (Gratis Antar-Jemput)</option>
              <option value="luar_pangkalpinang" ${d.area === "luar_pangkalpinang" ? "selected" : ""}>Luar Pangkal Pinang (Min. Order ${formatRupiah(settings.shipping.outsideMinOrder)} / Ongkir ${formatRupiah(settings.shipping.outsideFee)})</option>
            </select>
          </div>

          <div class="form-group span-2">
            <label class="form-label">Alamat ${isPickup ? "Jemput / Antar *" : "(Opsional)"}</label>
            <input class="form-control" id="no-cust-addr" value="${esc(d.customer_address)}" placeholder="Jl. ..., Kelurahan, Pangkal Pinang" />
          </div>

          <div class="form-group">
            <label class="form-label">Patokan Rumah / Lokasi</label>
            <input class="form-control" id="no-cust-landmark" value="${esc(d.customer_landmark)}" placeholder="Contoh: Pagar hitam sebelah apotek" />
          </div>

          <div class="form-group">
            <label class="form-label">Link Shareloc Google Maps (Tersimpan di Histori)</label>
            <input class="form-control" id="no-shareloc" value="${esc(d.shareloc_url)}" placeholder="Tempel link maps.app.goo.gl / google.com/maps..." />
          </div>

          ${
            isPickup
              ? `
            <div class="form-group">
              <label class="form-label">Tanggal Jemput</label>
              <input type="date" class="form-control" id="no-pickup-date" value="${esc(d.pickup_date)}" />
            </div>
            <div class="form-group">
              <label class="form-label">Jam Janji Jemput (Bebas sesuai janji)</label>
              <input type="time" class="form-control" id="no-pickup-time" value="${esc(d.pickup_time)}" />
            </div>
          `
              : ""
          }

          <div class="form-group">
            <label class="form-label">Estimasi Jumlah Karpet</label>
            <input type="number" min="1" class="form-control" id="no-est-count" value="${esc(d.estimated_carpet_count)}" />
          </div>

          <div class="form-group" style="justify-content:center;">
            <label style="display:flex; align-items:center; gap:8px; font-weight:800; font-size:13px; cursor:pointer; background:#f5f3ff; color:#5b21b6; padding:10px 12px; border-radius:10px; border:1px solid #c4b5fd; margin-top:14px;">
              <input type="checkbox" id="no-is-warranty" ${isGaransi ? "checked" : ""} />
              🛡️ Klaim Garansi Cuci Ulang (GRATIS — Rp 0)
            </label>
          </div>

          ${
            isGaransi
              ? `
            <div class="form-group span-2" style="background:#f5f3ff; border:1px solid #c4b5fd; border-radius:12px; padding:12px 14px;">
              <div style="font-weight:800; font-size:13px; color:#5b21b6; margin-bottom:8px;">🛡️ Detail Klaim Garansi Bersih — Pencucian Ulang &amp; Antar-Jemput GRATIS (Rp 0)</div>
              <div class="chip-group" style="margin-bottom:10px;">
                ${["Karpet masih bau", "Noda masih tersisa", "Masih terasa lembap", "Kurang wangi / kurang bersih"]
                  .map(
                    (r) =>
                      `<button type="button" class="chip ${d.warranty_reason === r ? "active" : ""}" data-no-war-reason="${esc(r)}">${esc(r)}</button>`
                  )
                  .join("")}
              </div>
              <div class="form-grid">
                <div class="form-group">
                  <label class="form-label">Keluhan / Alasan Garansi *</label>
                  <input class="form-control" id="no-war-reason" value="${esc(d.warranty_reason)}" placeholder="Contoh: Karpet masih bau apek" />
                </div>
                <div class="form-group">
                  <label class="form-label">No. Nota Asal (Opsional)</label>
                  <input class="form-control" id="no-war-ref" value="${esc(d.warranty_ref_order)}" placeholder="Contoh: CKB-20261229-005" />
                </div>
              </div>
            </div>
          `
              : `
            <div class="form-group span-2" style="background:var(--bg-subtle); border:1px solid var(--border); border-radius:12px; padding:12px 14px;">
              <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
                <span class="form-label" style="margin:0;">🏷️ Promo &amp; Diskon</span>
                <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                  <button type="button" class="btn btn-sm ${isMusholaPreset ? "btn-primary" : "btn-secondary"}" id="no-preset-mushola">
                    🕌 ${isMusholaPreset ? "Diskon Mushola 10% Aktif ✓" : "Pakai Diskon Mushola 10%"}
                  </button>
                  <label style="display:inline-flex; align-items:center; gap:6px; font-weight:700; font-size:12.5px; cursor:pointer; background:#fff; padding:6px 10px; border-radius:8px; border:1px solid var(--border-strong);">
                    <input type="checkbox" id="no-disc-gmaps" ${d.discount_gmaps ? "checked" : ""} />
                    ⭐ Diskon 10% Review GMaps
                  </label>
                </div>
              </div>
              <div class="form-grid">
                <div class="form-group">
                  <label class="form-label">Diskon Khusus (%)</label>
                  <input type="number" min="0" max="100" step="1" class="form-control" id="no-disc-pct" value="${esc(d.discount_percent || 0)}" placeholder="0" />
                </div>
                <div class="form-group">
                  <label class="form-label">Keterangan Diskon (tampil di Nota)</label>
                  <input class="form-control" id="no-disc-label" value="${esc(d.discount_label || "")}" placeholder="Contoh: Diskon Khusus Mushola" />
                </div>
              </div>
            </div>
          `
          }

          <div class="form-group span-2">
            <label class="form-label">Catatan Pesanan</label>
            <textarea class="form-control" id="no-notes" placeholder="Catatan noda, bau, permintaan pelanggan...">${esc(d.notes)}</textarea>
          </div>

          <div class="form-group span-2">
            <label style="display:flex; align-items:center; gap:8px; font-weight:800; font-size:13.5px; cursor:pointer; background:var(--cobalt-50); padding:11px 14px; border-radius:11px; border:1px solid #bfdbfe;">
              <input type="checkbox" id="no-measure-now" ${d.measureNow ? "checked" : ""} />
              📷 Karpet sudah di workshop — langsung foto identifikasi &amp; ukur harga sekarang
            </label>
          </div>
        </div>

        ${
          d.measureNow
            ? `
          <div id="no-measure-section" style="margin-top:16px; border-top:1px solid var(--border); padding-top:16px;">
            <h4 style="margin:0 0 10px; font-size:14.5px;">1. Foto Identifikasi Karpet (Wajib di Awal)</h4>
            <div class="photo-upload-zone ${d.photos.length === 0 ? "is-required-warn" : ""}">
              <input type="file" id="no-photo-input" accept="image/*" capture="environment" multiple class="hidden" />
              <button type="button" class="btn btn-primary btn-sm" id="no-photo-btn">📷 Ambil Foto / Pilih dari Galeri</button>
              <div class="form-hint" style="margin-top:6px;">Wajib foto seluruh karpet di awal untuk identifikasi agar tidak tertukar.</div>
              ${
                d.photos.length > 0
                  ? `<div class="photo-grid">
                      ${d.photos
                        .map(
                          (p, idx) => `
                        <div class="photo-thumb">
                          <img src="${p.dataUrl}" alt="Foto ${idx + 1}" data-zoom-draft="${idx}" />
                          <button type="button" class="photo-del-btn" data-del-draft-photo="${idx}">×</button>
                          <div class="photo-thumb-cap">${esc(p.label || `Karpet #${idx + 1}`)}</div>
                        </div>
                      `
                        )
                        .join("")}
                    </div>`
                  : ""
              }
            </div>

            <div style="display:flex; align-items:center; justify-content:space-between; margin:16px 0 10px;">
              <h4 style="margin:0; font-size:14.5px;">2. Pengukuran &amp; Hitung Harga Karpet</h4>
              <button type="button" class="btn btn-secondary btn-sm" id="no-add-item">＋ Tambah Karpet</button>
            </div>
            <div id="no-items-list">
              ${renderItemsBuilderHtml(d.items, settings.catalog, "no")}
            </div>
            <div id="no-pricing-summary" style="background:var(--bg-subtle); border:1px solid var(--border); border-radius:12px; padding:12px 14px; margin-top:10px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
              ${buildNoPricingHtml()}
            </div>
          </div>
        `
            : ""
        }
      </div>
      <div class="modal-foot">
        <button type="button" class="btn btn-secondary" id="m-cancel">Batal</button>
        <button type="button" class="btn btn-primary btn-lg" id="no-save-btn">
          💾 Simpan Pesanan ${d.measureNow ? "& Buka Nota" : ""}
        </button>
      </div>
      `,
      "lg",
      renderOpts
    );

    // Sync simple fields into draft helper
    const syncDraftInputs = () => {
      d.customer_name = document.getElementById("no-cust-name").value;
      d.customer_phone = document.getElementById("no-cust-phone").value;
      d.area = document.getElementById("no-area").value;
      d.customer_address = document.getElementById("no-cust-addr").value;
      d.customer_landmark = document.getElementById("no-cust-landmark").value;
      d.shareloc_url = document.getElementById("no-shareloc").value;
      const pd = document.getElementById("no-pickup-date");
      const pt = document.getElementById("no-pickup-time");
      if (pd) d.pickup_date = pd.value;
      if (pt) d.pickup_time = pt.value;
      d.estimated_carpet_count = Math.max(1, Number(document.getElementById("no-est-count").value) || 1);
      const warCb = document.getElementById("no-is-warranty");
      if (warCb) d.is_warranty_order = warCb.checked;
      const warR = document.getElementById("no-war-reason");
      const warRef = document.getElementById("no-war-ref");
      if (warR) d.warranty_reason = warR.value;
      if (warRef) d.warranty_ref_order = warRef.value;
      const gmCb = document.getElementById("no-disc-gmaps");
      if (gmCb) d.discount_gmaps = gmCb.checked;
      const pctEl = document.getElementById("no-disc-pct");
      const lblEl = document.getElementById("no-disc-label");
      if (pctEl) d.discount_percent = Math.min(100, Math.max(0, Number(pctEl.value) || 0));
      if (lblEl) d.discount_label = lblEl.value;
      d.notes = document.getElementById("no-notes").value;
    };

    document.getElementById("m-close").addEventListener("click", closeModal);
    document.getElementById("m-cancel").addEventListener("click", closeModal);

    const updateNoSummaryInPlace = () => {
      syncDraftInputs();
      const box = document.getElementById("no-pricing-summary");
      if (box) box.innerHTML = buildNoPricingHtml();
    };

    // Switch order type
    document.querySelectorAll("[data-set-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        syncDraftInputs();
        d.order_type = btn.dataset.setType;
        d.measureNow = d.order_type === "dropoff";
        if (d.measureNow && d.items.length === 0) {
          d.items.push(createDefaultCarpetItem(settings.catalog));
        }
        renderNewOrderModal({ preserveScroll: true });
      });
    });

    // Autocomplete customer search
    const nameInput = document.getElementById("no-cust-name");
    const acList = document.getElementById("no-autocomplete");
    nameInput.addEventListener("input", () => {
      d.customer_id = "";
      const val = nameInput.value.trim().toLowerCase();
      if (!val) {
        acList.classList.add("hidden");
        return;
      }
      const matches = customers
        .filter((c) => `${c.name} ${c.phone}`.toLowerCase().includes(val))
        .slice(0, 6);
      if (matches.length === 0) {
        acList.classList.add("hidden");
        return;
      }
      acList.innerHTML = matches
        .map(
          (c) => `
          <div class="autocomplete-item" data-pick-cust="${esc(c.id)}">
            <strong>${esc(c.name)}</strong> <span style="font-size:12px; color:var(--ink-500);">• ${esc(formatPhoneDisplay(c.phone))}</span>
            <div style="font-size:11.5px; color:var(--ink-500);">${esc(c.address || "-")}</div>
          </div>
        `
        )
        .join("");
      acList.classList.remove("hidden");
      acList.querySelectorAll("[data-pick-cust]").forEach((el) => {
        el.addEventListener("click", () => {
          const picked = customers.find((c) => c.id === el.dataset.pickCust);
          if (picked) {
            syncDraftInputs();
            d.customer_id = picked.id;
            d.customer_name = picked.name;
            d.customer_phone = picked.phone;
            d.customer_address = picked.address || "";
            d.customer_landmark = picked.landmark || "";
            d.area = picked.area || "pangkalpinang";
            d.shareloc_url = picked.shareloc_url || "";
            renderNewOrderModal({ preserveScroll: true });
          }
        });
      });
    });

    document.getElementById("no-area").addEventListener("change", () => {
      updateNoSummaryInPlace();
    });
    document.getElementById("no-is-warranty").addEventListener("change", () => {
      syncDraftInputs();
      if (d.is_warranty_order && !d.warranty_reason) d.warranty_reason = "Karpet masih bau";
      renderNewOrderModal({ preserveScroll: true });
    });
    document.querySelectorAll("[data-no-war-reason]").forEach((btn) => {
      btn.addEventListener("click", () => {
        syncDraftInputs();
        d.warranty_reason = btn.dataset.noWarReason;
        renderNewOrderModal({ preserveScroll: true });
      });
    });
    const noGm = document.getElementById("no-disc-gmaps");
    if (noGm) {
      noGm.addEventListener("change", () => {
        updateNoSummaryInPlace();
      });
    }
    const noMusholaBtn = document.getElementById("no-preset-mushola");
    if (noMusholaBtn) {
      noMusholaBtn.addEventListener("click", () => {
        syncDraftInputs();
        if (Number(d.discount_percent) === 10 && /mushola|masjid/i.test(d.discount_label || "")) {
          d.discount_percent = 0;
          d.discount_label = "";
        } else {
          d.discount_percent = 10;
          d.discount_label = "Diskon Khusus Mushola";
        }
        renderNewOrderModal({ preserveScroll: true });
      });
    }
    const noPct = document.getElementById("no-disc-pct");
    if (noPct) {
      noPct.addEventListener("input", () => {
        const lblEl = document.getElementById("no-disc-label");
        if (Number(noPct.value) > 0 && lblEl && !lblEl.value.trim()) {
          lblEl.value = "Diskon Khusus";
        }
        updateNoSummaryInPlace();
      });
    }
    const noLbl = document.getElementById("no-disc-label");
    if (noLbl) {
      noLbl.addEventListener("input", () => updateNoSummaryInPlace());
    }
    document.getElementById("no-measure-now").addEventListener("change", (e) => {
      syncDraftInputs();
      d.measureNow = e.target.checked;
      if (d.measureNow && d.items.length === 0) {
        d.items.push(createDefaultCarpetItem(settings.catalog));
      }
      renderNewOrderModal({
        preserveScroll: true,
        scrollToSelector: d.measureNow ? "#no-measure-section" : null,
      });
    });

    if (d.measureNow) {
      document.getElementById("no-photo-btn").addEventListener("click", () => {
        document.getElementById("no-photo-input").click();
      });
      document.getElementById("no-photo-input").addEventListener("change", async (e) => {
        syncDraftInputs();
        for (const f of Array.from(e.target.files || [])) {
          try {
            const dataUrl = await compressImageFile(f);
            d.photos.push({
              id: "ph-" + Date.now() + "-" + Math.random().toString(36).slice(2, 5),
              dataUrl,
              label: `Karpet #${d.photos.length + 1}`,
              takenAt: new Date().toISOString(),
            });
          } catch (err) {
            toast(err.message, "error");
          }
        }
        renderNewOrderModal({ preserveScroll: true });
      });

      document.querySelectorAll("[data-del-draft-photo]").forEach((btn) => {
        btn.addEventListener("click", () => {
          syncDraftInputs();
          d.photos.splice(Number(btn.dataset.delDraftPhoto), 1);
          renderNewOrderModal({ preserveScroll: true });
        });
      });
      document.querySelectorAll("[data-zoom-draft]").forEach((img) => {
        img.addEventListener("click", () => {
          const ph = d.photos[Number(img.dataset.zoomDraft)];
          if (ph) openLightbox(ph.dataUrl, ph.label);
        });
      });

      document.getElementById("no-add-item").addEventListener("click", () => {
        syncDraftInputs();
        d.items.push(createDefaultCarpetItem(settings.catalog));
        renderNewOrderModal({ preserveScroll: true });
      });

      bindItemsBuilderEvents(
        "no",
        d.items,
        settings.catalog,
        () => {
          syncDraftInputs();
          renderNewOrderModal({ preserveScroll: true });
        },
        () => updateNoSummaryInPlace()
      );
    }

    document.getElementById("no-save-btn").addEventListener("click", async () => {
      syncDraftInputs();
      if (!d.customer_name.trim() || !d.customer_phone.trim()) {
        toast("Nama pelanggan dan Nomor WhatsApp wajib diisi!", "error");
        return;
      }
      if (d.order_type === "pickup" && !d.customer_address.trim()) {
        toast("Alamat penjemputan wajib diisi untuk pesanan Antar-Jemput!", "error");
        return;
      }
      if (d.measureNow) {
        if (d.photos.length === 0) {
          toast("Wajib unggah minimal 1 foto identifikasi karpet terlebih dahulu!", "warn");
          return;
        }
        if (d.items.length === 0) {
          toast("Tambahkan minimal 1 item karpet yang diukur.", "warn");
          return;
        }
      }

      // Save or update customer first
      const existingCust = d.customer_id
        ? customers.find((c) => c.id === d.customer_id)
        : customers.find((c) => normalizePhoneWA(c.phone) === normalizePhoneWA(d.customer_phone));

      const savedCust = await CKB_DB.saveCustomer({
        ...(existingCust || {}),
        name: d.customer_name.trim(),
        phone: d.customer_phone.trim(),
        address: d.customer_address.trim(),
        landmark: d.customer_landmark.trim(),
        area: d.area,
        shareloc_url: d.shareloc_url.trim(),
        gmaps_discount_claimed: existingCust?.gmaps_discount_claimed || Boolean(d.discount_gmaps),
      });

      const ts = new Date().toISOString();
      const slaDays = settings.business.slaDays || 7;
      const isGaransiSave = Boolean(d.is_warranty_order);
      const calc = d.measureNow || isGaransiSave
        ? calcItemsPricing(d.items, d.area, d.order_type, d.discount_gmaps, 0, settings, null, {
            discountPercent: d.discount_percent,
            discountNominal: d.discount_nominal,
            isWarrantyOrder: isGaransiSave,
          })
        : { subtotal: 0, discGmapsAmt: 0, discPctAmt: 0, discNominalAmt: 0, discManualAmt: 0, deliveryFee: 0, total: 0 };

      const initialStatus = d.measureNow
        ? "proses_cuci"
        : d.order_type === "pickup"
        ? "menunggu_jemput"
        : "diterima";

      const orderRecord = {
        order_number: CKB_DB.generateOrderNumber(isGaransiSave ? "GRN" : "CKB"),
        customer_id: savedCust.id,
        customer_name: savedCust.name,
        customer_phone: savedCust.phone,
        customer_address: d.customer_address.trim(),
        customer_landmark: d.customer_landmark.trim(),
        shareloc_url: d.shareloc_url.trim(),
        area: d.area,
        order_type: d.order_type,
        status: initialStatus,
        estimated_carpet_count: d.measureNow ? d.items.reduce((s, it) => s + (Number(it.qty) || 1), 0) : d.estimated_carpet_count,
        pickup_date: d.order_type === "pickup" ? d.pickup_date : "",
        pickup_time: d.order_type === "pickup" ? d.pickup_time : "",
        delivery_date: "",
        delivery_time: "",
        received_at: d.measureNow || d.order_type === "dropoff" ? ts : "",
        due_date: todayStr(slaDays),
        completed_at: "",
        items: d.measureNow ? d.items : [],
        photos: d.measureNow ? d.photos : [],
        is_measured: Boolean(d.measureNow || isGaransiSave),
        subtotal: calc.subtotal,
        discount_gmaps: isGaransiSave ? false : Boolean(d.discount_gmaps),
        discount_gmaps_amount: calc.discGmapsAmt,
        discount_percent: isGaransiSave ? 0 : Number(d.discount_percent) || 0,
        discount_percent_amount: calc.discPctAmt,
        discount_label: isGaransiSave ? "" : String(d.discount_label || "").trim(),
        discount_nominal: isGaransiSave ? 0 : Number(d.discount_nominal) || 0,
        discount_manual: calc.discManualAmt,
        delivery_fee: calc.deliveryFee,
        total: calc.total,
        payment_status: isGaransiSave ? "warranty_free" : "unpaid",
        payment_method: isGaransiSave ? "garansi" : "",
        paid_amount: 0,
        paid_at: "",
        is_warranty_order: isGaransiSave,
        warranty_ref_order: isGaransiSave ? String(d.warranty_ref_order || "").trim() : "",
        warranty_reason: isGaransiSave ? String(d.warranty_reason || "Karpet masih bau").trim() : "",
        notes: d.notes.trim(),
        warranty_count: isGaransiSave ? 1 : 0,
        warranty_notes: isGaransiSave ? String(d.warranty_reason || "").trim() : "",
        pickup_notified_at: "",
        ready_notified_at: "",
        status_history: [
          {
            status: initialStatus,
            at: ts,
            note: isGaransiSave
              ? `Klaim Garansi Cuci Ulang GRATIS (${d.warranty_reason || "Garansi Bersih"})`
              : d.measureNow
              ? "Masuk workshop, difoto & diukur"
              : "Pesanan baru dicatat",
          },
        ],
      };

      const savedOrder = await CKB_DB.saveOrder(orderRecord);
      closeModal();
      toast(
        isGaransiSave
          ? `Pesanan Garansi GRATIS ${savedOrder.order_number} berhasil dibuat!`
          : `Pesanan ${savedOrder.order_number} berhasil disimpan!`,
        "success"
      );
      renderCurrentView();
      if (d.measureNow || isGaransiSave) {
        openNotaModal(savedOrder.id);
      }
    });
  }

  function createDefaultCarpetItem(catalog) {
    const first = (catalog && catalog[0]) || { id: "cat-standar", name: "Karpet Standar", mode: "sqm", price: 15000 };
    const isSqm = first.mode === "sqm";
    const length = isSqm ? 2.0 : 0;
    const width = isSqm ? 3.0 : 0;
    const area = isSqm ? length * width : 0;
    const subtotal = isSqm ? Math.round(area * first.price) : first.price;
    return {
      id: "it-" + Date.now() + "-" + Math.random().toString(36).slice(2, 5),
      catalogId: first.id,
      name: first.name,
      mode: first.mode,
      length,
      width,
      area,
      qty: 1,
      unitPrice: first.price,
      subtotal,
      note: "",
    };
  }

  function renderItemsBuilderHtml(items, catalog, prefix) {
    if (!items || items.length === 0) {
      return `<div class="alert-box alert-box--info">Belum ada item karpet yang diukur. Klik <strong>"+ Tambah Karpet"</strong> untuk memasukkan ukuran &amp; hitung harga.</div>`;
    }
    return items
      .map((it, idx) => {
        const isSqm = it.mode === "sqm";
        return `
        <div class="carpet-item-row" data-item-idx="${idx}">
          <div class="carpet-item-grid">
            <div class="form-group">
              <label class="form-label">Jenis / Ukuran Karpet #${idx + 1}</label>
              <select class="form-control" data-${prefix}-field="catalogId" data-idx="${idx}">
                ${catalog
                  .map(
                    (c) =>
                      `<option value="${esc(c.id)}" ${c.id === it.catalogId ? "selected" : ""}>${esc(c.name)} (${formatRupiah(c.price)}/${esc(c.unit)})</option>`
                  )
                  .join("")}
              </select>
            </div>
            ${
              isSqm
                ? `
              <div class="form-group">
                <label class="form-label">Panjang (m)</label>
                <input type="number" step="0.1" min="0.1" class="form-control" data-${prefix}-field="length" data-idx="${idx}" value="${esc(it.length)}" />
              </div>
              <div class="form-group">
                <label class="form-label">Lebar (m)</label>
                <input type="number" step="0.1" min="0.1" class="form-control" data-${prefix}-field="width" data-idx="${idx}" value="${esc(it.width)}" />
              </div>
            `
                : `
              <div class="form-group" style="grid-column: span 2;">
                <label class="form-label">Tarif Satuan</label>
                <input type="text" class="form-control" value="${formatRupiah(it.unitPrice)} / pcs" disabled />
              </div>
            `
            }
            <div class="form-group">
              <label class="form-label">Qty</label>
              <input type="number" min="1" class="form-control" data-${prefix}-field="qty" data-idx="${idx}" value="${esc(it.qty || 1)}" />
            </div>
            <div class="form-group">
              <button type="button" class="btn btn-danger btn-sm" data-${prefix}-del-item="${idx}" title="Hapus">🗑️</button>
            </div>
          </div>
          <div style="display:flex; gap:10px; align-items:center; justify-content:space-between; margin-top:8px; flex-wrap:wrap;">
            <input type="text" class="form-control" style="flex:1; min-width:180px; padding:7px 10px; font-size:12.5px;" data-${prefix}-field="note" data-idx="${idx}" value="${esc(it.note || "")}" placeholder="Catatan warna/motif/noda untuk identifikasi..." />
            <div data-${prefix}-row-total="${idx}" style="font-size:13px; font-weight:800; color:var(--ink-900); white-space:nowrap;">
              ${isSqm ? `${Number(it.area).toFixed(2)} m² × ${it.qty} = ` : `${it.qty} pcs = `}
              <span style="color:var(--cobalt-600);">${formatRupiah(it.subtotal)}</span>
            </div>
          </div>
        </div>
      `;
      })
      .join("");
  }

  function bindItemsBuilderEvents(prefix, items, catalog, onStructuralChange, onPriceUpdate = null) {
    document.querySelectorAll(`[data-${prefix}-field]`).forEach((el) => {
      const field = el.getAttribute(`data-${prefix}-field`);
      const isStructural = field === "catalogId";
      const evtName = isStructural ? "change" : "input";

      el.addEventListener(evtName, () => {
        const idx = Number(el.dataset.idx);
        const it = items[idx];
        if (!it) return;

        if (field === "catalogId") {
          const cat = catalog.find((c) => c.id === el.value);
          if (cat) {
            it.catalogId = cat.id;
            it.name = cat.name;
            it.mode = cat.mode;
            it.unitPrice = cat.price;
            if (cat.mode === "sqm" && (!it.length || !it.width)) {
              it.length = 2.0;
              it.width = 3.0;
            }
          }
        } else if (field === "length") {
          it.length = Math.max(0, Number(el.value) || 0);
        } else if (field === "width") {
          it.width = Math.max(0, Number(el.value) || 0);
        } else if (field === "qty") {
          it.qty = Math.max(1, parseInt(el.value, 10) || 1);
        } else if (field === "note") {
          it.note = el.value;
        }

        if (it.mode === "sqm") {
          it.area = Number((it.length * it.width).toFixed(2));
          it.subtotal = Math.round(it.area * it.qty * it.unitPrice);
        } else {
          it.area = 0;
          it.subtotal = Math.round(it.qty * it.unitPrice);
        }

        if (isStructural) {
          onStructuralChange();
        } else {
          const rowTot = document.querySelector(`[data-${prefix}-row-total="${idx}"]`);
          if (rowTot) {
            rowTot.innerHTML = `${
              it.mode === "sqm" ? `${Number(it.area).toFixed(2)} m² × ${it.qty} = ` : `${it.qty} pcs = `
            }<span style="color:var(--cobalt-600);">${formatRupiah(it.subtotal)}</span>`;
          }
          if (onPriceUpdate) onPriceUpdate();
        }
      });
    });

    document.querySelectorAll(`[data-${prefix}-del-item]`).forEach((btn) => {
      btn.addEventListener("click", () => {
        items.splice(Number(btn.getAttribute(`data-${prefix}-del-item`)), 1);
        onStructuralChange();
      });
    });
  }

  // ==================== MODAL: ORDER DETAIL & WORKSHOP WORKFLOW ====================
  function openOrderDetailModal(orderId) {
    const { orders } = CKB_DB.getState();
    const order = orders.find((o) => o.id === orderId);
    if (!order) return;
    activeOrderDraft = structuredClone(order);
    renderOrderDetailModal();
  }

  function renderOrderDetailModal(renderOpts = {}) {
    const { settings } = CKB_DB.getState();
    const o = activeOrderDraft;
    if (!o) return;
    const isPickup = o.order_type === "pickup";
    const isGaransi = Boolean(o.is_warranty_order);
    const steps = getStepsForOrder(o.order_type);
    const currentIdx = steps.findIndex((s) => s.key === o.status);
    const sla = calcOrderDuration(o, settings.business.slaDays || 7);

    const calc = calcItemsPricing(
      o.items,
      o.area,
      o.order_type,
      o.discount_gmaps,
      0,
      settings,
      o.custom_fee_override ?? null,
      {
        discountPercent: o.discount_percent,
        discountNominal: o.discount_nominal,
        isWarrantyOrder: isGaransi,
      }
    );
    const isMusholaPreset = Number(o.discount_percent) === 10 && /mushola|masjid/i.test(o.discount_label || "");

    const waJemputAttrs = waLinkAttrs(o.customer_phone, WA_TEMPLATES.kurirJemput(o, settings.business));
    const waAntarAttrs = waLinkAttrs(o.customer_phone, WA_TEMPLATES.kurirAntar(o, settings.business));

    openModal(
      `
      <div class="modal-head">
        <div>
          <h3 class="modal-title" style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <span class="tag-code-pill ${isGaransi ? "tag-code-pill--garansi" : ""}">🏷️ ${esc(getShortTagCode(o))}</span>
            <span class="mono">${esc(o.order_number)}</span>
            ${isGaransi ? `<span class="badge badge--purple">🛡️ GARANSI GRATIS</span>` : ""}
            <span class="type-pill type-pill--${o.order_type}">${isPickup ? "🚚 Antar-Jemput" : "🏠 Datang Langsung"}</span>
            ${
              o.status === "garansi_cuci_ulang"
                ? `<span class="badge badge--purple">🛡️ Cuci Ulang Garansi</span>`
                : `<span class="badge badge--${sla.level === "danger" ? "red" : sla.level === "warn" ? "amber" : sla.level === "done" ? "green" : "blue"}">${esc(sla.label)}</span>`
            }
          </h3>
        </div>
        <button type="button" class="modal-close" id="m-close">×</button>
      </div>

      <div class="modal-body">
        ${
          isGaransi
            ? `
          <div style="background:#f5f3ff; border:1px solid #c4b5fd; border-radius:12px; padding:12px 14px; margin-bottom:14px; color:#5b21b6;">
            <div style="font-weight:800; font-size:13.5px;">🛡️ PESANAN KLAIM GARANSI CUCI ULANG — GRATIS (Rp 0)</div>
            <div style="font-size:12.5px; margin-top:4px;">
              ${o.warranty_ref_order ? `Ref. Nota Asal: <strong class="mono">${esc(o.warranty_ref_order)}</strong> • ` : ""}
              Keluhan: <strong>${esc(o.warranty_reason || "Karpet masih bau / kurang bersih")}</strong>
            </div>
          </div>
        `
            : ""
        }
        <!-- CARPET TAG QUICK BAR -->
        <div class="alert-box alert-box--info" style="margin-bottom:14px; align-items:center;">
          <div>
            <strong>🏷️ Kode Tag Fisik Karpet: <span class="mono" style="font-size:14.5px;">${esc(getShortTagCode(o))} • ${esc(getShortCustomerName(o.customer_name))}</span></strong>
            <div style="font-size:12px; margin-top:2px;">
              Tulis/pasang di tiap karpet: <strong>${getCarpetTags(o)
                .map((t) => esc(t.fullTag))
                .slice(0, 3)
                .join("  |  ")}${getCarpetTags(o).length > 3 ? ` (+${getCarpetTags(o).length - 3} lainnya)` : ""}</strong>
            </div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="od-open-tags">🏷️ Lihat / Cetak Tag</button>
        </div>

        <!-- STATUS STEPPER -->
        <div style="margin-bottom:16px;">
          <div class="form-label" style="margin-bottom:6px;">Tahapan Status (${isPickup ? "Skema Antar-Jemput" : "Skema Datang Langsung"}) — Klik untuk ubah tahap:</div>
          <div class="stepper">
            ${steps
              .map((s, idx) => {
                const cls = o.status === s.key ? "current" : currentIdx > idx ? "done" : "";
                return `<button type="button" class="step-pill ${cls}" data-set-step="${s.key}">${idx + 1}. ${esc(s.label)}</button>`;
              })
              .join("")}
          </div>
        </div>

        <!-- SPECIAL DROP-OFF NOTIFICATION BANNER -->
        ${
          !isPickup && o.status === "siap_diambil"
            ? `
          <div class="alert-box alert-box--wa" style="margin-bottom:16px;">
            <div>
              <strong>🔔 Karpet Sudah Selesai &amp; Siap Diambil Pelanggan!</strong>
              <div style="font-size:12.5px; margin-top:2px;">
                ${
                  o.ready_notified_at
                    ? `✅ Notifikasi WA sudah dikirim pada ${formatDateID(o.ready_notified_at, true)}.`
                    : "Kirim notifikasi ke WhatsApp pelanggan agar karpet segera diambil di workshop."
                }
              </div>
            </div>
            <button type="button" class="btn btn-wa btn-sm" id="od-notify-dropoff">💬 Kirim Notifikasi WA Siap Diambil</button>
          </div>
        `
            : ""
        }

        <!-- CUSTOMER & COURIER INFO -->
        <div class="form-grid" style="background:var(--bg-subtle); border:1px solid var(--border); border-radius:14px; padding:14px; margin-bottom:16px;">
          <div>
            <div class="form-label" style="color:var(--cobalt-600);">PELANGGAN</div>
            <div style="font-weight:800; font-size:15px;">${esc(o.customer_name)}</div>
            <div style="font-size:12.5px; color:var(--ink-500);">${esc(formatPhoneDisplay(o.customer_phone))}</div>
            <div style="font-size:12.5px; color:var(--ink-700); margin-top:4px;">${esc(o.customer_address || "-")}</div>
            ${o.customer_landmark ? `<div style="font-size:12px; color:var(--ink-500);">Patokan: ${esc(o.customer_landmark)}</div>` : ""}
          </div>
          <div style="display:flex; flex-direction:column; gap:8px; justify-content:space-between;">
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              ${
                o.shareloc_url
                  ? `<a class="btn btn-secondary btn-sm" href="${esc(o.shareloc_url)}" target="_blank" rel="noopener">📍 Buka Shareloc</a>`
                  : ""
              }
              ${
                isPickup
                  ? `<a class="btn btn-wa btn-sm" ${waJemputAttrs}>💬 WA Jemput</a>
                     <a class="btn btn-wa btn-sm" ${waAntarAttrs}>💬 WA Antar</a>`
                  : `<button type="button" class="btn btn-wa btn-sm" id="od-wa-siap-quick">💬 WA Siap Diambil</button>`
              }
            </div>
            ${
              isPickup
                ? `
              <div class="form-grid" style="gap:8px;">
                <div class="form-group">
                  <label class="form-label" style="font-size:11px;">Jadwal Jemput</label>
                  <div style="display:flex; gap:4px;">
                    <input type="date" class="form-control" style="padding:6px 8px; font-size:12px;" id="od-pickup-date" value="${esc(o.pickup_date)}" />
                    <input type="time" class="form-control" style="padding:6px 8px; font-size:12px;" id="od-pickup-time" value="${esc(o.pickup_time)}" />
                  </div>
                </div>
                <div class="form-group">
                  <label class="form-label" style="font-size:11px;">Jadwal Antar</label>
                  <div style="display:flex; gap:4px;">
                    <input type="date" class="form-control" style="padding:6px 8px; font-size:12px;" id="od-delivery-date" value="${esc(o.delivery_date)}" />
                    <input type="time" class="form-control" style="padding:6px 8px; font-size:12px;" id="od-delivery-time" value="${esc(o.delivery_time)}" />
                  </div>
                </div>
              </div>
            `
                : `<div style="font-size:12.5px; color:var(--ink-500);">Masuk: <strong>${formatDateID(o.received_at || o.created_at)}</strong> • Target Selesai: <strong>${formatDateID(o.due_date)}</strong></div>`
            }
          </div>
        </div>

        <!-- SECTION 1: WAJIB FOTO IDENTIFIKASI KARPET -->
        <div style="margin-bottom:18px;">
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:8px;">
            <h4 style="margin:0; font-size:14.5px;">📷 1. Foto Identifikasi Karpet (${(o.photos || []).length} foto)</h4>
            ${
              (o.photos || []).length === 0
                ? `<span class="badge badge--amber">Wajib foto di awal sebelum cuci</span>`
                : `<span class="badge badge--green">✅ Terdokumentasi</span>`
            }
          </div>
          <div class="photo-upload-zone ${(o.photos || []).length === 0 ? "is-required-warn" : ""}">
            <input type="file" id="od-photo-input" accept="image/*" capture="environment" multiple class="hidden" />
            <button type="button" class="btn btn-primary btn-sm" id="od-photo-btn">📷 Ambil Foto / Tambah Foto Karpet</button>
            <div class="form-hint" style="margin-top:5px;">Foto seluruh karpet saat masuk untuk identifikasi motif/kondisi &amp; mencegah tertukar.</div>
            ${
              (o.photos || []).length > 0
                ? `<div class="photo-grid">
                    ${o.photos
                      .map(
                        (p, idx) => `
                      <div class="photo-thumb">
                        <img src="${p.dataUrl}" alt="${esc(p.label)}" data-zoom-od="${idx}" />
                        <button type="button" class="photo-del-btn" data-del-od-photo="${idx}">×</button>
                        <div class="photo-thumb-cap">${esc(p.label || `Karpet #${idx + 1}`)}</div>
                      </div>
                    `
                      )
                      .join("")}
                  </div>`
                : ""
            }
          </div>
        </div>

        <!-- SECTION 2: PENGUKURAN & HITUNG HARGA -->
        <div style="margin-bottom:18px;">
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:8px; flex-wrap:wrap; gap:8px;">
            <h4 style="margin:0; font-size:14.5px;">📏 2. Pengukuran &amp; Hitung Harga Karpet (Di Workshop)</h4>
            <button type="button" class="btn btn-secondary btn-sm" id="od-add-item">＋ Tambah Karpet</button>
          </div>

          ${renderItemsBuilderHtml(o.items, settings.catalog, "od")}

          ${
            isGaransi
              ? `
            <div style="margin-top:12px; background:#f5f3ff; border:1px solid #c4b5fd; border-radius:12px; padding:14px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">
              <div>
                <div style="font-weight:800; color:#5b21b6;">🛡️ Pencucian Ulang Garansi Bersih</div>
                <div style="font-size:12.5px; color:#6d28d9;">Tidak ada biaya cuci maupun ongkir (Rp 0 — GRATIS).</div>
              </div>
              <div style="font-size:22px; font-weight:800; color:#6d28d9;">Rp 0 (GRATIS)</div>
            </div>
          `
              : `
            <div class="form-grid" style="margin-top:12px; background:var(--bg-subtle); border:1px solid var(--border); border-radius:12px; padding:12px 14px;">
              <div class="form-group span-2" style="flex-direction:row; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
                <button type="button" class="btn btn-sm ${isMusholaPreset ? "btn-primary" : "btn-secondary"}" id="od-preset-mushola">
                  🕌 ${isMusholaPreset ? "Diskon Mushola 10% Aktif ✓" : "Pakai Diskon Mushola 10%"}
                </button>
                <label style="display:flex; align-items:center; gap:8px; font-weight:700; font-size:13px; cursor:pointer;">
                  <input type="checkbox" id="od-disc-gmaps" ${o.discount_gmaps ? "checked" : ""} />
                  ⭐ Diskon 10% Review Google Maps (<span id="od-gmaps-amt">${formatRupiah(calc.discGmapsAmt)}</span>)
                </label>
              </div>
              <div class="form-group">
                <label class="form-label">Diskon Khusus (%) — <span id="od-pct-amt">${formatRupiah(calc.discPctAmt)}</span></label>
                <input type="number" min="0" max="100" step="1" class="form-control" id="od-disc-pct" value="${esc(o.discount_percent || 0)}" />
              </div>
              <div class="form-group">
                <label class="form-label">Keterangan Diskon (di Nota)</label>
                <input class="form-control" id="od-disc-label" value="${esc(o.discount_label || "")}" placeholder="Contoh: Diskon Khusus Mushola" />
              </div>
              <div class="form-group">
                <label class="form-label">Diskon Nominal Tambahan (Rp)</label>
                <input type="number" step="1000" min="0" class="form-control" id="od-disc-nominal" value="${esc(o.discount_nominal || 0)}" />
              </div>
              ${
                isPickup
                  ? `
                <div class="form-group">
                  <label class="form-label">Ongkir (${o.area === "luar_pangkalpinang" ? "Luar Pangkal Pinang" : "Pangkal Pinang — Gratis"})</label>
                  <input type="number" step="5000" min="0" class="form-control" id="od-delivery-fee" value="${esc(calc.deliveryFee)}" />
                  ${
                    o.area === "luar_pangkalpinang"
                      ? `<div class="form-hint">Gratis otomatis jika subtotal ≥ ${formatRupiah(settings.shipping.outsideMinOrder)}</div>`
                      : ""
                  }
                </div>
              `
                  : ""
              }
              <div class="form-group span-2" style="align-items:flex-end; border-top:1px solid var(--border); padding-top:10px;">
                <div style="font-size:12px; color:var(--ink-500);">Total Akhir</div>
                <div id="od-grand-total" style="font-size:22px; font-weight:800; color:var(--cobalt-600);">${formatRupiah(calc.total)}</div>
              </div>
            </div>
          `
          }
        </div>

        <!-- SECTION 3: PEMBAYARAN -->
        <div style="background:var(--bg-subtle); border:1px solid var(--border); border-radius:14px; padding:14px; margin-bottom:14px;">
          <h4 style="margin:0 0 10px; font-size:14.5px;">${isGaransi ? "🛡️ 3. Catatan Garansi &amp; Kondisi Karpet" : "💰 3. Pembayaran (Bayar Penuh Saat Diantar / Diambil)"}</h4>
          <div class="form-grid">
            ${
              isGaransi
                ? `
              <div class="form-group span-2">
                <label class="form-label">Keluhan / Alasan Garansi</label>
                <input class="form-control" id="od-war-reason" value="${esc(o.warranty_reason || "")}" placeholder="Contoh: Karpet masih bau" />
              </div>
            `
                : `
              <div class="form-group">
                <label class="form-label">Status Pembayaran</label>
                <select class="form-control" id="od-pay-status">
                  <option value="unpaid" ${o.payment_status !== "paid" ? "selected" : ""}>⏳ Belum Bayar (Bayar saat serah terima)</option>
                  <option value="paid" ${o.payment_status === "paid" ? "selected" : ""}>✅ LUNAS</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Metode Pembayaran</label>
                <select class="form-control" id="od-pay-method">
                  <option value="">-- Pilih metode --</option>
                  ${CKB_CONFIG.PAYMENT_METHODS.map(
                    (m) => `<option value="${m.key}" ${o.payment_method === m.key ? "selected" : ""}>${m.label}</option>`
                  ).join("")}
                </select>
              </div>
            `
            }
            <div class="form-group span-2">
              <label class="form-label">Catatan Internal / Kondisi Karpet</label>
              <textarea class="form-control" id="od-notes">${esc(o.notes || "")}</textarea>
            </div>
          </div>
        </div>

        ${
          !isGaransi && o.warranty_count > 0
            ? `<div class="alert-box alert-box--info">🛡️ Pesanan ini pernah memiliki <strong>${o.warranty_count}× Klaim Garansi Cuci Ulang (Gratis)</strong>. Catatan terakhir: ${esc(o.warranty_notes || "-")}</div>`
            : ""
        }
      </div>

      <div class="modal-foot" style="justify-content:space-between;">
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-danger btn-sm" id="od-delete-btn">🗑️ Hapus</button>
          ${
            !isGaransi
              ? `<button type="button" class="btn btn-purple btn-sm" id="od-warranty-btn">🛡️ Klaim Garansi Cuci Ulang (Gratis)</button>`
              : ""
          }
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary" id="od-open-nota">🧾 Nota Digital</button>
          <button type="button" class="btn btn-primary" id="od-save-btn">💾 Simpan Perubahan</button>
        </div>
      </div>
      `,
      "lg",
      renderOpts
    );

    const syncOrderFields = () => {
      const pd = document.getElementById("od-pickup-date");
      const pt = document.getElementById("od-pickup-time");
      const dd = document.getElementById("od-delivery-date");
      const dt = document.getElementById("od-delivery-time");
      if (pd) o.pickup_date = pd.value;
      if (pt) o.pickup_time = pt.value;
      if (dd) o.delivery_date = dd.value;
      if (dt) o.delivery_time = dt.value;
      if (!isGaransi) {
        const gmEl = document.getElementById("od-disc-gmaps");
        const pctEl = document.getElementById("od-disc-pct");
        const lblEl = document.getElementById("od-disc-label");
        const nomEl = document.getElementById("od-disc-nominal");
        if (gmEl) o.discount_gmaps = gmEl.checked;
        if (pctEl) o.discount_percent = Math.min(100, Math.max(0, Number(pctEl.value) || 0));
        if (lblEl) o.discount_label = lblEl.value;
        if (nomEl) o.discount_nominal = Math.max(0, Number(nomEl.value) || 0);
        const feeInput = document.getElementById("od-delivery-fee");
        if (feeInput) o.custom_fee_override = Math.max(0, Number(feeInput.value) || 0);
        const psEl = document.getElementById("od-pay-status");
        const pmEl = document.getElementById("od-pay-method");
        if (psEl) o.payment_status = psEl.value;
        if (pmEl) o.payment_method = pmEl.value;
      } else {
        const wrEl = document.getElementById("od-war-reason");
        if (wrEl) o.warranty_reason = wrEl.value;
      }
      o.notes = document.getElementById("od-notes").value;
    };

    const persistDraft = async (notifyMsg = "Perubahan pesanan disimpan!") => {
      syncOrderFields();
      const priced = calcItemsPricing(
        o.items,
        o.area,
        o.order_type,
        o.discount_gmaps,
        0,
        settings,
        o.custom_fee_override ?? null,
        {
          discountPercent: o.discount_percent,
          discountNominal: o.discount_nominal,
          isWarrantyOrder: isGaransi,
        }
      );
      o.is_measured = Boolean(isGaransi || (o.items || []).length > 0);
      o.subtotal = priced.subtotal;
      o.discount_gmaps_amount = priced.discGmapsAmt;
      o.discount_percent_amount = priced.discPctAmt;
      o.discount_manual = priced.discManualAmt;
      o.delivery_fee = priced.deliveryFee;
      o.total = priced.total;
      if (isGaransi) {
        o.payment_status = "warranty_free";
        o.payment_method = "garansi";
        o.paid_amount = 0;
      } else if (o.payment_status === "paid" && !o.paid_at) {
        o.paid_at = new Date().toISOString();
        o.paid_amount = o.total;
      }
      if (o.is_measured && !o.received_at) {
        o.received_at = new Date().toISOString();
        o.due_date = todayStr(settings.business.slaDays || 7);
      }
      const cleanRecord = { ...o };
      delete cleanRecord.custom_fee_override;
      await CKB_DB.saveOrder(cleanRecord);
      toast(notifyMsg, "success");
      renderCurrentView();
    };

    const updateOdPricingInPlace = () => {
      syncOrderFields();
      const priced = calcItemsPricing(
        o.items,
        o.area,
        o.order_type,
        o.discount_gmaps,
        0,
        settings,
        o.custom_fee_override ?? null,
        {
          discountPercent: o.discount_percent,
          discountNominal: o.discount_nominal,
          isWarrantyOrder: isGaransi,
        }
      );
      const gmAmt = document.getElementById("od-gmaps-amt");
      if (gmAmt) gmAmt.textContent = formatRupiah(priced.discGmapsAmt);
      const pctAmt = document.getElementById("od-pct-amt");
      if (pctAmt) pctAmt.textContent = formatRupiah(priced.discPctAmt);
      const feeEl = document.getElementById("od-delivery-fee");
      if (feeEl && o.custom_fee_override === null) feeEl.value = priced.deliveryFee;
      const gt = document.getElementById("od-grand-total");
      if (gt) gt.textContent = formatRupiah(priced.total);
    };

    document.getElementById("m-close").addEventListener("click", closeModal);
    document.getElementById("od-open-tags").addEventListener("click", async () => {
      await persistDraft("Membuka label Tag Karpet...");
      openCarpetTagModal(o.id);
    });

    // Stepper clicks
    document.querySelectorAll("[data-set-step]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        syncOrderFields();
        const target = btn.dataset.setStep;
        const needsPhoto = ["proses_cuci", "pengeringan", "siap_antar", "sedang_diantar", "siap_diambil", "selesai"].includes(target);
        if (needsPhoto && (o.photos || []).length === 0) {
          toast("Wajib unggah minimal 1 foto identifikasi karpet terlebih dahulu sebelum masuk proses cuci!", "warn");
          return;
        }
        if (target === "selesai" && !isGaransi && o.payment_status !== "paid") {
          if (!confirm("Status pembayaran masih Belum Bayar. Tetap tandai Selesai?")) return;
        }
        o.status = target;
        if (target === "proses_cuci" && !o.received_at) {
          o.received_at = new Date().toISOString();
          o.due_date = todayStr(settings.business.slaDays || 7);
        }
        if (target === "selesai") o.completed_at = new Date().toISOString();
        o.status_history = [
          ...(o.status_history || []),
          { status: target, at: new Date().toISOString(), note: "Status diperbarui" },
        ];
        await persistDraft(`Status diubah ke: ${getStatusMeta(target, o.order_type).label}`);
        renderOrderDetailModal({ preserveScroll: true });
      });
    });

    // Dropoff ready notification buttons
    const notifDrop = document.getElementById("od-notify-dropoff") || document.getElementById("od-wa-siap-quick");
    if (notifDrop) {
      notifDrop.addEventListener("click", async () => {
        await persistDraft("Pesanan disimpan");
        await sendDropoffReadyNotification(o.id);
        activeOrderDraft = structuredClone(CKB_DB.getState().orders.find((x) => x.id === o.id));
        renderOrderDetailModal({ preserveScroll: true });
      });
    }

    // Photos
    document.getElementById("od-photo-btn").addEventListener("click", () => {
      document.getElementById("od-photo-input").click();
    });
    document.getElementById("od-photo-input").addEventListener("change", async (e) => {
      syncOrderFields();
      for (const f of Array.from(e.target.files || [])) {
        try {
          const dataUrl = await compressImageFile(f);
          o.photos.push({
            id: "ph-" + Date.now() + "-" + Math.random().toString(36).slice(2, 5),
            dataUrl,
            label: `Karpet #${o.photos.length + 1}`,
            takenAt: new Date().toISOString(),
          });
        } catch (err) {
          toast(err.message, "error");
        }
      }
      renderOrderDetailModal({ preserveScroll: true });
    });

    document.querySelectorAll("[data-del-od-photo]").forEach((btn) => {
      btn.addEventListener("click", () => {
        syncOrderFields();
        o.photos.splice(Number(btn.dataset.delOdPhoto), 1);
        renderOrderDetailModal({ preserveScroll: true });
      });
    });
    document.querySelectorAll("[data-zoom-od]").forEach((img) => {
      img.addEventListener("click", () => {
        const ph = o.photos[Number(img.dataset.zoomOd)];
        if (ph) openLightbox(ph.dataUrl, ph.label);
      });
    });

    // Items
    document.getElementById("od-add-item").addEventListener("click", () => {
      syncOrderFields();
      o.items.push(createDefaultCarpetItem(settings.catalog));
      o.custom_fee_override = null;
      renderOrderDetailModal({ preserveScroll: true });
    });
    bindItemsBuilderEvents(
      "od",
      o.items,
      settings.catalog,
      () => {
        syncOrderFields();
        o.custom_fee_override = null;
        renderOrderDetailModal({ preserveScroll: true });
      },
      () => {
        o.custom_fee_override = null;
        updateOdPricingInPlace();
      }
    );

    if (!isGaransi) {
      document.getElementById("od-preset-mushola").addEventListener("click", () => {
        syncOrderFields();
        if (Number(o.discount_percent) === 10 && /mushola|masjid/i.test(o.discount_label || "")) {
          o.discount_percent = 0;
          o.discount_label = "";
        } else {
          o.discount_percent = 10;
          o.discount_label = "Diskon Khusus Mushola";
        }
        renderOrderDetailModal({ preserveScroll: true });
      });
      document.getElementById("od-disc-gmaps").addEventListener("change", () => {
        updateOdPricingInPlace();
      });
      document.getElementById("od-disc-pct").addEventListener("input", () => {
        const lblEl = document.getElementById("od-disc-label");
        const pctEl = document.getElementById("od-disc-pct");
        if (Number(pctEl.value) > 0 && lblEl && !lblEl.value.trim()) lblEl.value = "Diskon Khusus";
        updateOdPricingInPlace();
      });
      document.getElementById("od-disc-nominal").addEventListener("input", () => {
        updateOdPricingInPlace();
      });
      const feeInp = document.getElementById("od-delivery-fee");
      if (feeInp) {
        feeInp.addEventListener("input", () => {
          updateOdPricingInPlace();
        });
      }
    }

    // Save / Nota / Warranty / Delete
    document.getElementById("od-save-btn").addEventListener("click", async () => {
      await persistDraft("Perubahan pesanan berhasil disimpan!");
      closeModal();
    });

    document.getElementById("od-open-nota").addEventListener("click", async () => {
      await persistDraft("Pesanan disimpan — membuka Nota Digital");
      openNotaModal(o.id);
    });

    const warBtn = document.getElementById("od-warranty-btn");
    if (warBtn) {
      warBtn.addEventListener("click", async () => {
        await persistDraft("Membuka formulir Klaim Garansi...");
        openWarrantyClaimModal(o.id);
      });
    }

    document.getElementById("od-delete-btn").addEventListener("click", async () => {
      if (!confirm(`Hapus permanen pesanan ${o.order_number}?`)) return;
      await CKB_DB.deleteOrder(o.id);
      closeModal();
      toast("Pesanan dihapus", "info");
      renderCurrentView();
    });
  }

  // ==================== MODAL: KLAIM GARANSI CUCI ULANG (GRATIS) ====================
  function openWarrantyClaimModal(sourceOrderId) {
    const { orders, settings } = CKB_DB.getState();
    const src = orders.find((x) => x.id === sourceOrderId);
    if (!src) return;

    let claimType = src.order_type || "pickup";
    let claimReason = "Karpet masih bau";
    let claimDate = todayStr(0);
    let claimTime = "10:00";

    const renderClaim = () => {
      const isPickup = claimType === "pickup";
      openModal(
        `
        <div class="modal-head">
          <h3 class="modal-title">🛡️ Klaim Garansi Cuci Ulang (GRATIS — Rp 0)</h3>
          <button type="button" class="modal-close" id="m-close">×</button>
        </div>
        <div class="modal-body">
          <div style="background:#f5f3ff; border:1px solid #c4b5fd; border-radius:12px; padding:12px 14px; margin-bottom:14px; color:#5b21b6;">
            <div style="font-size:12px; font-weight:700;">REF. NOTA ASAL: <span class="mono">${esc(src.order_number)}</span></div>
            <div style="font-size:15.5px; font-weight:800; margin-top:2px;">${esc(src.customer_name)}</div>
            <div style="font-size:12.5px; margin-top:2px;">Pencucian ulang garansi akan dibuat sebagai pesanan baru bertanda <strong>GRATIS (Rp 0)</strong> sehingga omzet transaksi lama tetap aman, jadwal kurir tetap tercatat, dan Nota Garansi langsung bisa dikirim ke WA.</div>
          </div>

          <div class="form-group" style="margin-bottom:12px;">
            <label class="form-label">Pilih Keluhan Cepat:</label>
            <div class="chip-group">
              ${["Karpet masih bau", "Noda masih tersisa", "Masih terasa lembap", "Kurang wangi / kurang bersih"]
                .map(
                  (r) =>
                    `<button type="button" class="chip ${claimReason === r ? "active" : ""}" data-claim-chip="${esc(r)}">${esc(r)}</button>`
                )
                .join("")}
            </div>
          </div>

          <div class="form-group" style="margin-bottom:14px;">
            <label class="form-label">Detail Keluhan / Alasan Klaim Garansi *</label>
            <input class="form-control" id="wc-reason" value="${esc(claimReason)}" placeholder="Contoh: Karpet masih bau di bagian tengah" />
          </div>

          <div class="seg-cards">
            <button type="button" class="seg-card ${isPickup ? "active" : ""}" data-wc-type="pickup">
              <div class="seg-card-title">🚚 Dijemput Kurir (Gratis)</div>
              <div class="seg-card-sub">Masuk jadwal kurir untuk jemput &amp; antar balik</div>
            </button>
            <button type="button" class="seg-card ${!isPickup ? "active" : ""}" data-wc-type="dropoff">
              <div class="seg-card-title">🏠 Antar ke Workshop (Gratis)</div>
              <div class="seg-card-sub">Pelanggan antar langsung ke lokasi</div>
            </button>
          </div>

          ${
            isPickup
              ? `
            <div class="form-grid">
              <div class="form-group">
                <label class="form-label">Tanggal Jemput Ulang</label>
                <input type="date" class="form-control" id="wc-date" value="${esc(claimDate)}" />
              </div>
              <div class="form-group">
                <label class="form-label">Jam Janji Jemput</label>
                <input type="time" class="form-control" id="wc-time" value="${esc(claimTime)}" />
              </div>
            </div>
          `
              : ""
          }
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-secondary" id="m-cancel">Batal</button>
          <button type="button" class="btn btn-primary" id="wc-submit">🛡️ Buat Pesanan Garansi (GRATIS Rp 0)</button>
        </div>
        `,
        "sm"
      );

      document.getElementById("m-close").addEventListener("click", closeModal);
      document.getElementById("m-cancel").addEventListener("click", closeModal);

      document.querySelectorAll("[data-claim-chip]").forEach((b) => {
        b.addEventListener("click", () => {
          claimReason = b.dataset.claimChip;
          renderClaim();
        });
      });

      document.querySelectorAll("[data-wc-type]").forEach((b) => {
        b.addEventListener("click", () => {
          claimReason = document.getElementById("wc-reason").value;
          const dt = document.getElementById("wc-date");
          const tm = document.getElementById("wc-time");
          if (dt) claimDate = dt.value;
          if (tm) claimTime = tm.value;
          claimType = b.dataset.wcType;
          renderClaim();
        });
      });

      document.getElementById("wc-submit").addEventListener("click", async () => {
        claimReason = document.getElementById("wc-reason").value.trim() || "Karpet masih bau";
        const dt = document.getElementById("wc-date");
        const tm = document.getElementById("wc-time");
        if (dt) claimDate = dt.value;
        if (tm) claimTime = tm.value;

        const ts = new Date().toISOString();
        const slaDays = settings.business.slaDays || 7;

        // 1. Update source order warranty counter & note (tanpa merusak omzetnya!)
        await CKB_DB.saveOrder({
          ...src,
          warranty_count: (src.warranty_count || 0) + 1,
          warranty_notes: claimReason,
          status_history: [
            ...(src.status_history || []),
            { status: "garansi_cuci_ulang", at: ts, note: `Klaim Garansi GRATIS dibuat (${claimReason})` },
          ],
        });

        // 2. Create dedicated FREE Warranty Rewash Order (GRN-...)
        const warrantyOrder = await CKB_DB.saveOrder({
          order_number: CKB_DB.generateOrderNumber("GRN"),
          customer_id: src.customer_id,
          customer_name: src.customer_name,
          customer_phone: src.customer_phone,
          customer_address: src.customer_address || "",
          customer_landmark: src.customer_landmark || "",
          shareloc_url: src.shareloc_url || "",
          area: src.area || "pangkalpinang",
          order_type: claimType,
          status: claimType === "pickup" ? "menunggu_jemput" : "diterima",
          estimated_carpet_count: src.estimated_carpet_count || (src.items || []).length || 1,
          pickup_date: claimType === "pickup" ? claimDate : "",
          pickup_time: claimType === "pickup" ? claimTime : "",
          delivery_date: "",
          delivery_time: "",
          received_at: claimType === "dropoff" ? ts : "",
          due_date: todayStr(slaDays),
          completed_at: "",
          items: structuredClone(src.items || []),
          photos: structuredClone(src.photos || []),
          is_measured: true,
          subtotal: 0,
          discount_gmaps: false,
          discount_gmaps_amount: 0,
          discount_percent: 0,
          discount_percent_amount: 0,
          discount_label: "",
          discount_nominal: 0,
          discount_manual: 0,
          delivery_fee: 0,
          total: 0,
          payment_status: "warranty_free",
          payment_method: "garansi",
          paid_amount: 0,
          paid_at: "",
          is_warranty_order: true,
          warranty_ref_order: src.order_number,
          warranty_reason: claimReason,
          notes: `Klaim Garansi dari ${src.order_number}: ${claimReason}`,
          warranty_count: 1,
          warranty_notes: claimReason,
          pickup_notified_at: "",
          ready_notified_at: "",
          status_history: [
            {
              status: claimType === "pickup" ? "menunggu_jemput" : "diterima",
              at: ts,
              note: `Klaim Garansi Cuci Ulang GRATIS dari ${src.order_number} (${claimReason})`,
            },
          ],
        });

        closeModal();
        toast(`Pesanan Garansi GRATIS ${warrantyOrder.order_number} berhasil dibuat!`, "success");
        renderCurrentView();
        openNotaModal(warrantyOrder.id);
      });
    };

    renderClaim();
  }

  // ==================== QUICK ACTIONS ====================
  async function quickUpdateStatus(orderId, nextStatus) {
    const { orders } = CKB_DB.getState();
    const order = orders.find((o) => o.id === orderId);
    if (!order) return;
    const updated = {
      ...order,
      status: nextStatus,
      status_history: [
        ...(order.status_history || []),
        { status: nextStatus, at: new Date().toISOString(), note: "Update cepat kurir" },
      ],
    };
    await CKB_DB.saveOrder(updated);
    toast(`Status ${order.order_number} → ${getStatusMeta(nextStatus, order.order_type).label}`, "success");
    renderCurrentView();
  }

  async function sendDropoffReadyNotification(orderId) {
    const { orders, settings } = CKB_DB.getState();
    const order = orders.find((o) => o.id === orderId);
    if (!order) return;
    const msg = WA_TEMPLATES.siapDiambil(order, settings.business);
    openWaLink(order.customer_phone, msg);
    const updated = { ...order, ready_notified_at: new Date().toISOString() };
    await CKB_DB.saveOrder(updated);
    toast(`Notifikasi WA siap diambil dibuka & dicatat untuk ${order.customer_name}`, "success");
    renderCurrentView();
  }

  function openQuickPaymentCompleteModal(orderId) {
    const { orders } = CKB_DB.getState();
    const order = orders.find((o) => o.id === orderId);
    if (!order) return;

    openModal(
      `
      <div class="modal-head">
        <h3 class="modal-title">💰 Selesaikan &amp; Catat Pembayaran</h3>
        <button type="button" class="modal-close" id="m-close">×</button>
      </div>
      <form id="form-quick-pay">
        <div class="modal-body">
          <div style="background:var(--cobalt-50); border:1px solid #bfdbfe; border-radius:12px; padding:14px; margin-bottom:14px;">
            <div style="font-size:12px; color:var(--cobalt-600); font-weight:700;">${esc(order.order_number)} • ${esc(order.customer_name)}</div>
            <div style="font-size:24px; font-weight:800; color:var(--ink-900); margin-top:4px;">${formatRupiah(order.total)}</div>
          </div>
          <div class="form-group">
            <label class="form-label">Metode Pembayaran yang Diterima *</label>
            <select class="form-control" name="method" required>
              <option value="cash" ${order.payment_method === "cash" ? "selected" : ""}>💵 Cash (Tunai)</option>
              <option value="transfer" ${order.payment_method === "transfer" ? "selected" : ""}>🏦 Transfer Bank</option>
              <option value="qris" ${order.payment_method === "qris" ? "selected" : ""}>📱 QRIS</option>
            </select>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-secondary" id="m-cancel">Batal</button>
          <button type="submit" class="btn btn-success">✅ Tandai Lunas &amp; Selesai</button>
        </div>
      </form>
      `,
      "sm"
    );

    document.getElementById("m-close").addEventListener("click", closeModal);
    document.getElementById("m-cancel").addEventListener("click", closeModal);
    document.getElementById("form-quick-pay").addEventListener("submit", async (e) => {
      e.preventDefault();
      const method = new FormData(e.target).get("method");
      const ts = new Date().toISOString();
      await CKB_DB.saveOrder({
        ...order,
        status: "selesai",
        completed_at: ts,
        payment_status: "paid",
        payment_method: method,
        paid_amount: order.total,
        paid_at: ts,
        status_history: [
          ...(order.status_history || []),
          { status: "selesai", at: ts, note: `Selesai & Lunas (${method.toUpperCase()})` },
        ],
      });
      closeModal();
      toast(`Pesanan ${order.order_number} LUNAS & SELESAI! 🎉`, "success");
      renderCurrentView();
    });
  }

  // ==================== MODAL: NOTA DIGITAL (GAMBAR PNG KE WA + PRINT) ====================
  function openNotaModal(orderId) {
    const { orders, settings } = CKB_DB.getState();
    const order = orders.find((o) => o.id === orderId);
    if (!order) return;

    openModal(
      `
      <div class="modal-head">
        <h3 class="modal-title">Nota Digital — ${esc(order.order_number)}</h3>
        <button type="button" class="modal-close" id="m-close">×</button>
      </div>
      <div class="modal-body" style="background:var(--bg-app);">
        ${CKB_NOTA.renderHtml(order, settings)}
      </div>
      <div class="modal-foot" style="justify-content:space-between;">
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" id="nota-print-btn">Cetak / PDF</button>
          <button type="button" class="btn btn-secondary btn-sm" id="nota-png-btn">Unduh Gambar</button>
        </div>
        <button type="button" class="btn btn-wa" id="nota-send-img-wa" disabled>Menyiapkan Gambar...</button>
      </div>
      `,
      "lg"
    );

    document.getElementById("m-close").addEventListener("click", closeModal);

    // Pre-generate PNG immediately when modal opens so Android APK's navigator.share()
    // runs synchronously inside the user's tap gesture (never loses user activation!).
    let prebuiltPng = null;
    const sendBtn = document.getElementById("nota-send-img-wa");
    CKB_NOTA.preparePngFile(order, settings)
      .then((ready) => {
        prebuiltPng = ready;
        if (sendBtn) {
          sendBtn.disabled = false;
          sendBtn.textContent = "Kirim Gambar Nota ke WA";
        }
      })
      .catch(() => {
        if (sendBtn) {
          sendBtn.disabled = false;
          sendBtn.textContent = "Kirim Gambar Nota ke WA";
        }
      });

    document.getElementById("nota-png-btn").addEventListener("click", async () => {
      if (prebuiltPng && prebuiltPng.blob) {
        const url = URL.createObjectURL(prebuiltPng.blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = prebuiltPng.filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      } else {
        await CKB_NOTA.downloadPng(order, settings);
      }
      toast(`Nota-${order.order_number}.png berhasil diunduh!`, "success");
    });

    sendBtn.addEventListener("click", async () => {
      const introText = WA_TEMPLATES.pengantarNota(order, settings.business);
      try {
        const res = await CKB_NOTA.sendImageToWA(order, settings, introText, prebuiltPng);
        if (res.method === "shared") {
          toast("Gambar Nota & sapaan berhasil dibagikan!", "success");
        } else if (res.method === "shared_file_only") {
          toast("Gambar Nota dibagikan! Sapaan juga sudah disalin — tinggal tempel di caption WA.", "success");
        } else if (res.method === "clipboard") {
          openWaLink(order.customer_phone, introText);
          toast("Gambar Nota disalin & sapaan sudah terisi! Tekan Cmd+V / Ctrl+V di chat WA lalu kirim.", "success");
        } else if (res.method === "downloaded") {
          openWaLink(order.customer_phone, introText);
          toast("Gambar Nota tersimpan di Download/Galeri & sapaan sudah terisi! Lampirkan gambarnya di chat WA.", "info");
        }
      } catch (err) {
        toast("Gagal menyiapkan gambar nota: " + (err?.message || ""), "error");
      }
    });

    document.getElementById("nota-print-btn").addEventListener("click", () => {
      const printRoot = document.getElementById("print-root");
      printRoot.innerHTML = CKB_NOTA.renderHtml(order, settings);
      setTimeout(() => window.print(), 150);
    });
  }

  // ==================== MODAL: CARPET TAGS (SHORT UNIQUE CODE) ====================
  function openCarpetTagModal(orderId) {
    const { orders } = CKB_DB.getState();
    const order = orders.find((o) => o.id === orderId);
    if (!order) return;

    const tags = getCarpetTags(order);
    const tie = tags[0]?.tieColor || { name: "BIRU", hex: "#155eef", bg: "#dbeafe", label: "Antar-Jemput" };

    const tagsGridHtml = `
      <div class="carpet-tag-grid">
        ${tags
          .map(
            (t) => `
          <div class="carpet-tag-card" style="border-color:${t.tieColor.hex};">
            <div class="carpet-tag-head">
              <div class="carpet-tag-big">${esc(t.tagCode)}</div>
              <div class="carpet-tag-piece" style="background:${t.tieColor.hex};">${esc(t.pieceLabel)}</div>
            </div>
            <div class="carpet-tag-name">${esc(t.shortName)}</div>
            <div style="font-size:12px; font-weight:700; color:var(--ink-700);">${esc(t.itemName)} • ${esc(t.sizeText)}</div>
            ${t.note ? `<div style="font-size:11.5px; color:var(--ink-500);">Catatan: ${esc(t.note)}</div>` : ""}
            <div style="display:flex; align-items:center; justify-content:space-between; margin-top:4px; gap:6px; flex-wrap:wrap;">
              <span class="carpet-tag-tie" style="background:${t.tieColor.bg}; color:${t.tieColor.hex};">
                Kabel Ties: ${esc(t.tieColor.name)} (${esc(t.tieColor.label)})
              </span>
              <span style="font-size:11px; color:var(--ink-500); font-weight:700;">Selesai: ${formatDateID(order.due_date)}</span>
            </div>
          </div>
        `
          )
          .join("")}
      </div>
    `;

    openModal(
      `
      <div class="modal-head">
        <div>
          <h3 class="modal-title">🏷️ Tag Identifikasi Karpet — ${esc(getShortTagCode(order))} (${tags.length} karpet)</h3>
        </div>
        <button type="button" class="modal-close" id="m-close">×</button>
      </div>
      <div class="modal-body" style="background:var(--bg-app);">
        <div class="alert-box alert-box--info" style="margin-bottom:14px;">
          <div>
            <strong>Panduan Pasang di Karpet:</strong> Tulis kode di bawah pakai <strong>spidol permanen</strong> ke tag plastik/Tyvek lalu ikat di sudut karpet pakai <strong>kabel ties warna ${esc(tie.name)}</strong> (${esc(tie.label)}), atau klik <strong>Cetak Label Tag</strong> untuk diprint.
          </div>
        </div>
        ${tagsGridHtml}
      </div>
      <div class="modal-foot" style="justify-content:space-between;">
        <button type="button" class="btn btn-secondary btn-sm" id="tag-back-detail">← Detail Pesanan</button>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary" id="tag-copy-btn">📋 Salin Daftar Tag</button>
          <button type="button" class="btn btn-primary" id="tag-print-btn">🖨️ Cetak Label Tag</button>
        </div>
      </div>
      `,
      "lg"
    );

    document.getElementById("m-close").addEventListener("click", closeModal);
    document.getElementById("tag-back-detail").addEventListener("click", () => openOrderDetailModal(order.id));
    document.getElementById("tag-copy-btn").addEventListener("click", async () => {
      const txt = tags.map((t) => `${t.fullTag} (${t.itemName} ${t.sizeText})`).join("\n");
      try {
        await navigator.clipboard.writeText(txt);
        toast("Daftar tag karpet disalin!", "success");
      } catch (_) {}
    });
    document.getElementById("tag-print-btn").addEventListener("click", () => {
      const printRoot = document.getElementById("print-root");
      printRoot.innerHTML = tagsGridHtml;
      setTimeout(() => window.print(), 150);
    });
  }

  // ==================== MODAL: CUSTOMER DETAIL & HISTORY ====================
  function openCustomerModal(customerId) {
    const { customers, orders } = CKB_DB.getState();
    const existing = customerId ? customers.find((c) => c.id === customerId) : null;
    const c = existing
      ? structuredClone(existing)
      : {
          id: "",
          name: "",
          phone: "",
          address: "",
          landmark: "",
          area: "pangkalpinang",
          shareloc_url: "",
          shareloc_history: [],
          notes: "",
          gmaps_reviewed: false,
          gmaps_discount_claimed: false,
        };

    const custOrders = existing ? orders.filter((o) => o.customer_id === existing.id) : [];

    openModal(
      `
      <div class="modal-head">
        <h3 class="modal-title">${existing ? `👤 Histori Pelanggan — ${esc(c.name)}` : "＋ Tambah Pelanggan Baru"}</h3>
        <button type="button" class="modal-close" id="m-close">×</button>
      </div>
      <div class="modal-body">
        <form id="form-cust-detail" class="form-grid">
          <div class="form-group">
            <label class="form-label">Nama Pelanggan *</label>
            <input class="form-control" name="name" value="${esc(c.name)}" required />
          </div>
          <div class="form-group">
            <label class="form-label">Nomor WhatsApp *</label>
            <input class="form-control" name="phone" value="${esc(c.phone)}" required />
          </div>
          <div class="form-group span-2">
            <label class="form-label">Alamat</label>
            <input class="form-control" name="address" value="${esc(c.address)}" />
          </div>
          <div class="form-group">
            <label class="form-label">Patokan Rumah</label>
            <input class="form-control" name="landmark" value="${esc(c.landmark)}" />
          </div>
          <div class="form-group">
            <label class="form-label">Wilayah</label>
            <select class="form-control" name="area">
              <option value="pangkalpinang" ${c.area === "pangkalpinang" ? "selected" : ""}>Pangkal Pinang</option>
              <option value="luar_pangkalpinang" ${c.area === "luar_pangkalpinang" ? "selected" : ""}>Luar Pangkal Pinang</option>
            </select>
          </div>
          <div class="form-group span-2">
            <label class="form-label">Link Shareloc Terbaru (Google Maps)</label>
            <div style="display:flex; gap:8px;">
              <input class="form-control" name="shareloc_url" value="${esc(c.shareloc_url)}" placeholder="https://maps.google.com/..." />
              ${
                c.shareloc_url
                  ? `<a class="btn btn-secondary btn-sm" href="${esc(c.shareloc_url)}" target="_blank" rel="noopener">📍 Buka</a>`
                  : ""
              }
            </div>
          </div>
          <div class="form-group span-2">
            <label class="form-label">Catatan Khusus Pelanggan</label>
            <textarea class="form-control" name="notes" placeholder="Preferensi wangi, jam biasanya di rumah, dll.">${esc(c.notes)}</textarea>
          </div>
          <div class="form-group">
            <label style="display:flex; align-items:center; gap:8px; font-weight:700; font-size:13px; cursor:pointer;">
              <input type="checkbox" name="gmaps_reviewed" ${c.gmaps_reviewed ? "checked" : ""} />
              ⭐ Sudah Review Google Maps
            </label>
          </div>
          <div class="form-group">
            <label style="display:flex; align-items:center; gap:8px; font-weight:700; font-size:13px; cursor:pointer;">
              <input type="checkbox" name="gmaps_discount_claimed" ${c.gmaps_discount_claimed ? "checked" : ""} />
              ✅ Sudah Klaim Diskon 10%
            </label>
          </div>
        </form>

        ${
          existing
            ? `
          <!-- HISTORI SHARELOC -->
          <div style="margin-top:18px; border-top:1px solid var(--border); padding-top:14px;">
            <h4 style="margin:0 0 8px; font-size:14px;">🗺️ Histori Link Shareloc (${(c.shareloc_history || []).length})</h4>
            ${
              (c.shareloc_history || []).length === 0
                ? `<div class="form-hint">Belum ada link Shareloc tersimpan untuk pelanggan ini.</div>`
                : `<div style="display:flex; flex-direction:column; gap:6px;">
                    ${c.shareloc_history
                      .map(
                        (sh) => `
                      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 12px; background:var(--bg-subtle); border:1px solid var(--border); border-radius:10px; font-size:12.5px;">
                        <div>
                          <strong>${esc(sh.label || "Lokasi")}</strong>
                          <span style="color:var(--ink-500); margin-left:6px;">(${formatDateID(sh.savedAt)})</span>
                          <div style="font-size:11.5px; color:var(--cobalt-600); word-break:break-all;">${esc(sh.url)}</div>
                        </div>
                        <a class="btn btn-secondary btn-sm" href="${esc(sh.url)}" target="_blank" rel="noopener">📍 Maps</a>
                      </div>
                    `
                      )
                      .join("")}
                  </div>`
            }
          </div>

          <!-- RIWAYAT PESANAN -->
          <div style="margin-top:18px; border-top:1px solid var(--border); padding-top:14px;">
            <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px;">
              <h4 style="margin:0; font-size:14px;">🧾 Riwayat Transaksi (${custOrders.length} pesanan)</h4>
              <button type="button" class="btn btn-primary btn-sm" id="cust-new-order-btn">＋ Buat Pesanan Baru</button>
            </div>
            ${
              custOrders.length === 0
                ? `<div class="form-hint">Belum ada riwayat pesanan.</div>`
                : `<div class="sla-list">
                    ${custOrders
                      .map((o) => {
                        const st = getStatusMeta(o.status, o.order_type);
                        return `
                          <div class="sla-item" style="cursor:default;">
                            <div class="sla-top" style="margin-bottom:4px;">
                              <div>
                                <strong class="mono">${esc(o.order_number)}</strong>
                                <span style="font-size:12px; color:var(--ink-500); margin-left:6px;">${formatDateID(o.created_at)}</span>
                              </div>
                              <span class="badge badge--${st.color}">${esc(st.label)}</span>
                            </div>
                            <div class="sla-meta">
                              <span>${o.is_measured ? `<strong>${formatRupiah(o.total)}</strong> (${(o.items || []).length} item, ${(o.photos || []).length} foto)` : "Belum diukur"}</span>
                              <div style="display:flex; gap:6px;">
                                <button type="button" class="btn btn-secondary btn-sm" data-hist-nota="${esc(o.id)}">🧾 Nota</button>
                                <button type="button" class="btn btn-primary btn-sm" data-hist-detail="${esc(o.id)}">Detail</button>
                              </div>
                            </div>
                          </div>
                        `;
                      })
                      .join("")}
                  </div>`
            }
          </div>
        `
            : ""
        }
      </div>
      <div class="modal-foot" style="justify-content:space-between;">
        ${existing ? `<button type="button" class="btn btn-danger btn-sm" id="cust-del-btn">🗑️ Hapus Pelanggan</button>` : `<span></span>`}
        <div style="display:flex; gap:8px;">
          <button type="button" class="btn btn-secondary" id="m-cancel">Tutup</button>
          <button type="submit" form="form-cust-detail" class="btn btn-primary">💾 Simpan Data Pelanggan</button>
        </div>
      </div>
      `,
      "lg"
    );

    document.getElementById("m-close").addEventListener("click", closeModal);
    document.getElementById("m-cancel").addEventListener("click", closeModal);

    document.getElementById("form-cust-detail").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      await CKB_DB.saveCustomer({
        ...c,
        name: fd.get("name").trim(),
        phone: fd.get("phone").trim(),
        address: fd.get("address").trim(),
        landmark: fd.get("landmark").trim(),
        area: fd.get("area"),
        shareloc_url: fd.get("shareloc_url").trim(),
        notes: fd.get("notes").trim(),
        gmaps_reviewed: fd.get("gmaps_reviewed") === "on",
        gmaps_discount_claimed: fd.get("gmaps_discount_claimed") === "on",
      });
      closeModal();
      toast("Data pelanggan disimpan!", "success");
      renderCurrentView();
    });

    const newOrdBtn = document.getElementById("cust-new-order-btn");
    if (newOrdBtn) newOrdBtn.addEventListener("click", () => openNewOrderModal(c.id));

    document.querySelectorAll("[data-hist-detail]").forEach((b) => {
      b.addEventListener("click", () => openOrderDetailModal(b.dataset.histDetail));
    });
    document.querySelectorAll("[data-hist-nota]").forEach((b) => {
      b.addEventListener("click", () => openNotaModal(b.dataset.histNota));
    });

    const delBtn = document.getElementById("cust-del-btn");
    if (delBtn) {
      delBtn.addEventListener("click", async () => {
        if (!confirm(`Hapus pelanggan ${c.name} beserta seluruh riwayat pesanannya?`)) return;
        await CKB_DB.deleteCustomer(c.id);
        closeModal();
        toast("Pelanggan dihapus", "info");
        renderCurrentView();
      });
    }
  }

  // ==================== BOOTSTRAP ====================
  async function init() {
    bindPinEvents();

    // Navigation clicks
    document.querySelectorAll("#sidebar-nav .nav-item, #mobile-nav .mobile-nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });

    document.getElementById("btn-new-order-sidebar").addEventListener("click", () => openNewOrderModal());
    document.getElementById("btn-new-order-top").addEventListener("click", () => openNewOrderModal());
    const bellBtn = document.getElementById("btn-alert-bell");
    if (bellBtn) {
      bellBtn.addEventListener("click", () => {
        switchView("dashboard");
        toast("Menampilkan pantauan durasi 7 hari & pengingat siap diambil", "info");
      });
    }
    document.getElementById("btn-refresh-data").addEventListener("click", async () => {
      await CKB_DB.refresh();
      renderCurrentView();
      toast("Data diperbarui", "info");
    });

    document.getElementById("btn-lock-app").addEventListener("click", () => {
      sessionStorage.removeItem("ckb_unlocked");
      showPinOverlay();
    });

    document.getElementById("lightbox").addEventListener("click", closeLightbox);

    await CKB_DB.init();
    renderCurrentView();

    const { settings } = CKB_DB.getState();
    if (settings.security?.pinEnabled && sessionStorage.getItem("ckb_unlocked") !== "1") {
      showPinOverlay();
    }
  }

  return { init };
})();

document.addEventListener("DOMContentLoaded", () => App.init());
