/* ==========================================================================
   CUCI KARPET BANGKA — Digital Receipt (Nota Online) & PNG Image Exporter
   Zero external dependencies — crisp HTML preview + 2x Canvas PNG + WA + Print
   ========================================================================== */

const CKB_NOTA = (() => {
  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderHtml(order, settings) {
    const biz = settings.business || CKB_CONFIG.DEFAULT_SETTINGS.business;
    const isPickup = order.order_type === "pickup";
    const isGaransi = Boolean(order.is_warranty_order);
    const statusMeta = getStatusMeta(order.status, order.order_type);
    const payMethodLabel =
      (CKB_CONFIG.PAYMENT_METHODS.find((m) => m.key === order.payment_method) || {}).label ||
      order.payment_method ||
      "-";

    const itemsRows =
      order.items && order.items.length > 0
        ? order.items
            .map((it, idx) => {
              const spec =
                it.mode === "sqm"
                  ? `${it.length}m × ${it.width}m (${Number(it.area).toFixed(2)} m²)${
                      it.qty > 1 ? ` × ${it.qty}` : ""
                    }`
                  : `${it.qty} pcs @ ${formatRupiah(it.unitPrice)}`;
              return `
                <tr>
                  <td class="nota-td-idx">${idx + 1}</td>
                  <td>
                    <div class="nota-item-name">${escapeHtml(it.name)}</div>
                    <div class="nota-item-spec">${escapeHtml(spec)}${
                it.note ? ` • ${escapeHtml(it.note)}` : ""
              }</div>
                  </td>
                  <td class="nota-td-price">${isGaransi ? '<span style="color:#6d28d9;">GRATIS</span>' : formatRupiah(it.subtotal)}</td>
                </tr>
              `;
            })
            .join("")
        : `
          <tr>
            <td colspan="3" class="nota-unmeasured">
              ${
                isGaransi
                  ? `Klaim Garansi Cuci Ulang (${order.estimated_carpet_count || 1} karpet) — <strong>GRATIS tanpa biaya</strong>.`
                  : `Estimasi ${order.estimated_carpet_count || 1} karpet — <strong>Menunggu pengukuran di workshop</strong>. Total biaya akan dikonfirmasi setelah karpet diukur.`
              }
            </td>
          </tr>
        `;

    const bankHtml =
      biz.bankAccounts && biz.bankAccounts.length > 0
        ? `
          <div class="nota-bank-box">
            <div class="nota-box-label">Transfer Bank:</div>
            ${biz.bankAccounts
              .map(
                (b) =>
                  `<div class="nota-bank-row"><strong>${escapeHtml(b.bank)}</strong> • ${escapeHtml(
                    b.number
                  )} <span>a.n. ${escapeHtml(b.holder)}</span></div>`
              )
              .join("")}
          </div>
        `
        : "";

    const qrisHtml = biz.qrisImage
      ? `
        <div class="nota-qris-box">
          <img src="${biz.qrisImage}" alt="QRIS Pembayaran" />
          <div>
            <div class="nota-box-label">Scan QRIS</div>
            <div class="nota-qris-sub">${escapeHtml(biz.qrisNote || biz.name)}</div>
          </div>
        </div>
      `
      : "";

    return `
      <div class="nota-sheet" id="nota-sheet-render">
        <div class="nota-header">
          <div class="nota-brand">
            <img src="assets/logo.png" alt="Logo Cuci Karpet Bangka" class="nota-logo" />
            <div>
              <div class="nota-brand-name">${escapeHtml(biz.name)}</div>
              <div class="nota-brand-tag">${escapeHtml(biz.tagline)}</div>
              <div class="nota-brand-meta">${escapeHtml(biz.address)}</div>
              <div class="nota-brand-meta">WA: ${escapeHtml(biz.phoneDisplay)} • ${escapeHtml(biz.social)}</div>
            </div>
          </div>
          <div class="nota-badge-col">
            <span class="nota-doc-label">${isGaransi ? "GARANSI CUCI ULANG" : "NOTA DIGITAL"}</span>
            <span class="nota-doc-num">${escapeHtml(order.order_number)}</span>
            <span class="nota-status-tag nota-status--${statusMeta.color}">${escapeHtml(statusMeta.label)}</span>
          </div>
        </div>

        ${
          isGaransi
            ? `<div style="margin:14px 20px 0; padding:11px 14px; border-radius:10px; background:#ede9fe; border:1px solid #c4b5fd; color:#5b21b6; font-size:12.5px;">
                <strong>🛡️ KLAIM GARANSI BERSIH — PENCUCIAN ULANG GRATIS (Rp 0)</strong>
                ${order.warranty_ref_order ? ` • Ref. Nota Asal: <strong class="mono">${escapeHtml(order.warranty_ref_order)}</strong>` : ""}
                ${order.warranty_reason ? `<div style="margin-top:3px;">Keluhan: <em>${escapeHtml(order.warranty_reason)}</em></div>` : ""}
              </div>`
            : ""
        }

        <div class="nota-meta-grid">
          <div class="nota-meta-card">
            <div class="nota-meta-title">Pelanggan</div>
            <div class="nota-meta-strong">${escapeHtml(order.customer_name)}</div>
            <div class="nota-meta-sub">${escapeHtml(formatPhoneDisplay(order.customer_phone))}</div>
            ${order.customer_address ? `<div class="nota-meta-sub">${escapeHtml(order.customer_address)}</div>` : ""}
          </div>
          <div class="nota-meta-card">
            <div class="nota-meta-title">Info Pesanan</div>
            <div class="nota-kv"><span>Kode Tag Karpet:</span><strong class="mono" style="color:#155eef;">${escapeHtml(getShortTagCode(order))}</strong></div>
            <div class="nota-kv"><span>Skema:</span><strong>${isPickup ? "Antar-Jemput" : "Datang Langsung"}</strong></div>
            <div class="nota-kv"><span>Tanggal Masuk:</span><strong>${formatDateID(order.received_at || order.created_at)}</strong></div>
            <div class="nota-kv"><span>Est. Selesai (${biz.slaDays || 7} hr):</span><strong>${formatDateID(order.due_date)}</strong></div>
          </div>
        </div>

        <table class="nota-table">
          <thead>
            <tr>
              <th style="width: 34px">#</th>
              <th>Rincian Karpet &amp; Ukuran</th>
              <th style="text-align:right; width: 120px">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            ${itemsRows}
          </tbody>
        </table>

        ${
          isGaransi
            ? `
          <div class="nota-totals">
            <div class="nota-total-row">
              <span>Biaya Cuci Ulang &amp; Antar-Jemput</span>
              <span style="color:#6d28d9; font-weight:700;">GRATIS (Garansi)</span>
            </div>
            <div class="nota-grand-total" style="background:#6d28d9;">
              <span>TOTAL BAYAR</span>
              <span>Rp 0 (GRATIS)</span>
            </div>
          </div>
        `
            : order.is_measured
            ? `
          <div class="nota-totals">
            <div class="nota-total-row">
              <span>Subtotal</span>
              <span>${formatRupiah(order.subtotal)}</span>
            </div>
            ${
              order.discount_gmaps && order.discount_gmaps_amount > 0
                ? `<div class="nota-total-row nota-total-disc">
                    <span>Diskon Review Google Maps (10%)</span>
                    <span>-${formatRupiah(order.discount_gmaps_amount)}</span>
                  </div>`
                : ""
            }
            ${
              order.discount_percent > 0 && order.discount_percent_amount > 0
                ? `<div class="nota-total-row nota-total-disc">
                    <span>${escapeHtml(order.discount_label || "Diskon Khusus")} (${order.discount_percent}%)</span>
                    <span>-${formatRupiah(order.discount_percent_amount)}</span>
                  </div>`
                : ""
            }
            ${
              order.discount_nominal > 0
                ? `<div class="nota-total-row nota-total-disc">
                    <span>Diskon Tambahan</span>
                    <span>-${formatRupiah(order.discount_nominal)}</span>
                  </div>`
                : !order.discount_percent && order.discount_manual > 0
                ? `<div class="nota-total-row nota-total-disc">
                    <span>Diskon Tambahan</span>
                    <span>-${formatRupiah(order.discount_manual)}</span>
                  </div>`
                : ""
            }
            ${
              isPickup
                ? `<div class="nota-total-row">
                    <span>Ongkir (${order.area === "luar_pangkalpinang" ? "Luar Pangkal Pinang" : "Pangkal Pinang"})</span>
                    <span>${order.delivery_fee > 0 ? formatRupiah(order.delivery_fee) : "GRATIS"}</span>
                  </div>`
                : ""
            }
            <div class="nota-grand-total">
              <span>TOTAL BAYAR</span>
              <span>${formatRupiah(order.total)}</span>
            </div>
          </div>
        `
            : ""
        }

        <div class="nota-pay-banner ${isGaransi || order.payment_status === "paid" ? "is-paid" : "is-unpaid"}">
          ${
            isGaransi
              ? `<strong>🛡️ GRATIS — GARANSI BERSIH</strong> — Pencucian ulang &amp; antar-jemput tanpa biaya tambahan.`
              : order.payment_status === "paid"
              ? `<strong>✅ LUNAS</strong> — Pembayaran diterima via ${escapeHtml(payMethodLabel)}${
                  order.paid_at ? ` pada ${formatDateID(order.paid_at, true)}` : ""
                }`
              : `<strong>⏳ BELUM BAYAR</strong> — Bayar penuh saat karpet ${
                  isPickup ? "diantar" : "diambil"
                } (Cash / Transfer / QRIS)`
          }
        </div>

        ${
          !isGaransi && (bankHtml || qrisHtml)
            ? `<div class="nota-pay-info-grid">${bankHtml}${qrisHtml}</div>`
            : ""
        }

        <div class="nota-perks-grid">
          <div class="nota-perk-box nota-perk-warranty">
            <div class="nota-perk-title">🛡️ Garansi Bersih</div>
            <div class="nota-perk-text">${escapeHtml(biz.warrantyText)}</div>
          </div>
          <div class="nota-perk-box nota-perk-promo">
            <div class="nota-perk-title">⭐ Diskon 10% Review Google Maps</div>
            <div class="nota-perk-text">${escapeHtml(biz.reviewPromoText)}</div>
          </div>
        </div>

        <div class="nota-footer-bar">
          <span>Terima kasih telah mempercayakan karpet Anda kepada ${escapeHtml(biz.name)}</span>
          <span>${escapeHtml(biz.social)}</span>
        </div>
      </div>
    `;
  }

  // ---- Pure Canvas High-Res PNG Export (No External Dependencies) ----
  function loadImage(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function wrapLines(ctx, text, maxWidth) {
    const words = String(text || "").split(/\s+/);
    const lines = [];
    let current = "";
    for (const w of words) {
      const test = current ? current + " " + w : w;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = w;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  async function generatePngBlob(order, settings) {
    const biz = settings.business || CKB_CONFIG.DEFAULT_SETTINGS.business;
    const isPickup = order.order_type === "pickup";
    const isGaransi = Boolean(order.is_warranty_order);
    const logoImg = (await loadImage("assets/icon-192.png")) || (await loadImage("assets/logo.png"));
    const qrisImg = !isGaransi && biz.qrisImage ? await loadImage(biz.qrisImage) : null;

    const W = 900;
    const pad = 44;
    const innerW = W - pad * 2;
    const items = order.items || [];
    const bankCount = isGaransi ? 0 : (biz.bankAccounts || []).length;

    // Estimate canvas height generously then trim/fit cleanly
    const estHeight =
      580 +
      Math.max(1, items.length) * 68 +
      (order.is_measured || isGaransi ? 205 : 40) +
      (bankCount > 0 || qrisImg ? 155 : 0) +
      240;

    const canvas = document.createElement("canvas");
    const scale = 2;
    canvas.width = W * scale;
    canvas.height = estHeight * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);

    // White sheet background
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, estHeight);

    // Top brand header gradient
    const grad = ctx.createLinearGradient(0, 0, W, 170);
    grad.addColorStop(0, "#061325");
    grad.addColorStop(0.65, "#0d2b5b");
    grad.addColorStop(1, "#155eef");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, 178);

    // Logo circle
    if (logoImg) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(pad + 42, 88, 42, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(logoImg, pad, 46, 84, 84);
      ctx.restore();
    }

    // Brand text
    const tx = pad + 102;
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 28px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(biz.name, tx, 72);

    ctx.fillStyle = "#7dd3fc";
    ctx.font = "600 15px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(`${biz.tagline} • ${biz.social}`, tx, 97);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "400 14px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(biz.address, tx, 122);
    ctx.fillText(`WhatsApp: ${biz.phoneDisplay}`, tx, 144);

    // Right badge: NOTA DIGITAL / GARANSI
    ctx.textAlign = "right";
    ctx.fillStyle = isGaransi ? "#d8b4fe" : "#38bdf8";
    ctx.font = "700 13px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(isGaransi ? "GARANSI CUCI ULANG" : "NOTA DIGITAL", W - pad, 66);
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 22px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(order.order_number, W - pad, 96);
    const stMeta = getStatusMeta(order.status, order.order_type);
    ctx.fillStyle = "#e0f2fe";
    ctx.font = "600 14px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(stMeta.label.toUpperCase(), W - pad, 124);
    ctx.textAlign = "left";

    let y = 204;

    if (isGaransi) {
      roundRect(ctx, pad, y, innerW, 56, 12);
      ctx.fillStyle = "#ede9fe";
      ctx.fill();
      ctx.strokeStyle = "#c4b5fd";
      ctx.stroke();
      ctx.fillStyle = "#5b21b6";
      ctx.font = "700 14px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      const refTxt = order.warranty_ref_order ? ` • Ref. Nota: ${order.warranty_ref_order}` : "";
      ctx.fillText(`KLAIM GARANSI BERSIH — CUCI ULANG GRATIS (Rp 0)${refTxt}`, pad + 16, y + 24);
      ctx.font = "400 13px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      ctx.fillText(`Keluhan: ${order.warranty_reason || "Pencucian ulang garansi bersih"}`, pad + 16, y + 44);
      y += 72;
    }

    // Customer & Info cards
    const colW = (innerW - 20) / 2;
    roundRect(ctx, pad, y, colW, 118, 14);
    ctx.fillStyle = "#f4f8fd";
    ctx.fill();
    ctx.strokeStyle = "#dbeafe";
    ctx.lineWidth = 1;
    ctx.stroke();

    roundRect(ctx, pad + colW + 20, y, colW, 118, 14);
    ctx.fillStyle = "#f4f8fd";
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#155eef";
    ctx.font = "700 12px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText("PELANGGAN", pad + 18, y + 24);
    ctx.fillStyle = "#07172e";
    ctx.font = "700 18px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(order.customer_name, pad + 18, y + 49);
    ctx.fillStyle = "#465d7a";
    ctx.font = "500 14px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(formatPhoneDisplay(order.customer_phone), pad + 18, y + 71);
    const addrLines = wrapLines(ctx, order.customer_address || "-", colW - 36).slice(0, 2);
    ctx.font = "400 13px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    addrLines.forEach((l, i) => ctx.fillText(l, pad + 18, y + 92 + i * 17));

    const rx = pad + colW + 38;
    ctx.fillStyle = "#155eef";
    ctx.font = "700 12px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(`DETAIL PESANAN • TAG ${getShortTagCode(order)}`, rx, y + 24);
    ctx.fillStyle = "#465d7a";
    ctx.font = "500 14px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(`Skema: ${isPickup ? "Antar-Jemput" : "Datang Langsung"}`, rx, y + 48);
    ctx.fillText(`Masuk: ${formatDateID(order.received_at || order.created_at)}`, rx, y + 71);
    ctx.fillStyle = "#07172e";
    ctx.font = "700 14px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(`Est. Selesai (${biz.slaDays || 7} hr): ${formatDateID(order.due_date)}`, rx, y + 95);

    y += 140;

    // Table Header
    roundRect(ctx, pad, y, innerW, 38, 10);
    ctx.fillStyle = "#081a31";
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 13px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText("NO", pad + 14, y + 24);
    ctx.fillText("RINCIAN KARPET & UKURAN", pad + 56, y + 24);
    ctx.textAlign = "right";
    ctx.fillText("SUBTOTAL", W - pad - 16, y + 24);
    ctx.textAlign = "left";
    y += 46;

    // Table Rows
    if (items.length > 0) {
      items.forEach((it, idx) => {
        const spec =
          it.mode === "sqm"
            ? `${it.length}m × ${it.width}m (${Number(it.area).toFixed(2)} m²)${
                it.qty > 1 ? ` × ${it.qty}` : ""
              }`
            : `${it.qty} pcs @ ${formatRupiah(it.unitPrice)}`;

        ctx.fillStyle = idx % 2 === 0 ? "#ffffff" : "#f8fafc";
        ctx.fillRect(pad, y, innerW, 56);

        ctx.fillStyle = "#64748b";
        ctx.font = "600 14px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
        ctx.fillText(String(idx + 1), pad + 16, y + 26);

        ctx.fillStyle = "#07172e";
        ctx.font = "700 15px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
        ctx.fillText(it.name, pad + 56, y + 24);

        ctx.fillStyle = "#475569";
        ctx.font = "400 13px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
        const subText = it.note ? `${spec} • ${it.note}` : spec;
        ctx.fillText(subText.slice(0, 74), pad + 56, y + 44);

        ctx.textAlign = "right";
        ctx.fillStyle = isGaransi ? "#6d28d9" : "#07172e";
        ctx.font = "700 15px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
        ctx.fillText(isGaransi ? "GRATIS" : formatRupiah(it.subtotal), W - pad - 16, y + 32);
        ctx.textAlign = "left";

        ctx.strokeStyle = "#e2e8f0";
        ctx.beginPath();
        ctx.moveTo(pad, y + 56);
        ctx.lineTo(W - pad, y + 56);
        ctx.stroke();
        y += 56;
      });
    } else {
      roundRect(ctx, pad, y, innerW, 52, 8);
      ctx.fillStyle = "#fffbeb";
      ctx.fill();
      ctx.fillStyle = "#92400e";
      ctx.font = "600 14px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      ctx.fillText(
        `Estimasi ${order.estimated_carpet_count || 1} karpet — Harga akan dikonfirmasi setelah pengukuran di workshop.`,
        pad + 18,
        y + 31
      );
      y += 62;
    }

    // Totals block
    if (isGaransi) {
      y += 14;
      roundRect(ctx, W - pad - 390, y - 6, 390, 46, 10);
      ctx.fillStyle = "#6d28d9";
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 16px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      ctx.fillText("TOTAL BAYAR", W - pad - 370, y + 23);
      ctx.textAlign = "right";
      ctx.font = "800 20px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      ctx.fillText("Rp 0 (GRATIS)", W - pad - 18, y + 24);
      ctx.textAlign = "left";
      y += 58;
    } else if (order.is_measured) {
      y += 14;
      const drawTot = (label, val, color = "#334155") => {
        ctx.fillStyle = color;
        ctx.font = "500 15px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
        ctx.fillText(label, W - pad - 380, y);
        ctx.textAlign = "right";
        ctx.font = "600 15px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
        ctx.fillText(val, W - pad - 12, y);
        ctx.textAlign = "left";
        y += 26;
      };

      drawTot("Subtotal", formatRupiah(order.subtotal));
      if (order.discount_gmaps && order.discount_gmaps_amount > 0) {
        drawTot("Diskon Review GMaps (10%)", "-" + formatRupiah(order.discount_gmaps_amount), "#059669");
      }
      if (order.discount_percent > 0 && order.discount_percent_amount > 0) {
        const lbl = order.discount_label || "Diskon Khusus";
        drawTot(`${lbl} (${order.discount_percent}%)`, "-" + formatRupiah(order.discount_percent_amount), "#059669");
      }
      if (order.discount_nominal > 0) {
        drawTot("Diskon Tambahan", "-" + formatRupiah(order.discount_nominal), "#059669");
      } else if (!order.discount_percent && order.discount_manual > 0) {
        drawTot("Diskon Tambahan", "-" + formatRupiah(order.discount_manual), "#059669");
      }
      if (isPickup) {
        drawTot(
          `Ongkir (${order.area === "luar_pangkalpinang" ? "Luar Area" : "Pangkal Pinang"})`,
          order.delivery_fee > 0 ? formatRupiah(order.delivery_fee) : "GRATIS"
        );
      }

      y += 4;
      roundRect(ctx, W - pad - 390, y - 6, 390, 46, 10);
      ctx.fillStyle = "#155eef";
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 16px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      ctx.fillText("TOTAL BAYAR", W - pad - 370, y + 23);
      ctx.textAlign = "right";
      ctx.font = "800 20px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      ctx.fillText(formatRupiah(order.total), W - pad - 18, y + 24);
      ctx.textAlign = "left";
      y += 58;
    } else {
      y += 16;
    }

    // Payment Status Banner
    const isPaid = isGaransi || order.payment_status === "paid";
    roundRect(ctx, pad, y, innerW, 44, 10);
    ctx.fillStyle = isGaransi ? "#ede9fe" : isPaid ? "#ecfdf5" : "#fff7ed";
    ctx.fill();
    ctx.strokeStyle = isGaransi ? "#c4b5fd" : isPaid ? "#a7f3d0" : "#fed7aa";
    ctx.stroke();
    ctx.fillStyle = isGaransi ? "#5b21b6" : isPaid ? "#065f46" : "#9a3412";
    ctx.font = "700 14px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    const payLabel = isGaransi
      ? "GRATIS — GARANSI BERSIH (Pencucian ulang & antar-jemput tanpa biaya tambahan)"
      : isPaid
      ? `LUNAS — Pembayaran diterima via ${(order.payment_method || "").toUpperCase()}`
      : `BELUM BAYAR — Bayar penuh saat karpet ${isPickup ? "diantar" : "diambil"} (Cash / Transfer / QRIS)`;
    ctx.fillText(payLabel, pad + 16, y + 27);
    y += 60;

    // Bank Accounts / QRIS if set
    if (bankCount > 0 || qrisImg) {
      roundRect(ctx, pad, y, innerW, 128, 12);
      ctx.fillStyle = "#f8fafc";
      ctx.fill();
      ctx.strokeStyle = "#e2e8f0";
      ctx.stroke();

      ctx.fillStyle = "#07172e";
      ctx.font = "700 13px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      ctx.fillText("INFO PEMBAYARAN TRANSFER / QRIS", pad + 18, y + 26);

      if (bankCount > 0) {
        ctx.font = "500 14px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
        ctx.fillStyle = "#334155";
        biz.bankAccounts.slice(0, 3).forEach((b, i) => {
          ctx.fillText(`${b.bank}: ${b.number} a.n. ${b.holder}`, pad + 18, y + 52 + i * 24);
        });
      }
      if (qrisImg) {
        ctx.drawImage(qrisImg, W - pad - 116, y + 14, 100, 100);
      }
      y += 144;
    }

    // Warranty & Review Promo Boxes
    const boxW = (innerW - 18) / 2;
    roundRect(ctx, pad, y, boxW, 96, 12);
    ctx.fillStyle = "#eff6ff";
    ctx.fill();
    ctx.strokeStyle = "#bfdbfe";
    ctx.stroke();

    ctx.fillStyle = "#1d4ed8";
    ctx.font = "700 14px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText("GARANSI BERSIH", pad + 16, y + 26);
    ctx.fillStyle = "#1e3a8a";
    ctx.font = "400 13px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    wrapLines(ctx, biz.warrantyText, boxW - 32)
      .slice(0, 3)
      .forEach((l, i) => ctx.fillText(l, pad + 16, y + 48 + i * 18));

    const bx2 = pad + boxW + 18;
    roundRect(ctx, bx2, y, boxW, 96, 12);
    ctx.fillStyle = "#fefce8";
    ctx.fill();
    ctx.strokeStyle = "#fde68a";
    ctx.stroke();

    ctx.fillStyle = "#a16207";
    ctx.font = "700 14px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText("DISKON 10% REVIEW GOOGLE MAPS", bx2 + 16, y + 26);
    ctx.fillStyle = "#713f12";
    ctx.font = "400 13px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    wrapLines(ctx, biz.reviewPromoText, boxW - 32)
      .slice(0, 3)
      .forEach((l, i) => ctx.fillText(l, bx2 + 16, y + 48 + i * 18));

    y += 118;

    // Footer
    ctx.fillStyle = "#64748b";
    ctx.font = "500 13px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(`Terima kasih telah mempercayakan karpet Anda kepada ${biz.name}`, pad, y + 14);
    ctx.textAlign = "right";
    ctx.fillStyle = "#155eef";
    ctx.font = "700 13px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(biz.social, W - pad, y + 14);
    ctx.textAlign = "left";

    const finalH = y + 36;
    const outCanvas = document.createElement("canvas");
    outCanvas.width = W * scale;
    outCanvas.height = finalH * scale;
    const outCtx = outCanvas.getContext("2d");
    outCtx.drawImage(canvas, 0, 0, W * scale, finalH * scale, 0, 0, W * scale, finalH * scale);

    return new Promise((resolve) => {
      outCanvas.toBlob((blob) => resolve(blob), "image/png", 1.0);
    });
  }

  async function downloadPng(order, settings) {
    const blob = await generatePngBlob(order, settings);
    if (!blob) return false;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Nota-${order.order_number}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  }

  async function sharePng(order, settings) {
    const blob = await generatePngBlob(order, settings);
    if (!blob) return false;
    const file = new File([blob], `Nota-${order.order_number}.png`, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: `Nota ${order.order_number} — ${settings.business.name}`,
        text: `Nota Digital Cuci Karpet Bangka (${order.order_number})`,
        files: [file],
      });
      return "shared";
    }
    await downloadPng(order, settings);
    return "downloaded";
  }

  function isMobileDevice() {
    return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
  }

  async function preparePngFile(order, settings) {
    const blob = await generatePngBlob(order, settings);
    if (!blob) return null;
    const filename = `Nota-${order.order_number}.png`;
    const file = new File([blob], filename, { type: "image/png" });
    return { blob, file, filename };
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  // Accepts optional pre-generated { blob, file, filename } so navigator.share()
  // executes SYNCHRONOUSLY inside the user's tap gesture on Android APK/Chrome!
  async function sendImageToWA(order, settings, captionText = "", prebuilt = null) {
    const ready = prebuilt || (await preparePngFile(order, settings));
    if (!ready || !ready.blob) return { method: "failed" };

    const { blob, file, filename } = ready;

    // 1. Di HP (Android APK / Chrome / iPhone): langsung share GAMBAR PNG + sapaan ke WhatsApp Business!
    if (isMobileDevice() && typeof navigator.share === "function") {
      // Try files + text together first (supported on Android Chrome / TWA + WhatsApp Business)
      const shareBoth = captionText
        ? { title: `Nota ${order.order_number}`, text: captionText, files: [file] }
        : { title: `Nota ${order.order_number}`, files: [file] };

      const canShareFiles =
        typeof navigator.canShare !== "function" ||
        navigator.canShare({ files: [file] }) ||
        navigator.canShare(shareBoth);

      if (canShareFiles) {
        try {
          await navigator.share(shareBoth);
          return { method: "shared" };
        } catch (err) {
          if (err && err.name === "AbortError") return { method: "cancelled" };
          // Some older Android builds reject files + text together -> copy text & share file only
          try {
            if (captionText && navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(captionText).catch(() => {});
            }
            await navigator.share({ files: [file] });
            return { method: "shared_file_only" };
          } catch (err2) {
            if (err2 && err2.name === "AbortError") return { method: "cancelled" };
          }
        }
      }

      // Mobile fallback if WebView blocks Web Share API: download PNG image + open WA with caption
      triggerBlobDownload(blob, filename);
      return { method: "downloaded" };
    }

    // 2. Di PC / Laptop: salin Gambar Nota PNG langsung ke Clipboard (siap Cmd+V / Ctrl+V di chat WA)
    let copied = false;
    if (navigator.clipboard && window.ClipboardItem) {
      try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        copied = true;
      } catch (_) {
        copied = false;
      }
    }

    if (!copied) {
      triggerBlobDownload(blob, filename);
    }

    return { method: copied ? "clipboard" : "downloaded" };
  }

  return {
    renderHtml,
    downloadPng,
    sharePng,
    preparePngFile,
    sendImageToWA,
  };
})();
