# Naskah Slide Presentasi — Sistem Pemesanan Restoran
Sumber: database `sistem_restoran` (8 tabel resmi + `stok_menu`) dan aplikasi web `web-makanan`.

---

## Slide 1 — Judul & Tim Proyek

**Judul sistem:** Sistem Pemesanan Restoran Berbasis Web — Restoran Kelompok 10

- Aqila Firzanah Inas — M0405251024
- Cakra Tangguh Ajibaya — M0405251043
- Lutfan Reza Prananto — M0405251082
- Paralel 8 — Program Studi Kecerdasan Buatan, SSMI IPB University (2026)
- Tugas Proyek Fase 3: Perancangan Fisik & Implementasi Basis Data

---

## Slide 2 — Latar Belakang & Permasalahan

**Masalah yang ingin diselesaikan**

- Pesanan masih dicatat manual, sehingga total harga sering salah hitung dan catatan dapur tidak konsisten.
- Sisa bahan tidak terlacak: menu yang sudah habis tetap bisa dipesan.
- Antrean pesanan dapur tidak berurutan, sehingga pesanan lama bisa terlewat.
- Laporan omzet harian dan menu terfavorit harus dijumlah ulang secara manual.

**Mission statement**

Membangun basis data relasional 3NF yang menjadi satu sumber kebenaran untuk pesanan, pembayaran, dan ketersediaan menu, lalu menghubungkannya ke aplikasi web agar seluruh proses berjalan otomatis.

**Mission objectives (ringkas)**

1. Menjamin satu meja hanya punya satu pesanan aktif.
2. Menghitung subtotal dan total harga otomatis di level database.
3. Menolak pembayaran yang tidak sah (pesanan belum selesai atau nominal kurang).
4. Menyediakan rekap omzet harian, omzet per metode bayar, dan menu terfavorit.

---

## Slide 3 — Deskripsi Sistem & Proses Bisnis Utama

**Gambaran sistem**

Aplikasi web untuk pelanggan yang terhubung langsung ke PostgreSQL. Pelanggan memilih meja dan menu, dapur menerima antrean pesanan, kasir mencatat pembayaran, dan manajer membaca laporan penjualan.

**Aktor**

- Pelanggan — memilih meja, memesan menu, membayar.
- Kasir/Dapur — memantau antrean, mengubah status pesanan, menerima pembayaran.
- Manajer — membaca rekap pendapatan dan menu terfavorit.

**Proses bisnis utama (fokus)**

1. Pemesanan: pelanggan memilih meja → memilih menu → sistem membuat `pesanan`, `detail_pesanan`, dan `pembayaran` berstatus Pending dalam satu transaksi.
2. Pembayaran: kasir menandai Lunas → trigger memotong stok, mengubah pesanan menjadi Selesai, dan mengembalikan meja menjadi Tersedia.

**Proses pendukung**

Validasi ketersediaan menu dan sisa stok sebelum pesanan disimpan, serta pembatasan satu pesanan aktif per meja lewat unique index parsial.

---

## Slide 4 — Ringkasan Perancangan Konseptual (Fase 1)

**Entitas**

- Kuat: `meja`, `menu`, `metode_bayar`, `pesanan`, `pembayaran`.
- Lemah: `detail_pesanan` — tidak punya identitas sendiri, kunci gabungan (`id_pesanan`, `no_item`).
- Superclass–subclass disjoint: `menu` → `makanan` (atribut `tingkat_pedas`) dan `minuman` (atribut `ukuran_gelas`).

**Hubungan penting**

- `meja` 1 — N `pesanan` (satu meja bisa punya banyak riwayat pesanan).
- `pesanan` 1 — N `detail_pesanan` (identifying relationship).
- `menu` 1 — N `detail_pesanan`.
- `pesanan` 1 — 1 `pembayaran` (partisipasi total pada sisi pembayaran).
- `metode_bayar` 1 — N `pembayaran`.

**Aturan bisnis pada ERD**

Satu meja hanya boleh memiliki satu pesanan berstatus Dipesan/Diproses; sebuah menu wajib masuk tepat salah satu subclass (makanan atau minuman).

---

## Slide 5 — Ringkasan Perancangan Logis (Fase 2)

**Contoh tabel relasional**

- `menu` (`id_menu`, `nama_menu`, `harga`, `status_sedia`)
- `pesanan` (`id_pesanan`, `id_meja`, `tanggal_pesanan`, `total_harga`, `status_pesanan`)
- `detail_pesanan` (`id_pesanan`, `no_item`, `id_menu`, `jumlah_item`, `harga_satuan`, `subtotal`, `catatan`)

**Normalisasi**

- Tabel awal "pesanan" menyimpan nama menu, harga, dan jumlah sekaligus → terjadi redundansi dan anomali update. Dipecah menjadi `pesanan` (header) dan `detail_pesanan` (baris item), dengan `harga_satuan` disimpan sebagai snapshot harga saat transaksi.
- Nama metode bayar dipisah ke tabel `metode_bayar`, sehingga tidak diulang di setiap baris pembayaran.
- Atribut khusus makanan dan minuman dipisah ke subclass agar tidak ada kolom kosong → bentuk 3NF dan spesialisasi disjoint.

