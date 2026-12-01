// ============================================================
// Data cadangan (dipakai kalau server/DB belum tersambung)
// Struktur mengikuti 01_ddl_schema.sql + 04_extension_stok.sql
// ============================================================
const MENU_FALLBACK = [
  { id_menu: 'M01', nama_menu: 'Nasi Goreng Spesial', harga: 25000, stok: 25, status_sedia: 'Tersedia', kategori: 'makanan', tingkat_pedas: 3 },
  { id_menu: 'M02', nama_menu: 'Ayam Bakar Madu', harga: 32000, stok: 20, status_sedia: 'Tersedia', kategori: 'makanan', tingkat_pedas: 1 },
  { id_menu: 'M03', nama_menu: 'Mie Ayam Jamur', harga: 18000, stok: 30, status_sedia: 'Tersedia', kategori: 'makanan', tingkat_pedas: 1 },
  { id_menu: 'M04', nama_menu: 'Sate Ayam', harga: 28000, stok: 18, status_sedia: 'Tersedia', kategori: 'makanan', tingkat_pedas: 2 },
  { id_menu: 'M05', nama_menu: 'Soto Ayam Lamongan', harga: 22000, stok: 22, status_sedia: 'Tersedia', kategori: 'makanan', tingkat_pedas: 2 },
  { id_menu: 'M06', nama_menu: 'Nasi Rendang Sapi', harga: 38000, stok: 0, status_sedia: 'Habis', kategori: 'makanan', tingkat_pedas: 4 },
  { id_menu: 'M07', nama_menu: 'Es Teh Manis', harga: 8000, stok: 60, status_sedia: 'Tersedia', kategori: 'minuman', ukuran_gelas: '16 oz' },
  { id_menu: 'M08', nama_menu: 'Es Jeruk Segar', harga: 12000, stok: 45, status_sedia: 'Tersedia', kategori: 'minuman', ukuran_gelas: '16 oz' },
  { id_menu: 'M09', nama_menu: 'Kopi Susu Gula Aren', harga: 18000, stok: 25, status_sedia: 'Tersedia', kategori: 'minuman', ukuran_gelas: '12 oz' },
  { id_menu: 'M10', nama_menu: 'Jus Alpukat', harga: 20000, stok: 15, status_sedia: 'Tersedia', kategori: 'minuman', ukuran_gelas: '16 oz' },
  { id_menu: 'M11', nama_menu: 'Lemon Tea', harga: 14000, stok: 20, status_sedia: 'Tersedia', kategori: 'minuman', ukuran_gelas: '22 oz' },
  { id_menu: 'M12', nama_menu: 'Matcha Latte', harga: 24000, stok: 0, status_sedia: 'Habis', kategori: 'minuman', ukuran_gelas: '12 oz' }
];

const MEJA_FALLBACK = ['01', '02', '03', '04', '05', '06', '07', '08']
  .map((id) => ({ id_meja: id, status_meja: 'Tersedia' }));

const METODE_FALLBACK = [
  { id_metodebayar: 'B01', nama_metode: 'QRIS' },
  { id_metodebayar: 'B02', nama_metode: 'Tunai' },
  { id_metodebayar: 'B03', nama_metode: 'Kartu Debit' },
  { id_metodebayar: 'B04', nama_metode: 'Kartu Kredit' },
  { id_metodebayar: 'B05', nama_metode: 'Transfer Bank' }
];

// ============================================================
// State
// ============================================================
let MENU = [];
let MEJA = [];
let METODE = [];
let online = false;

const rupiah = (n) => 'Rp ' + Number(n).toLocaleString('id-ID');
const menuById = (id) => MENU.find((m) => m.id_menu === id);

// ============================================================
// API helper
// ============================================================
async function api(path, options) {
  const res = await fetch('/api' + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

// ============================================================
// Toast
// ============================================================
let toastTimer;
function toast(message, isError) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const el = document.createElement('div');
  el.className = 'toast' + (isError ? ' toast--error' : '');
  el.textContent = message;
  document.body.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 3500);
}

// ============================================================
// Render menu
// ============================================================
const grid = document.getElementById('menu-grid');
const statMenu = document.getElementById('stat-menu');
let activeFilter = 'semua';

