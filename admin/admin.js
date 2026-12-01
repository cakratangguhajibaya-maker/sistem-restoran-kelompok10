// ============================================================
// Panel Kasir & Admin — Restoran Kelompok 10
// Terhubung ke API yang sama dengan website pelanggan (server.js)
// ============================================================

const rupiah = (n) => 'Rp ' + Number(n || 0).toLocaleString('id-ID');

const tanggalJam = (v) => {
  if (!v) return '-';
  const d = new Date(v);
  return d.toLocaleString('id-ID', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
  });
};

const tanggalSaja = (v) => {
  if (!v) return '-';
  return new Date(v).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
};

// ------------------------------------------------------------
// API helper
// ------------------------------------------------------------
async function api(path, options) {
  const res = await fetch('/api' + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

// ------------------------------------------------------------
// Toast
// ------------------------------------------------------------
const toastEl = document.getElementById('toast');
let toastTimer;

function toast(message, isError) {
  toastEl.textContent = message;
  toastEl.className = 'toast' + (isError ? ' toast--error' : '');
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 3200);
}

// ------------------------------------------------------------
// State
// ------------------------------------------------------------
const state = {
  view: 'ringkasan',
  menu: [],
  meja: [],
  metode: [],
  pesanan: [],
  detailId: null,
  kasirFilter: 'aktif',
  online: false
};

const VIEW_META = {
  ringkasan: ['Ringkasan', 'Kondisi restoran hari ini.'],
  kasir: ['Kasir', 'Proses pesanan masuk dan catat pembayaran.'],
  menu: ['Menu & Stok', 'Atur harga, stok, dan ketersediaan menu.'],
  meja: ['Meja', 'Pantau dan ubah status tiap meja.'],
  laporan: ['Laporan', 'Rekap pendapatan dan menu terlaris.']
};

// ------------------------------------------------------------
// Navigasi
// ------------------------------------------------------------
const sidebar = document.getElementById('sidebar');
const scrim = document.getElementById('scrim');

function setSidebar(open) {
  sidebar.classList.toggle('is-open', open);
  scrim.hidden = !open;
}

document.querySelectorAll('[data-view]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const view = btn.dataset.view;
    state.view = view;

    document.querySelectorAll('[data-view]').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
    });
    document.querySelectorAll('.view').forEach((v) => {
      v.hidden = v.id !== 'view-' + view;
    });

    const [title, sub] = VIEW_META[view];
    document.getElementById('view-title').textContent = title;
    document.getElementById('view-sub').textContent = sub;

    if (window.innerWidth <= 860) setSidebar(false);

    refresh();
  });
});

document.getElementById('sidebar-toggle').addEventListener('click', () => {
  setSidebar(!sidebar.classList.contains('is-open'));
});

scrim.addEventListener('click', () => setSidebar(false));

document.getElementById('refresh-btn').addEventListener('click', () => refresh(true));

// ------------------------------------------------------------
// Muat data
// ------------------------------------------------------------
async function loadBase() {
  const [menu, meja, metode] = await Promise.all([
    api('/menu'),
    api('/meja'),
    api('/metode-bayar')
  ]);
  state.menu = menu.map((m) => ({ ...m, harga: Number(m.harga), stok: Number(m.stok) }));
  state.meja = meja;
  state.metode = metode;
}

async function refresh(showToast) {
  try {
    if (!state.online || state.menu.length === 0) await loadBase();

    if (state.view === 'ringkasan') {
      const [ringkasan, pesanan, metode] = await Promise.all([
        api('/admin/ringkasan'),
        api('/admin/pesanan?status=' + state.kasirFilter),
        api('/laporan/metode-bayar')
      ]);
      renderRingkasan(ringkasan, pesanan, metode);
    }

    if (state.view === 'kasir') {
      state.pesanan = await api('/admin/pesanan?status=' + state.kasirFilter);
      renderKasirList();
      if (state.detailId && state.pesanan.some((p) => p.id_pesanan === state.detailId)) {
        await openPesanan(state.detailId, true);
      } else {
        state.detailId = null;
        document.getElementById('detail-id').textContent = '-';
        document.getElementById('kasir-detail').innerHTML = '<p class="empty">Pilih pesanan di sebelah kiri.</p>';
      }
      updateBadge();
    }

    if (state.view === 'menu') {
      await loadBase();
      renderMenuTable();
    }

    if (state.view === 'meja') {
      state.meja = await api('/meja');
      renderMeja();
    }

    if (state.view === 'laporan') {
      const [harian, favorit] = await Promise.all([
        api('/laporan/pendapatan-harian'),
        api('/laporan/menu-favorit')
      ]);
      renderLaporan(harian, favorit);
    }

    state.online = true;
    document.getElementById('conn-status').textContent = 'Terhubung ke PostgreSQL';
    if (showToast) toast('Data dimuat ulang.');
  } catch (err) {
    state.online = false;
    document.getElementById('conn-status').textContent = 'Database tidak tersambung';
    toast('Gagal memuat: ' + err.message, true);
  }
}

