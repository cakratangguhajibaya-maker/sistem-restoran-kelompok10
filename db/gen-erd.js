const fs = require('fs');

const W = 1500, H = 1010;

const E = {
  metode_bayar: { x: 80, y: 90, w: 250, title: 'metode_bayar', rows: [['id_metodebayar', 'PK'], ['nama_metode', '']] },
  pembayaran: { x: 80, y: 340, w: 250, title: 'pembayaran', rows: [['id_bayar', 'PK'], ['id_pesanan', 'FK, UNIQUE'], ['id_metodebayar', 'FK'], ['waktu_bayar', ''], ['nominal', ''], ['status_bayar', '']] },
  meja: { x: 430, y: 90, w: 250, title: 'meja', rows: [['id_meja', 'PK'], ['status_meja', '']] },
  pesanan: { x: 430, y: 340, w: 250, title: 'pesanan', rows: [['id_pesanan', 'PK'], ['id_meja', 'FK'], ['tanggal_pesanan', ''], ['total_harga', ''], ['status_pesanan', '']] },
  detail_pesanan: { x: 430, y: 680, w: 250, title: 'detail_pesanan', rows: [['id_pesanan', 'PK, FK'], ['no_item', 'PK'], ['id_menu', 'FK'], ['jumlah_item', ''], ['harga_satuan', ''], ['subtotal', ''], ['catatan', '']] },
  menu: { x: 960, y: 90, w: 240, title: 'menu', rows: [['id_menu', 'PK'], ['nama_menu', ''], ['harga', ''], ['status_sedia', '']] },
  makanan: { x: 900, y: 470, w: 200, title: 'makanan', rows: [['id_menu', 'PK, FK'], ['tingkat_pedas', '']] },
  minuman: { x: 1180, y: 470, w: 200, title: 'minuman', rows: [['id_menu', 'PK, FK'], ['ukuran_gelas', '']] }
};

const HEAD = 34, ROW = 28;
for (const k in E) E[k].h = HEAD + ROW * E[k].rows.length;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const P = (x, y) => ({ x, y });

function box(e) {
  let s = `<g>`;
  s += `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" fill="#ffffff" stroke="#2b2b2b" stroke-width="1.4"/>`;
  s += `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${HEAD}" fill="#ececed" stroke="#2b2b2b" stroke-width="1.4"/>`;
  s += `<text x="${e.x + e.w / 2}" y="${e.y + HEAD / 2 + 5}" text-anchor="middle" font-family="Segoe UI, Arial" font-size="14.5" font-weight="700" fill="#1a1a1a">${esc(e.title)}</text>`;
  e.rows.forEach((r, i) => {
    const ry = e.y + HEAD + i * ROW;
    if (i > 0) s += `<line x1="${e.x}" y1="${ry}" x2="${e.x + e.w}" y2="${ry}" stroke="#d8d8da" stroke-width="1"/>`;
    const isKey = r[1].includes('PK');
    s += `<text x="${e.x + 12}" y="${ry + ROW / 2 + 4.5}" font-family="Segoe UI, Arial" font-size="13" fill="${isKey ? '#111111' : '#333333'}" font-weight="${isKey ? '600' : '400'}">${esc(r[0])}</text>`;
    if (r[1]) s += `<text x="${e.x + e.w - 12}" y="${ry + ROW / 2 + 4.5}" text-anchor="end" font-family="Segoe UI, Arial" font-size="11.5" font-weight="700" fill="#555555">${esc(r[1])}</text>`;
  });
  s += `</g>`;
  return s;
}

const bottomMid = (n) => P(E[n].x + E[n].w / 2, E[n].y + E[n].h);
const topMid = (n) => P(E[n].x + E[n].w / 2, E[n].y);
const leftMid = (n) => P(E[n].x, E[n].y + E[n].h / 2);
const rightMid = (n) => P(E[n].x + E[n].w, E[n].y + E[n].h / 2);

function crow(x, y, dir) {
  const L = 15, S = 12;
  let a, b;
  if (dir === 'up') { a = P(x - S, y - L); b = P(x + S, y - L); }
  if (dir === 'down') { a = P(x - S, y + L); b = P(x + S, y + L); }
  if (dir === 'left') { a = P(x - L, y - S); b = P(x - L, y + S); }
  if (dir === 'right') { a = P(x + L, y - S); b = P(x + L, y + S); }
  return `<path d="M${a.x},${a.y} L${x},${y} L${b.x},${b.y}" fill="none" stroke="#2b2b2b" stroke-width="1.4"/>`;
}

function one(x, y, dir) {
  const S = 12;
  if (dir === 'up' || dir === 'down') return `<line x1="${x - S}" y1="${y}" x2="${x + S}" y2="${y}" stroke="#2b2b2b" stroke-width="1.4"/>`;
  return `<line x1="${x}" y1="${y - S}" x2="${x}" y2="${y + S}" stroke="#2b2b2b" stroke-width="1.4"/>`;
}

function poly(pts) {
  const s = pts.map((p) => `${p.x},${p.y}`).join(' ');
  return `<polyline points="${s}" fill="none" stroke="#2b2b2b" stroke-width="1.4"/>`;
}

// label kardinalitas di dekat ujung garis
function tag(x, y, text, anchor) {
  return `<text x="${x}" y="${y}" text-anchor="${anchor || 'middle'}" font-family="Segoe UI, Arial" font-size="14" font-weight="700" fill="#1a1a1a">${text}</text>`;
}

// chip rasio di tengah garis
function chip(cx, cy, text) {
  const w = text.length * 7.4 + 18, h = 21;
  return `<rect x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}" rx="4" fill="#ffffff" stroke="#b0b0b6" stroke-width="1"/>` +
    `<text x="${cx}" y="${cy + 4.5}" text-anchor="middle" font-family="Segoe UI, Arial" font-size="11.5" font-weight="700" fill="#3a3a3a">${esc(text)}</text>`;
}

