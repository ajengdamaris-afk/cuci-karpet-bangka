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
      waApp: "business",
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

function isAndroidDevice() {
  return /Android/i.test(navigator.userAgent || "");
}

function buildWALink(phone, message = "", waAppPref = "business") {
  const wa = normalizePhoneWA(phone);
  if (!wa) return "#";
  const hasMsg = Boolean(String(message || "").trim());
  const encoded = hasMsg ? encodeURIComponent(message) : "";
  const query = hasMsg ? `phone=${wa}&text=${encoded}` : `phone=${wa}`;
  // api.whatsapp.com/send avoids wa.me double-redirect UTF-8 issues on Windows/Mac PC
  const webUrl = `https://api.whatsapp.com/send?${query}`;

  // On Android devices, force WhatsApp Business (com.whatsapp.w4b) when preferred,
  // with automatic fallback to api.whatsapp.com if WA Business is not installed.
  if (isAndroidDevice() && waAppPref === "business") {
    return `intent://send?${query}#Intent;scheme=whatsapp;package=com.whatsapp.w4b;S.browser_fallback_url=${encodeURIComponent(
      webUrl
    )};end`;
  }
  return webUrl;
}

function getShortTagCode(order) {
  const num = String(order?.order_number || "");
  const isGaransi = Boolean(order?.is_warranty_order) || num.startsWith("GRN-");
  const m = num.match(/^(?:CKB|GRN)-\d{4}\d{2}(\d{2})-(\d+)$/i);
  if (m) {
    const day = m[1];
    const seq = String(parseInt(m[2], 10)).padStart(2, "0");
    return `${isGaransi ? "G" : ""}${day}-${seq}`;
  }
  const fallback = num.replace(/[^A-Z0-9]/gi, "").slice(-4) || "0001";
  return `${isGaransi ? "G" : ""}${fallback}`;
}

function getShortCustomerName(fullName) {
  let clean = String(fullName || "")
    .trim()
    .replace(/^(ibu|bpk\.?|bapak|pak|bu|kakak|kak|mas|mbak|mba|bang|om|tante|sdr\.?|sdri\.?|pengurus)\s+/i, "")
    .trim();
  if (!clean) clean = String(fullName || "PELANGGAN").trim();
  const words = clean.split(/\s+/);
  const keepTwo = /^(mushola|musala|masjid|toko|kantor|hotel|klinik|rs|ruko|yayasan|pt|cv|pondok)$/i.test(words[0]);
  const picked = keepTwo && words.length > 1 ? `${words[0]} ${words[1]}` : words[0];
  return picked.toUpperCase().slice(0, 18);
}

function getCarpetTags(order) {
  const tagCode = getShortTagCode(order);
  const shortName = getShortCustomerName(order.customer_name);
  const isGaransi = Boolean(order.is_warranty_order);
  const isPickup = order.order_type === "pickup";

  const tieColor = isGaransi
    ? { name: "UNGU / MERAH", hex: "#7c3aed", bg: "#ede9fe", label: "Garansi Cuci Ulang" }
    : isPickup
    ? { name: "BIRU", hex: "#155eef", bg: "#dbeafe", label: "Antar-Jemput" }
    : { name: "HIJAU", hex: "#059669", bg: "#d1fae5", label: "Datang Langsung" };

  const expanded = [];
  if (order.items && order.items.length > 0) {
    order.items.forEach((it) => {
      const qty = Math.max(1, parseInt(it.qty, 10) || 1);
      const sizeText =
        it.mode === "sqm"
          ? `${it.length}×${it.width}m (${Number(it.area).toFixed(2)}m²)`
          : "Ukuran Standar";
      for (let q = 0; q < qty; q++) {
        expanded.push({
          itemName: it.name,
          sizeText,
          note: it.note || "",
        });
      }
    });
  } else {
    const est = Math.max(1, parseInt(order.estimated_carpet_count, 10) || 1);
    for (let i = 0; i < est; i++) {
      expanded.push({
        itemName: "Karpet (Menunggu Ukur)",
        sizeText: "-",
        note: "",
      });
    }
  }

  const total = expanded.length;
  return expanded.map((entry, idx) => {
    const pieceLabel = `${idx + 1}/${total}`;
    return {
      tagCode,
      shortName,
      pieceLabel,
      totalPieces: total,
      fullTag: `${tagCode} (${pieceLabel}) - ${shortName}`,
      itemName: entry.itemName,
      sizeText: entry.sizeText,
      note: entry.note,
      tieColor,
    };
  });
}