function renderMenu() {
  const list = MENU.filter((m) => activeFilter === 'semua' || m.kategori === activeFilter);

  if (list.length === 0) {
    grid.innerHTML = '<p class="cart__empty">Belum ada menu pada kategori ini.</p>';
    return;
  }

  grid.innerHTML = list
    .map((m) => {
      const habis = m.status_sedia === 'Habis' || Number(m.stok) <= 0;
      const atribut =
        m.kategori === 'makanan'
          ? `<span class="card__tag">Pedas level ${Number(m.tingkat_pedas) || 0}</span>`
          : `<span class="card__tag">${m.ukuran_gelas || '16 oz'}</span>`;

      return `
        <article class="card${habis ? ' is-habis' : ''}">
          <div class="card__image ${m.gambar ? '' : 'placeholder'}">
            ${m.gambar
              ? `<img class="card__img" src="${m.gambar}" alt="${m.nama_menu}" loading="lazy">`
              : 'Foto'}
            <span class="card__badge">${habis ? 'Habis' : m.kategori === 'makanan' ? 'Makanan' : 'Minuman'}</span>
          </div>
          <div class="card__body">
            <h3 class="card__title">${m.nama_menu}</h3>
            <p class="card__text">${m.kategori === 'makanan' ? 'Disajikan hangat, porsi reguler.' : 'Disajikan dingin dan segar.'}</p>
            <div class="card__meta">${atribut}<span class="card__tag">Stok: ${habis ? 0 : m.stok}</span></div>
            <div class="card__footer">
              <span class="card__price">${rupiah(m.harga)}</span>
              <button class="btn btn--small btn--primary" type="button"
                      data-add="${m.id_menu}" ${habis ? 'disabled' : ''}>
                ${habis ? 'Habis' : 'Tambah'}
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  if (statMenu) statMenu.textContent = String(MENU.filter((m) => m.status_sedia === 'Tersedia' && Number(m.stok) > 0).length);

  const statMeja = document.getElementById('stat-meja');
  if (statMeja) statMeja.textContent = String(MEJA.filter((m) => m.status_meja === 'Tersedia').length);
}

// ============================================================
// Filter kategori
// ============================================================
document.querySelectorAll('.filter').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
      b.setAttribute('aria-selected', String(b === btn));
    });
    activeFilter = btn.dataset.filter;
    renderMenu();
  });
});

// ============================================================
// Keranjang (mirror tabel DETAIL_PESANAN)
// ============================================================
const cart = new Map();
const cartEl = document.getElementById('cart');
const cartItemsEl = document.getElementById('cart-items');
const cartTotalEl = document.getElementById('cart-total');
const checkoutBtn = document.getElementById('cart-checkout');
const cartNote = document.getElementById('cart-note');
const mejaSelect = document.getElementById('pilih-meja');
const bayarSelect = document.getElementById('pilih-bayar');
const mejaGrid = document.getElementById('meja-grid');
const mejaInfo = document.getElementById('meja-info');
const countEls = document.querySelectorAll('.cart-count, [data-cart-count]');

let selectedMeja = null;

function totalItems() {
  let n = 0;
  cart.forEach((q) => (n += q));
  return n;
}

function totalHarga() {
  let total = 0;
  cart.forEach((qty, id) => (total += Number(menuById(id).harga) * qty));
  return total;
}

function renderCart() {
  const n = totalItems();

  countEls.forEach((el) => (el.textContent = String(n)));
  cartTotalEl.textContent = rupiah(totalHarga());
  checkoutBtn.disabled = n === 0;

  if (n === 0) {
    cartItemsEl.innerHTML = '<p class="cart__empty">Belum ada item. Pilih menu dulu, ya.</p>';
    return;
  }

  cartItemsEl.innerHTML = [...cart.entries()]
    .map(([id, qty]) => {
      const m = menuById(id);
      return `
        <div class="cart-item">
          <span class="cart-item__name">${m.nama_menu}</span>
          <span class="cart-item__price">${rupiah(Number(m.harga) * qty)}</span>
          <div class="cart-item__qty">
            <button class="qty-btn" type="button" data-dec="${id}" aria-label="Kurangi ${m.nama_menu}">&minus;</button>
            <span class="qty-value">${qty}</span>
            <button class="qty-btn" type="button" data-inc="${id}" aria-label="Tambah ${m.nama_menu}">+</button>
          </div>
        </div>
      `;
    })
    .join('');
}

function addItem(id) {
  const m = menuById(id);
  const current = cart.get(id) || 0;
  const stok = Number(m.stok ?? 0);

  if (stok > 0 && current >= stok) {
    toast(`Stok ${m.nama_menu} tinggal ${stok}.`, true);
    return;
  }

  cart.set(id, current + 1);
  renderCart();
}

function decItem(id) {
  const qty = cart.get(id) || 0;
  if (qty <= 1) cart.delete(id);
  else cart.set(id, qty - 1);
  renderCart();
}

function openCart() {
  // kalau sudah ada item baru, kembali ke tahap keranjang
  if (cart.size > 0 && stagePay && !stagePay.hidden) showCartStage();
  cartEl.hidden = false;
  document.body.classList.add('is-locked');
}

function closeCart() {
  cartEl.hidden = true;
  document.body.classList.remove('is-locked');
}

// ============================================================
// Isi pilihan meja & metode bayar
// ============================================================
function renderMeja() {
  if (!mejaGrid) return;

  mejaGrid.innerHTML = MEJA.map((m) => {
    const terisi = m.status_meja !== 'Tersedia';
    const aktif = m.id_meja === selectedMeja;
    return `
      <button class="meja-btn${aktif ? ' is-active' : ''}" type="button"
              role="radio" aria-checked="${aktif}"
              data-meja="${m.id_meja}" ${terisi ? 'disabled' : ''}
              title="${terisi ? 'Meja ' + m.status_meja.toLowerCase() : 'Pilih meja ' + m.id_meja}">
        ${m.id_meja}
      </button>
    `;
  }).join('');

  if (mejaInfo) {
    if (!selectedMeja) {
      mejaInfo.textContent = 'Belum ada meja dipilih. Ketuk salah satu nomor meja di atas.';
    } else {
      const info = MEJA.find((m) => m.id_meja === selectedMeja);
      mejaInfo.textContent = `Meja ${selectedMeja} dipilih (${info ? info.status_meja : 'Tersedia'}).`;
    }
  }
}

function renderSelects() {
  const daftar = MEJA.filter((m) => m.status_meja === 'Tersedia');

  // sinkronkan pilihan yang sudah ada; kalau mejanya jadi terisi, kosongkan
  if (selectedMeja && !daftar.some((m) => m.id_meja === selectedMeja)) {
    selectedMeja = null;
  }
  if (!selectedMeja && daftar.length > 0) selectedMeja = daftar[0].id_meja;

  mejaSelect.innerHTML = daftar.length
    ? daftar
        .map((m) => `<option value="${m.id_meja}"${m.id_meja === selectedMeja ? ' selected' : ''}>Meja ${m.id_meja}</option>`)
        .join('')
    : '<option value="">Tidak ada meja kosong</option>';

  bayarSelect.innerHTML = METODE
    .map((m) => `<option value="${m.id_metodebayar}">${m.nama_metode}</option>`)
    .join('') || '<option value="">-</option>';

  renderMeja();
}

function pilihMeja(id) {
  const info = MEJA.find((m) => m.id_meja === id);
  if (!info || info.status_meja !== 'Tersedia') {
    toast(`Meja ${id} sedang ${info ? info.status_meja.toLowerCase() : 'tidak tersedia'}.`, true);
    return;
  }
  selectedMeja = id;
  renderSelects();
}

// ============================================================
// Kirim pesanan
// ============================================================
async function kirimPesanan() {
  if (cart.size === 0) return;

  const id_meja = selectedMeja || mejaSelect.value;
  const id_metodebayar = bayarSelect.value;

  if (!online) {
    toast('Database belum tersambung. Jalankan server + PostgreSQL dulu.', true);
    return;
  }

  if (!id_meja) {
    toast('Pilih meja dulu, ya.', true);
    return;
  }

  const items = [...cart.entries()].map(([id_menu, jumlah_item]) => ({ id_menu, jumlah_item }));

  checkoutBtn.disabled = true;
  checkoutBtn.textContent = 'Mengirim...';

  try {
    const pesanan = await api('/pesanan', {
      method: 'POST',
      body: JSON.stringify({ id_meja, items })
    });

    const bayar = await api('/pembayaran', {
      method: 'POST',
      body: JSON.stringify({
        id_pesanan: pesanan.id_pesanan,
        id_metodebayar,
        status_bayar: 'Pending'
      })
    });

    cart.clear();
    renderCart();

    // meja sudah terisi di DB, sinkronkan tampilan supaya tidak bisa dipilih lagi
    try {
      MEJA = await api('/meja');
      if (MEJA.some((m) => m.id_meja === id_meja)) selectedMeja = null;
      renderSelects();
      renderMeja();
    } catch (e) {
      /* abaikan, tampilan saja */
    }

    // lanjut ke tahap pembayaran
    showPayStage({
      id_pesanan: pesanan.id_pesanan,
      id_meja,
      nama_metode: bayarSelect.options[bayarSelect.selectedIndex]?.textContent || id_metodebayar,
      total_harga: pesanan.total_harga
    });

    mulaiStatus(pesanan.id_pesanan);
  } catch (err) {
    toast('Gagal: ' + err.message, true);
    checkoutBtn.disabled = totalItems() === 0;
    checkoutBtn.textContent = 'Kirim Pesanan';
  }
}

// ============================================================
// Tahap pembayaran
// ============================================================
const stageCart = document.getElementById('stage-cart');
const stagePay = document.getElementById('stage-pay');
const payOrder = document.getElementById('pay-order');
const payMeja = document.getElementById('pay-meja');
const payMetode = document.getElementById('pay-metode');
const payTotal = document.getElementById('pay-total');
const payButton = document.getElementById('pay-button');
const payLater = document.getElementById('pay-later');

let activePesanan = null;

function showPayStage(data) {
  activePesanan = data;
  payOrder.textContent = '#' + data.id_pesanan;
  payMeja.textContent = 'Meja ' + data.id_meja;
  payMetode.textContent = data.nama_metode;
  payTotal.textContent = rupiah(data.total_harga);
  payButton.disabled = false;
  payButton.textContent = 'Bayar Sekarang';
  checkoutBtn.textContent = 'Kirim Pesanan';
  checkoutBtn.disabled = true;
  stageCart.hidden = true;
  stagePay.hidden = false;
}

function showCartStage() {
  activePesanan = null;
  stagePay.hidden = true;
  stageCart.hidden = false;
  checkoutBtn.textContent = 'Kirim Pesanan';
  checkoutBtn.disabled = totalItems() === 0;
}

async function bayarSekarang() {
  if (!activePesanan) return;

  const idPesanan = activePesanan.id_pesanan;
  payButton.disabled = true;
  payButton.textContent = 'Memproses...';

  try {
    await api(`/pembayaran/${idPesanan}`, {
      method: 'PATCH',
      body: JSON.stringify({ status_bayar: 'Lunas' })
    });

    // stok sudah dipotong oleh trigger; ambil data terbaru
    const [menu, meja] = await Promise.all([api('/menu'), api('/meja')]);
    MENU = menu.map((m) => ({ ...m, harga: Number(m.harga), stok: Number(m.stok) }));
    MEJA = meja;

    renderMenu();
    renderSelects();
    showCartStage();
    closeCart();
    toast(`Pembayaran pesanan #${idPesanan} lunas. Pesanan diteruskan ke dapur.`);
    cekStatus(idPesanan);
  } catch (err) {
    toast('Gagal bayar: ' + err.message, true);
    payButton.disabled = false;
    payButton.textContent = 'Bayar Sekarang';
  }
}

// ============================================================
// Status pesanan (dipantau pelanggan)
// ============================================================
const statusSection = document.getElementById('status-section');
const statusOrder = document.getElementById('status-order');
const statusMeja = document.getElementById('status-meja');
const statusTotal = document.getElementById('status-total');
const statusSteps = document.getElementById('status-steps');
const statusNote = document.getElementById('status-note');

const STATUS_KEY = 'cakra_pesanan_aktif';
let statusTimer = null;
let statusId = null;

const CATATAN_STATUS = {
  Dipesan: 'Pesanan sudah masuk ke kasir. Tunggu sebentar, ya.',
  Diproses: 'Pesananmu sedang dimasak di dapur.',
  Selesai: 'Pesanan siap disajikan. Selamat menikmati!',
  Batal: 'Pesanan ini dibatalkan. Silakan hubungi kasir.'
};

function urutanStatus(status) {
  const urut = ['Dipesan', 'Diproses', 'Selesai'];
  const idx = urut.indexOf(status);
  return { urut, idx };
}

function renderStatus(data) {
  statusOrder.textContent = '#' + data.id_pesanan;
  statusMeja.textContent = 'Meja ' + data.id_meja;
  statusTotal.textContent = rupiah(data.total_harga);

  const { urut, idx } = urutanStatus(data.status_pesanan);
  statusSteps.querySelectorAll('.progress__item').forEach((el) => {
    const posisi = urut.indexOf(el.dataset.step);
    el.classList.toggle('is-done', data.status_pesanan === 'Batal' ? false : posisi <= idx);
    el.classList.toggle('is-current', data.status_pesanan !== 'Batal' && posisi === idx);
  });

  let note = CATATAN_STATUS[data.status_pesanan] || '';
  if (data.status_pesanan !== 'Batal' && data.status_bayar !== 'Lunas') {
    note += ' Pembayaran belum lunas, silakan bayar di kasir.';
  }
  statusNote.textContent = note;

  statusSection.hidden = false;
}

async function cekStatus(id) {
  try {
    const data = await api('/pesanan/' + id);
    renderStatus(data);

    // berhenti memantau kalau pesanan sudah selesai atau batal
    if (['Selesai', 'Batal'].includes(data.status_pesanan)) {
      stopStatus();
      localStorage.removeItem(STATUS_KEY);
    }
    return data;
  } catch (err) {
    // pesanan sudah tidak ada di database (dihapus kasir / manual)
    stopStatus();
    localStorage.removeItem(STATUS_KEY);
    statusSection.hidden = true;
    statusNote.textContent = '';

    // meja mungkin sudah dilepas, segarkan daftar meja
    try {
      MEJA = await api('/meja');
      if (selectedMeja && MEJA.some((m) => m.id_meja === selectedMeja)) {
        selectedMeja = null;
      }
      renderSelects();
      renderMeja();
    } catch (e) {
      /* abaikan */
    }

    if (String(err.message).includes('tidak ditemukan')) {
      toast('Pesanan ini sudah dihapus oleh kasir.', true);
    }
    return null;
  }
}

function stopStatus() {
  if (statusTimer) clearInterval(statusTimer);
  statusTimer = null;
}

function mulaiStatus(id) {
  statusId = id;
  localStorage.setItem(STATUS_KEY, String(id));
  statusSection.hidden = false;
  cekStatus(id);
  stopStatus();
  statusTimer = setInterval(() => cekStatus(id), 8000);
}

// dipanggil saat halaman dibuka lagi
async function pulihkanStatus() {
  const simpan = Number(localStorage.getItem(STATUS_KEY));
  if (!simpan) return;
  const data = await cekStatus(simpan);
  if (data && ['Selesai', 'Batal'].includes(data.status_pesanan)) {
    statusSection.hidden = true;
    return;
  }
  if (data) {
    statusId = simpan;
    statusTimer = setInterval(() => cekStatus(simpan), 8000);
  }
}

payButton.addEventListener('click', bayarSekarang);

payLater.addEventListener('click', async () => {
  showCartStage();
  closeCart();

  // pesanan tetap aktif di meja, jadi meja harus tetap terlihat terisi
  try {
    MEJA = await api('/meja');
    renderSelects();
    renderMeja();
  } catch (e) {
    /* abaikan */
  }

  toast('Pesanan tersimpan. Bayar nanti di kasir.');
});

// ============================================================
// Event global
// ============================================================
document.addEventListener('click', (e) => {
  const meja = e.target.closest('[data-meja]');
  if (meja) {
    pilihMeja(meja.dataset.meja);
    return;
  }

  const add = e.target.closest('[data-add]');
  if (add) {
    addItem(add.dataset.add);
    return;
  }

  const inc = e.target.closest('[data-inc]');
  if (inc) {
    addItem(inc.dataset.inc);
    return;
  }

  const dec = e.target.closest('[data-dec]');
  if (dec) {
    decItem(dec.dataset.dec);
    return;
  }

  if (e.target.closest('[data-cart-open]')) {
    openCart();
    return;
  }

  if (e.target.closest('[data-cart-close]')) closeCart();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !cartEl.hidden) closeCart();
});

