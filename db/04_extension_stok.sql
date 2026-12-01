-- ============================================================================
-- EKSTENSI WEB (opsional, di luar 8 tabel laporan)
-- File: 04_extension_stok.sql
-- Deskripsi: Stok menu + sinkronisasi status meja agar website bisa memotong
--            stok saat pembayaran lunas, TANPA mengubah skema 8 tabel resmi.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tabel stok menu (1:1 dengan menu)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS stok_menu (
    id_menu VARCHAR(10) PRIMARY KEY,
    stok    INT NOT NULL DEFAULT 0,
    CONSTRAINT fk_stok_menu
        FOREIGN KEY (id_menu) REFERENCES menu(id_menu)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT chk_stok_menu
        CHECK (stok >= 0)
);

INSERT INTO stok_menu (id_menu, stok) VALUES
    ('M01', 25), ('M02', 20), ('M03', 30), ('M04', 18),
    ('M05', 22), ('M06',  0), ('M07', 60), ('M08', 45),
    ('M09', 25), ('M10', 15), ('M11', 20), ('M12',  0)
ON CONFLICT (id_menu) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. Potong stok otomatis saat pembayaran berstatus 'Lunas'
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_potong_stok_menu()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status_bayar = 'Lunas'
       AND (TG_OP = 'INSERT' OR OLD.status_bayar IS DISTINCT FROM 'Lunas') THEN

        UPDATE stok_menu s
           SET stok = GREATEST(s.stok - d.qty, 0)
          FROM (
                SELECT id_menu, SUM(jumlah_item) AS qty
                  FROM detail_pesanan
                 WHERE id_pesanan = NEW.id_pesanan
                 GROUP BY id_menu
               ) d
         WHERE s.id_menu = d.id_menu;

        UPDATE menu m
           SET status_sedia = 'Habis'
          FROM stok_menu s
         WHERE m.id_menu = s.id_menu
           AND s.stok <= 0
           AND m.status_sedia <> 'Habis';
    END IF;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_potong_stok_menu ON pembayaran;
CREATE TRIGGER trg_potong_stok_menu
    AFTER INSERT OR UPDATE OF status_bayar ON pembayaran
    FOR EACH ROW
    EXECUTE FUNCTION fn_potong_stok_menu();

-- ----------------------------------------------------------------------------
-- 2b. Longgarkan validasi pembayaran (override 01_ddl_schema.sql)
-- Pesanan tidak lagi wajib 'Selesai' saat dibayar, supaya alurnya tetap
-- Dipesan -> Diproses -> Selesai dan statusnya bisa dipantau pelanggan.
-- ----------------------------------------------------------------------------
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

    IF v_status_pesanan = 'Batal' THEN
        RAISE EXCEPTION 'Pembayaran ditolak: pesanan % sudah dibatalkan.', NEW.id_pesanan;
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

-- ----------------------------------------------------------------------------
-- 3. Sinkronisasi status meja mengikuti pesanan aktif
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_sync_status_meja()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE meja
           SET status_meja = 'Terisi'
         WHERE id_meja = NEW.id_meja
           AND status_meja = 'Tersedia';
    ELSIF TG_OP = 'UPDATE' AND NEW.status_pesanan IS DISTINCT FROM OLD.status_pesanan THEN
        -- Meja hanya dibebaskan otomatis saat pesanan dibatalkan.
        -- Pesanan 'Selesai' tetap menempati meja sampai kasir melepasnya manual,
        -- supaya pelanggan yang sudah bayar tidak langsung kehilangan meja.
        IF NEW.status_pesanan = 'Batal' THEN
            UPDATE meja
               SET status_meja = 'Tersedia'
             WHERE id_meja = NEW.id_meja
               AND status_meja = 'Terisi'
               AND NOT EXISTS (
                     SELECT 1 FROM pesanan p2
                      WHERE p2.id_meja = NEW.id_meja
                        AND p2.id_pesanan <> NEW.id_pesanan
                        AND p2.status_pesanan IN ('Dipesan', 'Diproses')
                   );
        ELSE
            UPDATE meja
               SET status_meja = 'Terisi'
             WHERE id_meja = NEW.id_meja
               AND status_meja = 'Tersedia';
        END IF;
    END IF;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_status_meja_ins ON pesanan;
CREATE TRIGGER trg_sync_status_meja_ins
    AFTER INSERT ON pesanan
    FOR EACH ROW
    EXECUTE FUNCTION fn_sync_status_meja();

