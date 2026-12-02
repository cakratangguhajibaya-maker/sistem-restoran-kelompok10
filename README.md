# Sistem Pemesanan Restoran — Web + PostgreSQL

Website pemesanan restoran yang tersambung ke database PostgreSQL sesuai
laporan Fase 3 (`01_ddl_schema.sql`, `02_dml_insert.sql`,
`03_mission_objectives.sql`).

## Struktur

```
web-makanan/
├─ db/
│  ├─ 01_ddl_schema.sql         # 8 tabel resmi + index + trigger bisnis
│  ├─ 02_dml_insert.sql         # data seed (meja, menu, pesanan, pembayaran)
│  ├─ 03_mission_objectives.sql # 7 query SELECT laporan
│  ├─ 04_extension_stok.sql     # ekstensi web: stok_menu + trigger potong stok
│  ├─ 05_reset_data.sql         # reset transaksi & stok ke kondisi seed
│  └─ 06_normalisasi.sql        # bukti UNF -> 1NF -> 2NF -> 3NF -> BCNF
├─ images/                      # foto menu + logo
├─ index.html                   # sisi pelanggan
├─ style.css
├─ script.js
├─ admin/                       # sisi kasir & admin
│  ├─ index.html
│  ├─ admin.css
│  └─ admin.js
├─ server.js                    # REST API Express + pg (dipakai kedua sisi)
├─ .env                         # kredensial DB (jangan di-commit)
├─ start.bat                    # jalankan server + buka browser
└─ README.md
```

## Dua antarmuka

| Halaman | URL | Untuk |
|---|---|---|
| Pelanggan | `http://localhost:3000/` | Pilih meja, pesan menu, bayar |
| Kasir & Admin | `http://localhost:3000/admin/` | Proses pesanan, catat pembayaran, atur menu/stok/meja, lihat laporan |

Keduanya memakai satu server dan satu database yang sama, jadi pesanan dari
sisi pelanggan langsung muncul di antrean kasir (auto-refresh 15 detik).

## Urutan eksekusi SQL (DBeaver / psql)

Jalankan berurutan di database `sistem_restoran`:

1. `01_ddl_schema.sql`
2. `02_dml_insert.sql`
3. `04_extension_stok.sql`  ← wajib untuk fitur stok di web
4. `03_mission_objectives.sql` (opsional, untuk cek query laporan)

Reset transaksi + stok tanpa menghapus tabel: `05_reset_data.sql`.

Bukti normalisasi (UNF → 1NF → 2NF → 3NF → BCNF): `06_normalisasi.sql`.
Semua tabel demo dibuat di skema `normalisasi_demo`, jadi 8 tabel resmi di
skema `public` tidak tersentuh. Jalankan:

```
psql -U postgres -d sistem_restoran -f db/06_normalisasi.sql
```

## Menjalankan web

```bash
npm start
```

Buka **http://localhost:3000** (jangan buka `index.html` langsung — API
butuh server). Kalau server mati, web tetap tampil dengan data contoh
tapi pesanan tidak bisa dikirim.

## Koneksi DBeaver

| Field | Nilai |
|---|---|
| Host | `localhost` |
| Port | `5432` |
| Database | `sistem_restoran` |
| Username | `postgres` |
| Password | lihat `.env` |

## Alur pesan & stok

1. Pilih meja di section **Pilih Meja** (meja Terisi/Reservasi otomatis mati)
2. Tambah menu → tombol **Pesanan** kanan bawah
3. **Kirim Pesanan** → `pesanan` + `detail_pesanan` + `pembayaran` (Pending)
   - trigger langsung mengubah `meja.status_meja` jadi `Terisi`, jadi meja
     yang sama tidak bisa dipesan lagi selama pesanan masih aktif
4. Layar pembayaran → **Bayar Sekarang**
5. `pembayaran.status_bayar = 'Lunas'` memicu trigger:
   - `stok_menu.stok` dipotong sesuai jumlah dibeli
   - menu jadi `Habis` kalau stok 0

