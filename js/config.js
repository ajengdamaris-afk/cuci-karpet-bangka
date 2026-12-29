/* ==========================================================================
   CUCI KARPET BANGKA — Shared Constants, Status Pipelines & WA Templates
   ========================================================================== */

const CKB_CONFIG = {
  APP_NAME: "Cuci Karpet Bangka",
  SLA_DAYS: 7,

  // Skema A: Antar-Jemput (Pickup & Delivery)
  PICKUP_STEPS: [
    { key: "menunggu_jemput", label: "Menunggu Jemput", short: "Jemput", color: "amber" },
    { key: "dijemput", label: "Dijemput Kurir", short: "Dijemput", color: "sky" },
    { key: "proses_cuci", label: "Diukur & Proses Cuci", short: "Ukur & Cuci", color: "blue" },
    { key: "pengeringan", label: "Pengeringan", short: "Keringkan", color: "indigo" },
    { key: "siap_antar", label: "Siap Antar", short: "Siap Antar", color: "teal" },
    { key: "sedang_diantar", label: "Sedang Diantar", short: "Diantar", color: "cyan" },
    { key: "selesai", label: "Selesai", short: "Selesai", color: "green" },
  ],

  // Skema B: Pelanggan Antar ke Lokasi (Drop-off)
  DROPOFF_STEPS: [
    { key: "diterima", label: "Diterima di Lokasi", short: "Diterima", color: "sky" },
    { key: "proses_cuci", label: "Diukur & Proses Cuci", short: "Ukur & Cuci", color: "blue" },
    { key: "pengeringan", label: "Pengeringan", short: "Keringkan", color: "indigo" },
    { key: "siap_diambil", label: "Siap Diambil", short: "Siap Diambil", color: "teal" },
    { key: "selesai", label: "Selesai", short: "Selesai", color: "green" },
  ],

  WARRANTY_STEP: {
    key: "garansi_cuci_ulang",
    label: "Cuci Ulang Garansi",
    short: "Garansi",
    color: "purple",
  },

  PAYMENT_METHODS: [
    { key: "cash", label: "Cash (Tunai)" },
    { key: "transfer", label: "Transfer Bank" },
    { key: "qris", label: "QRIS" },
  ],

  DEFAULT_SETTINGS: {
    business: {
      name: "Cuci Karpet Bangka",
      tagline: "Spesialis Cuci Karpet",
      address: "Jl. Hotel Ranggi No.9A, Air Salemba, Pangkal Pinang",
      phone: "6285168869606",
      phoneDisplay: "+62 851-6886-9606",
      social: "@cucikarpetbangka",
      slaDays: 7,
      warrantyText: "Garansi Bersih: Kurang bersih? Kami cuci ulang GRATIS!",
      reviewPromoText:
        "Puas sama hasilnya? Tulis review 'Cuci karpet bangka' di Google Maps & kirim screenshot ke WA untuk Diskon 10% pencucian berikutnya!",
      bankAccounts: [],
      qrisImage: "",
      qrisNote: "",
    },
    shipping: {
      outsideMinOrder: 150000,
      outsideFee: 20000,
      freeAreaLabel: "Wilayah Pangkal Pinang (Gratis Antar-Jemput)",
      outsideAreaLabel: "Luar Pangkal Pinang (Min. Order / Ongkir)",
    },
    security: {
      pinEnabled: true,
      pin: "1234",
      pinIsDefault: true,
    },
    catalog: [
      {
        id: "cat-standar",
        name: "Karpet Standar / Tipis",
        mode: "sqm",
        price: 15000,
        unit: "m²",
        desc: "Karpet tipis, lantai datar, bahan standar",
      },
      {
        id: "cat-bulu",
        name: "Karpet Bulu / Shaggy / Tebal",
        mode: "sqm",
        price: 20000,
        unit: "m²",
        desc: "Karpet bulu panjang, lembut, atau tebal",
      },
      {
        id: "cat-permadani",
        name: "Karpet Permadani / Turki / Persia",
        mode: "sqm",
        price: 25000,
        unit: "m²",
        desc: "Perawatan ekstra lembut untuk serat halus",
      },
      {
        id: "cat-masjid",
        name: "Karpet Masjid / Mushola",
        mode: "sqm",
        price: 12000,
        unit: "m²",
        desc: "Harga khusus karpet sajadah roll masjid",
      },
      {
        id: "cat-kantor",
        name: "Karpet Kantor / Roll",
        mode: "sqm",
        price: 18000,
        unit: "m²",
        desc: "Karpet tile / roll ruangan kantor",
      },
      {
        id: "cat-size-s",
        name: "Ukuran Standar S (≤ 100×150 cm)",
        mode: "unit",
        price: 35000,
        unit: "pcs",
        desc: "Tarif satuan ukuran kecil",
      },
      {
        id: "cat-size-m",
        name: "Ukuran Standar M (150×200 cm)",
        mode: "unit",
        price: 60000,
        unit: "pcs",
        desc: "Tarif satuan ukuran sedang",
      },
      {
        id: "cat-size-l",
        name: "Ukuran Standar L (200×300 cm)",
        mode: "unit",
        price: 105000,
        unit: "pcs",
        desc: "Tarif satuan ukuran besar",
      },
      {
        id: "cat-size-xl",
        name: "Ukuran Standar XL (≥ 250×350 cm)",
        mode: "unit",
        price: 150000,
        unit: "pcs",
        desc: "Tarif satuan ukuran jumbo",
      },
    ],
  },
};