DROP TRIGGER IF EXISTS trg_sync_status_meja_upd ON pesanan;
CREATE TRIGGER trg_sync_status_meja_upd
    AFTER UPDATE OF status_pesanan ON pesanan
    FOR EACH ROW
    EXECUTE FUNCTION fn_sync_status_meja();

-- Trigger lama: meja bebas otomatis saat lunas. Dihapus karena kasir yang
-- memegang kendali pelepasan meja.
DROP TRIGGER IF EXISTS trg_sync_meja_bayar ON pembayaran;
DROP FUNCTION IF EXISTS fn_sync_meja_setelah_bayar();

-- ----------------------------------------------------------------------------
-- 3b. Hapus pesanan langsung dari database (psql) tetap konsisten
-- Trigger BEFORE DELETE: stok dikembalikan, pembayaran & detail dibersihkan,
-- meja dibebaskan. Jadi hapus dari DB = hapus dari web, dan sebaliknya.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_bersihkan_pesanan_dihapus()
RETURNS TRIGGER AS $$
DECLARE
    v_lunas BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM pembayaran
         WHERE id_pesanan = OLD.id_pesanan AND status_bayar = 'Lunas'
    ) INTO v_lunas;

    -- stok hanya dikembalikan kalau memang sudah pernah dipotong
    IF v_lunas THEN
        UPDATE stok_menu s
           SET stok = s.stok + d.qty
          FROM (SELECT id_menu, SUM(jumlah_item) AS qty
                  FROM detail_pesanan
                 WHERE id_pesanan = OLD.id_pesanan
                 GROUP BY id_menu) d
         WHERE s.id_menu = d.id_menu;

        UPDATE menu m
           SET status_sedia = 'Tersedia'
          FROM stok_menu s
         WHERE m.id_menu = s.id_menu
           AND s.stok > 0
           AND m.status_sedia = 'Habis';
    END IF;

    -- pembayaran masih RESTRICT, jadi harus dihapus lebih dulu
    DELETE FROM pembayaran WHERE id_pesanan = OLD.id_pesanan;

    -- meja bebas kalau tidak ada pesanan aktif lain di sana
    IF NOT EXISTS (
        SELECT 1 FROM pesanan
         WHERE id_meja = OLD.id_meja
           AND id_pesanan <> OLD.id_pesanan
           AND status_pesanan IN ('Dipesan', 'Diproses')
    ) THEN
        UPDATE meja
           SET status_meja = 'Tersedia'
         WHERE id_meja = OLD.id_meja
           AND status_meja = 'Terisi';
    END IF;

    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_bersihkan_pesanan_dihapus ON pesanan;
CREATE TRIGGER trg_bersihkan_pesanan_dihapus
    BEFORE DELETE ON pesanan
    FOR EACH ROW
    EXECUTE FUNCTION fn_bersihkan_pesanan_dihapus();

-- ----------------------------------------------------------------------------
-- 4. Gambar menu (opsional, untuk tampilan web)
-- ----------------------------------------------------------------------------
ALTER TABLE stok_menu ADD COLUMN IF NOT EXISTS gambar VARCHAR(255);

UPDATE stok_menu SET gambar = 'images/es teh manis.jpg' WHERE id_menu = 'M07';
UPDATE stok_menu SET gambar = 'images/es jeruk.jpg'     WHERE id_menu = 'M08';

-- ----------------------------------------------------------------------------
-- 5. Gambar seluruh menu (folder images/)
-- ----------------------------------------------------------------------------
UPDATE stok_menu SET gambar = v.gambar
  FROM (VALUES
    ('M01', 'images/nasi goreng.jpg'),
    ('M02', 'images/ayam bakar madu.jpg'),
    ('M03', 'images/mie ayam jamur.avif'),
    ('M04', 'images/sate ayam.jpg'),
    ('M05', 'images/soto lamongan.jpg'),
    ('M06', 'images/nasi-rendang.jpg'),
    ('M07', 'images/es teh manis.jpg'),
    ('M08', 'images/es jeruk.jpg'),
    ('M09', 'images/kopi-susu-gula-aren.jpeg'),
    ('M10', 'images/jus alpukat.jpeg'),
    ('M11', 'images/lemon tea.avif'),
    ('M12', 'images/matcha lattee.jpg')
  ) AS v(id_menu, gambar)
 WHERE stok_menu.id_menu = v.id_menu;
