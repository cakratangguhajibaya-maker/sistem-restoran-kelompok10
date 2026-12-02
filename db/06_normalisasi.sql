-- ============================================================================
-- BUKTI NORMALISASI: UNF -> 1NF -> 2NF -> 3NF -> BCNF
-- File: 06_normalisasi.sql
--
-- Catatan: seluruh tabel demo dibuat di skema terpisah `normalisasi_demo`
-- supaya 8 tabel resmi (01_ddl_schema.sql) tidak tersentuh sama sekali.
-- Jalankan:  psql -U postgres -d sistem_restoran -f db/06_normalisasi.sql
-- ============================================================================

SET client_min_messages TO WARNING;

DROP SCHEMA IF EXISTS normalisasi_demo CASCADE;
CREATE SCHEMA normalisasi_demo;
SET search_path TO normalisasi_demo, public;

-- ============================================================================
-- TAHAP 0. UNF (Unnormalized Form)
-- Satu tabel besar berisi SEMUA data pesanan. Kolom daftar_item menyimpan
-- banyak nilai dalam satu sel (repeating group) dan data meja diulang.
-- ============================================================================
CREATE TABLE unf_pesanan (
    id_pesanan   INT,
    tanggal      TIMESTAMP,
    info_meja    TEXT,   -- "Meja 03 / Terisi"  -> diulang di setiap baris
    daftar_item  TEXT,   -- "M01 Nasi Goreng Spesial 25000 x2; M07 Es Teh 8000 x1"
    metode       TEXT,
    status_bayar TEXT
);

INSERT INTO unf_pesanan VALUES
    (1, '2026-12-01 12:00', 'Meja 03 / Terisi',
     'M01 Nasi Goreng Spesial 25000 x2; M07 Es Teh Manis 8000 x1', 'Tunai', 'Lunas'),
    (2, '2026-12-01 12:30', 'Meja 03 / Terisi',
     'M02 Ayam Bakar Madu 32000 x1', 'QRIS', 'Pending'),
    (3, '2026-12-01 13:15', 'Meja 05 / Terisi',
     'M01 Nasi Goreng Spesial 25000 x2', 'QRIS', 'Lunas');

-- Bukti masalah UNF: tidak bisa menghitung qty per menu tanpa parsing teks
SELECT 'UNF' AS tahap, id_pesanan, daftar_item
  FROM unf_pesanan ORDER BY id_pesanan;

-- ============================================================================
-- TAHAP 1. 1NF
-- Syarat: setiap sel berisi SATU nilai atomik (tidak ada repeating group).
-- daftar_item dipecah menjadi satu baris per item.
-- Primary key gabungan: (id_pesanan, no_item).
-- ============================================================================
CREATE TABLE nf1_pesanan_item (
    id_pesanan     INT         NOT NULL,
    no_item        INT         NOT NULL,
    tanggal        TIMESTAMP   NOT NULL,
    id_meja        VARCHAR(5)  NOT NULL,
    status_meja    VARCHAR(15) NOT NULL,   -- ikut dibawa, masih redundan
    id_menu        VARCHAR(10) NOT NULL,
    nama_menu      VARCHAR(100) NOT NULL,  -- ikut dibawa, masih redundan
    harga_menu     NUMERIC(12,2) NOT NULL, -- ikut dibawa, masih redundan
    jumlah_item    INT         NOT NULL,
    subtotal       NUMERIC(12,2) NOT NULL,
    id_metodebayar VARCHAR(10) NOT NULL,
    nama_metode    VARCHAR(30) NOT NULL,   -- ikut dibawa, masih redundan
    status_bayar   VARCHAR(15) NOT NULL,
    nominal        NUMERIC(12,2) NOT NULL,
    PRIMARY KEY (id_pesanan, no_item)
);

INSERT INTO nf1_pesanan_item VALUES
    (1, 1, '2026-12-01 12:00', '03', 'Terisi', 'M01', 'Nasi Goreng Spesial', 25000, 2, 50000, 'B02', 'Tunai', 'Lunas',   66000),
    (1, 2, '2026-12-01 12:00', '03', 'Terisi', 'M07', 'Es Teh Manis',         8000, 1,  8000, 'B02', 'Tunai', 'Lunas',   66000),
    (2, 1, '2026-12-01 12:30', '03', 'Terisi', 'M02', 'Ayam Bakar Madu',     32000, 1, 32000, 'B01', 'QRIS',  'Pending', 32000),
    (3, 1, '2026-12-01 13:15', '05', 'Terisi', 'M01', 'Nasi Goreng Spesial', 25000, 1, 25000, 'B01', 'QRIS',  'Lunas',   50000),
    (3, 2, '2026-12-01 13:15', '05', 'Terisi', 'M01', 'Nasi Goreng Spesial', 25000, 1, 25000, 'B01', 'QRIS',  'Lunas',   50000);

