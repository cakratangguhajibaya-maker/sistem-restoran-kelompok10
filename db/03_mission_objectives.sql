-- ============================================================================
-- TUGAS PROYEK FASE 3: PERANCANGAN FISIK & IMPLEMENTASI BASIS DATA
-- Sistem Pemesanan Restoran (PostgreSQL)
-- ============================================================================
-- File: 03_mission_objectives.sql
-- Deskripsi: 7 Query SELECT untuk membuktikan pemenuhan Mission Objectives
--            berdasarkan Laporan Tahap 1.
-- ============================================================================

-- ============================================================================
-- QUERY 1: Daftar meja berstatus 'Tersedia' (untuk Pelayan)
-- ============================================================================
SELECT
    id_meja,
    status_meja
FROM meja
WHERE status_meja = 'Tersedia'
ORDER BY id_meja ASC;

-- ============================================================================
-- QUERY 2: Katalog menu berstatus 'Tersedia' beserta tingkat_pedas / ukuran_gelas
-- ============================================================================
SELECT
    m.id_menu,
    m.nama_menu,
    CASE
        WHEN mk.id_menu IS NOT NULL THEN 'Makanan'
        WHEN mn.id_menu IS NOT NULL THEN 'Minuman'
        ELSE 'Lainnya'
    END AS kategori,
    m.harga,
    mk.tingkat_pedas,
    mn.ukuran_gelas,
    m.status_sedia
FROM menu m
LEFT JOIN makanan mk ON m.id_menu = mk.id_menu
LEFT JOIN minuman mn ON m.id_menu = mn.id_menu
WHERE m.status_sedia = 'Tersedia'
ORDER BY kategori ASC, m.id_menu ASC;

-- ============================================================================
-- QUERY 3: Antrean pesanan aktif ('Dipesan'/'Diproses') untuk dapur
--          diurutkan dari pesanan paling lama
-- ============================================================================
SELECT
    p.id_pesanan,
    p.id_meja,
    p.tanggal_pesanan,
    p.status_pesanan,
    dp.no_item,
    m.nama_menu,
    dp.jumlah_item,
    COALESCE(dp.catatan, '-') AS catatan
FROM pesanan p
JOIN detail_pesanan dp ON p.id_pesanan = dp.id_pesanan
JOIN menu m ON dp.id_menu = m.id_menu
WHERE p.status_pesanan IN ('Dipesan', 'Diproses')
ORDER BY p.tanggal_pesanan ASC, p.id_pesanan ASC, dp.no_item ASC;

-- ============================================================================
-- QUERY 4: Rincian nota dan total harga untuk satu pesanan tertentu bagi kasir
--          (contoh: id_pesanan = 103)
-- ============================================================================
SELECT
    p.id_pesanan,
    p.id_meja,
    p.tanggal_pesanan,
    p.status_pesanan,
    dp.no_item,
    m.nama_menu,
    dp.jumlah_item,
    dp.harga_satuan,
    dp.subtotal,
    COALESCE(dp.catatan, '-') AS catatan,
    p.total_harga AS total_harga_pesanan
FROM pesanan p
JOIN detail_pesanan dp ON p.id_pesanan = dp.id_pesanan
JOIN menu m ON dp.id_menu = m.id_menu
WHERE p.id_pesanan = 103
ORDER BY dp.no_item ASC;

-- ============================================================================
-- QUERY 5: Rekap total pendapatan harian dari transaksi 'Lunas' (untuk Manajer)
-- ============================================================================
SELECT
    DATE(pb.waktu_bayar)       AS tanggal,
    COUNT(pb.id_bayar)         AS jumlah_transaksi,
    SUM(p.total_harga)         AS total_pendapatan,
    SUM(pb.nominal)            AS total_nominal_dibayarkan
FROM pembayaran pb
JOIN pesanan p ON pb.id_pesanan = p.id_pesanan
WHERE pb.status_bayar = 'Lunas'
GROUP BY DATE(pb.waktu_bayar)
ORDER BY tanggal DESC;

-- ============================================================================
-- QUERY 6: Rekap total pendapatan per metode pembayaran (transaksi 'Lunas')
-- ============================================================================
SELECT
    mb.id_metodebayar,
    mb.nama_metode,
    COUNT(pb.id_bayar)               AS jumlah_transaksi,
    COALESCE(SUM(p.total_harga), 0)  AS total_pendapatan
FROM metode_bayar mb
LEFT JOIN pembayaran pb
    ON mb.id_metodebayar = pb.id_metodebayar
    AND pb.status_bayar = 'Lunas'
LEFT JOIN pesanan p
    ON pb.id_pesanan = p.id_pesanan
GROUP BY mb.id_metodebayar, mb.nama_metode
ORDER BY total_pendapatan DESC, mb.id_metodebayar ASC;

-- ============================================================================
-- QUERY 7: Daftar menu terfavorit berdasarkan total item terjual
--          (tidak menghitung pesanan berstatus 'Batal')
-- ============================================================================
SELECT
    m.id_menu,
    m.nama_menu,
    CASE
        WHEN mk.id_menu IS NOT NULL THEN 'Makanan'
        WHEN mn.id_menu IS NOT NULL THEN 'Minuman'
        ELSE 'Lainnya'
    END AS kategori,
    SUM(dp.jumlah_item) AS total_item_terjual,
    SUM(dp.subtotal)    AS total_penjualan
FROM detail_pesanan dp
JOIN pesanan p ON dp.id_pesanan = p.id_pesanan
JOIN menu m ON dp.id_menu = m.id_menu
LEFT JOIN makanan mk ON m.id_menu = mk.id_menu
LEFT JOIN minuman mn ON m.id_menu = mn.id_menu
WHERE p.status_pesanan <> 'Batal'
GROUP BY m.id_menu, m.nama_menu, kategori
ORDER BY total_item_terjual DESC, total_penjualan DESC, m.id_menu ASC;