Pembayaran **tidak** lagi memaksa status pesanan jadi `Selesai`. Pesanan tetap
`Dipesan` sampai kasir memprosesnya lewat panel kasir:

- **Proses pesanan** → `Diproses`
- **Tandai selesai** → `Selesai`
- **Batalkan** → `Batal`

Perubahan status ini langsung terlihat di section **Status Pesanan** pada
halaman pelanggan, yang menampilkan langkah *Pesanan diterima → Sedang dimasak
→ Siap disajikan*. Nomor pesanan aktif disimpan di `localStorage`, jadi status
tetap muncul walau halaman di-refresh (dipantau tiap 8 detik).

Meja **tidak** otomatis bebas saat lunas. Meja baru kembali `Tersedia` kalau
kasir menekan tombol **Bebaskan meja** di detail pesanan (atau otomatis saat
pesanan dibatalkan). Dengan begitu pelanggan yang sudah bayar tetap memegang
mejanya sampai benar-benar selesai makan.

## Hapus pesanan (dua arah)

Hapus dari **web**: tab **Kasir** → tombol **Hapus pesanan** di panel detail.
Hapus dari **database**: cukup `DELETE FROM pesanan WHERE id_pesanan = ...;`.

Dua-duanya menghasilkan efek yang sama, karena trigger `BEFORE DELETE`
`trg_bersihkan_pesanan_dihapus` menangani sisanya:

- kalau pembayaran sudah `Lunas`, stok menu dikembalikan
- baris `pembayaran` dihapus lebih dulu (constraint-nya `RESTRICT`)
- `detail_pesanan` ikut terhapus lewat `ON DELETE CASCADE`
- meja dibebaskan ke `Tersedia` bila tidak ada pesanan aktif lain di meja itu

Di sisi tampilan, antrean kasir memuat ulang tiap 15 detik (atau lewat tombol
refresh), dan halaman pelanggan memeriksa status tiap 8 detik — kalau pesanan
sudah tidak ada di database, kartu status disembunyikan dan muncul notifikasi
"Pesanan ini sudah dihapus oleh kasir."

## Catatan skema

8 tabel resmi laporan **tidak diubah**. Fitur stok disimpan di tabel
tambahan `stok_menu` (relasi 1:1 ke `menu`) supaya DDL tugas tetap sesuai
laporan, sementara website tetap bisa memotong stok.

## Endpoint API

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/api/menu` | Katalog menu + stok + atribut disjoint |
| GET | `/api/meja` | Daftar meja & status |
| GET | `/api/metode-bayar` | Daftar metode pembayaran |
| POST | `/api/pesanan` | Buat pesanan + detail (transaksi) |
| GET | `/api/pesanan/:id` | Rincian nota |
| PATCH | `/api/pesanan/:id/status` | Ubah status pesanan |
| DELETE | `/api/pesanan/:id` | Hapus pesanan (stok dikembalikan bila lunas) |
| POST | `/api/pembayaran` | Catat pembayaran |
| PATCH | `/api/pembayaran/:id_pesanan` | Ubah status bayar (`Lunas` → potong stok) |
| GET | `/api/laporan/pendapatan-harian` | Rekap omzet harian |
| GET | `/api/laporan/metode-bayar` | Rekap pendapatan per metode |
| GET | `/api/laporan/menu-favorit` | Menu terlaris |
| GET | `/api/admin/ringkasan` | Angka dashboard kasir |
| GET | `/api/admin/pesanan` | Antrean pesanan (`?status=semua`) |
| PATCH | `/api/menu/:id` | Ubah harga / status ketersediaan |
| PATCH | `/api/stok/:id` | Ubah stok (sinkron status menu) |
| PATCH | `/api/meja/:id` | Ubah status meja |
| GET | `/api/health` | Cek koneksi DB |