-- ============================================================================
-- TAHAP 2. 2NF
-- Syarat: 1NF + tidak ada partial dependency, yaitu atribut non-key yang
-- hanya bergantung pada SEBAGIAN primary key.
--
-- Primary key = (id_pesanan, no_item). Karena itu:
--   * tanggal, id_meja, status_meja, id_metodebayar, nama_metode,
--     status_bayar, nominal  -> hanya bergantung pada id_pesanan
--     (PARCIAL DEPENDENCY terhadap sebagian PK)
--   * nama_menu, harga_menu -> bergantung pada id_menu (masih transitif,
--     dibersihkan di tahap 3NF)
-- ============================================================================

-- Bukti partial dependency: data header berulang untuk setiap item
SELECT '2NF: header berulang' AS bukti,
       id_pesanan, tanggal, id_meja, status_meja, id_metodebayar, status_bayar
  FROM nf1_pesanan_item ORDER BY id_pesanan, no_item;

-- Perbaikan: pecah menjadi header pesanan + baris item + pembayaran
CREATE TABLE nf2_pesanan (
    id_pesanan  INT         PRIMARY KEY,
    tanggal     TIMESTAMP   NOT NULL,
    id_meja     VARCHAR(5)  NOT NULL,
    status_meja VARCHAR(15) NOT NULL,
    id_metodebayar VARCHAR(10),
    nama_metode    VARCHAR(30),
    status_bayar   VARCHAR(15),
    nominal        NUMERIC(12,2)
);

CREATE TABLE nf2_item (
    id_pesanan  INT            NOT NULL,
    no_item     INT            NOT NULL,
    id_menu     VARCHAR(10)    NOT NULL,
    nama_menu   VARCHAR(100)   NOT NULL,
    harga_menu  NUMERIC(12,2)  NOT NULL,
    jumlah_item INT            NOT NULL,
    subtotal    NUMERIC(12,2)  NOT NULL,
    PRIMARY KEY (id_pesanan, no_item)
);

INSERT INTO nf2_pesanan
SELECT DISTINCT id_pesanan, tanggal, id_meja, status_meja,
       id_metodebayar, nama_metode, status_bayar, nominal
  FROM nf1_pesanan_item;

INSERT INTO nf2_item
SELECT id_pesanan, no_item, id_menu, nama_menu, harga_menu, jumlah_item, subtotal
  FROM nf1_pesanan_item;

-- Bukti: header kini hanya satu baris per pesanan
SELECT '2NF: header unik' AS bukti, id_pesanan, tanggal, id_meja, status_meja
  FROM nf2_pesanan ORDER BY id_pesanan;

-- ============================================================================
-- TAHAP 3. 3NF
-- Syarat: 2NF + tidak ada transitive dependency (non-key -> non-key).
--
--   nf2_pesanan.status_meja      bergantung pada id_meja        -> pindah ke meja
--   nf2_item.nama_menu/harga_menu bergantung pada id_menu       -> pindah ke menu
--   nf2_pesanan.nama_metode      bergantung pada id_metodebayar -> pindah ke metode_bayar
-- ============================================================================

-- Bukti transitive dependency: nama menu berulang di setiap baris item
SELECT '3NF: nama_menu berulang' AS bukti, id_menu, nama_menu, harga_menu, count(*) AS muncul
  FROM nf2_item GROUP BY id_menu, nama_menu, harga_menu ORDER BY id_menu;

CREATE TABLE nf3_meja (
    id_meja     VARCHAR(5)  PRIMARY KEY,
    status_meja VARCHAR(15) NOT NULL
);

CREATE TABLE nf3_menu (
    id_menu   VARCHAR(10)    PRIMARY KEY,
    nama_menu VARCHAR(100)   NOT NULL,
    harga     NUMERIC(12,2)  NOT NULL
);

CREATE TABLE nf3_metode_bayar (
    id_metodebayar VARCHAR(10) PRIMARY KEY,
    nama_metode    VARCHAR(30) NOT NULL
);

CREATE TABLE nf3_pesanan (
    id_pesanan INT         PRIMARY KEY,
    tanggal    TIMESTAMP   NOT NULL,
    id_meja    VARCHAR(5)  NOT NULL REFERENCES nf3_meja(id_meja)
);

CREATE TABLE nf3_detail_pesanan (
    id_pesanan  INT           NOT NULL REFERENCES nf3_pesanan(id_pesanan),
    no_item     INT           NOT NULL,
    id_menu     VARCHAR(10)   NOT NULL REFERENCES nf3_menu(id_menu),
    jumlah_item INT           NOT NULL,
    harga_satuan NUMERIC(12,2) NOT NULL,
    subtotal    NUMERIC(12,2) NOT NULL,
    PRIMARY KEY (id_pesanan, no_item)
);