// Clean plain-text WhatsApp templates (zero 4-byte emojis so PC WhatsApp Web/Desktop never shows broken boxes!)
const WA_TEMPLATES = {
  kurirJemput(order, biz) {
    const jam = order.pickup_time ? ` pukul ${order.pickup_time}` : "";
    const tgl = order.pickup_date ? ` (${formatDateID(order.pickup_date)})` : "";
    const isGaransi = Boolean(order.is_warranty_order);
    const tagCode = getShortTagCode(order);
    return (
      `Halo Kak ${order.customer_name},\n` +
      `Saya kurir dari *${biz.name}*.\n\n` +
      (isGaransi
        ? `Izin konfirmasi penjemputan *Cuci Ulang Garansi Bersih (GRATIS)*${tgl}${jam}` +
          (order.warranty_reason ? ` untuk keluhan _"${order.warranty_reason}"_` : "") +
          `:\n`
        : `Izin konfirmasi penjemputan karpet${tgl}${jam}:\n`) +
      `- Kode Tag: *${tagCode}*\n` +
      `- Alamat: ${order.customer_address || "-"}\n` +
      (order.customer_landmark ? `- Patokan: ${order.customer_landmark}\n` : "") +
      `\nApakah sudah bisa kami meluncur sekarang, Kak? Terima kasih.`
    );
  },

  kurirAntar(order, biz) {
    const jam = order.delivery_time ? ` pukul ${order.delivery_time}` : "";
    const isGaransi = Boolean(order.is_warranty_order);
    const tagCode = getShortTagCode(order);
    const tagihan = isGaransi
      ? "- Status: *GARANSI CUCI ULANG - GRATIS (Rp 0)*"
      : order.payment_status === "paid"
      ? "- Status Pembayaran: *LUNAS*"
      : `- Total Tagihan: *${formatRupiah(order.total)}* (bayar saat diantar - Cash / Transfer / QRIS)`;
    return (
      `Halo Kak ${order.customer_name},\n` +
      `Saya kurir dari *${biz.name}*.\n\n` +
      (isGaransi
        ? `Kabar baik! Karpet Kakak (Kode *${tagCode}* / *${order.order_number}*) sudah selesai kami *cuci ulang (Garansi Bersih)*, kini bersih, segar, dan siap kami antar hari ini${jam}.\n\n`
        : `Kabar baik! Karpet Kakak (Kode *${tagCode}* / Nota *${order.order_number}*) sudah selesai dicuci, bersih, wangi, dan siap kami antar hari ini${jam}.\n\n`) +
      `${tagihan}\n` +
      `- Alamat: ${order.customer_address || "-"}\n\n` +
      `Apakah ada orang di rumah sekarang agar bisa kami antar, Kak? Terima kasih.`
    );
  },

  siapDiambil(order, biz) {
    const isGaransi = Boolean(order.is_warranty_order);
    const tagCode = getShortTagCode(order);
    const tagihan = isGaransi
      ? "- Status: *GARANSI CUCI ULANG - GRATIS (Rp 0)*"
      : order.payment_status === "paid"
      ? "- Status Pembayaran: *LUNAS*"
      : `- Total Tagihan: *${formatRupiah(order.total)}* (bisa Cash / Transfer / QRIS saat pengambilan)`;
    return (
      `Halo Kak ${order.customer_name},\n` +
      `Kabar baik dari *${biz.name}*!\n\n` +
      (isGaransi
        ? `Karpet Kakak (Kode *${tagCode}* / *${order.order_number}*) sudah selesai kami *cuci ulang (Garansi Bersih)*, kering sempurna, segar, dan *sudah bisa diambil gratis* di tempat kami:\n\n`
        : `Karpet Kakak dengan kode *${tagCode}* (Nota *${order.order_number}*) sudah *SELESAI*, bersih, kering sempurna, dan wangi - *sudah bisa diambil* di tempat kami:\n\n`) +
      `- Lokasi: ${biz.address}\n` +
      `${tagihan}\n\n` +
      `Ditunggu kedatangannya ya Kak. Jika ada kendala atau butuh bantuan, langsung balas pesan ini. Terima kasih.`
    );
  },

  pengantarNota(order, biz) {
    const tagCode = getShortTagCode(order);
    const isGaransi = Boolean(order.is_warranty_order);
    if (isGaransi) {
      return (
        `Halo Kak ${order.customer_name},\n` +
        `Berikut kami kirimkan Nota *Garansi Cuci Ulang (GRATIS - Rp 0)* dari *${biz.name}* ` +
        `(Kode Tag: *${tagCode}* / No. Nota: *${order.order_number}*).\n\n` +
        `Terima kasih, kami pastikan karpet Kakak dicuci ulang hingga bersih dan segar kembali!`
      );
    }
    const estLine = order.due_date
      ? `Estimasi pengerjaan ${biz.slaDays || 7} hari (perkiraan selesai: *${formatDateID(order.due_date)}*).`
      : `Estimasi pengerjaan ${biz.slaDays || 7} hari.`;
    return (
      `Halo Kak ${order.customer_name},\n` +
      `Berikut kami kirimkan Nota Digital cuci karpet dari *${biz.name}* ` +
      `(Kode Tag: *${tagCode}* / No. Nota: *${order.order_number}*).\n\n` +
      `${estLine}\n` +
      `Terima kasih telah mempercayakan karpetnya kepada kami!`
    );
  },

  notaDigital(order, biz) {
    const isGaransi = Boolean(order.is_warranty_order);
    const tagCode = getShortTagCode(order);
    const lines = [
      `Halo Kak ${order.customer_name},`,
      isGaransi
        ? `Berikut *Nota Garansi Cuci Ulang (GRATIS - Rp 0)* dari *${biz.name}*:`
        : `Berikut *Nota Digital* cuci karpet dari *${biz.name}*:`,
      ``,
      `*${biz.name.toUpperCase()}*`,
      `_${biz.tagline}_`,
      `Alamat: ${biz.address}`,
      `WA: ${biz.phoneDisplay} | ${biz.social}`,
      `--------------------------------`,
      `Kode Tag : *${tagCode}*`,
      `No. Nota : *${order.order_number}*`,
      `Tanggal  : ${formatDateID(order.received_at || order.created_at)}`,
      `Est. Selesai : *${formatDateID(order.due_date)}* (${biz.slaDays || 7} hari)`,
      `Layanan  : ${order.order_type === "pickup" ? "Antar-Jemput" : "Antar Sendiri ke Lokasi"}`,
      `Pelanggan: *${order.customer_name}*`,
    ];

    if (isGaransi) {
      if (order.warranty_ref_order) lines.push(`Ref. Nota Asal : ${order.warranty_ref_order}`);
      if (order.warranty_reason) lines.push(`Keluhan/Alasan : _${order.warranty_reason}_`);
    }

    lines.push(`--------------------------------`);
    lines.push(`*Rincian Karpet:*`);

    if (order.items && order.items.length > 0) {
      order.items.forEach((it, idx) => {
        const spec =
          it.mode === "sqm"
            ? `${it.length}m x ${it.width}m (${Number(it.area).toFixed(2)} m2)${it.qty > 1 ? ` x ${it.qty} pcs` : ""}`
            : `${it.qty} pcs`;
        lines.push(`${idx + 1}. ${it.name}`);
        lines.push(
          isGaransi
            ? `   ${spec} = *GRATIS (Garansi)*`
            : `   ${spec} = *${formatRupiah(it.subtotal)}*`
        );
        if (it.note) lines.push(`   Catatan: ${it.note}`);
      });
    } else {
      lines.push(`- Estimasi ${order.estimated_carpet_count || 1} karpet`);
      if (!isGaransi) {
        lines.push(`- _Harga akan diinformasikan setelah karpet diukur di workshop._`);
      }
    }

    if (isGaransi) {
      lines.push(`--------------------------------`);
      lines.push(`*TOTAL BAYAR : Rp 0 (GRATIS - GARANSI BERSIH)*`);
      lines.push(`Status : *KLAIM GARANSI CUCI ULANG (TANPA BIAYA)*`);
    } else if (order.is_measured && order.items && order.items.length > 0) {
      lines.push(`--------------------------------`);
      lines.push(`Subtotal : ${formatRupiah(order.subtotal)}`);
      if (order.discount_gmaps && order.discount_gmaps_amount > 0) {
        lines.push(`Diskon Review GMaps (10%) : -${formatRupiah(order.discount_gmaps_amount)}`);
      }
      if (order.discount_percent > 0 && order.discount_percent_amount > 0) {
        const lbl = order.discount_label || "Diskon Khusus";
        lines.push(`${lbl} (${order.discount_percent}%) : -${formatRupiah(order.discount_percent_amount)}`);
      }
      if (order.discount_nominal > 0) {
        lines.push(`Diskon Tambahan : -${formatRupiah(order.discount_nominal)}`);
      } else if (!order.discount_percent && order.discount_manual > 0) {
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
      lines.push(`--------------------------------`);
      if (order.payment_status === "paid") {
        const mLabel =
          (CKB_CONFIG.PAYMENT_METHODS.find((m) => m.key === order.payment_method) || {}).label ||
          order.payment_method;
        lines.push(`Status Bayar : *LUNAS* (${mLabel})`);
      } else {
        lines.push(
          `Status Bayar : *BELUM BAYAR* (${
            order.order_type === "pickup" ? "Bayar penuh saat karpet diantar" : "Bayar penuh saat karpet diambil"
          } - Cash / Transfer / QRIS)`
        );
      }

      if (biz.bankAccounts && biz.bankAccounts.length > 0) {
        lines.push(``);
        lines.push(`*Info Rekening Transfer:*`);
        biz.bankAccounts.forEach((acc) => {
          lines.push(`- ${acc.bank}: ${acc.number} a.n. ${acc.holder}`);
        });
      }
    } else {
      lines.push(`--------------------------------`);
      lines.push(`Status Bayar : *BELUM BAYAR* (Menunggu pengukuran)`);
    }

    lines.push(`--------------------------------`);
    lines.push(`[GARANSI] ${biz.warrantyText}`);
    if (!isGaransi) {
      lines.push(`[PROMO] ${biz.reviewPromoText}`);
    }
    lines.push(`\nTerima kasih telah mempercayakan karpet Anda kepada *${biz.name}*!`);

    return lines.join("\n");
  },
};