**Hasil**

Delapan tabel final tanpa nilai berulang; total harga tidak disimpan ganda karena dihitung ulang dari `detail_pesanan`.

---

## Slide 6 — Ringkasan Perancangan Fisik (Fase 3)

**Tabel dan tipe data**

- Kode memakai `VARCHAR` (`id_meja` 5, `id_menu` 10), uang memakai `NUMERIC(12,2)`, `tingkat_pedas` memakai `SMALLINT`, waktu memakai `TIMESTAMP`, dan `id_pesanan`/`id_bayar` memakai `SERIAL`.

**Primary key & foreign key**

- `detail_pesanan` ber-PK gabungan (`id_pesanan`, `no_item`).
- `detail_pesanan.id_menu` → `menu` dengan ON DELETE RESTRICT, sehingga menu yang sudah pernah dipesan tidak bisa dihapus.
- `pembayaran.id_pesanan` diberi UNIQUE untuk menjamin relasi 1:1 dengan pesanan.

**Constraint utama**

- 22 constraint integritas: `CHECK` (`harga > 0`, `total_harga >= 0`, `tingkat_pedas` 0–5, `ukuran_gelas` 12/16/22 oz, `subtotal = jumlah_item × harga_satuan`), `UNIQUE`, dan `FOREIGN KEY`.
- 7 index optimasi, termasuk `uq_pesanan_aktif_per_meja` sebagai unique index parsial.
- 5 function + 5 trigger resmi: disjoint specialization, subtotal otomatis, total harga otomatis, dan validasi pembayaran.

**Ekstensi web**

Satu tabel tambahan `stok_menu` (relasi 1:1 ke `menu`) beserta 3 trigger agar stok terpotong saat pembayaran Lunas. Delapan tabel laporan tidak diubah.

---

## Slide 7 — Desain & Fitur Aplikasi Web (Fase 4)

**Proses bisnis yang diimplementasikan**

- Pemesanan per meja dengan validasi stok di server sebelum data disimpan.
- Pencatatan pembayaran dengan lima metode: QRIS, Tunai, Kartu Debit, Kartu Kredit, Transfer Bank.
- Pemotongan stok dan perubahan status meja otomatis oleh trigger database.

**Fitur CRUD**

- Create: pesanan, detail pesanan, pembayaran.
- Read: katalog menu, daftar meja, metode bayar, rincian nota, rekap omzet harian.
- Update: status pesanan (Dipesan/Diproses/Selesai/Batal) dan status pembayaran (Pending/Lunas/Gagal).
- Delete: belum disediakan karena histori transaksi dilindungi foreign key RESTRICT.

**Alur pengguna**

Pilih meja → filter menu → tambah ke keranjang → kirim pesanan → layar pembayaran → bayar sekarang → stok dan status meja diperbarui.

---

## Slide 8 — Demo Alur Penggunaan (Story Board)

**Skenario**

1. Buka `http://localhost:3000`, pilih meja 03.
2. Tambahkan Sate Ayam sebanyak 2 porsi.
3. Tekan tombol Pesanan, lalu Kirim Pesanan.
4. Layar pembayaran muncul: meja 03, total Rp56.000, metode QRIS.
5. Tekan Bayar Sekarang.

**Hasil yang diverifikasi di DBeaver**

- `pesanan` bertambah dengan status Selesai.
- `pembayaran` tercatat Lunas sebesar Rp56.000.
- `stok_menu` M04 turun dari 18 menjadi 16.
- `meja` 03 kembali berstatus Tersedia.

**Tangkapan layar**

Halaman menu dengan foto, panel keranjang, layar pembayaran, dan tabel `stok_menu` sebelum–sesudah pembayaran.

---

## Slide 9 — Penutup

**Kesimpulan**

Perancangan 3NF ditambah trigger memindahkan aturan bisnis ke dalam database, sehingga total harga, status pesanan, dan stok tetap konsisten walaupun diakses dari aplikasi web. Delapan tabel laporan tetap utuh, sementara fitur stok ditambahkan lewat tabel pendukung.

**Saran pengembangan**

Halaman kasir/admin dengan autentikasi, riwayat pesanan per meja, dan pencatatan bahan baku.

**Terima kasih — sesi tanya jawab.**

---

## Lampiran — 7 Query Mission Objectives

1. Daftar meja berstatus Tersedia untuk pelayan.
2. Katalog menu Tersedia beserta kategori, tingkat pedas, dan ukuran gelas.
3. Antrean pesanan aktif untuk dapur, diurutkan dari yang paling lama.
4. Rincian nota dan total harga satu pesanan untuk kasir.
5. Rekap pendapatan harian dari transaksi Lunas.
6. Rekap pendapatan per metode pembayaran.
7. Daftar menu terfavorit berdasarkan total item terjual (tanpa pesanan Batal).

## Lampiran — Ringkasan Angka

- 8 tabel resmi + 1 tabel pendukung (`stok_menu`).
- 22 constraint integritas, 7 index, 5 function, 5 trigger resmi (+3 trigger ekstensi).
- Data awal: 8 meja, 5 metode bayar, 12 menu (6 makanan + 6 minuman).
