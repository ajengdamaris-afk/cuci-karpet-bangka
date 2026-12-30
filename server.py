#!/usr/bin/env python3
"""
Cuci Karpet Bangka — Local Operational Server & SQLite REST API
Zero external dependencies (Python 3 stdlib only).
Serves the SPA from ./public and persists all operational data in ./data/cucikarpet.db.
"""

import json
import os
import sqlite3
import sys
import urllib.parse
from datetime import datetime, timedelta
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PUBLIC_DIR = os.path.join(BASE_DIR, "public")
DATA_DIR = os.path.join(BASE_DIR, "data")
DB_PATH = os.path.join(DATA_DIR, "cucikarpet.db")

os.makedirs(DATA_DIR, exist_ok=True)


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db():
    conn = get_db()
    cur = conn.cursor()
    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS customers (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            phone TEXT NOT NULL,
            address TEXT DEFAULT '',
            landmark TEXT DEFAULT '',
            area TEXT DEFAULT 'pangkalpinang',
            shareloc_url TEXT DEFAULT '',
            shareloc_history TEXT DEFAULT '[]',
            notes TEXT DEFAULT '',
            gmaps_reviewed INTEGER DEFAULT 0,
            gmaps_discount_claimed INTEGER DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS orders (
            id TEXT PRIMARY KEY,
            order_number TEXT UNIQUE NOT NULL,
            customer_id TEXT NOT NULL,
            customer_name TEXT NOT NULL,
            customer_phone TEXT NOT NULL,
            customer_address TEXT DEFAULT '',
            customer_landmark TEXT DEFAULT '',
            shareloc_url TEXT DEFAULT '',
            area TEXT DEFAULT 'pangkalpinang',
            order_type TEXT NOT NULL,
            status TEXT NOT NULL,
            estimated_carpet_count INTEGER DEFAULT 1,
            pickup_date TEXT DEFAULT '',
            pickup_time TEXT DEFAULT '',
            delivery_date TEXT DEFAULT '',
            delivery_time TEXT DEFAULT '',
            received_at TEXT DEFAULT '',
            due_date TEXT DEFAULT '',
            completed_at TEXT DEFAULT '',
            items_json TEXT DEFAULT '[]',
            photos_json TEXT DEFAULT '[]',
            is_measured INTEGER DEFAULT 0,
            subtotal REAL DEFAULT 0,
            discount_gmaps INTEGER DEFAULT 0,
            discount_gmaps_amount REAL DEFAULT 0,
            discount_manual REAL DEFAULT 0,
            delivery_fee REAL DEFAULT 0,
            total REAL DEFAULT 0,
            payment_status TEXT DEFAULT 'unpaid',
            payment_method TEXT DEFAULT '',
            paid_amount REAL DEFAULT 0,
            paid_at TEXT DEFAULT '',
            notes TEXT DEFAULT '',
            warranty_count INTEGER DEFAULT 0,
            warranty_notes TEXT DEFAULT '',
            pickup_notified_at TEXT DEFAULT '',
            ready_notified_at TEXT DEFAULT '',
            status_history_json TEXT DEFAULT '[]',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
        );
        """
    )
    conn.commit()
    conn.close()


def now_iso():
    return datetime.now().isoformat(timespec="seconds")


def date_offset(days=0):
    return (datetime.now() + timedelta(days=days)).strftime("%Y-%m-%d")


def default_settings():
    return {
        "business": {
            "name": "Cuci Karpet Bangka",
            "tagline": "Spesialis Cuci Karpet",
            "address": "Jl. Hotel Ranggi No.9A, Air Salemba, Pangkal Pinang",
            "phone": "6285168869606",
            "phoneDisplay": "+62 851-6886-9606",
            "social": "@cucikarpetbangka",
            "slaDays": 7,
            "warrantyText": "Garansi Bersih: Kurang bersih? Kami cuci ulang GRATIS!",
            "reviewPromoText": "Puas sama hasilnya? Tulis review 'Cuci karpet bangka' di Google Maps & kirim screenshot ke WA untuk Diskon 10% pencucian berikutnya!",
            "bankAccounts": [],
            "qrisImage": "",
            "qrisNote": "",
        },
        "shipping": {
            "outsideMinOrder": 150000,
            "outsideFee": 20000,
            "freeAreaLabel": "Wilayah Pangkal Pinang (Gratis Antar-Jemput)",
            "outsideAreaLabel": "Luar Pangkal Pinang (Min. Order / Ongkir)",
        },
        "security": {
            "pinEnabled": True,
            "pin": "1234",
            "pinIsDefault": True,
        },
        "catalog": [
            {
                "id": "cat-standar",
                "name": "Karpet Standar / Tipis",
                "mode": "sqm",
                "price": 15000,
                "unit": "m²",
                "desc": "Karpet tipis, lantai datar, bahan standar",
            },
            {
                "id": "cat-bulu",
                "name": "Karpet Bulu / Shaggy / Tebal",
                "mode": "sqm",
                "price": 20000,
                "unit": "m²",
                "desc": "Karpet bulu panjang, lembut, atau tebal",
            },
            {
                "id": "cat-permadani",
                "name": "Karpet Permadani / Turki / Persia",
                "mode": "sqm",
                "price": 25000,
                "unit": "m²",
                "desc": "Perawatan ekstra lembut untuk serat halus",
            },
            {
                "id": "cat-masjid",
                "name": "Karpet Masjid / Mushola",
                "mode": "sqm",
                "price": 12000,
                "unit": "m²",
                "desc": "Harga khusus karpet sajadah roll masjid",
            },
            {
                "id": "cat-kantor",
                "name": "Karpet Kantor / Roll",
                "mode": "sqm",
                "price": 18000,
                "unit": "m²",
                "desc": "Karpet tile / roll ruangan kantor",
            },
            {
                "id": "cat-size-s",
                "name": "Ukuran Standar S (≤ 100×150 cm)",
                "mode": "unit",
                "price": 35000,
                "unit": "pcs",
                "desc": "Tarif satuan ukuran kecil",
            },
            {
                "id": "cat-size-m",
                "name": "Ukuran Standar M (150×200 cm)",
                "mode": "unit",
                "price": 60000,
                "unit": "pcs",
                "desc": "Tarif satuan ukuran sedang",
            },
            {
                "id": "cat-size-l",
                "name": "Ukuran Standar L (200×300 cm)",
                "mode": "unit",
                "price": 105000,
                "unit": "pcs",
                "desc": "Tarif satuan ukuran besar",
            },
            {
                "id": "cat-size-xl",
                "name": "Ukuran Standar XL (≥ 250×350 cm)",
                "mode": "unit",
                "price": 150000,
                "unit": "pcs",
                "desc": "Tarif satuan ukuran jumbo",
            },
        ],
    }


def seed_if_empty():
    conn = get_db()
    cur = conn.cursor()

    # Seed settings
    cur.execute("SELECT COUNT(*) as cnt FROM settings")
    if cur.fetchone()["cnt"] == 0:
        defaults = default_settings()
        ts = now_iso()
        for k, v in defaults.items():
            cur.execute(
                "INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)",
                (k, json.dumps(v, ensure_ascii=False), ts),
            )

    # Seed sample data only if no customers AND no orders AND not explicitly cleared
    cur.execute("SELECT value FROM settings WHERE key = '_seeded'")
    seeded_row = cur.fetchone()
    if not seeded_row:
        ts = now_iso()
        customers = [
            {
                "id": "cust-001",
                "name": "Ibu Rina Marlina",
                "phone": "6281278901122",
                "address": "Jl. Soekarno Hatta Gg. Melati No. 14, Bukit Intan, Pangkal Pinang",
                "landmark": "Rumah pagar abu-abu sebelah apotek",
                "area": "pangkalpinang",
                "shareloc_url": "https://maps.google.com/?q=-2.1316,106.1169",
                "shareloc_history": [
                    {
                        "url": "https://maps.google.com/?q=-2.1316,106.1169",
                        "label": "Rumah Bukit Intan",
                        "savedAt": date_offset(-20),
                    }
                ],
                "notes": "Suka wangi lembut, biasanya ada di rumah pagi/sore",
                "gmaps_reviewed": 1,
                "gmaps_discount_claimed": 0,
            },
            {
                "id": "cust-002",
                "name": "Bpk. Hendra Wijaya",
                "phone": "6285267892233",
                "address": "Perum Taman Kota Blok C No. 8, Air Salemba, Pangkal Pinang",
                "landmark": "Dekat masjid komplek, kanopi biru",
                "area": "pangkalpinang",
                "shareloc_url": "https://maps.google.com/?q=-2.1252,106.1088",
                "shareloc_history": [
                    {
                        "url": "https://maps.google.com/?q=-2.1252,106.1088",
                        "label": "Rumah Air Salemba",
                        "savedAt": date_offset(-10),
                    }
                ],
                "notes": "Pelanggan langganan rutin 3 bulan sekali",
                "gmaps_reviewed": 1,
                "gmaps_discount_claimed": 1,
            },
            {
                "id": "cust-003",
                "name": "Kak Dinda Pratiwi",
                "phone": "6282188993344",
                "address": "Jl. Depati Hamzah No. 27, Semabung Lama, Pangkal Pinang",
                "landmark": "Ruko cat putih lantai 2",
                "area": "pangkalpinang",
                "shareloc_url": "https://maps.google.com/?q=-2.1411,106.1221",
                "shareloc_history": [
                    {
                        "url": "https://maps.google.com/?q=-2.1411,106.1221",
                        "label": "Ruko Semabung",
                        "savedAt": date_offset(-6),
                    }
                ],
                "notes": "Punya anak kecil, minta bilas ekstra bersih",
                "gmaps_reviewed": 0,
                "gmaps_discount_claimed": 0,
            },
            {
                "id": "cust-004",
                "name": "Ibu Dewi Sartika",
                "phone": "6281377664455",
                "address": "Jl. Jenderal Sudirman No. 45, Sungailiat, Bangka",
                "landmark": "Depan Toko Roti Makmur",
                "area": "luar_pangkalpinang",
                "shareloc_url": "https://maps.google.com/?q=-1.8568,106.1197",
                "shareloc_history": [
                    {
                        "url": "https://maps.google.com/?q=-1.8568,106.1197",
                        "label": "Rumah Sungailiat",
                        "savedAt": date_offset(-3),
                    }
                ],
                "notes": "Luar Pangkal Pinang — konfirmasi minimal order / ongkir",
                "gmaps_reviewed": 0,
                "gmaps_discount_claimed": 0,
            },
            {
                "id": "cust-005",
                "name": "Pengurus Mushola Al-Ikhlas",
                "phone": "6285344556677",
                "address": "Jl. Kampung Keramat, Rangkui, Pangkal Pinang",
                "landmark": "Samping lapangan warga",
                "area": "pangkalpinang",
                "shareloc_url": "https://maps.google.com/?q=-2.1298,106.1112",
                "shareloc_history": [
                    {
                        "url": "https://maps.google.com/?q=-2.1298,106.1112",
                        "label": "Mushola Al-Ikhlas",
                        "savedAt": date_offset(-15),
                    }
                ],
                "notes": "Cuci rutin jelang hari besar",
                "gmaps_reviewed": 1,
                "gmaps_discount_claimed": 1,
            },
        ]

        for c in customers:
            cur.execute(
                """
                INSERT INTO customers (
                    id, name, phone, address, landmark, area, shareloc_url,
                    shareloc_history, notes, gmaps_reviewed, gmaps_discount_claimed,
                    created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    c["id"],
                    c["name"],
                    c["phone"],
                    c["address"],
                    c["landmark"],
                    c["area"],
                    c["shareloc_url"],
                    json.dumps(c["shareloc_history"], ensure_ascii=False),
                    c["notes"],
                    c["gmaps_reviewed"],
                    c["gmaps_discount_claimed"],
                    ts,
                    ts,
                ),
            )

        today_str = datetime.now().strftime("%Y%m%d")
        sample_orders = [
            # 1. Menunggu Jemput HARI INI (belum diukur)
            {
                "id": "ord-001",
                "order_number": f"CKB-{today_str}-001",
                "customer_id": "cust-001",
                "customer_name": "Ibu Rina Marlina",
                "customer_phone": "6281278901122",
                "customer_address": "Jl. Soekarno Hatta Gg. Melati No. 14, Bukit Intan, Pangkal Pinang",
                "customer_landmark": "Rumah pagar abu-abu sebelah apotek",
                "shareloc_url": "https://maps.google.com/?q=-2.1316,106.1169",
                "area": "pangkalpinang",
                "order_type": "pickup",
                "status": "menunggu_jemput",
                "estimated_carpet_count": 2,
                "pickup_date": date_offset(0),
                "pickup_time": "14:00",
                "delivery_date": "",
                "delivery_time": "",
                "received_at": "",
                "due_date": date_offset(7),
                "completed_at": "",
                "items_json": [],
                "photos_json": [],
                "is_measured": 0,
                "subtotal": 0,
                "discount_gmaps": 1,
                "discount_gmaps_amount": 0,
                "discount_manual": 0,
                "delivery_fee": 0,
                "total": 0,
                "payment_status": "unpaid",
                "payment_method": "",
                "paid_amount": 0,
                "paid_at": "",
                "notes": "2 karpet ruang tamu, pelanggan mau klaim diskon 10% review GMaps (screenshot sudah dikirim ke WA)",
                "warranty_count": 0,
                "warranty_notes": "",
                "pickup_notified_at": "",
                "ready_notified_at": "",
                "status_history_json": [
                    {"status": "menunggu_jemput", "at": ts, "note": "Pesanan masuk via WhatsApp"}
                ],
                "created_at": ts,
            },
            # 2. Antar-Jemput — Siap Antar HARI INI (Hari ke-6 dari 7 — kuning!)
            {
                "id": "ord-002",
                "order_number": f"CKB-{today_str}-002",
                "customer_id": "cust-003",
                "customer_name": "Kak Dinda Pratiwi",
                "customer_phone": "6282188993344",
                "customer_address": "Jl. Depati Hamzah No. 27, Semabung Lama, Pangkal Pinang",
                "customer_landmark": "Ruko cat putih lantai 2",
                "shareloc_url": "https://maps.google.com/?q=-2.1411,106.1221",
                "area": "pangkalpinang",
                "order_type": "pickup",
                "status": "siap_antar",
                "estimated_carpet_count": 2,
                "pickup_date": date_offset(-6),
                "pickup_time": "10:00",
                "delivery_date": date_offset(0),
                "delivery_time": "16:30",
                "received_at": f"{date_offset(-6)}T11:15:00",
                "due_date": date_offset(1),
                "completed_at": "",
                "items_json": [
                    {
                        "id": "it-1",
                        "catalogId": "cat-bulu",
                        "name": "Karpet Bulu / Shaggy / Tebal",
                        "mode": "sqm",
                        "length": 2.0,
                        "width": 3.0,
                        "area": 6.0,
                        "qty": 1,
                        "unitPrice": 20000,
                        "subtotal": 120000,
                        "note": "Warna krem, noda susu di sudut",
                    },
                    {
                        "id": "it-2",
                        "catalogId": "cat-standar",
                        "name": "Karpet Standar / Tipis",
                        "mode": "sqm",
                        "length": 1.5,
                        "width": 2.0,
                        "area": 3.0,
                        "qty": 1,
                        "unitPrice": 15000,
                        "subtotal": 45000,
                        "note": "Motif geometris abu",
                    },
                ],
                "photos_json": [],
                "is_measured": 1,
                "subtotal": 165000,
                "discount_gmaps": 0,
                "discount_gmaps_amount": 0,
                "discount_manual": 0,
                "delivery_fee": 0,
                "total": 165000,
                "payment_status": "unpaid",
                "payment_method": "",
                "paid_amount": 0,
                "paid_at": "",
                "notes": "Bayar penuh saat diantar (QRIS / Cash)",
                "warranty_count": 0,
                "warranty_notes": "",
                "pickup_notified_at": "",
                "ready_notified_at": "",
                "status_history_json": [
                    {"status": "menunggu_jemput", "at": f"{date_offset(-6)}T09:00:00", "note": "Order WA"},
                    {"status": "dijemput", "at": f"{date_offset(-6)}T10:20:00", "note": "Dijemput kurir"},
                    {"status": "proses_cuci", "at": f"{date_offset(-6)}T11:15:00", "note": "Diukur & mulai cuci"},
                    {"status": "pengeringan", "at": f"{date_offset(-4)}T14:00:00", "note": "Masuk ruang pengeringan"},
                    {"status": "siap_antar", "at": f"{date_offset(0)}T09:00:00", "note": "Kering sempurna & wangi, siap antar"},
                ],
                "created_at": f"{date_offset(-6)}T09:00:00",
            },
            # 3. Datang Langsung — SIAP DIAMBIL (belum kirim notif WA!)
            {
                "id": "ord-003",
                "order_number": f"CKB-{today_str}-003",
                "customer_id": "cust-002",
                "customer_name": "Bpk. Hendra Wijaya",
                "customer_phone": "6285267892233",
                "customer_address": "Perum Taman Kota Blok C No. 8, Air Salemba, Pangkal Pinang",
                "customer_landmark": "Dekat masjid komplek, kanopi biru",
                "shareloc_url": "https://maps.google.com/?q=-2.1252,106.1088",
                "area": "pangkalpinang",
                "order_type": "dropoff",
                "status": "siap_diambil",
                "estimated_carpet_count": 1,
                "pickup_date": "",
                "pickup_time": "",
                "delivery_date": "",
                "delivery_time": "",
                "received_at": f"{date_offset(-5)}T10:30:00",
                "due_date": date_offset(2),
                "completed_at": "",
                "items_json": [
                    {
                        "id": "it-3",
                        "catalogId": "cat-permadani",
                        "name": "Karpet Permadani / Turki / Persia",
                        "mode": "sqm",
                        "length": 2.0,
                        "width": 3.0,
                        "area": 6.0,
                        "qty": 1,
                        "unitPrice": 25000,
                        "subtotal": 150000,
                        "note": "Permadani merah marun motif klasik",
                    }
                ],
                "photos_json": [],
                "is_measured": 1,
                "subtotal": 150000,
                "discount_gmaps": 0,
                "discount_gmaps_amount": 0,
                "discount_manual": 0,
                "delivery_fee": 0,
                "total": 150000,
                "payment_status": "unpaid",
                "payment_method": "",
                "paid_amount": 0,
                "paid_at": "",
                "notes": "Antar sendiri ke workshop. Segera beri notifikasi WA kalau sudah bisa diambil.",
                "warranty_count": 0,
                "warranty_notes": "",
                "pickup_notified_at": "",
                "ready_notified_at": "",
                "status_history_json": [
                    {"status": "diterima", "at": f"{date_offset(-5)}T10:30:00", "note": "Diantar langsung ke workshop"},
                    {"status": "proses_cuci", "at": f"{date_offset(-5)}T10:45:00", "note": "Difoto, diukur & dicuci"},
                    {"status": "pengeringan", "at": f"{date_offset(-3)}T15:00:00", "note": "Tahap pengeringan"},
                    {"status": "siap_diambil", "at": f"{date_offset(0)}T08:30:00", "note": "Sudah selesai & rapi, siap diambil"},
                ],
                "created_at": f"{date_offset(-5)}T10:30:00",
            },
            # 4. Luar Pangkal Pinang — Pengeringan (Hari ke-3 dari 7 — aman/hijau)
            {
                "id": "ord-004",
                "order_number": f"CKB-{today_str}-004",
                "customer_id": "cust-004",
                "customer_name": "Ibu Dewi Sartika",
                "customer_phone": "6281377664455",
                "customer_address": "Jl. Jenderal Sudirman No. 45, Sungailiat, Bangka",
                "customer_landmark": "Depan Toko Roti Makmur",
                "shareloc_url": "https://maps.google.com/?q=-1.8568,106.1197",
                "area": "luar_pangkalpinang",
                "order_type": "pickup",
                "status": "pengeringan",
                "estimated_carpet_count": 2,
                "pickup_date": date_offset(-3),
                "pickup_time": "11:00",
                "delivery_date": date_offset(4),
                "delivery_time": "13:00",
                "received_at": f"{date_offset(-3)}T13:00:00",
                "due_date": date_offset(4),
                "completed_at": "",
                "items_json": [
                    {
                        "id": "it-4",
                        "catalogId": "cat-size-l",
                        "name": "Ukuran Standar L (200×300 cm)",
                        "mode": "unit",
                        "length": 0,
                        "width": 0,
                        "area": 0,
                        "qty": 1,
                        "unitPrice": 105000,
                        "subtotal": 105000,
                        "note": "Karpet ruang keluarga biru navy",
                    },
                ],
                "photos_json": [],
                "is_measured": 1,
                "subtotal": 105000,
                "discount_gmaps": 0,
                "discount_gmaps_amount": 0,
                "discount_manual": 0,
                "delivery_fee": 20000,
                "total": 125000,
                "payment_status": "unpaid",
                "payment_method": "",
                "paid_amount": 0,
                "paid_at": "",
                "notes": "Luar Pangkal Pinang (subtotal di bawah min. order Rp 150.000, ongkir Rp 20.000)",
                "warranty_count": 0,
                "warranty_notes": "",
                "pickup_notified_at": "",
                "ready_notified_at": "",
                "status_history_json": [
                    {"status": "menunggu_jemput", "at": f"{date_offset(-3)}T08:00:00", "note": "Order WA"},
                    {"status": "dijemput", "at": f"{date_offset(-3)}T11:15:00", "note": "Dijemput kurir"},
                    {"status": "proses_cuci", "at": f"{date_offset(-3)}T13:00:00", "note": "Diukur & dicuci"},
                    {"status": "pengeringan", "at": f"{date_offset(-1)}T10:00:00", "note": "Sedang dikeringkan"},
                ],
                "created_at": f"{date_offset(-3)}T08:00:00",
            },
            # 5. Pesanan Selesai & Lunas (untuk Histori & Laporan Omzet)
            {
                "id": "ord-005",
                "order_number": f"CKB-{today_str}-005",
                "customer_id": "cust-005",
                "customer_name": "Pengurus Mushola Al-Ikhlas",
                "customer_phone": "6285344556677",
                "customer_address": "Jl. Kampung Keramat, Rangkui, Pangkal Pinang",
                "customer_landmark": "Samping lapangan warga",
                "shareloc_url": "https://maps.google.com/?q=-2.1298,106.1112",
                "area": "pangkalpinang",
                "order_type": "pickup",
                "status": "selesai",
                "estimated_carpet_count": 4,
                "pickup_date": date_offset(-9),
                "pickup_time": "09:00",
                "delivery_date": date_offset(-2),
                "delivery_time": "15:00",
                "received_at": f"{date_offset(-9)}T10:00:00",
                "due_date": date_offset(-2),
                "completed_at": f"{date_offset(-2)}T15:30:00",
                "items_json": [
                    {
                        "id": "it-5",
                        "catalogId": "cat-masjid",
                        "name": "Karpet Masjid / Mushola",
                        "mode": "sqm",
                        "length": 6.0,
                        "width": 1.2,
                        "area": 7.2,
                        "qty": 4,
                        "unitPrice": 12000,
                        "subtotal": 345600,
                        "note": "4 roll karpet saf hijau",
                    }
                ],
                "photos_json": [],
                "is_measured": 1,
                "subtotal": 345600,
                "discount_gmaps": 1,
                "discount_gmaps_amount": 34560,
                "discount_manual": 0,
                "delivery_fee": 0,
                "total": 311040,
                "payment_status": "paid",
                "payment_method": "transfer",
                "paid_amount": 311040,
                "paid_at": f"{date_offset(-2)}T15:30:00",
                "notes": "Diskon 10% Review Google Maps sudah diklaim. Lunas via Transfer.",
                "warranty_count": 0,
                "warranty_notes": "",
                "pickup_notified_at": "",
                "ready_notified_at": "",
                "status_history_json": [
                    {"status": "menunggu_jemput", "at": f"{date_offset(-9)}T08:30:00", "note": "Order WA"},
                    {"status": "proses_cuci", "at": f"{date_offset(-9)}T10:00:00", "note": "Diukur & dicuci"},
                    {"status": "selesai", "at": f"{date_offset(-2)}T15:30:00", "note": "Diantar & Lunas Transfer"},
                ],
                "created_at": f"{date_offset(-9)}T08:30:00",
            },
        ]

        for o in sample_orders:
            cur.execute(
                """
                INSERT INTO orders (
                    id, order_number, customer_id, customer_name, customer_phone,
                    customer_address, customer_landmark, shareloc_url, area,
                    order_type, status, estimated_carpet_count,
                    pickup_date, pickup_time, delivery_date, delivery_time,
                    received_at, due_date, completed_at,
                    items_json, photos_json, is_measured,
                    subtotal, discount_gmaps, discount_gmaps_amount, discount_manual,
                    delivery_fee, total, payment_status, payment_method, paid_amount, paid_at,
                    notes, warranty_count, warranty_notes, pickup_notified_at, ready_notified_at,
                    status_history_json, created_at, updated_at
                ) VALUES (
                    ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                    ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                    ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                    ?, ?, ?, ?, ?, ?, ?, ?
                )
                """,
                (
                    o["id"],
                    o["order_number"],
                    o["customer_id"],
                    o["customer_name"],
                    o["customer_phone"],
                    o["customer_address"],
                    o["customer_landmark"],
                    o["shareloc_url"],
                    o["area"],
                    o["order_type"],
                    o["status"],
                    o["estimated_carpet_count"],
                    o["pickup_date"],
                    o["pickup_time"],
                    o["delivery_date"],
                    o["delivery_time"],
                    o["received_at"],
                    o["due_date"],
                    o["completed_at"],
                    json.dumps(o["items_json"], ensure_ascii=False),
                    json.dumps(o["photos_json"], ensure_ascii=False),
                    o["is_measured"],
                    o["subtotal"],
                    o["discount_gmaps"],
                    o["discount_gmaps_amount"],
                    o["discount_manual"],
                    o["delivery_fee"],
                    o["total"],
                    o["payment_status"],
                    o["payment_method"],
                    o["paid_amount"],
                    o["paid_at"],
                    o["notes"],
                    o["warranty_count"],
                    o["warranty_notes"],
                    o["pickup_notified_at"],
                    o["ready_notified_at"],
                    json.dumps(o["status_history_json"], ensure_ascii=False),
                    o["created_at"],
                    ts,
                ),
            )

        cur.execute(
            "INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)",
            ("_seeded", "true", ts),
        )

    conn.commit()
    conn.close()


