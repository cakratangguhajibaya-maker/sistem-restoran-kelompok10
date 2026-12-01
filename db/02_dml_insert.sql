-- ============================================================================
-- TUGAS PROYEK FASE 3: PERANCANGAN FISIK & IMPLEMENTASI BASIS DATA
-- Sistem Pemesanan Restoran (PostgreSQL)
-- ============================================================================
-- File: 02_dml_insert.sql
-- Deskripsi: Pengisian data awal (minimal 5 record per tabel; 12 record pada
--            menu agar makanan dan minuman masing-masing terisi 6 record).
--            Diurutkan dari tabel induk ke tabel anak agar valid terhadap FK.
-- ============================================================================

-- 1. Tabel Induk: meja (8 record)
INSERT INTO meja (id_meja, status_meja) VALUES
    ('01', 'Tersedia'),
    ('02', 'Terisi'),
    ('03', 'Tersedia'),
    ('04', 'Reservasi'),
    ('05', 'Terisi'),
    ('06', 'Tersedia'),
    ('07', 'Tersedia'),
    ('08', 'Terisi');

-- 2. Tabel Induk: metode_bayar (5 record)
INSERT INTO metode_bayar (id_metodebayar, nama_metode) VALUES
    ('B01', 'QRIS'),
    ('B02', 'Tunai'),
    ('B03', 'Kartu Debit'),
    ('B04', 'Kartu Kredit'),
    ('B05', 'Transfer Bank');

-- 3. Tabel Superclass: menu (12 record: 6 makanan + 6 minuman)
INSERT INTO menu (id_menu, nama_menu, harga, status_sedia) VALUES
    ('M01', 'Nasi Goreng Spesial', 25000.00, 'Tersedia'),
    ('M02', 'Ayam Bakar Madu',     32000.00, 'Tersedia'),
    ('M03', 'Mie Ayam Jamur',      18000.00, 'Tersedia'),
    ('M04', 'Sate Ayam',           28000.00, 'Tersedia'),
    ('M05', 'Soto Ayam Lamongan',  22000.00, 'Tersedia'),
    ('M06', 'Nasi Rendang Sapi',   38000.00, 'Habis'),
    ('M07', 'Es Teh Manis',         8000.00, 'Tersedia'),
    ('M08', 'Es Jeruk Segar',      12000.00, 'Tersedia'),
    ('M09', 'Kopi Susu Gula Aren', 18000.00, 'Tersedia'),
    ('M10', 'Jus Alpukat',         20000.00, 'Tersedia'),
    ('M11', 'Lemon Tea',           14000.00, 'Tersedia'),
    ('M12', 'Matcha Latte',        24000.00, 'Habis');

-- 4. Tabel Subclass: makanan (6 record)
INSERT INTO makanan (id_menu, tingkat_pedas) VALUES
    ('M01', 3),
    ('M02', 1),
    ('M03', 1),
    ('M04', 2),
    ('M05', 2),
    ('M06', 4);

-- 5. Tabel Subclass: minuman (6 record)
INSERT INTO minuman (id_menu, ukuran_gelas) VALUES
    ('M07', '16 oz'),
    ('M08', '16 oz'),
    ('M09', '12 oz'),
    ('M10', '16 oz'),
    ('M11', '22 oz'),
    ('M12', '12 oz');

-- 6. Tabel Transaksi Header: pesanan (10 record)
--    Catatan: total_harga diisi awal 0 lalu dihitung otomatis oleh trigger
--    setelah detail_pesanan dimasukkan.
INSERT INTO pesanan (id_pesanan, id_meja, tanggal_pesanan, total_harga, status_pesanan) VALUES
    (101, '05', '2026-11-14 12:15:00', 0, 'Selesai'),
    (102, '02', '2026-11-14 13:00:00', 0, 'Selesai'),
    (103, '01', '2026-11-15 18:20:00', 0, 'Selesai'),
    (104, '03', '2026-11-15 19:05:00', 0, 'Selesai'),
    (105, '06', '2026-11-16 09:10:00', 0, 'Selesai'),
    (106, '07', '2026-11-16 09:30:00', 0, 'Selesai'),
    (107, '04', '2026-11-16 09:45:00', 0, 'Batal'),
    (108, '02', '2026-11-16 10:05:00', 0, 'Diproses'),
    (109, '05', '2026-11-16 10:12:00', 0, 'Dipesan'),
    (110, '08', '2026-11-16 10:18:00', 0, 'Diproses');