// ------------------------------------------------------------
// Ringkasan
// ------------------------------------------------------------
function renderRingkasan(r, pesanan, metode) {
  const aktif = Number(r.pesanan.dipesan) + Number(r.pesanan.diproses);

  document.getElementById('stat-cards').innerHTML = `
    <div class="stat">
      <div class="stat__label">Pesanan aktif</div>
      <div class="stat__value">${aktif}</div>
      <div class="stat__hint">${r.pesanan.dipesan} baru · ${r.pesanan.diproses} diproses</div>
    </div>
    <div class="stat">
      <div class="stat__label">Omzet hari ini</div>
      <div class="stat__value">${rupiah(r.pendapatan.omzet)}</div>
      <div class="stat__hint">${r.pendapatan.transaksi} transaksi lunas</div>
    </div>
    <div class="stat">
      <div class="stat__label">Meja kosong</div>
      <div class="stat__value">${r.meja.tersedia}</div>
      <div class="stat__hint">${r.meja.terisi} terisi · ${r.meja.reservasi} reservasi</div>
    </div>
    <div class="stat">
      <div class="stat__label">Menu tersedia</div>
      <div class="stat__value">${r.menu.tersedia}</div>
      <div class="stat__hint">${r.menu.habis} menu habis</div>
    </div>
  `;

  document.getElementById('ringkasan-pesanan').innerHTML = pesanan.length
    ? pesanan.map((p) => `
        <div class="mini-row">
          <div class="mini-row__main">
            <div>#${p.id_pesanan} · Meja ${p.id_meja}</div>
            <div class="mini-row__sub">${tanggalJam(p.tanggal_pesanan)} · ${p.jumlah_item} item</div>
          </div>
          <span class="badge badge--${p.status_pesanan}">${p.status_pesanan}</span>
          <span class="mini-row__val">${rupiah(p.total_harga)}</span>
        </div>
      `).join('')
    : '<p class="empty">Tidak ada pesanan aktif.</p>';

  const max = Math.max(1, ...metode.map((m) => Number(m.total_pendapatan)));
  document.getElementById('ringkasan-metode').innerHTML = metode.map((m) => `
    <div class="mini-row" style="display:block">
      <div style="display:flex;justify-content:space-between;gap:10px">
        <span>${m.nama_metode}</span>
        <span class="mini-row__val">${rupiah(m.total_pendapatan)}</span>
      </div>
      <div class="bar"><div class="bar__fill" style="width:${Math.round((Number(m.total_pendapatan) / max) * 100)}%"></div></div>
      <div class="mini-row__sub">${m.jumlah_transaksi} transaksi</div>
    </div>
  `).join('');

  updateBadge(aktif);
}

function updateBadge(jumlah) {
  const badge = document.getElementById('badge-aktif');
  if (jumlah === undefined) {
    jumlah = state.pesanan.filter((p) => p.status_pesanan === 'Dipesan').length;
  }
  if (jumlah > 0) {
    badge.textContent = String(jumlah);
    badge.hidden = false;
  } else {
    badge.hidden = true;
  }
}