function getStepsForOrder(orderType) {
  return orderType === "dropoff" ? CKB_CONFIG.DROPOFF_STEPS : CKB_CONFIG.PICKUP_STEPS;
}

function getStatusMeta(statusKey, orderType = "pickup") {
  if (statusKey === CKB_CONFIG.WARRANTY_STEP.key) return CKB_CONFIG.WARRANTY_STEP;
  const all = [...CKB_CONFIG.PICKUP_STEPS, ...CKB_CONFIG.DROPOFF_STEPS];
  const found = all.find((s) => s.key === statusKey);
  return found || { key: statusKey, label: statusKey, short: statusKey, color: "slate" };
}

function formatRupiah(num) {
  const n = Math.round(Number(num) || 0);
  return "Rp " + n.toLocaleString("id-ID");
}

function formatDateID(dateStr, includeTime = false) {
  if (!dateStr) return "-";
  const d = new Date(dateStr.length === 10 ? dateStr + "T00:00:00" : dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const opts = { day: "numeric", month: "short", year: "numeric" };
  if (includeTime) {
    opts.hour = "2-digit";
    opts.minute = "2-digit";
  }
  return d.toLocaleDateString("id-ID", opts);
}

function normalizePhoneWA(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) return "62" + digits.slice(1);
  if (digits.startsWith("8")) return "62" + digits;
  return digits;
}

function formatPhoneDisplay(phone) {
  const wa = normalizePhoneWA(phone);
  if (!wa) return "-";
  if (wa.startsWith("62")) {
    const rest = wa.slice(2);
    return "+62 " + rest.replace(/(\d{3})(\d{4})(\d+)/, "$1-$2-$3");
  }
  return "+" + wa;
}

