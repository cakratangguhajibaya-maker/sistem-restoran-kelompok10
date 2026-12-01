// ============================================================
// Server API Sistem Pemesanan Restoran
// Express + PostgreSQL (pg)
// Skema mengikuti 01_ddl_schema.sql (8 tabel resmi) +
// 04_extension_stok.sql (stok & sinkronisasi status meja).
// ============================================================
require('dotenv').config();

const express = require('express');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;

const pool = new Pool({
  host: process.env.PGHOST || 'localhost',
  port: Number(process.env.PGPORT || 5432),
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD || '',
  database: process.env.PGDATABASE || 'sistem_restoran'
});

app.use(express.json());
app.use(express.static(__dirname));

const wrap = (fn) => (req, res) => fn(req, res).catch((err) => {
  console.error(err);
  res.status(500).json({ error: err.message });
});

// ------------------------------------------------------------
// GET /api/menu — katalog menu + atribut disjoint + stok
// ------------------------------------------------------------
app.get('/api/menu', wrap(async (req, res) => {
  const { rows } = await pool.query(`
    SELECT m.id_menu,
           m.nama_menu,
           m.harga,
           m.status_sedia,
           COALESCE(s.stok, 0) AS stok,
           s.gambar,
           CASE WHEN mk.id_menu IS NOT NULL THEN 'makanan'
                WHEN mn.id_menu IS NOT NULL THEN 'minuman'
                ELSE 'lainnya' END AS kategori,
           mk.tingkat_pedas,
           mn.ukuran_gelas
      FROM menu m
      LEFT JOIN makanan mk ON mk.id_menu = m.id_menu
      LEFT JOIN minuman mn ON mn.id_menu = m.id_menu
      LEFT JOIN stok_menu s ON s.id_menu = m.id_menu
     ORDER BY kategori DESC, m.id_menu
  `);
  res.json(rows);
}));

// ------------------------------------------------------------
// GET /api/meja
// ------------------------------------------------------------
app.get('/api/meja', wrap(async (req, res) => {
  const { rows } = await pool.query(
    'SELECT id_meja, status_meja FROM meja ORDER BY id_meja'
  );
  res.json(rows);
}));

// ------------------------------------------------------------
// GET /api/metode-bayar
// ------------------------------------------------------------
app.get('/api/metode-bayar', wrap(async (req, res) => {
  const { rows } = await pool.query(
    'SELECT id_metodebayar, nama_metode FROM metode_bayar ORDER BY id_metodebayar'
  );
  res.json(rows);
}));