// ------------------------------------------------------------
// Kasir
// ------------------------------------------------------------
function renderKasirList() {
  const list = state.pesanan;
  const total = list.length;

  document.getElementById('kasir-list').innerHTML = total
    ? list.map((p) => `
        <button class="order${p.id_pesanan === state.detailId ? ' is-active' : ''}"
                type="button" data-pesanan="${p.id_pesanan}">
          <div class="order__main">
            <div class="order__id">#${p.id_pesanan} · Meja ${p.id_meja}</div>
            <div class="order__meta">${tanggalJam(p.tanggal_pesanan)} · ${p.jumlah_item} item${
              p.status_pesanan === 'Selesai' && p.status_bayar !== 'Lunas' ? ' · belum lunas' : ''
            }</div>
          </div>
          <span class="badge badge--${p.status_pesanan}">${p.status_pesanan}</span>
          <span class="order__amount">${rupiah(p.total_harga)}</span>
        </button>
      `).join('')
    : '<p class="empty" style="padding:18px">Tidak ada pesanan pada filter ini.</p>';
}

async function openPesanan(id, silent) {
  state.detailId = id;
  if (!silent) renderKasirList();

  const p = state.pesanan.find((x) => x.id_pesanan === id);
  document.getElementById('detail-id').textContent = '#' + id;

  const detail = await api('/pesanan/' + id);
  const target = document.getElementById('kasir-detail');

  const items = detail.items.map((it) => `
    <div class="detail__item">
      <div class="detail__item-name">
        ${it.nama_menu}
        ${it.catatan ? `<span class="detail__item-note">“${it.catatan}”</span>` : ''}
      </div>
      <span class="detail__item-qty">×${it.jumlah_item}</span>
      <span class="detail__item-sub">${rupiah(it.subtotal)}</span>
    </div>
  `).join('');

  const adaBayar = Boolean(p && p.status_bayar) || Boolean(detail.id_bayar);
  const statusBayar = (p && p.status_bayar) || detail.status_bayar || 'Belum ada';
  const namaMetode = (p && p.nama_metode) || detail.nama_metode || '-';

  const aksiStatus = [];
  if (detail.status_pesanan === 'Dipesan') {
    aksiStatus.push('<button class="btn btn--primary btn--small" data-status="Diproses">Proses pesanan</button>');
  }
  if (detail.status_pesanan === 'Diproses') {
    aksiStatus.push('<button class="btn btn--primary btn--small" data-status="Selesai">Tandai selesai</button>');
  }
  if (['Dipesan', 'Diproses'].includes(detail.status_pesanan)) {
    aksiStatus.push('<button class="btn btn--ghost btn--small" data-status="Batal">Batalkan</button>');
  }
  if (detail.status_pesanan === 'Selesai') {
    aksiStatus.push(
      `<button class="btn btn--ghost btn--small" data-lepas="${detail.id_meja}">Bebaskan meja</button>`
    );
  }

  const metodeOpts = state.metode
    .map((m) => `<option value="${m.id_metodebayar}"${p && p.id_metodebayar === m.id_metodebayar ? ' selected' : ''}>${m.nama_metode}</option>`)
    .join('');

  let bayarBlok = '';
  if (!adaBayar) {
    bayarBlok = `
      <div class="pay-form">
        <label class="field">
          <span class="field__label">Metode bayar</span>
          <select class="field__input" id="bayar-metode">${metodeOpts}</select>
        </label>
        <button class="btn btn--primary btn--small" type="button" data-bayar="baru">Catat &amp; lunasi</button>
      </div>
    `;
  } else if (statusBayar === 'Pending') {
    bayarBlok = `
      <div class="pay-form">
        <label class="field">
          <span class="field__label">Metode bayar</span>
          <select class="field__input" disabled><option>${namaMetode}</option></select>
        </label>
        <button class="btn btn--primary btn--small" type="button" data-bayar="lunas">Tandai lunas</button>
        <button class="btn btn--ghost btn--small" type="button" data-bayar="gagal">Gagal</button>
      </div>
    `;
  } else if (statusBayar === 'Gagal') {
    bayarBlok = `
      <div class="pay-form">
        <label class="field">
          <span class="field__label">Metode bayar</span>
          <select class="field__input" disabled><option>${namaMetode}</option></select>
        </label>
        <button class="btn btn--primary btn--small" type="button" data-bayar="lunas">Coba lunasi</button>
      </div>
    `;
  } else {
    bayarBlok = `
      <div class="pay-form">
        <label class="field">
          <span class="field__label">Pembayaran</span>
          <select class="field__input" disabled><option>${namaMetode} &middot; Lunas</option></select>
        </label>
      </div>
    `;
  }

  target.innerHTML = `
    <div class="detail__top">
      <span>Meja <strong>${detail.id_meja}</strong></span>
      <span>Waktu <strong>${tanggalJam(detail.tanggal_pesanan)}</strong></span>
      <span>Status <span class="badge badge--${detail.status_pesanan}">${detail.status_pesanan}</span></span>
      <span>Bayar <span class="badge badge--${statusBayar}">${statusBayar}</span></span>
    </div>

    <div class="detail__items">${items}</div>

    <div class="detail__total">
      <span>Total tagihan</span>
      <strong>${rupiah(detail.total_harga)}</strong>
    </div>

    ${aksiStatus.length ? `<div class="detail__actions">${aksiStatus.join('')}</div>` : ''}
    ${bayarBlok}

    <div class="detail__danger">
      <button class="btn btn--danger btn--small" type="button" data-hapus="${detail.id_pesanan}">Hapus pesanan</button>
      <span class="detail__danger-note">Hapus permanen untuk pesanan gagal/dobel. Stok dikembalikan bila sudah lunas.</span>
    </div>
  `;
}