let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
svg += `<rect width="${W}" height="${H}" fill="#ffffff"/>`;

// 1. metode_bayar (1) -- (N) pembayaran
{
  const a = bottomMid('metode_bayar'), b = topMid('pembayaran');
  svg += poly([a, b]);
  svg += one(a.x, a.y, 'up');
  svg += crow(b.x, b.y, 'up');
  svg += tag(a.x + 18, a.y + 26, '1');
  svg += tag(b.x + 20, b.y - 20, 'N');
  svg += chip(a.x, 260, '1 : N');
}
// 2. meja (1) -- (N) pesanan
{
  const a = bottomMid('meja'), b = topMid('pesanan');
  svg += poly([a, b]);
  svg += one(a.x, a.y, 'up');
  svg += crow(b.x, b.y, 'up');
  svg += tag(a.x + 18, a.y + 26, '1');
  svg += tag(b.x + 20, b.y - 20, 'N');
  svg += chip(a.x, 260, '1 : N');
}
// 3. pesanan (1) -- (N) detail_pesanan
{
  const a = bottomMid('pesanan'), b = topMid('detail_pesanan');
  svg += poly([a, b]);
  svg += one(a.x, a.y, 'up');
  svg += crow(b.x, b.y, 'up');
  svg += tag(a.x + 18, a.y + 26, '1');
  svg += tag(b.x + 20, b.y - 20, 'N');
  svg += chip(a.x, 600, '1 : N');
}
// 4. pembayaran (1) -- (1) pesanan
{
  const y = 430;
  const a = P(E.pembayaran.x + E.pembayaran.w, y);
  const b = P(E.pesanan.x, y);
  svg += poly([a, b]);
  svg += one(a.x, a.y, 'right');
  svg += one(b.x, b.y, 'left');
  svg += tag(a.x + 8, y - 12, '1', 'start');
  svg += tag(b.x - 8, y - 12, '1', 'end');
  svg += chip((a.x + b.x) / 2, y, '1 : 1');
}
// 5. menu (1) -- (N) detail_pesanan
{
  const a = P(E.menu.x, 130);
  const bx = 810;
  const by = 760;
  const c = P(E.detail_pesanan.x + E.detail_pesanan.w, by);
  svg += poly([a, P(bx, a.y), P(bx, by), c]);
  svg += one(a.x, a.y, 'left');
  svg += crow(c.x, c.y, 'right');
  svg += tag(a.x - 12, a.y + 24, '1', 'end');
  svg += tag(c.x + 18, c.y - 16, 'N', 'start');
  svg += chip(bx, 470, '1 : N');
}
// 6. menu -> makanan / minuman (disjoint specialization)
{
  const cx = 1080, cy = 300;
  const from = bottomMid('menu');
  svg += poly([from, P(cx, cy - 18)]);
  svg += one(from.x, from.y, 'up');
  svg += `<circle cx="${cx}" cy="${cy}" r="18" fill="#ffffff" stroke="#2b2b2b" stroke-width="1.4"/>`;
  svg += `<text x="${cx}" y="${cy + 5}" text-anchor="middle" font-family="Segoe UI, Arial" font-size="13" font-style="italic" fill="#1a1a1a">d</text>`;
  svg += poly([P(cx, cy + 18), P(cx, 330)]);
  svg += `<path d="M${cx - 18},330 L${cx + 18},330 L${cx},352 Z" fill="#ffffff" stroke="#2b2b2b" stroke-width="1.4"/>`;
  const mk = topMid('makanan');
  const mn = topMid('minuman');
  svg += poly([P(cx, 352), mk]);
  svg += poly([P(cx, 352), mn]);
  svg += tag(from.x + 16, from.y + 22, '1', 'start');
  svg += tag(mk.x + 18, mk.y - 14, '0..1', 'start');
  svg += tag(mn.x + 18, mn.y - 14, '0..1', 'start');
  svg += chip(cx + 86, cy, '1 : 0..1');
}

for (const k in E) svg += box(E[k]);

// LEGENDA
{
  const x = 80, y = 640, w = 340, h = 132;
  svg += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#fafafa" stroke="#c8c8cc" stroke-width="1"/>`;
  svg += `<text x="${x + 16}" y="${y + 26}" font-family="Segoe UI, Arial" font-size="12.5" font-weight="700" fill="#1a1a1a">NOTASI KARDINALITAS</text>`;
  const rows = [
    ['1 : 1', 'satu ke satu — pesanan ↔ pembayaran'],
    ['1 : N', 'satu ke banyak — meja → pesanan'],
    ['M : N', 'dipecah jadi 1 : N + 1 : N via detail_pesanan']
  ];
  rows.forEach((r, i) => {
    const ry = y + 52 + i * 26;
    svg += `<text x="${x + 16}" y="${ry}" font-family="Segoe UI, Arial" font-size="12" font-weight="700" fill="#c94a1c">${r[0]}</text>`;
    svg += `<text x="${x + 66}" y="${ry}" font-family="Segoe UI, Arial" font-size="12" fill="#444444">${esc(r[1])}</text>`;
  });
}

svg += `<text x="${W / 2}" y="${H - 30}" text-anchor="middle" font-family="Segoe UI, Arial" font-size="13" fill="#555555">ERD Sistem Pemesanan Restoran — 8 tabel 3NF + spesialisasi disjoint (menu → makanan / minuman)</text>`;
svg += `</svg>`;

fs.writeFileSync('erd.html', `<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#fff}svg{display:block}</style></head><body>${svg}</body></html>`);
console.log('ok');