def row_to_customer(row):
    d = dict(row)
    d["shareloc_history"] = json.loads(d.get("shareloc_history") or "[]")
    d["gmaps_reviewed"] = bool(d.get("gmaps_reviewed"))
    d["gmaps_discount_claimed"] = bool(d.get("gmaps_discount_claimed"))
    return d


def row_to_order(row):
    d = dict(row)
    d["items"] = json.loads(d.pop("items_json", "[]") or "[]")
    d["photos"] = json.loads(d.pop("photos_json", "[]") or "[]")
    d["status_history"] = json.loads(d.pop("status_history_json", "[]") or "[]")
    d["is_measured"] = bool(d.get("is_measured"))
    d["discount_gmaps"] = bool(d.get("discount_gmaps"))
    return d


class AppHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=PUBLIC_DIR, **kwargs)

    def log_message(self, format, *args):
        # Cleaner console logs
        sys.stderr.write("[%s] %s\n" % (datetime.now().strftime("%H:%M:%S"), format % args))

    def _send_json(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self):
        length = int(self.headers.get("Content-Length", 0))
        raw = self.rfile.read(length) if length > 0 else b"{}"
        return json.loads(raw.decode("utf-8"))

    def end_headers(self):
        if not self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/health":
            return self._send_json({"ok": True, "db": "sqlite", "time": now_iso()})

        if path == "/api/state":
            conn = get_db()
            cur = conn.cursor()
            cur.execute("SELECT key, value FROM settings WHERE key NOT LIKE '\\_%' ESCAPE '\\'")
            settings = {r["key"]: json.loads(r["value"]) for r in cur.fetchall()}
            cur.execute("SELECT * FROM customers ORDER BY updated_at DESC")
            customers = [row_to_customer(r) for r in cur.fetchall()]
            cur.execute("SELECT * FROM orders ORDER BY created_at DESC")
            orders = [row_to_order(r) for r in cur.fetchall()]
            conn.close()
            return self._send_json(
                {"settings": settings, "customers": customers, "orders": orders}
            )

        if path == "/api/settings":
            conn = get_db()
            cur = conn.cursor()
            cur.execute("SELECT key, value FROM settings WHERE key NOT LIKE '\\_%' ESCAPE '\\'")
            settings = {r["key"]: json.loads(r["value"]) for r in cur.fetchall()}
            conn.close()
            return self._send_json(settings)

        if path == "/api/customers":
            conn = get_db()
            cur = conn.cursor()
            cur.execute("SELECT * FROM customers ORDER BY updated_at DESC")
            customers = [row_to_customer(r) for r in cur.fetchall()]
            conn.close()
            return self._send_json(customers)

        if path == "/api/orders":
            conn = get_db()
            cur = conn.cursor()
            cur.execute("SELECT * FROM orders ORDER BY created_at DESC")
            orders = [row_to_order(r) for r in cur.fetchall()]
            conn.close()
            return self._send_json(orders)

        # Serve static files (SPA fallback to index.html)
        if not path.startswith("/api/"):
            target = os.path.join(PUBLIC_DIR, path.lstrip("/"))
            if path == "/" or not os.path.exists(target):
                self.path = "/index.html"
            return super().do_GET()

        return self._send_json({"error": "Not found"}, 404)

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        try:
            body = self._read_json()
        except Exception as e:
            return self._send_json({"error": f"Invalid JSON: {e}"}, 400)

        conn = get_db()
        cur = conn.cursor()
        ts = now_iso()

        try:
            if path == "/api/customers":
                cid = body.get("id") or f"cust-{int(datetime.now().timestamp() * 1000)}"
                # Use ON CONFLICT DO UPDATE (never INSERT OR REPLACE!) so ON DELETE CASCADE never deletes customer orders!
                cur.execute(
                    """
                    INSERT INTO customers (
                        id, name, phone, address, landmark, area, shareloc_url,
                        shareloc_history, notes, gmaps_reviewed, gmaps_discount_claimed,
                        created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET
                        name = excluded.name,
                        phone = excluded.phone,
                        address = excluded.address,
                        landmark = excluded.landmark,
                        area = excluded.area,
                        shareloc_url = excluded.shareloc_url,
                        shareloc_history = excluded.shareloc_history,
                        notes = excluded.notes,
                        gmaps_reviewed = excluded.gmaps_reviewed,
                        gmaps_discount_claimed = excluded.gmaps_discount_claimed,
                        updated_at = excluded.updated_at
                    """,
                    (
                        cid,
                        body.get("name", ""),
                        body.get("phone", ""),
                        body.get("address", ""),
                        body.get("landmark", ""),
                        body.get("area", "pangkalpinang"),
                        body.get("shareloc_url", ""),
                        json.dumps(body.get("shareloc_history", []), ensure_ascii=False),
                        body.get("notes", ""),
                        1 if body.get("gmaps_reviewed") else 0,
                        1 if body.get("gmaps_discount_claimed") else 0,
                        body.get("created_at") or ts,
                        ts,
                    ),
                )
                # Keep linked orders' customer info in sync automatically
                cur.execute(
                    """
                    UPDATE orders
                    SET customer_name = ?, customer_phone = ?, updated_at = ?
                    WHERE customer_id = ?
                    """,
                    (body.get("name", ""), body.get("phone", ""), ts, cid),
                )
                cur.execute(
                    """
                    UPDATE orders
                    SET customer_address = ?, customer_landmark = ?, area = ?, shareloc_url = ?, updated_at = ?
                    WHERE customer_id = ? AND status != 'selesai'
                    """,
                    (
                        body.get("address", ""),
                        body.get("landmark", ""),
                        body.get("area", "pangkalpinang"),
                        body.get("shareloc_url", ""),
                        ts,
                        cid,
                    ),
                )
                conn.commit()
                cur.execute("SELECT * FROM customers WHERE id = ?", (cid,))
                res = row_to_customer(cur.fetchone())
                conn.close()
                return self._send_json(res, 201)

            if path == "/api/orders":
                oid = body.get("id") or f"ord-{int(datetime.now().timestamp() * 1000)}"
                cur.execute(
                    """
                    INSERT OR REPLACE INTO orders (
                        id, order_number, customer_id, customer_name, customer_phone,
                        customer_address, customer_landmark, shareloc_url, area,
                        order_type, status, estimated_carpet_count,
                        pickup_date, pickup_time, delivery_date, delivery_time,
                        received_at, due_date, completed_at,
                        items_json, photos_json, is_measured,
                        subtotal, discount_gmaps, discount_gmaps_amount, discount_manual,
                        delivery_fee, total, payment_status, payment_method, paid_amount, paid_at,
                        notes, warranty_count, warranty_notes, pickup_notified_at, ready_notified_at,
                        status_history_json, created_at, updated_at
                    ) VALUES (
                        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                        ?, ?, ?, ?, ?, ?, ?, ?
                    )
                    """,
                    (
                        oid,
                        body.get("order_number", ""),
                        body.get("customer_id", ""),
                        body.get("customer_name", ""),
                        body.get("customer_phone", ""),
                        body.get("customer_address", ""),
                        body.get("customer_landmark", ""),
                        body.get("shareloc_url", ""),
                        body.get("area", "pangkalpinang"),
                        body.get("order_type", "pickup"),
                        body.get("status", "menunggu_jemput"),
                        int(body.get("estimated_carpet_count") or 1),
                        body.get("pickup_date", ""),
                        body.get("pickup_time", ""),
                        body.get("delivery_date", ""),
                        body.get("delivery_time", ""),
                        body.get("received_at", ""),
                        body.get("due_date", ""),
                        body.get("completed_at", ""),
                        json.dumps(body.get("items", []), ensure_ascii=False),
                        json.dumps(body.get("photos", []), ensure_ascii=False),
                        1 if body.get("is_measured") else 0,
                        float(body.get("subtotal") or 0),
                        1 if body.get("discount_gmaps") else 0,
                        float(body.get("discount_gmaps_amount") or 0),
                        float(body.get("discount_manual") or 0),
                        float(body.get("delivery_fee") or 0),
                        float(body.get("total") or 0),
                        body.get("payment_status", "unpaid"),
                        body.get("payment_method", ""),
                        float(body.get("paid_amount") or 0),
                        body.get("paid_at", ""),
                        body.get("notes", ""),
                        int(body.get("warranty_count") or 0),
                        body.get("warranty_notes", ""),
                        body.get("pickup_notified_at", ""),
                        body.get("ready_notified_at", ""),
                        json.dumps(body.get("status_history", []), ensure_ascii=False),
                        body.get("created_at") or ts,
                        ts,
                    ),
                )
                conn.commit()
                cur.execute("SELECT * FROM orders WHERE id = ?", (oid,))
                res = row_to_order(cur.fetchone())
                conn.close()
                return self._send_json(res, 201)

            if path == "/api/settings":
                for k, v in body.items():
                    if not k.startswith("_"):
                        cur.execute(
                            "INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)",
                            (k, json.dumps(v, ensure_ascii=False), ts),
                        )
                conn.commit()
                cur.execute("SELECT key, value FROM settings WHERE key NOT LIKE '\\_%' ESCAPE '\\'")
                settings = {r["key"]: json.loads(r["value"]) for r in cur.fetchall()}
                conn.close()
                return self._send_json(settings)

            if path == "/api/import":
                # Bulk restore JSON backup
                if "settings" in body and isinstance(body["settings"], dict):
                    for k, v in body["settings"].items():
                        if not k.startswith("_"):
                            cur.execute(
                                "INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)",
                                (k, json.dumps(v, ensure_ascii=False), ts),
                            )
                if body.get("replace", False):
                    cur.execute("DELETE FROM orders")
                    cur.execute("DELETE FROM customers")
                for c in body.get("customers", []):
                    cur.execute(
                        """
                        INSERT OR REPLACE INTO customers (
                            id, name, phone, address, landmark, area, shareloc_url,
                            shareloc_history, notes, gmaps_reviewed, gmaps_discount_claimed,
                            created_at, updated_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            c["id"],
                            c.get("name", ""),
                            c.get("phone", ""),
                            c.get("address", ""),
                            c.get("landmark", ""),
                            c.get("area", "pangkalpinang"),
                            c.get("shareloc_url", ""),
                            json.dumps(c.get("shareloc_history", []), ensure_ascii=False),
                            c.get("notes", ""),
                            1 if c.get("gmaps_reviewed") else 0,
                            1 if c.get("gmaps_discount_claimed") else 0,
                            c.get("created_at") or ts,
                            c.get("updated_at") or ts,
                        ),
                    )
                for o in body.get("orders", []):
                    cur.execute(
                        """
                        INSERT OR REPLACE INTO orders (
                            id, order_number, customer_id, customer_name, customer_phone,
                            customer_address, customer_landmark, shareloc_url, area,
                            order_type, status, estimated_carpet_count,
                            pickup_date, pickup_time, delivery_date, delivery_time,
                            received_at, due_date, completed_at,
                            items_json, photos_json, is_measured,
                            subtotal, discount_gmaps, discount_gmaps_amount, discount_manual,
                            delivery_fee, total, payment_status, payment_method, paid_amount, paid_at,
                            notes, warranty_count, warranty_notes, pickup_notified_at, ready_notified_at,
                            status_history_json, created_at, updated_at
                        ) VALUES (
                            ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                            ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                            ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                            ?, ?, ?, ?, ?, ?, ?, ?
                        )
                        """,
                        (
                            o["id"],
                            o.get("order_number", ""),
                            o.get("customer_id", ""),
                            o.get("customer_name", ""),
                            o.get("customer_phone", ""),
                            o.get("customer_address", ""),
                            o.get("customer_landmark", ""),
                            o.get("shareloc_url", ""),
                            o.get("area", "pangkalpinang"),
                            o.get("order_type", "pickup"),
                            o.get("status", "menunggu_jemput"),
                            int(o.get("estimated_carpet_count") or 1),
                            o.get("pickup_date", ""),
                            o.get("pickup_time", ""),
                            o.get("delivery_date", ""),
                            o.get("delivery_time", ""),
                            o.get("received_at", ""),
                            o.get("due_date", ""),
                            o.get("completed_at", ""),
                            json.dumps(o.get("items", []), ensure_ascii=False),
                            json.dumps(o.get("photos", []), ensure_ascii=False),
                            1 if o.get("is_measured") else 0,
                            float(o.get("subtotal") or 0),
                            1 if o.get("discount_gmaps") else 0,
                            float(o.get("discount_gmaps_amount") or 0),
                            float(o.get("discount_manual") or 0),
                            float(o.get("delivery_fee") or 0),
                            float(o.get("total") or 0),
                            o.get("payment_status", "unpaid"),
                            o.get("payment_method", ""),
                            float(o.get("paid_amount") or 0),
                            o.get("paid_at", ""),
                            o.get("notes", ""),
                            int(o.get("warranty_count") or 0),
                            o.get("warranty_notes", ""),
                            o.get("pickup_notified_at", ""),
                            o.get("ready_notified_at", ""),
                            json.dumps(o.get("status_history", []), ensure_ascii=False),
                            o.get("created_at") or ts,
                            o.get("updated_at") or ts,
                        ),
                    )
                conn.commit()
                conn.close()
                return self._send_json({"ok": True})

            if path == "/api/clear-demo":
                cur.execute("DELETE FROM orders")
                cur.execute("DELETE FROM customers")
                cur.execute(
                    "INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)",
                    ("_seeded", "cleared", ts),
                )
                conn.commit()
                conn.close()
                return self._send_json({"ok": True})

        except Exception as e:
            conn.close()
            return self._send_json({"error": str(e)}, 500)

        conn.close()
        return self._send_json({"error": "Not found"}, 404)

    def do_DELETE(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        conn = get_db()
        cur = conn.cursor()

        if path.startswith("/api/orders/"):
            oid = path.split("/api/orders/", 1)[1]
            cur.execute("DELETE FROM orders WHERE id = ?", (oid,))
            conn.commit()
            conn.close()
            return self._send_json({"ok": True, "id": oid})

        if path.startswith("/api/customers/"):
            cid = path.split("/api/customers/", 1)[1]
            cur.execute("DELETE FROM customers WHERE id = ?", (cid,))
            conn.commit()
            conn.close()
            return self._send_json({"ok": True, "id": cid})

        conn.close()
        return self._send_json({"error": "Not found"}, 404)


def main():
    init_db()
    seed_if_empty()
    port = int(os.environ.get("PORT", "8088"))
    host = os.environ.get("HOST", "0.0.0.0")
    server = ThreadingHTTPServer((host, port), AppHandler)
    print(f"=======================================================")
    print(f"  CUCI KARPET BANGKA — Aplikasi Operasional")
    print(f"  Buka di browser: http://localhost:{port}")
    print(f"  Database lokal : {DB_PATH}")
    print(f"  Tekan Ctrl+C untuk menghentikan server")
    print(f"=======================================================")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer dihentikan.")
        server.server_close()


if __name__ == "__main__":
    main()