// ------------------------------------------------------------
// Menu & stok
// ------------------------------------------------------------
function renderMenuTable() {
  document.getElementById('menu-body').innerHTML = state.menu.map((m) => {
    const habis = m.status_sedia === 'Habis';
    const kat = m.kategori === 'makanan' ? 'Makanan' : m.kategori === 'minuman' ? 'Minuman' : 'Lainnya';
    const sub = m.kategori === 'makanan'
      ? `Pedas level ${Number(m.tingkat_pedas) || 0}`
      : (m.ukuran_gelas || '16 oz');

    return `
      <tr data-menu-row="${m.id_menu}">
        <td><code>${m.id_menu}</code></td>
        <td>
          <div class="menu-cell">
            ${m.gambar ? `<img class="menu-thumb" src="../${m.gambar}" alt="">` : '<span class="menu-thumb"></span>'}
            <div>
              <div class="menu-cell__name">${m.nama_menu}</div>
              <div class="menu-cell__sub">${sub}</div>
            </div>
          </div>
        </td>
        <td>${kat}</td>
        <td class="num">
          <input class="price-input" type="number" min="1" step="500"
                 value="${Math.round(Number(m.harga))}" data-harga="${m.id_menu}" aria-label="Harga ${m.nama_menu}">
        </td>
        <td class="num">
          <input class="stock-input" type="number" min="0" step="1"
                 value="${Number(m.stok)}" data-stok="${m.id_menu}" aria-label="Stok ${m.nama_menu}">
        </td>
        <td><span class="badge badge--${habis ? 'Habis' : 'Tersedia'}">${habis ? 'Habis' : 'Tersedia'}</span></td>
        <td class="num">
          <button class="btn btn--ghost btn--small" type="button" data-simpan="${m.id_menu}">Simpan</button>
        </td>
      </tr>
    `;
  }).join('');
}

async function simpanMenu(id) {
  const row = document.querySelector(`[data-menu-row="${id}"]`);
  if (!row) return;

  const harga = Number(row.querySelector('[data-harga]').value);
  const stok = Number(row.querySelector('[data-stok]').value);
  const lama = state.menu.find((m) => m.id_menu === id);

  const btn = row.querySelector('[data-simpan]');
  btn.disabled = true;
  btn.textContent = 'Menyimpan…';

  try {
    if (harga !== Math.round(Number(lama.harga))) {
      await api('/menu/' + id, { method: 'PATCH', body: JSON.stringify({ harga }) });
    }
    if (stok !== Number(lama.stok)) {
      await api('/stok/' + id, { method: 'PATCH', body: JSON.stringify({ stok }) });
    }
    await loadBase();
    renderMenuTable();
    toast(`${lama.nama_menu} diperbarui.`);
  } catch (err) {
    toast('Gagal menyimpan: ' + err.message, true);
    btn.disabled = false;
    btn.textContent = 'Simpan';
  }
}