checkoutBtn.addEventListener('click', kirimPesanan);

mejaSelect.addEventListener('change', () => {
  selectedMeja = mejaSelect.value || null;
  renderMeja();
});

// ============================================================
// Menu mobile
// ============================================================
const toggle = document.querySelector('.nav-toggle');
const mobileNav = document.getElementById('mobile-nav');

if (toggle && mobileNav) {
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!open));
    toggle.setAttribute('aria-label', open ? 'Buka menu' : 'Tutup menu');
    mobileNav.hidden = open;
  });

  mobileNav.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Buka menu');
      mobileNav.hidden = true;
    });
  });
}

// ============================================================
// Init — ambil data dari API, fallback ke data lokal
// ============================================================
async function init() {
  try {
    const [menu, meja, metode] = await Promise.all([
      api('/menu'),
      api('/meja'),
      api('/metode-bayar')
    ]);

    MENU = menu.map((m) => ({ ...m, harga: Number(m.harga), stok: Number(m.stok) }));
    MEJA = meja;
    METODE = metode;
    online = true;
    cartNote.textContent = 'Terhubung ke database PostgreSQL.';
  } catch (err) {
    MENU = MENU_FALLBACK;
    MEJA = MEJA_FALLBACK;
    METODE = METODE_FALLBACK;
    online = false;
    cartNote.textContent = 'Mode tampilan (database belum tersambung).';
  }

  renderMenu();
  renderSelects();
  renderCart();
  pulihkanStatus();
}

init();
