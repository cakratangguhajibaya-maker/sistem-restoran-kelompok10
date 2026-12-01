-- ============================================================================
-- TUGAS PROYEK FASE 3: PERANCANGAN FISIK & IMPLEMENTASI BASIS DATA
-- Sistem Pemesanan Restoran (PostgreSQL)
-- Kelompok:
--   - Aqila Firzanah Inas (M0405251024)
--   - Cakra Tangguh Ajibaya (M0405251043)
--   - Lutfan Reza Prananto (M0405251082)
-- Paralel 8 - Program Studi Kecerdasan Buatan, SSMI IPB University (2026)
-- ============================================================================
-- File: 01_ddl_schema.sql
-- Deskripsi: DDL pembuatan 8 tabel sesuai skema relasional 3NF Tahap 2,
--            constraint integritas, index optimasi, partial unique index,
--            dan trigger bisnis pada PostgreSQL.
-- ============================================================================

-- Bersihkan objek lama jika dijalankan ulang di dalam database target
DROP TABLE IF EXISTS pembayaran CASCADE;
DROP TABLE IF EXISTS detail_pesanan CASCADE;
DROP TABLE IF EXISTS pesanan CASCADE;
DROP TABLE IF EXISTS minuman CASCADE;
DROP TABLE IF EXISTS makanan CASCADE;
DROP TABLE IF EXISTS menu CASCADE;
DROP TABLE IF EXISTS metode_bayar CASCADE;
DROP TABLE IF EXISTS meja CASCADE;

DROP FUNCTION IF EXISTS fn_hitung_subtotal_detail() CASCADE;
DROP FUNCTION IF EXISTS fn_update_total_harga_pesanan() CASCADE;
DROP FUNCTION IF EXISTS fn_validasi_pembayaran() CASCADE;
DROP FUNCTION IF EXISTS fn_cek_disjoint_makanan() CASCADE;
DROP FUNCTION IF EXISTS fn_cek_disjoint_minuman() CASCADE;

-- ----------------------------------------------------------------------------
-- 1. Tabel Master: meja
-- ----------------------------------------------------------------------------
CREATE TABLE meja (
    id_meja     VARCHAR(5)  PRIMARY KEY,
    status_meja VARCHAR(15) NOT NULL DEFAULT 'Tersedia',
    CONSTRAINT chk_meja_status
        CHECK (status_meja IN ('Tersedia', 'Terisi', 'Reservasi'))
);

-- ----------------------------------------------------------------------------
-- 2. Tabel Master: metode_bayar
-- ----------------------------------------------------------------------------
CREATE TABLE metode_bayar (
    id_metodebayar VARCHAR(10) PRIMARY KEY,
    nama_metode    VARCHAR(30) NOT NULL UNIQUE
);

-- ----------------------------------------------------------------------------
-- 3. Tabel Superclass: menu
-- ----------------------------------------------------------------------------
CREATE TABLE menu (
    id_menu      VARCHAR(10)    PRIMARY KEY,
    nama_menu    VARCHAR(100)   NOT NULL,
    harga        NUMERIC(12, 2) NOT NULL,
    status_sedia VARCHAR(15)    NOT NULL DEFAULT 'Tersedia',
    CONSTRAINT chk_menu_harga
        CHECK (harga > 0),
    CONSTRAINT chk_menu_status_sedia
        CHECK (status_sedia IN ('Tersedia', 'Habis'))
);

-- ----------------------------------------------------------------------------
-- 4. Tabel Subclass: makanan (Spesialisasi Disjoint dari menu)
-- ----------------------------------------------------------------------------
CREATE TABLE makanan (
    id_menu       VARCHAR(10) PRIMARY KEY,
    tingkat_pedas SMALLINT    NOT NULL DEFAULT 0,
    CONSTRAINT fk_makanan_menu
        FOREIGN KEY (id_menu)
        REFERENCES menu(id_menu)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT chk_makanan_tingkat_pedas
        CHECK (tingkat_pedas BETWEEN 0 AND 5)
);

-- ----------------------------------------------------------------------------
-- 5. Tabel Subclass: minuman (Spesialisasi Disjoint dari menu)
-- ----------------------------------------------------------------------------
CREATE TABLE minuman (
    id_menu      VARCHAR(10) PRIMARY KEY,
    ukuran_gelas VARCHAR(15) NOT NULL DEFAULT '16 oz',
    CONSTRAINT fk_minuman_menu
        FOREIGN KEY (id_menu)
        REFERENCES menu(id_menu)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT chk_minuman_ukuran_gelas
        CHECK (ukuran_gelas IN ('12 oz', '16 oz', '22 oz'))
);