// ------------------------------------------------------------
// Meja
// ------------------------------------------------------------
function renderMeja() {
  const kelas = { Tersedia: 'is-free', Terisi: 'is-used', Reservasi: 'is-book' };

  document.getElementById('meja-grid').innerHTML = state.meja.map((m) => `
    <button class="meja-tile ${kelas[m.status_meja] || ''}" type="button"
            data-meja-admin="${m.id_meja}" title="Ubah status meja ${m.id_meja}">
      <span class="meja-tile__id">${m.id_meja}</span>
      <span class="badge badge--${m.status_meja}">${m.status_meja}</span>
    </button>
  `).join('');
}

async function bebaskanMeja(id) {
  const yakin = confirm(`Bebaskan meja ${id}? Pelanggan dianggap sudah selesai dan meja bisa dipakai lagi.`);
  if (!yakin) return;

  try {
    await api('/meja/' + id, { method: 'PATCH', body: JSON.stringify({ status_meja: 'Tersedia' }) });
    state.meja = await api('/meja');
    renderMeja();
    toast(`Meja ${id} sekarang Tersedia.`);
  } catch (err) {
    toast('Gagal bebaskan meja: ' + err.message, true);
  }
}

async function ubahMeja(id) {
  const m = state.meja.find((x) => x.id_meja === id);
  if (!m) return;

  const urutan = ['Tersedia', 'Terisi', 'Reservasi'];
  const next = urutan[(urutan.indexOf(m.status_meja) + 1) % urutan.length];

  try {
    await api('/meja/' + id, { method: 'PATCH', body: JSON.stringify({ status_meja: next }) });
    state.meja = await api('/meja');
    renderMeja();
    toast(`Meja ${id} → ${next}.`);
  } catch (err) {
    toast('Gagal ubah meja: ' + err.message, true);
  }
}

// ------------------------------------------------------------
// Laporan
// ------------------------------------------------------------
function renderLaporan(harian, favorit) {
  document.getElementById('laporan-harian').innerHTML = harian.length
    ? harian.map((h) => `
        <tr>
          <td>${tanggalSaja(h.tanggal)}</td>
          <td class="num">${h.jumlah_transaksi}</td>
          <td class="num">${rupiah(h.total_pendapatan)}</td>
        </tr>
      `).join('')
    : '<tr><td colspan="3" class="empty">Belum ada transaksi lunas.</td></tr>';

  document.getElementById('laporan-menu').innerHTML = favorit.length
    ? favorit.map((f) => `
        <tr>
          <td>${f.nama_menu}</td>
          <td>${f.kategori}</td>
          <td class="num">${f.total_item_terjual}</td>
          <td class="num">${rupiah(f.total_penjualan)}</td>
        </tr>
      `).join('')
    : '<tr><td colspan="4" class="empty">Belum ada penjualan.</td></tr>';
}

// ------------------------------------------------------------
// Hapus pesanan (gagal / dobel)
// ------------------------------------------------------------
async function hapusPesanan(id) {
  const p = state.pesanan.find((x) => x.id_pesanan === id);
  const info = p
    ? `#${id} · Meja ${p.id_meja} · ${rupiah(p.total_harga)}`
    : `#${id}`;

  const yakin = confirm(
    `Hapus pesanan ${info}?\n\nData pesanan, detail, dan pembayaran akan dihapus permanen.` +
    (p && p.status_bayar === 'Lunas' ? '\nStok menu yang sudah terpotong akan dikembalikan.' : '')
  );
  if (!yakin) return;

  try {
    const hasil = await api('/pesanan/' + id, { method: 'DELETE' });

    if (state.detailId === id) {
      state.detailId = null;
      document.getElementById('detail-id').textContent = '-';
      document.getElementById('kasir-detail').innerHTML = '<p class="empty">Pilih pesanan di sebelah kiri.</p>';
    }

    state.pesanan = await api('/admin/pesanan?status=' + state.kasirFilter);
    renderKasirList();
    updateBadge();
    await loadBase();

    toast(
      `Pesanan #${id} dihapus.` + (hasil.stok_dikembalikan ? ' Stok dikembalikan.' : '')
    );
  } catch (err) {
    toast('Gagal menghapus: ' + err.message, true);
  }
}