// ------------------------------------------------------------
// POST /api/pesanan — buat pesanan + detail (transaksi)
// body: { id_meja, items: [{ id_menu, jumlah_item, catatan }] }
// ------------------------------------------------------------
app.post('/api/pesanan', wrap(async (req, res) => {
  const { id_meja, items } = req.body || {};

  if (!id_meja) return res.status(400).json({ error: 'id_meja wajib diisi' });
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'items tidak boleh kosong' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const meja = await client.query(
      'SELECT status_meja FROM meja WHERE id_meja = $1 FOR UPDATE',
      [id_meja]
    );
    if (meja.rowCount === 0) throw new Error('Meja tidak ditemukan');
    if (meja.rows[0].status_meja !== 'Tersedia') {
      throw new Error(`Meja ${id_meja} sedang ${meja.rows[0].status_meja}`);
    }

    const pesanan = await client.query(
      'INSERT INTO pesanan (id_meja) VALUES ($1) RETURNING id_pesanan',
      [id_meja]
    );
    const idPesanan = pesanan.rows[0].id_pesanan;

    let no = 1;
    for (const item of items) {
      const menu = await client.query(
        `SELECT m.harga, m.status_sedia, COALESCE(s.stok, 0) AS stok
           FROM menu m LEFT JOIN stok_menu s ON s.id_menu = m.id_menu
          WHERE m.id_menu = $1`,
        [item.id_menu]
      );
      if (menu.rowCount === 0) throw new Error(`Menu ${item.id_menu} tidak ditemukan`);
      if (menu.rows[0].status_sedia !== 'Tersedia') {
        throw new Error(`Menu ${item.id_menu} sedang habis`);
      }

      const qty = Number(item.jumlah_item) || 1;
      if (qty > Number(menu.rows[0].stok)) {
        throw new Error(`Stok menu ${item.id_menu} tidak cukup`);
      }

      await client.query(
        `INSERT INTO detail_pesanan
           (id_pesanan, no_item, id_menu, jumlah_item, harga_satuan, subtotal, catatan)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          idPesanan,
          no++,
          item.id_menu,
          qty,
          menu.rows[0].harga,
          qty * Number(menu.rows[0].harga),
          item.catatan || null
        ]
      );
    }

    await client.query('COMMIT');

    const total = await pool.query(
      'SELECT total_harga, status_pesanan FROM pesanan WHERE id_pesanan = $1',
      [idPesanan]
    );

    res.status(201).json({
      id_pesanan: idPesanan,
      id_meja,
      total_harga: total.rows[0].total_harga,
      status_pesanan: total.rows[0].status_pesanan
    });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(400).json({ error: err.message });
  } finally {
    client.release();
  }
}));

// ------------------------------------------------------------
// GET /api/pesanan/:id — rincian nota
// ------------------------------------------------------------
app.get('/api/pesanan/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);

  const pesanan = await pool.query(
    `SELECT p.id_pesanan, p.id_meja, p.tanggal_pesanan, p.total_harga, p.status_pesanan,
            pb.id_bayar, pb.status_bayar, pb.nominal, pb.waktu_bayar,
            pb.id_metodebayar, mb.nama_metode
       FROM pesanan p
       LEFT JOIN pembayaran pb ON pb.id_pesanan = p.id_pesanan
       LEFT JOIN metode_bayar mb ON mb.id_metodebayar = pb.id_metodebayar
      WHERE p.id_pesanan = $1`,
    [id]
  );
  if (pesanan.rowCount === 0) return res.status(404).json({ error: 'Pesanan tidak ditemukan' });

  const detail = await pool.query(
    `SELECT d.no_item, d.id_menu, m.nama_menu, d.jumlah_item,
            d.harga_satuan, d.subtotal, d.catatan
       FROM detail_pesanan d
       JOIN menu m ON m.id_menu = d.id_menu
      WHERE d.id_pesanan = $1
      ORDER BY d.no_item`,
    [id]
  );

  res.json({ ...pesanan.rows[0], items: detail.rows });
}));

// ------------------------------------------------------------
// PATCH /api/pesanan/:id/status
// ------------------------------------------------------------
app.patch('/api/pesanan/:id/status', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const { status_pesanan } = req.body || {};
  const allowed = ['Dipesan', 'Diproses', 'Selesai', 'Batal'];

  if (!allowed.includes(status_pesanan)) {
    return res.status(400).json({ error: `status_pesanan harus salah satu dari ${allowed.join(', ')}` });
  }

  const { rows } = await pool.query(
    `UPDATE pesanan SET status_pesanan = $1
      WHERE id_pesanan = $2
      RETURNING id_pesanan, id_meja, total_harga, status_pesanan`,
    [status_pesanan, id]
  );
  if (rows.length === 0) return res.status(404).json({ error: 'Pesanan tidak ditemukan' });
  res.json(rows[0]);
}));

// ------------------------------------------------------------
// DELETE /api/pesanan/:id — hapus pesanan (mis. gagal / dobel)
// Stok dikembalikan bila pembayaran sudah Lunas, lalu meja dibebaskan
// bila tidak ada lagi pesanan aktif di meja tersebut.
// ------------------------------------------------------------
app.delete('/api/pesanan/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'id_pesanan tidak valid' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const cek = await client.query(
      `SELECT p.id_pesanan, p.id_meja, p.status_pesanan, pb.status_bayar
         FROM pesanan p
         LEFT JOIN pembayaran pb ON pb.id_pesanan = p.id_pesanan
        WHERE p.id_pesanan = $1
        FOR UPDATE OF p`,
      [id]
    );
    if (cek.rowCount === 0) throw new Error('Pesanan tidak ditemukan');

    const { id_meja, status_bayar } = cek.rows[0];

    // Trigger BEFORE DELETE fn_bersihkan_pesanan_dihapus yang mengurus
    // pengembalian stok, penghapusan pembayaran, dan pelepasan meja.
    // detail_pesanan ikut terhapus lewat ON DELETE CASCADE.
    await client.query('DELETE FROM pesanan WHERE id_pesanan = $1', [id]);

    await client.query('COMMIT');
    res.json({ ok: true, id_pesanan: id, id_meja, stok_dikembalikan: status_bayar === 'Lunas' });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(400).json({ error: err.message });
  } finally {
    client.release();
  }
}));

// ------------------------------------------------------------
// POST /api/pembayaran
// body: { id_pesanan, id_metodebayar, status_bayar }
// Status pesanan dibiarkan apa adanya (Dipesan), supaya kasir masih bisa
// memproses dan pelanggan bisa memantau lewat halaman status.
// ------------------------------------------------------------
app.post('/api/pembayaran', wrap(async (req, res) => {
  const { id_pesanan, id_metodebayar, status_bayar } = req.body || {};
  if (!id_pesanan || !id_metodebayar) {
    return res.status(400).json({ error: 'id_pesanan dan id_metodebayar wajib diisi' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const pesanan = await client.query(
      'SELECT total_harga FROM pesanan WHERE id_pesanan = $1 FOR UPDATE',
      [id_pesanan]
    );
    if (pesanan.rowCount === 0) throw new Error('Pesanan tidak ditemukan');
    const total = Number(pesanan.rows[0].total_harga);
    if (total <= 0) throw new Error('Pesanan belum memiliki item');

    // Status pesanan TIDAK diubah jadi 'Selesai' di sini. Pesanan tetap
    // 'Dipesan' supaya kasir bisa memprosesnya dan pelanggan bisa memantau.
    const bayar = await client.query(
      `INSERT INTO pembayaran (id_pesanan, id_metodebayar, nominal, status_bayar)
       VALUES ($1, $2, $3, COALESCE($4, 'Pending'))
       RETURNING id_bayar, id_pesanan, id_metodebayar, waktu_bayar, nominal, status_bayar`,
      [id_pesanan, id_metodebayar, total, status_bayar || null]
    );

    await client.query('COMMIT');
    res.status(201).json(bayar.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(400).json({ error: err.message });
  } finally {
    client.release();
  }
}));

// ------------------------------------------------------------
// PATCH /api/pembayaran/:id_pesanan — ubah status bayar
// 'Lunas' memicu trigger potong stok.
// ------------------------------------------------------------
app.patch('/api/pembayaran/:id_pesanan', wrap(async (req, res) => {
  const id = Number(req.params.id_pesanan);
  const { status_bayar } = req.body || {};
  const allowed = ['Pending', 'Lunas', 'Gagal'];

  if (!allowed.includes(status_bayar)) {
    return res.status(400).json({ error: `status_bayar harus salah satu dari ${allowed.join(', ')}` });
  }

  const { rows } = await pool.query(
    `UPDATE pembayaran SET status_bayar = $1
      WHERE id_pesanan = $2
      RETURNING id_bayar, id_pesanan, id_metodebayar, waktu_bayar, nominal, status_bayar`,
    [status_bayar, id]
  );
  if (rows.length === 0) return res.status(404).json({ error: 'Pembayaran tidak ditemukan' });
  res.json(rows[0]);
}));

// ------------------------------------------------------------
// GET /api/laporan/pendapatan-harian
// ------------------------------------------------------------
app.get('/api/laporan/pendapatan-harian', wrap(async (req, res) => {
  const { rows } = await pool.query(`
    SELECT DATE(pb.waktu_bayar) AS tanggal,
           COUNT(pb.id_bayar)   AS jumlah_transaksi,
           SUM(p.total_harga)   AS total_pendapatan
      FROM pembayaran pb
      JOIN pesanan p ON p.id_pesanan = pb.id_pesanan
     WHERE pb.status_bayar = 'Lunas'
     GROUP BY DATE(pb.waktu_bayar)
     ORDER BY tanggal DESC
  `);
  res.json(rows);
}));

// ============================================================
// ENDPOINT PANEL KASIR / ADMIN
// ============================================================

// ------------------------------------------------------------
// GET /api/admin/ringkasan — angka utama dashboard
// ------------------------------------------------------------
app.get('/api/admin/ringkasan', wrap(async (req, res) => {
  const [pesanan, pendapatan, menu, meja] = await Promise.all([
    pool.query(`
      SELECT COUNT(*) FILTER (WHERE status_pesanan = 'Dipesan')  AS dipesan,
             COUNT(*) FILTER (WHERE status_pesanan = 'Diproses') AS diproses,
             COUNT(*) FILTER (WHERE status_pesanan = 'Selesai')  AS selesai,
             COUNT(*) FILTER (WHERE status_pesanan = 'Batal')    AS batal
        FROM pesanan
    `),
    pool.query(`
      SELECT COALESCE(SUM(nominal), 0) AS omzet,
             COUNT(*)                  AS transaksi
        FROM pembayaran
       WHERE status_bayar = 'Lunas'
         AND DATE(waktu_bayar) = CURRENT_DATE
    `),
    pool.query(`
      SELECT COUNT(*) FILTER (WHERE m.status_sedia = 'Tersedia') AS tersedia,
             COUNT(*) FILTER (WHERE COALESCE(s.stok, 0) <= 0)     AS habis
        FROM menu m LEFT JOIN stok_menu s ON s.id_menu = m.id_menu
    `),
    pool.query(`
      SELECT COUNT(*) FILTER (WHERE status_meja = 'Tersedia')  AS tersedia,
             COUNT(*) FILTER (WHERE status_meja = 'Terisi')    AS terisi,
             COUNT(*) FILTER (WHERE status_meja = 'Reservasi') AS reservasi
        FROM meja
    `)
  ]);

  res.json({
    pesanan: pesanan.rows[0],
    pendapatan: pendapatan.rows[0],
    menu: menu.rows[0],
    meja: meja.rows[0]
  });
}));

// ------------------------------------------------------------
// GET /api/admin/pesanan — antrean + riwayat beserta pembayaran
// query: ?status=aktif|semua
// 'aktif' = masih berjalan ATAU belum lunas (perlu ditagih kasir)
// ------------------------------------------------------------
app.get('/api/admin/pesanan', wrap(async (req, res) => {
  const status = req.query.status === 'semua' ? null : 'aktif';

  const { rows } = await pool.query(`
    SELECT p.id_pesanan,
           p.id_meja,
           p.tanggal_pesanan,
           p.total_harga,
           p.status_pesanan,
           pb.status_bayar,
           pb.id_metodebayar,
           mb.nama_metode,
           COALESCE(d.jumlah_item, 0) AS jumlah_item
      FROM pesanan p
      LEFT JOIN pembayaran pb ON pb.id_pesanan = p.id_pesanan
      LEFT JOIN metode_bayar mb ON mb.id_metodebayar = pb.id_metodebayar
      LEFT JOIN (
        SELECT id_pesanan, SUM(jumlah_item) AS jumlah_item
          FROM detail_pesanan GROUP BY id_pesanan
      ) d ON d.id_pesanan = p.id_pesanan
     ${status === 'aktif'
       ? `WHERE p.status_pesanan IN ('Dipesan', 'Diproses')
             OR (p.status_pesanan <> 'Batal' AND pb.status_bayar IN ('Pending', 'Gagal'))
             OR (p.status_pesanan <> 'Batal' AND pb.id_bayar IS NULL)`
       : ''}
     ORDER BY p.tanggal_pesanan DESC
     LIMIT 200
  `);

  res.json(rows);
}));

// ------------------------------------------------------------
// PATCH /api/menu/:id — ubah harga & status ketersediaan
// ------------------------------------------------------------
app.patch('/api/menu/:id', wrap(async (req, res) => {
  const id = req.params.id;
  const { harga, status_sedia } = req.body || {};

  const fields = [];
  const values = [];

  if (harga !== undefined) {
    const n = Number(harga);
    if (!Number.isFinite(n) || n <= 0) {
      return res.status(400).json({ error: 'harga harus angka > 0' });
    }
    values.push(n);
    fields.push(`harga = $${values.length}`);
  }

  if (status_sedia !== undefined) {
    if (!['Tersedia', 'Habis'].includes(status_sedia)) {
      return res.status(400).json({ error: "status_sedia harus 'Tersedia' atau 'Habis'" });
    }
    values.push(status_sedia);
    fields.push(`status_sedia = $${values.length}`);
  }

  if (fields.length === 0) {
    return res.status(400).json({ error: 'tidak ada field yang diubah' });
  }

  values.push(id);
  const { rows } = await pool.query(
    `UPDATE menu SET ${fields.join(', ')} WHERE id_menu = $${values.length}
     RETURNING id_menu, nama_menu, harga, status_sedia`,
    values
  );
  if (rows.length === 0) return res.status(404).json({ error: 'Menu tidak ditemukan' });
  res.json(rows[0]);
}));

// ------------------------------------------------------------
// PATCH /api/stok/:id — ubah stok (sinkron status_sedia)
// ------------------------------------------------------------
app.patch('/api/stok/:id', wrap(async (req, res) => {
  const id = req.params.id;
  const stok = Number((req.body || {}).stok);

  if (!Number.isInteger(stok) || stok < 0) {
    return res.status(400).json({ error: 'stok harus bilangan bulat >= 0' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const upd = await client.query(
      `UPDATE stok_menu SET stok = $1 WHERE id_menu = $2 RETURNING id_menu, stok`,
      [stok, id]
    );
    if (upd.rowCount === 0) throw new Error('Menu tidak ditemukan di stok_menu');

    await client.query(
      `UPDATE menu SET status_sedia = CASE WHEN $1 > 0 THEN 'Tersedia' ELSE 'Habis' END
        WHERE id_menu = $2`,
      [stok, id]
    );

    await client.query('COMMIT');
    res.json({ id_menu: id, stok, status_sedia: stok > 0 ? 'Tersedia' : 'Habis' });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(400).json({ error: err.message });
  } finally {
    client.release();
  }
}));

// ------------------------------------------------------------
// PATCH /api/meja/:id — ubah status meja
// ------------------------------------------------------------
app.patch('/api/meja/:id', wrap(async (req, res) => {
  const id = req.params.id;
  const { status_meja } = req.body || {};
  const allowed = ['Tersedia', 'Terisi', 'Reservasi'];

  if (!allowed.includes(status_meja)) {
    return res.status(400).json({ error: `status_meja harus salah satu dari ${allowed.join(', ')}` });
  }

  // Meja tidak boleh dilepas selama masih ada pesanan yang belum selesai,
  // supaya pesanan aktif tidak kehilangan mejanya.
  if (status_meja === 'Tersedia') {
    const aktif = await pool.query(
      `SELECT id_pesanan FROM pesanan
        WHERE id_meja = $1 AND status_pesanan IN ('Dipesan', 'Diproses')
        LIMIT 1`,
      [id]
    );
    if (aktif.rowCount > 0) {
      return res.status(400).json({
        error: `Meja ${id} masih punya pesanan #${aktif.rows[0].id_pesanan} yang belum selesai`
      });
    }
  }

  const { rows } = await pool.query(
    `UPDATE meja SET status_meja = $1 WHERE id_meja = $2 RETURNING id_meja, status_meja`,
    [status_meja, id]
  );
  if (rows.length === 0) return res.status(404).json({ error: 'Meja tidak ditemukan' });
  res.json(rows[0]);
}));