-- ----------------------------------------------------------------------------
-- 6. Tabel Transaksi Header: pesanan
-- ----------------------------------------------------------------------------
CREATE TABLE pesanan (
    id_pesanan      SERIAL         PRIMARY KEY,
    id_meja         VARCHAR(5)     NOT NULL,
    tanggal_pesanan TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    total_harga     NUMERIC(12, 2) NOT NULL DEFAULT 0,
    status_pesanan  VARCHAR(15)    NOT NULL DEFAULT 'Dipesan',
    CONSTRAINT fk_pesanan_meja
        FOREIGN KEY (id_meja)
        REFERENCES meja(id_meja)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT chk_pesanan_total_harga
        CHECK (total_harga >= 0),
    CONSTRAINT chk_pesanan_status
        CHECK (status_pesanan IN ('Dipesan', 'Diproses', 'Selesai', 'Batal'))
);

-- ----------------------------------------------------------------------------
-- 7. Tabel Weak Entity: detail_pesanan
-- ----------------------------------------------------------------------------
CREATE TABLE detail_pesanan (
    id_pesanan   INT            NOT NULL,
    no_item      INT            NOT NULL,
    id_menu      VARCHAR(10)    NOT NULL,
    jumlah_item  INT            NOT NULL,
    harga_satuan NUMERIC(12, 2) NOT NULL,
    subtotal     NUMERIC(12, 2) NOT NULL,
    catatan      VARCHAR(255),
    PRIMARY KEY (id_pesanan, no_item),
    CONSTRAINT fk_detail_pesanan_pesanan
        FOREIGN KEY (id_pesanan)
        REFERENCES pesanan(id_pesanan)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT fk_detail_pesanan_menu
        FOREIGN KEY (id_menu)
        REFERENCES menu(id_menu)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT chk_detail_no_item
        CHECK (no_item >= 1),
    CONSTRAINT chk_detail_jumlah_item
        CHECK (jumlah_item >= 1),
    CONSTRAINT chk_detail_harga_satuan
        CHECK (harga_satuan > 0),
    CONSTRAINT chk_detail_subtotal
        CHECK (subtotal = jumlah_item * harga_satuan)
);

-- ----------------------------------------------------------------------------
-- 8. Tabel Transaksi Pembayaran: pembayaran (Relasi 1:1 dengan pesanan)
-- ----------------------------------------------------------------------------
CREATE TABLE pembayaran (
    id_bayar       SERIAL         PRIMARY KEY,
    id_pesanan     INT            NOT NULL UNIQUE,
    id_metodebayar VARCHAR(10)    NOT NULL,
    waktu_bayar    TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    nominal        NUMERIC(12, 2) NOT NULL,
    status_bayar   VARCHAR(15)    NOT NULL DEFAULT 'Pending',
    CONSTRAINT fk_pembayaran_pesanan
        FOREIGN KEY (id_pesanan)
        REFERENCES pesanan(id_pesanan)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT fk_pembayaran_metode
        FOREIGN KEY (id_metodebayar)
        REFERENCES metode_bayar(id_metodebayar)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT chk_pembayaran_nominal
        CHECK (nominal > 0),
    CONSTRAINT chk_pembayaran_status
        CHECK (status_bayar IN ('Pending', 'Lunas', 'Gagal'))
);

-- ============================================================================
-- INDEX OPTIMASI & UNIQUE INDEX PARSIAL
-- ============================================================================

-- Aturan bisnis: Satu meja hanya boleh memiliki 1 pesanan aktif ('Dipesan' atau 'Diproses')
CREATE UNIQUE INDEX uq_pesanan_aktif_per_meja
    ON pesanan (id_meja)
    WHERE status_pesanan IN ('Dipesan', 'Diproses');

-- Index untuk mempercepat pencarian meja tersedia oleh pelayan
CREATE INDEX idx_meja_status
    ON meja (status_meja);

-- Index untuk katalog menu tersedia
CREATE INDEX idx_menu_status_sedia
    ON menu (status_sedia);

-- Index komposit untuk antrean pesanan aktif di dapur (diurutkan paling lama)
CREATE INDEX idx_pesanan_status_tanggal
    ON pesanan (status_pesanan, tanggal_pesanan);

-- Index pada FK detail_pesanan(id_menu) untuk rekap menu terfavorit
CREATE INDEX idx_detail_pesanan_id_menu
    ON detail_pesanan (id_menu);

-- Index untuk rekap pendapatan harian dari transaksi 'Lunas'
CREATE INDEX idx_pembayaran_status_waktu
    ON pembayaran (status_bayar, waktu_bayar);

-- Index pada FK pembayaran(id_metodebayar) untuk rekap per metode bayar
CREATE INDEX idx_pembayaran_metode
    ON pembayaran (id_metodebayar);

-- ============================================================================
-- FUNGSI & TRIGGER INTEGRITAS BISNIS
-- ============================================================================

