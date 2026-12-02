-- ============================================================================
-- Reset data transaksi & stok (tanpa hapus tabel)
-- File: 05_reset_data.sql
-- Deskripsi: Mengembalikan database ke kondisi awal seed 02_dml_insert.sql.
-- ============================================================================

TRUNCATE pembayaran, detail_pesanan, pesanan RESTART IDENTITY CASCADE;

-- Kembalikan status meja ke kondisi siap pakai
UPDATE meja SET status_meja = 'Tersedia';

-- Kembalikan stok menu ke kondisi awal
UPDATE stok_menu SET stok = v.stok
  FROM (VALUES
    ('M01', 25), ('M02', 20), ('M03', 30), ('M04', 18),
    ('M05', 22), ('M06',  4), ('M07', 60), ('M08', 45),
    ('M09', 25), ('M10', 15), ('M11', 20), ('M12', 10)
  ) AS v(id_menu, stok)
 WHERE stok_menu.id_menu = v.id_menu;

-- Sinkronkan status_sedia dengan stok
UPDATE menu m
   SET status_sedia = CASE WHEN s.stok > 0 THEN 'Tersedia' ELSE 'Habis' END
  FROM stok_menu s
 WHERE m.id_menu = s.id_menu;