-- Sinkronisasi sequence SERIAL pesanan agar insert berikutnya tidak bentrok
SELECT setval(pg_get_serial_sequence('pesanan', 'id_pesanan'), COALESCE(MAX(id_pesanan), 1))
FROM pesanan;

-- 7. Tabel Weak Entity: detail_pesanan (22 record)
--    Trigger akan menghitung subtotal dan memperbarui total_harga di pesanan.
INSERT INTO detail_pesanan (id_pesanan, no_item, id_menu, jumlah_item, harga_satuan, subtotal, catatan) VALUES
    -- Pesanan 101 (Total: 66.000)
    (101, 1, 'M01', 2, 25000.00, 50000.00, 'Pedas sedang, tanpa acar'),
    (101, 2, 'M07', 2,  8000.00, 16000.00, 'Es batu normal'),
    -- Pesanan 102 (Total: 30.000)
    (102, 1, 'M03', 1, 18000.00, 18000.00, 'Kuah dipisah'),
    (102, 2, 'M08', 1, 12000.00, 12000.00, 'Gula sedikit'),
    -- Pesanan 103 (Total: 108.000)
    (103, 1, 'M02', 2, 32000.00, 64000.00, 'Sambal ekstra'),
    (103, 2, 'M09', 2, 18000.00, 36000.00, 'Less ice'),
    (103, 3, 'M07', 1,  8000.00,  8000.00, 'Tawar'),
    -- Pesanan 104 (Total: 96.000)
    (104, 1, 'M04', 2, 28000.00, 56000.00, 'Bumbu kacang lebih banyak'),
    (104, 2, 'M10', 2, 20000.00, 40000.00, 'Tanpa susu cokelat'),
    -- Pesanan 105 (Total: 119.000)
    (105, 1, 'M05', 3, 22000.00, 66000.00, 'Tanpa seledri'),
    (105, 2, 'M11', 2, 14000.00, 28000.00, 'Dingin'),
    (105, 3, 'M01', 1, 25000.00, 25000.00, 'Ekstra kerupuk'),
    -- Pesanan 106 (Total: 40.000)
    (106, 1, 'M03', 1, 18000.00, 18000.00, NULL),
    (106, 2, 'M11', 1, 14000.00, 14000.00, 'Es sedikit'),
    (106, 3, 'M07', 1,  8000.00,  8000.00, NULL),
    -- Pesanan 107 - Batal (Total: 28.000)
    (107, 1, 'M04', 1, 28000.00, 28000.00, 'Dibatalkan pelanggan sebelum dimasak'),
    -- Pesanan 108 - Diproses (Total: 59.000)
    (108, 1, 'M01', 1, 25000.00, 25000.00, 'Pedas level 3'),
    (108, 2, 'M03', 1, 18000.00, 18000.00, 'Bakso ekstra'),
    (108, 3, 'M07', 2,  8000.00, 16000.00, NULL),
    -- Pesanan 109 - Dipesan (Total: 50.000)
    (109, 1, 'M02', 1, 32000.00, 32000.00, 'Paha atas'),
    (109, 2, 'M09', 1, 18000.00, 18000.00, 'Normal sugar'),
    -- Pesanan 110 - Diproses (Total: 68.000)
    (110, 1, 'M05', 2, 22000.00, 44000.00, 'Pakai nasi'),
    (110, 2, 'M08', 2, 12000.00, 24000.00, 'Tanpa es');

-- 8. Tabel Pembayaran: pembayaran (6 record untuk pesanan berstatus 'Selesai')
INSERT INTO pembayaran (id_pesanan, id_metodebayar, waktu_bayar, nominal, status_bayar) VALUES
    (101, 'B01', '2026-11-14 12:50:00',  66000.00, 'Lunas'),
    (102, 'B02', '2026-11-14 13:40:00',  50000.00, 'Lunas'),
    (103, 'B01', '2026-11-15 19:00:00', 108000.00, 'Lunas'),
    (104, 'B03', '2026-11-15 19:50:00',  96000.00, 'Lunas'),
    (105, 'B04', '2026-11-16 09:50:00', 119000.00, 'Lunas'),
    (106, 'B05', '2026-11-16 10:00:00',  40000.00, 'Pending');
