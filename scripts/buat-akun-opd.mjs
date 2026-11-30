// Membuat satu akun login untuk setiap OPD, memindahkan sandi lama ke Supabase Auth,
// lalu membuat PDF daftar akun.
//
//   node scripts/buat-akun-opd.mjs <sandi-awal> [--reset]
//
// --reset  : sandi akun OPD yang sudah ada dikembalikan ke sandi awal.
// PDF disimpan di referensi/ (tidak ikut ke git karena berisi sandi).
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { pathToFileURL } from 'url';
import { PANJANG_MIN_SANDI, pastikanAkun } from '../api/_lib/akun.js';

const [sandiAwal, ...opsi] = process.argv.slice(2);
const reset = opsi.includes('--reset');
if (!sandiAwal || sandiAwal.length < PANJANG_MIN_SANDI) {
  console.error(`Pakai: node scripts/buat-akun-opd.mjs <sandi-awal minimal ${PANJANG_MIN_SANDI} karakter> [--reset]`);
  process.exit(1);
}

const env = Object.fromEntries(fs.readFileSync('.env', 'utf8').split(/\r?\n/)
  .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
  .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const db = createClient(env.SUPABASE_URL || env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const cek = ({ data, error }) => { if (error) throw error; return data; };

// 1. Pengguna lama: sandi teks biasa dipindah ke Supabase Auth lalu dikosongkan dari tabel.
const lama = cek(await db.from('users').select('id, nip, password'));
let pindah = 0;
const sandiPendek = [];
for (const u of lama) {
  if (!u.password) continue;
  let sandi = u.password;
  if (sandi.length < 6) { sandi = sandiAwal; sandiPendek.push(u.nip); }
  await pastikanAkun(db, u.id, sandi);
  cek(await db.from('users').update({ password: '' }).eq('id', u.id));
  pindah += 1;
}
console.log(`Pengguna lama dipindah ke login terenkripsi: ${pindah}`);
if (sandiPendek.length) console.log(`  Sandi lama terlalu pendek, diganti sandi awal: ${sandiPendek.join(', ')}`);

// 2. Akun per OPD. Hanya Dinas Kominfo yang menjadi Walidata; OPD lain menjadi Produsen Data.
const opd = cek(await db.from('opd').select('id, kode, nama').order('nama'));
const nipTerpakai = new Map(cek(await db.from('users').select('id, nip')).map((u) => [String(u.nip).toLowerCase(), u.id]));
const daftar = [];
for (const o of opd) {
  const id = `usr-opd-${o.id}`;
  let username = String(o.kode || o.id).toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const pemilik = nipTerpakai.get(username);
  if (pemilik && pemilik !== id) username = `${username}-opd`;
  const ada = cek(await db.from('users').select('id').eq('id', id).maybeSingle());
  if (!ada) {
    cek(await db.from('users').insert({
      id, nip: username, nama: `Operator ${o.nama}`, email: '', instansi: o.nama,
      opd_id: o.id, role_id: username === 'diskominfo' ? 'role-walidata-opd' : 'role-produsen-opd', password: '', status: 'Aktif'
    }));
  }
  const hasil = await pastikanAkun(db, id, sandiAwal, { timpa: reset });
  const baris = cek(await db.from('users').select('nip').eq('id', id).single());
  daftar.push({ nama: o.nama, username: baris.nip, status: hasil.status });
}
const hitung = (s) => daftar.filter((d) => d.status === s).length;
console.log(`Akun OPD: ${daftar.length} (baru ${hitung('dibuat')}, sandi direset ${hitung('diperbarui')}, sudah ada ${hitung('sudah-ada')})`);

// 3. PDF lewat Microsoft Edge (headless).
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tanggal = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
const baris = daftar.map((d, i) => `<tr><td class="no">${i + 1}</td><td>${esc(d.nama)}</td><td class="mono">${esc(d.username)}</td><td class="mono">${esc(sandiAwal)}</td></tr>`).join('');
const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Akun OPD SIMPONITAS</title><style>
@page { size: A4; margin: 16mm 14mm; }
body { font-family: "Segoe UI", Arial, sans-serif; color: #1c1917; font-size: 10.5pt; }
h1 { font-size: 16pt; margin: 0; }
.sub { color: #57534e; margin: 2px 0 14px; }
.kotak { border: 1px solid #f79039; background: #fff7ed; border-radius: 6px; padding: 10px 12px; margin-bottom: 14px; }
.kotak ol { margin: 6px 0 0; padding-left: 18px; }
.kotak li { margin: 2px 0; }
table { width: 100%; border-collapse: collapse; }
th { background: #f79039; color: #1c1917; text-align: left; padding: 6px 8px; font-size: 9.5pt; }
td { border-bottom: 1px solid #e7e5e4; padding: 5px 8px; vertical-align: top; }
tr:nth-child(even) td { background: #fafaf9; }
.no { width: 24px; color: #78716c; }
.mono { font-family: Consolas, "Courier New", monospace; font-size: 10pt; white-space: nowrap; }
.kaki { margin-top: 12px; color: #78716c; font-size: 8.5pt; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
</style></head><body>
<h1>Akun Login OPD &middot; SIMPONITAS</h1>
<p class="sub">BPS Kabupaten Pasaman &middot; dibuat ${esc(tanggal)} &middot; ${daftar.length} akun</p>
<div class="kotak"><strong>Cara masuk</strong><ol>
<li>Buka SIMPONITAS, isi <strong>Username</strong> dan <strong>Kata Sandi</strong> sesuai tabel di bawah.</li>
<li>Setelah masuk, tekan <strong>Ubah Sandi</strong> di kanan atas dan ganti kata sandi awal dengan sandi milik instansi sendiri.</li>
<li>Kata sandi awal sama untuk semua OPD. Jangan sebarkan dokumen ini di luar operator yang berwenang.</li>
</ol></div>
<table><thead><tr><th>No</th><th>Instansi</th><th>Username</th><th>Kata sandi awal</th></tr></thead><tbody>${baris}</tbody></table>
<p class="kaki">Lupa kata sandi: hubungi admin BPS Kabupaten Pasaman untuk diatur ulang lewat menu Manajemen Role &amp; Pengguna.</p>
</body></html>`;

fs.mkdirSync('referensi', { recursive: true });
const htmlPath = path.resolve('referensi', '_akun-opd.html');
const pdfPath = path.resolve('referensi', 'Akun-OPD-SIMPONITAS.pdf');
fs.writeFileSync(htmlPath, html);
const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
if (!edge) throw new Error('Microsoft Edge tidak ditemukan untuk membuat PDF.');
execFileSync(edge, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${pdfPath}`, pathToFileURL(htmlPath).href], { stdio: 'ignore' });
fs.unlinkSync(htmlPath);
console.log(`PDF: ${pdfPath}`);