// ------------------------------------------------------------
// GET /api/laporan/metode-bayar — rekap per metode (Lunas)
// ------------------------------------------------------------
app.get('/api/laporan/metode-bayar', wrap(async (req, res) => {
  const { rows } = await pool.query(`
    SELECT mb.id_metodebayar,
           mb.nama_metode,
           COUNT(pb.id_bayar)              AS jumlah_transaksi,
           COALESCE(SUM(p.total_harga), 0) AS total_pendapatan
      FROM metode_bayar mb
      LEFT JOIN pembayaran pb
        ON mb.id_metodebayar = pb.id_metodebayar AND pb.status_bayar = 'Lunas'
      LEFT JOIN pesanan p ON pb.id_pesanan = p.id_pesanan
     GROUP BY mb.id_metodebayar, mb.nama_metode
     ORDER BY total_pendapatan DESC, mb.id_metodebayar
  `);
  res.json(rows);
}));

// ------------------------------------------------------------
// GET /api/laporan/menu-favorit — menu terlaris (tanpa Batal)
// ------------------------------------------------------------
app.get('/api/laporan/menu-favorit', wrap(async (req, res) => {
  const { rows } = await pool.query(`
    SELECT m.id_menu,
           m.nama_menu,
           CASE WHEN mk.id_menu IS NOT NULL THEN 'Makanan'
                WHEN mn.id_menu IS NOT NULL THEN 'Minuman'
                ELSE 'Lainnya' END AS kategori,
           SUM(dp.jumlah_item) AS total_item_terjual,
           SUM(dp.subtotal)    AS total_penjualan
      FROM detail_pesanan dp
      JOIN pesanan p ON dp.id_pesanan = p.id_pesanan
      JOIN menu m ON dp.id_menu = m.id_menu
      LEFT JOIN makanan mk ON m.id_menu = mk.id_menu
      LEFT JOIN minuman mn ON m.id_menu = mn.id_menu
     WHERE p.status_pesanan <> 'Batal'
     GROUP BY m.id_menu, m.nama_menu, kategori
     ORDER BY total_item_terjual DESC, total_penjualan DESC, m.id_menu
  `);
  res.json(rows);
}));

// ------------------------------------------------------------
app.get('/api/health', wrap(async (req, res) => {
  const { rows } = await pool.query('SELECT NOW() AS waktu');
  res.json({ ok: true, waktu: rows[0].waktu });
}));

app.listen(PORT, () => {
  console.log(`Server jalan di http://localhost:${PORT}`);
  console.log(`Panel kasir: http://localhost:${PORT}/admin/`);
});

process.on('uncaughtException', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\nPort ${PORT} sudah dipakai proses lain.`);
    console.error('Tutup server lama (atau matikan node.exe) lalu jalankan ulang.\n');
    process.exit(1);
  }
  throw err;
});