-- 1. Trigger Disjoint Specialization: menu tidak boleh sekaligus di makanan dan minuman
CREATE OR REPLACE FUNCTION fn_cek_disjoint_makanan()
RETURNS TRIGGER AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM minuman WHERE id_menu = NEW.id_menu) THEN
        RAISE EXCEPTION 'Pelanggaran disjoint: id_menu % sudah terdaftar pada tabel minuman.', NEW.id_menu;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_cek_disjoint_makanan
    BEFORE INSERT OR UPDATE OF id_menu ON makanan
    FOR EACH ROW
    EXECUTE FUNCTION fn_cek_disjoint_makanan();

CREATE OR REPLACE FUNCTION fn_cek_disjoint_minuman()
RETURNS TRIGGER AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM makanan WHERE id_menu = NEW.id_menu) THEN
        RAISE EXCEPTION 'Pelanggaran disjoint: id_menu % sudah terdaftar pada tabel makanan.', NEW.id_menu;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_cek_disjoint_minuman
    BEFORE INSERT OR UPDATE OF id_menu ON minuman
    FOR EACH ROW
    EXECUTE FUNCTION fn_cek_disjoint_minuman();

-- 2. Trigger Otomatisasi Subtotal pada detail_pesanan
CREATE OR REPLACE FUNCTION fn_hitung_subtotal_detail()
RETURNS TRIGGER AS $$
DECLARE
    v_harga_menu NUMERIC(12, 2);
BEGIN
    -- Jika harga_satuan belum diisi, ambil snapshot harga saat ini dari tabel menu
    IF NEW.harga_satuan IS NULL THEN
        SELECT harga INTO v_harga_menu
        FROM menu
        WHERE id_menu = NEW.id_menu;

        IF v_harga_menu IS NULL THEN
            RAISE EXCEPTION 'Menu dengan id_menu % tidak ditemukan.', NEW.id_menu;
        END IF;

        NEW.harga_satuan := v_harga_menu;
    END IF;

    NEW.subtotal := NEW.jumlah_item * NEW.harga_satuan;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_hitung_subtotal_detail
    BEFORE INSERT OR UPDATE OF id_menu, jumlah_item, harga_satuan ON detail_pesanan
    FOR EACH ROW
    EXECUTE FUNCTION fn_hitung_subtotal_detail();

-- 3. Trigger Otomatisasi total_harga pada tabel pesanan
CREATE OR REPLACE FUNCTION fn_update_total_harga_pesanan()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        UPDATE pesanan
        SET total_harga = COALESCE((
            SELECT SUM(subtotal)
            FROM detail_pesanan
            WHERE id_pesanan = NEW.id_pesanan
        ), 0)
        WHERE id_pesanan = NEW.id_pesanan;
    END IF;

    IF TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND OLD.id_pesanan IS DISTINCT FROM NEW.id_pesanan) THEN
        UPDATE pesanan
        SET total_harga = COALESCE((
            SELECT SUM(subtotal)
            FROM detail_pesanan
            WHERE id_pesanan = OLD.id_pesanan
        ), 0)
        WHERE id_pesanan = OLD.id_pesanan;
    END IF;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_update_total_harga_pesanan
    AFTER INSERT OR UPDATE OR DELETE ON detail_pesanan
    FOR EACH ROW
    EXECUTE FUNCTION fn_update_total_harga_pesanan();

-- 4. Trigger Validasi Pembayaran:
--    Pembayaran hanya boleh dicatat jika pesanan berstatus 'Selesai'
--    dan nominal >= total_harga pesanan.
CREATE OR REPLACE FUNCTION fn_validasi_pembayaran()
RETURNS TRIGGER AS $$
DECLARE
    v_status_pesanan VARCHAR(15);
    v_total_harga    NUMERIC(12, 2);
BEGIN
    SELECT status_pesanan, total_harga
    INTO v_status_pesanan, v_total_harga
    FROM pesanan
    WHERE id_pesanan = NEW.id_pesanan;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Pesanan dengan id_pesanan % tidak ditemukan.', NEW.id_pesanan;
    END IF;

    IF v_status_pesanan <> 'Selesai' THEN
        RAISE EXCEPTION 'Pembayaran ditolak: pesanan % berstatus ''%'', harus berstatus ''Selesai''.',
            NEW.id_pesanan, v_status_pesanan;
    END IF;

    IF v_total_harga <= 0 THEN
        RAISE EXCEPTION 'Pembayaran ditolak: pesanan % belum memiliki item dengan total harga > 0.',
            NEW.id_pesanan;
    END IF;

    IF NEW.nominal < v_total_harga THEN
        RAISE EXCEPTION 'Pembayaran ditolak: nominal (Rp%) kurang dari total harga pesanan (Rp%).',
            NEW.nominal, v_total_harga;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_validasi_pembayaran
    BEFORE INSERT OR UPDATE OF id_pesanan, nominal ON pembayaran
    FOR EACH ROW
    EXECUTE FUNCTION fn_validasi_pembayaran();