function todayStr(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function calcOrderDuration(order, slaDays = 7) {
  if (order.status === "selesai") {
    return { days: 0, sla: slaDays, level: "done", label: "Selesai" };
  }
  const startRaw = order.received_at || order.created_at;
  if (!startRaw) return { days: 0, sla: slaDays, level: "ok", label: "Baru masuk" };
  const start = new Date(startRaw);
  const now = new Date();
  const diffMs = now.getTime() - start.getTime();
  const days = Math.max(1, Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1);
  const remaining = slaDays - days;
  if (days > slaDays) {
    return {
      days,
      sla: slaDays,
      level: "danger",
      label: `Hari ke-${days}/${slaDays} (Lewat ${days - slaDays} hari!)`,
      shortLabel: `Lewat ${days - slaDays} hr`,
      pct: 100,
    };
  }
  if (remaining <= 1) {
    return {
      days,
      sla: slaDays,
      level: "warn",
      label: `Hari ke-${days}/${slaDays} (${remaining === 0 ? "Tenggat Hari Ini" : "H-1 Tenggat"})`,
      shortLabel: `Hari ${days}/${slaDays}`,
      pct: Math.min(100, Math.round((days / slaDays) * 100)),
    };
  }
  return {
    days,
    sla: slaDays,
    level: "ok",
    label: `Hari ke-${days}/${slaDays}`,
    shortLabel: `Hari ${days}/${slaDays}`,
    pct: Math.min(100, Math.round((days / slaDays) * 100)),
  };
}

function buildWALink(phone, message) {
  const wa = normalizePhoneWA(phone);
  if (!wa) return "#";
  return `https://wa.me/${wa}?text=${encodeURIComponent(message)}`;
}

const WA_TEMPLATES = {
  kurirJemput(order, biz) {
    const jam = order.pickup_time ? ` pukul ${order.pickup_time}` : "";
    const tgl = order.pickup_date ? ` (${formatDateID(order.pickup_date)})` : "";
    return (
      `Halo Kak ${order.customer_name} 👋\n` +
      `Saya kurir dari *${biz.name}*.\n\n` +
      `Izin konfirmasi penjemputan karpet${tgl}${jam} ke alamat:\n` +
      `📍 ${order.customer_address || "-"}\n` +
      (order.customer_landmark ? `Patokan: ${order.customer_landmark}\n` : "") +
      `\nApakah sudah bisa kami meluncur sekarang, Kak? Terima kasih 🙏`
    );
  },

  kurirAntar(order, biz) {
    const jam = order.delivery_time ? ` pukul ${order.delivery_time}` : "";
    const tagihan =
      order.payment_status === "paid"
        ? "✅ Status Pembayaran: *LUNAS*"
        : `💳 Total Tagihan: *${formatRupiah(order.total)}* (bayar saat diantar — bisa Cash / Transfer / QRIS)`;
    return (
      `Halo Kak ${order.customer_name} 👋\n` +
      `Saya kurir dari *${biz.name}*.\n\n` +
      `Kabar baik! Karpet Kakak (*Nota ${order.order_number}*) sudah selesai dicuci, bersih, wangi, dan siap kami antar hari ini${jam}.\n\n` +
      `${tagihan}\n` +
      `📍 Alamat: ${order.customer_address || "-"}\n\n` +
      `Apakah ada orang di rumah sekarang agar bisa kami antar, Kak? Terima kasih 🙏`
    );
  },

  siapDiambil(order, biz) {
    const tagihan =
      order.payment_status === "paid"
        ? "✅ Status Pembayaran: *LUNAS*"
        : `💳 Total Tagihan: *${formatRupiah(order.total)}* (bisa Cash / Transfer / QRIS saat pengambilan)`;
    return (
      `Halo Kak ${order.customer_name} 👋\n` +
      `Kabar baik dari *${biz.name}*!\n\n` +
      `Karpet Kakak dengan nomor nota *${order.order_number}* sudah *SELESAI*, bersih, kering sempurna, dan wangi — *sudah bisa diambil* di tempat kami:\n\n` +
      `📍 ${biz.address}\n` +
      `${tagihan}\n\n` +
      `Ditunggu kedatangannya ya Kak. Jika ada kendala atau butuh bantuan, langsung balas pesan ini. Terima kasih 🙏✨`
    );
  },

  notaDigital(order, biz) {
    const lines = [
      `*NOTA DIGITAL — ${biz.name.toUpperCase()}*`,
      `_${biz.tagline}_`,
      `📍 ${biz.address}`,
      `📱 WA: ${biz.phoneDisplay} | ${biz.social}`,
      `────────────────────────`,
      `No. Nota : *${order.order_number}*`,
      `Tanggal  : ${formatDateID(order.received_at || order.created_at)}`,
      `Est. Selesai : *${formatDateID(order.due_date)}* (${biz.slaDays || 7} hari)`,
      `Layanan  : ${order.order_type === "pickup" ? "Antar-Jemput" : "Antar Sendiri ke Lokasi"}`,
      `Pelanggan: *${order.customer_name}*`,
      `────────────────────────`,
      `*Rincian Karpet:*`,
    ];

    if (order.is_measured && order.items && order.items.length > 0) {
      order.items.forEach((it, idx) => {
        const spec =
          it.mode === "sqm"
            ? `${it.length}m × ${it.width}m (${Number(it.area).toFixed(2)} m²)${it.qty > 1 ? ` × ${it.qty} pcs` : ""}`
            : `${it.qty} pcs`;
        lines.push(`${idx + 1}. ${it.name}`);
        lines.push(`   ${spec} = *${formatRupiah(it.subtotal)}*`);
        if (it.note) lines.push(`   Catatan: ${it.note}`);
      });
      lines.push(`────────────────────────`);
      lines.push(`Subtotal : ${formatRupiah(order.subtotal)}`);
      if (order.discount_gmaps && order.discount_gmaps_amount > 0) {
        lines.push(`Diskon Review GMaps (10%) : -${formatRupiah(order.discount_gmaps_amount)}`);
      }
      if (order.discount_manual > 0) {
        lines.push(`Diskon Tambahan : -${formatRupiah(order.discount_manual)}`);
      }
      if (order.order_type === "pickup") {
        lines.push(
          `Ongkir (${order.area === "luar_pangkalpinang" ? "Luar Pangkal Pinang" : "Pangkal Pinang"}) : ${
            order.delivery_fee > 0 ? formatRupiah(order.delivery_fee) : "GRATIS"
          }`
        );
      }
      lines.push(`*TOTAL BAYAR : ${formatRupiah(order.total)}*`);
    } else {
      lines.push(`• Estimasi ${order.estimated_carpet_count || 1} karpet`);
      lines.push(`• _Harga akan diinformasikan setelah karpet diukur di workshop._`);
    }

    lines.push(`────────────────────────`);
    if (order.payment_status === "paid") {
      const mLabel =
        (CKB_CONFIG.PAYMENT_METHODS.find((m) => m.key === order.payment_method) || {}).label ||
        order.payment_method;
      lines.push(`Status Bayar : ✅ *LUNAS* (${mLabel})`);
    } else {
      lines.push(
        `Status Bayar : ⏳ *BELUM BAYAR* (${
          order.order_type === "pickup" ? "Bayar penuh saat karpet diantar" : "Bayar penuh saat karpet diambil"
        } — Cash / Transfer / QRIS)`
      );
    }

    if (biz.bankAccounts && biz.bankAccounts.length > 0) {
      lines.push(``);
      lines.push(`*Info Rekening Transfer:*`);
      biz.bankAccounts.forEach((acc) => {
        lines.push(`• ${acc.bank}: ${acc.number} a.n. ${acc.holder}`);
      });
    }

    lines.push(`────────────────────────`);
    lines.push(`🛡️ ${biz.warrantyText}`);
    lines.push(`⭐ ${biz.reviewPromoText}`);
    lines.push(`\nTerima kasih telah mempercayakan karpet Anda kepada *${biz.name}*! 🙏`);

    return lines.join("\n");
  },
};