// ------------------------------------------------------------
// Aksi global
// ------------------------------------------------------------
document.addEventListener('click', async (e) => {
  const hapus = e.target.closest('[data-hapus]');
  if (hapus) {
    hapus.disabled = true;
    await hapusPesanan(Number(hapus.dataset.hapus));
    return;
  }

  const filter = e.target.closest('#kasir-filter [data-filter]');
  if (filter) {
    state.kasirFilter = filter.dataset.filter;
    document.querySelectorAll('#kasir-filter [data-filter]').forEach((b) => {
      b.classList.toggle('is-active', b === filter);
    });
    state.detailId = null;
    document.getElementById('detail-id').textContent = '-';
    document.getElementById('kasir-detail').innerHTML = '<p class="empty">Pilih pesanan di sebelah kiri.</p>';
    state.pesanan = await api('/admin/pesanan?status=' + state.kasirFilter);
    renderKasirList();
    return;
  }

  const order = e.target.closest('[data-pesanan]');
  if (order) {
    await openPesanan(Number(order.dataset.pesanan));
    return;
  }

  const simpan = e.target.closest('[data-simpan]');
  if (simpan) {
    await simpanMenu(simpan.dataset.simpan);
    return;
  }

  const meja = e.target.closest('[data-meja-admin]');
  if (meja) {
    await ubahMeja(meja.dataset.mejaAdmin);
    return;
  }

  const lepas = e.target.closest('[data-lepas]');
  if (lepas) {
    lepas.disabled = true;
    await bebaskanMeja(lepas.dataset.lepas);
    return;
  }

  const status = e.target.closest('[data-status]');
  if (status && state.detailId) {
    const target = status.dataset.status;
    const label = { Diproses: 'diproses', Selesai: 'selesai', Batal: 'dibatalkan' }[target];
    const idPesanan = state.detailId;
    if (target === 'Batal' && !confirm('Batalkan pesanan ini?')) return;

    status.disabled = true;
    try {
      await api(`/pesanan/${idPesanan}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status_pesanan: target })
      });
      state.pesanan = await api('/admin/pesanan?status=' + state.kasirFilter);
      if (target === 'Selesai' || target === 'Batal') {
        state.detailId = null;
        document.getElementById('detail-id').textContent = '-';
        document.getElementById('kasir-detail').innerHTML = '<p class="empty">Pilih pesanan di sebelah kiri.</p>';
      } else {
        await openPesanan(idPesanan, true);
      }
      renderKasirList();
      updateBadge();
      toast(`Pesanan #${idPesanan} ${label}.`);
    } catch (err) {
      toast('Gagal: ' + err.message, true);
      status.disabled = false;
    }
    return;
  }

  const bayar = e.target.closest('[data-bayar]');
  if (bayar && state.detailId) {
    const aksi = bayar.dataset.bayar;
    bayar.disabled = true;
    try {
      if (aksi === 'baru') {
        const id_metodebayar = document.getElementById('bayar-metode').value;
        await api('/pembayaran', {
          method: 'POST',
          body: JSON.stringify({
            id_pesanan: state.detailId,
            id_metodebayar,
            status_bayar: 'Lunas'
          })
        });
        toast('Pembayaran dicatat dan lunas. Stok dipotong.');
      } else {
        await api('/pembayaran/' + state.detailId, {
          method: 'PATCH',
          body: JSON.stringify({ status_bayar: aksi === 'lunas' ? 'Lunas' : 'Gagal' })
        });
        toast(aksi === 'lunas' ? 'Pembayaran ditandai lunas. Stok dipotong.' : 'Pembayaran ditandai gagal.');
      }

      state.pesanan = await api('/admin/pesanan?status=' + state.kasirFilter);
      renderKasirList();
      updateBadge();
      await openPesanan(state.detailId, true);
    } catch (err) {
      toast('Gagal: ' + err.message, true);
      bayar.disabled = false;
    }
  }
});

// ------------------------------------------------------------
// Jam & auto-refresh
// ------------------------------------------------------------
function tick() {
  document.getElementById('clock').textContent = new Date().toLocaleTimeString('id-ID', {
    hour: '2-digit', minute: '2-digit', second: '2-digit'
  });
}

tick();
setInterval(tick, 1000);
setInterval(() => { if (state.view === 'kasir' || state.view === 'ringkasan') refresh(); }, 15000);

refresh();