CREATE TABLE nf3_pembayaran (
    id_pesanan     INT           PRIMARY KEY REFERENCES nf3_pesanan(id_pesanan),
    id_metodebayar VARCHAR(10)   NOT NULL REFERENCES nf3_metode_bayar(id_metodebayar),
    nominal        NUMERIC(12,2) NOT NULL,
    status_bayar   VARCHAR(15)   NOT NULL
);

INSERT INTO nf3_meja     SELECT DISTINCT id_meja, status_meja FROM nf2_pesanan;
INSERT INTO nf3_menu     SELECT DISTINCT id_menu, nama_menu, harga_menu FROM nf2_item;
INSERT INTO nf3_metode_bayar SELECT DISTINCT id_metodebayar, nama_metode FROM nf2_pesanan;
INSERT INTO nf3_pesanan  SELECT id_pesanan, tanggal, id_meja FROM nf2_pesanan;
INSERT INTO nf3_detail_pesanan
SELECT id_pesanan, no_item, id_menu, jumlah_item, harga_menu, subtotal FROM nf2_item;
INSERT INTO nf3_pembayaran
SELECT id_pesanan, id_metodebayar, nominal, status_bayar FROM nf2_pesanan;

-- Bukti: setiap fakta hanya disimpan sekali
SELECT '3NF: meja' AS relasi, count(*) AS baris FROM nf3_meja
UNION ALL SELECT '3NF: menu',            count(*) FROM nf3_menu
UNION ALL SELECT '3NF: metode_bayar',    count(*) FROM nf3_metode_bayar
UNION ALL SELECT '3NF: pesanan',         count(*) FROM nf3_pesanan
UNION ALL SELECT '3NF: detail_pesanan',  count(*) FROM nf3_detail_pesanan
UNION ALL SELECT '3NF: pembayaran',      count(*) FROM nf3_pembayaran;

-- Lossless join: hasil gabungan 3NF identik dengan 1NF
SELECT 'lossless join' AS uji,
       count(*) AS baris_1nf,
       (SELECT count(*) FROM nf3_detail_pesanan d
          JOIN nf3_pesanan p USING (id_pesanan)
          JOIN nf3_menu m USING (id_menu)) AS baris_hasil_join
  FROM nf1_pesanan_item;

-- ============================================================================
-- TAHAP 4. BCNF
-- Syarat: setiap determinant adalah candidate key.
-- Pemeriksaan dilakukan pada 8 tabel RESMI, bukan pada tabel demo.
-- ============================================================================

-- 4a. Candidate key yang benar-benar terpasang di skema resmi
SELECT t.relname AS tabel,
       i.relname AS index_unik,
       pg_get_indexdef(x.indexrelid) AS definisi
  FROM pg_index x
  JOIN pg_class i ON i.oid = x.indexrelid
  JOIN pg_class t ON t.oid = x.indrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
 WHERE n.nspname = 'public'
   AND x.indisunique
   AND t.relname IN ('meja','metode_bayar','menu','makanan','minuman',
                     'pesanan','detail_pesanan','pembayaran','stok_menu')
 ORDER BY t.relname, i.relname;

-- 4b. Bukti tidak ada redundansi: tabel detail tidak menyimpan nama/harga menu
SELECT 'detail_pesanan tanpa kolom redundan' AS uji,
       count(*) AS jumlah_kolom_nama_atau_harga
  FROM information_schema.columns
 WHERE table_schema = 'public'
   AND table_name = 'detail_pesanan'
   AND (column_name LIKE '%nama%' OR column_name IN ('harga_menu'));

-- 4c. Bukti determinan menu -> nama/harga sudah dipisah ke tabel menu
SELECT 'menu sebagai determinan' AS uji,
       count(*) AS total_menu,
       count(DISTINCT nama_menu) AS nama_unik
  FROM menu;

-- 4d. Catatan jujur: satu-satunya FD yang determinannya bukan candidate key
-- adalah subtotal = jumlah_item * harga_satuan (derived attribute).
-- Kolom ini dipertahankan karena diminta laporan Fase 3, dan dijaga oleh
-- CHECK chk_detail_subtotal + trigger fn_hitung_subtotal_detail sehingga
-- tidak pernah menyimpang dari harga_satuan.
SELECT 'derived attribute' AS uji,
       conname,
       pg_get_constraintdef(oid) AS definisi
  FROM pg_constraint
 WHERE conrelid = 'detail_pesanan'::regclass
   AND conname = 'chk_detail_subtotal';
