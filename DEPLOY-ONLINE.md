Password supabase cucicucicuci2025^@
# Panduan Online Gratis — Cuci Karpet Bangka (Multi-Perangkat)

Aplikasi ini bisa dipakai **langsung di komputer (lokal)**, atau di-**online-kan gratis** supaya **Admin, Kurir, dan Owner** bisa buka bareng-bareng dari HP maupun laptop di mana saja!

---

## Cara 1: Pakai di Laptop / Wi-Fi Lokal (Langsung Jalan)
1. Klik dua kali file **`start.command`** di folder `app-operasional/` (atau jalankan `python3 server.py` di Terminal).
2. Browser akan otomatis membuka `http://localhost:8088`.
3. **Buka dari HP dalam Wi-Fi yang sama:** Cek IP laptop Mac (System Settings → Wi-Fi → Details → IP Address, misal `192.168.1.10`), lalu buka di browser HP: `http://192.168.1.10:8088`.

---

## Cara 2: Online 24 Jam Gratis (Bisa Dibuka dari Mana Saja via HP Kurir & Owner)

Gunakan kombinasi gratis terbaik untuk UMKM: **Supabase (Database Cloud Gratis)** + **Netlify / Vercel (Web Hosting Gratis)**.

### Langkah 1 — Buat Database Cloud Gratis di Supabase (5 menit)
1. Buka [https://supabase.com](https://supabase.com) → **Start your project** (login pakai Google/GitHub).
2. Klik **New Project** → beri nama `cuci-karpet-bangka`, pilih region **Singapore**, buat password database → **Create new project**.
3. Setelah aktif, buka menu kiri **SQL Editor** → **New query**.
4. Copy seluruh isi file `supabase-schema.sql` → paste ke SQL Editor → klik **Run** (harus muncul *Success*).
5. Buka menu kiri **Project Settings → API**, catat 2 hal ini:
   - **Project URL** (contoh: `https://xxxxxx.supabase.co`)
   - **anon public key** (string panjang mulai `eyJ...`)

### Langkah 2 — Upload Folder `public/` ke Netlify Drop (2 menit, Tanpa Coding!)
1. Buka [https://app.netlify.com/dropx](https://app.netlify.com/drop) (login/daftar gratis).
2. Drag & drop folder **`app-operasional/public`** ke halaman Netlify Drop.
3. Dalam 30 detik, aplikasi langsung online dengan link web (misal `https://cucikarpetbangka.netlify.app`)!
   *(Alternatif lain: bisa juga deploy folder `public` ke **Vercel** atau **Cloudflare Pages**.)*

### Langkah 3 — Hubungkan ke Supabase & Pasang PIN
1. Buka link web kamu di HP/Laptop → masukkan PIN awal (`1234`).
2. Masuk ke menu **Pengaturan**:
   - Ubah **PIN Akses Internal** (misal jadi 6 digit khusus tim Cuci Karpet Bangka).
   - Isi **Rekening Transfer & Gambar QRIS**.
   - Buka bagian **Online & Sinkronisasi Cloud (Supabase)** → tempel **Project URL** & **Anon Key** → klik **Simpan & Aktifkan Mode Cloud**.
   - Klik **Sinkronkan Data Sekarang** (atau buat link cepat dengan parameter setup untuk HP kurir).
3. **Tips HP Kurir:** Buka link web di Chrome (Android) / Safari (iPhone) → pilih **"Add to Home Screen / Tambahkan ke Layar Utama"** supaya tampil seperti aplikasi HP asli!
