// Uji alur lengkap Aliran Data Excel lewat API: unduh template, isi, unggah, validasi,
// simpan, tabel, versi, status, ekspor, dan isolasi data antar OPD.
// Butuh: migrasi 20261126_aliran_data_opd.sql sudah dijalankan dan server berjalan (npm run dev).
// Jalankan: node scripts/uji-e2e-aliran-opd.mjs [http://localhost:3000]
// Catatan: skrip menulis data uji ke TW IV 2026 dan menyimpan contoh file di contoh/aliran-opd/.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import ExcelJS from 'exceljs';
import { createClient } from '@supabase/supabase-js';

const BASE = process.argv[2] || 'http://localhost:3000';
// Identitas dikirim lewat header seperti yang dilakukan halaman; tidak ada login.
const identitas = (isi) => Buffer.from(JSON.stringify(isi)).toString('base64');
const tok = {
  admin: identitas({ id: 'usr-1', nama: 'Admin Uji', peran: 'admin' }),
  distan: identitas({ id: 'usr-adopd-distan', nama: 'Operator Distan', peran: 'operator', opdId: 'opd-8' }),
  dinkes: identitas({ id: 'usr-5', nama: 'Operator Dinkes', peran: 'operator', opdId: 'opd-4' })
};

const env = Object.fromEntries(readFileSync('.env', 'utf8').split(/\r?\n/)
  .filter((l) => /^\s*[A-Z_]+\s*=/.test(l)).map((l) => l.split(/=(.*)/s).map((s) => s.trim())));
const storage = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } });

let lulus = 0;
async function uji(nama, fn) {
  try {
    await fn();
    lulus += 1;
    console.log(`  ok  ${nama}`);
  } catch (e) {
    console.error(`  GAGAL  ${nama}\n    ${e.message}`);
    process.exitCode = 1;
  }
}

async function api(token, aksi, { params = {}, body } = {}) {
  const q = new URLSearchParams({ aksi, ...params });
  const res = await fetch(`${BASE}/api/aliran-opd?${q}`, {
    method: body ? 'POST' : 'GET',
    headers: { ...(token ? { 'X-Adopd-Pengguna': token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const jenis = res.headers.get('content-type') || '';
  const isi = jenis.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
  return { status: res.status, isi, header: res.headers };
}

async function harus(token, aksi, opsi, status = 200) {
  const r = await api(token, aksi, opsi);
  assert.equal(r.status, status, `${aksi}: status ${r.status} ${JSON.stringify(r.isi?.pesan ?? '')}`);
  return r.isi;
}

async function isiTemplate(buffer, baris) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.getWorksheet('Data');
  baris.forEach((b, i) => { ws.getRow(i + 2).values = b; });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function unggah(token, konteks, nama, buffer) {
  const siap = await harus(token, 'siapkan-unggah', { body: { ...konteks, namaFile: nama, ukuran: buffer.length } });
  const { error } = await storage.storage.from(siap.bucket).uploadToSignedUrl(siap.path, siap.token, buffer, {
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  assert.ifError(error);
  return siap.path;
}

let pangan;
let layanan;
let templatePangan;
const ctxDistan = () => ({ aliranId: pangan.id, tahun: 2026, triwulan: 4 });

console.log(`Server: ${BASE}`);
console.log('Identitas');
await uji('peran dari header dikenali, header kosong atau peran publik ditolak', async () => {
  assert.equal((await harus(tok.distan, 'profil')).pengguna.opdId, 'opd-8');
  assert.equal((await api(null, 'profil')).status, 400);
  assert.equal((await api(identitas({ nama: 'Tamu', peran: 'publik' }), 'profil')).status, 403);
  assert.equal((await api(identitas({ nama: 'X', peran: 'operator' }), 'profil')).status, 400);
});

console.log('Daftar dan template');
await uji('operator hanya melihat aliran yang ditugaskan ke OPD-nya', async () => {
  const d = await harus(tok.distan, 'daftar-aliran', { params: { tahun: 2026, triwulan: 4 } });
  assert.ok(d.aliran.every((a) => a.opdIds.includes('opd-8')), 'ada aliran milik OPD lain');
  assert.ok(!d.aliran.some((a) => a.kode === 'LAYANAN-DASAR'));
  pangan = d.aliran.find((a) => a.kode === 'PANGAN-TW');
  assert.ok(pangan);
  const a = await harus(tok.admin, 'daftar-aliran', { params: { tahun: 2026, triwulan: 4 } });
  layanan = a.aliran.find((x) => x.kode === 'LAYANAN-DASAR');
  assert.ok(layanan);
});

await uji('template terunduh sebagai .xlsx dengan nama berversi', async () => {
  const r = await api(tok.distan, 'template', { params: { id: pangan.id } });
  assert.equal(r.status, 200);
  assert.match(r.header.get('content-disposition'), /Template_PANGAN-TW_v\d+\.xlsx/);
  templatePangan = r.isi;
  mkdirSync('contoh/aliran-opd', { recursive: true });
  writeFileSync('contoh/aliran-opd/Template_PANGAN-TW.xlsx', templatePangan);
});

await uji('operator tidak bisa mengunduh template aliran OPD lain', async () => {
  assert.equal((await api(tok.distan, 'template', { params: { id: layanan.id } })).status, 403);
});

console.log('Unggah dan validasi');
await uji('file berisi kesalahan ditolak dengan laporan per baris dan kolom', async () => {
  const buf = await isiTemplate(templatePangan, [
    ['Rao', 'Padi Sawah', 1200, 1100, 'enam ribu'],
    ['Bonjol', 'Jagung', 500, 480, 2400],
    ['Rao', 'Padi Sawah', 10, 10, 10],
    [null, 'Kedelai', -1, 5, 5]
  ]);
  writeFileSync('contoh/aliran-opd/contoh-salah.xlsx', buf);
  const path = await unggah(tok.distan, ctxDistan(), 'contoh-salah.xlsx', buf);
  const h = await harus(tok.distan, 'validasi', { body: { ...ctxDistan(), path } });
  assert.equal(h.lolos, false);
  const ringkas = h.galat.map((g) => `Baris ${g.baris}, kolom ${g.kolom}: ${g.pesan}`);
  for (const harap of [
    'Baris 2, kolom Produksi: harus berupa angka',
    'Baris 4, kolom Kecamatan + Komoditas: duplikat dengan baris 2',
    'Baris 5, kolom Kecamatan: wajib diisi',
    'Baris 5, kolom Luas Tanam: harus antara 0 dan 100000'
  ]) assert.ok(ringkas.includes(harap), `tidak ada "${harap}" di ${JSON.stringify(ringkas)}`);
  console.log(`      contoh pesan: ${ringkas.slice(0, 3).join(' | ')}`);
  const simpan = await api(tok.distan, 'simpan', { body: { ...ctxDistan(), path, namaFile: 'x.xlsx' } });
  assert.notEqual(simpan.status, 200, 'file salah tidak boleh tersimpan');
});

let versiAwal;
await uji('file benar lolos, pratinjau tampil, lalu tersimpan', async () => {
  const buf = await isiTemplate(templatePangan, [
    ['Lubuk Sikaping', 'Padi Sawah', 1250.5, 1180, 6372.4, 'Puso 12 ha akibat banjir'],
    ['Rao', 'Jagung', 820, 790, 4108],
    ['Panti', 'Padi Sawah', '640,5', 600, 3120, '=1+1']
  ]);
  writeFileSync('contoh/aliran-opd/contoh-benar.xlsx', buf);
  const path = await unggah(tok.distan, ctxDistan(), 'contoh-benar.xlsx', buf);
  const h = await harus(tok.distan, 'validasi', { body: { ...ctxDistan(), path } });
  assert.equal(h.lolos, true, JSON.stringify(h.galat));
  assert.equal(h.jumlahBaris, 3);
  assert.equal(h.pratinjau[2].nilai.luas_tanam, 640.5);
  const r = await harus(tok.distan, 'simpan', { body: { ...ctxDistan(), path, namaFile: 'contoh-benar.xlsx', konfirmasiTimpa: Boolean(h.versiAktif) } });
  versiAwal = r.upload.versi;
  assert.equal(r.upload.jumlahBaris, 3);
});

await uji('data tampil di tabel dengan total, cari, dan urut', async () => {
  const d = await harus(tok.distan, 'data', { params: { aliranId: pangan.id, tahun: 2026, triwulan: 4 } });
  assert.equal(d.totalBaris, 3);
  assert.equal(d.total.produksi, 13600.4);
  const c = await harus(tok.distan, 'data', { params: { aliranId: pangan.id, tahun: 2026, triwulan: 4, cari: 'jagung' } });
  assert.equal(c.totalBaris, 1);
  const u = await harus(tok.distan, 'data', { params: { aliranId: pangan.id, tahun: 2026, triwulan: 4, urut: 'produksi', arah: 'desc' } });
  assert.deepEqual(u.baris.map((b) => b.produksi), [6372.4, 4108, 3120]);
});

await uji('unggah ulang butuh konfirmasi lalu versi lama diarsipkan', async () => {
  const buf = await isiTemplate(templatePangan, [['Rao', 'Jagung', 900, 850, 4400]]);
  const path = await unggah(tok.distan, ctxDistan(), 'revisi.xlsx', buf);
  const v = await harus(tok.distan, 'validasi', { body: { ...ctxDistan(), path } });
  assert.equal(v.versiAktif.versi, versiAwal);
  await harus(tok.distan, 'simpan', { body: { ...ctxDistan(), path, namaFile: 'revisi.xlsx' } }, 409);
  const r = await harus(tok.distan, 'simpan', { body: { ...ctxDistan(), path, namaFile: 'revisi.xlsx', konfirmasiTimpa: true } });
  assert.equal(r.upload.versi, versiAwal + 1);
  const d = await harus(tok.distan, 'data', { params: { aliranId: pangan.id, tahun: 2026, triwulan: 4 } });
  assert.equal(d.totalBaris, 1);
  const rw = await harus(tok.distan, 'riwayat', { params: { aliranId: pangan.id } });
  const lama = rw.riwayat.find((x) => x.versi === versiAwal);
  assert.equal(lama.aktif, false);
  assert.equal(lama.jumlahBaris, 3);
});

await uji('ekspor CSV dan Excel menetralkan rumus', async () => {
  const buf = await isiTemplate(templatePangan, [['Panti', 'Padi Sawah', 1, 1, 1, '=HYPERLINK("http://contoh")']]);
  const path = await unggah(tok.distan, ctxDistan(), 'formula.xlsx', buf);
  await harus(tok.distan, 'simpan', { body: { ...ctxDistan(), path, namaFile: 'formula.xlsx', konfirmasiTimpa: true } });
  const csv = (await api(tok.distan, 'ekspor', { params: { aliranId: pangan.id, tahun: 2026, triwulan: 4, format: 'csv' } })).isi.toString('utf8');
  assert.ok(csv.includes(`"'=HYPERLINK(""http://contoh"")"`), csv);
  const x = await api(tok.distan, 'ekspor', { params: { aliranId: pangan.id, tahun: 2026, triwulan: 4, format: 'xlsx' } });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(x.isi);
  assert.equal(wb.getWorksheet('Data').getCell('H2').value, '\'=HYPERLINK("http://contoh")');
});

console.log('Batasan file dan periode');
await uji('ukuran > 5 MB dan ekstensi selain .xlsx ditolak server', async () => {
  await harus(tok.distan, 'siapkan-unggah', { body: { ...ctxDistan(), namaFile: 'a.xlsx', ukuran: 6 * 1024 * 1024 } }, 413);
  await harus(tok.distan, 'siapkan-unggah', { body: { ...ctxDistan(), namaFile: 'a.xls', ukuran: 100 } }, 415);
});

await uji('file berekstensi .xlsx tapi bukan Excel ditolak', async () => {
  const path = await unggah(tok.distan, ctxDistan(), 'palsu.xlsx', Buffer.from('ini teks biasa'));
  await harus(tok.distan, 'validasi', { body: { ...ctxDistan(), path } }, 415);
});

await uji('pengiriman tidak dibatasi waktu: tahun lalu tetap bisa diunggah', async () => {
  await harus(tok.dinkes, 'siapkan-unggah', { body: { aliranId: layanan.id, tahun: 2025, namaFile: 'a.xlsx', ukuran: 100 } });
});

console.log("Pemisahan tampilan antar OPD");
await uji('Dinkes tidak bisa membaca data atau mengunggah atas nama Distan', async () => {
  assert.equal((await api(tok.dinkes, 'data', { params: { aliranId: pangan.id, tahun: 2026 } })).status, 403);
  assert.equal((await api(tok.dinkes, 'ekspor', { params: { aliranId: pangan.id, tahun: 2026, format: 'csv' } })).status, 403);
  assert.equal((await api(tok.dinkes, 'siapkan-unggah', { body: { ...ctxDistan(), namaFile: 'a.xlsx', ukuran: 100 } })).status, 403);
  const ctx = { aliranId: layanan.id, tahun: 2026, opdId: 'opd-8' };
  assert.equal((await api(tok.dinkes, 'siapkan-unggah', { body: { ...ctx, namaFile: 'a.xlsx', ukuran: 100 } })).status, 403);
});

await uji('Dinkes tidak bisa memakai path file milik OPD lain', async () => {
  const path = `${layanan.id}/00000000-0000-0000-0000-000000000000/opd-8/x.xlsx`;
  assert.equal((await api(tok.dinkes, 'validasi', { body: { aliranId: layanan.id, tahun: 2026, path } })).status, 400);
});

await uji('riwayat dan status operator hanya berisi OPD sendiri', async () => {
  const rw = await harus(tok.dinkes, 'riwayat', {});
  assert.ok(rw.riwayat.every((r) => r.opdNama === 'Dinas Kesehatan'));
  const st = await harus(tok.dinkes, 'status', { params: { tahun: 2026 } });
  assert.ok(st.aliran.every((a) => a.baris.every((b) => b.opdId === 'opd-4')));
});

console.log('Admin');
await uji('admin melihat status semua OPD dan memverifikasi kiriman', async () => {
  const st = await harus(tok.admin, 'status', { params: { tahun: 2026, aliranId: pangan.id } });
  const sel = Object.values(st.aliran[0].baris.find((b) => b.opdId === 'opd-8').sel).find((s) => s.uploadId);
  assert.equal(sel.status, 'Sudah Mengirim');
  assert.equal((await api(tok.distan, 'ubah-status', { body: { uploadId: sel.uploadId, status: 'Terverifikasi' } })).status, 403);
  await harus(tok.admin, 'ubah-status', { body: { uploadId: sel.uploadId, status: 'Perlu Perbaikan' } }, 400);
  await harus(tok.admin, 'ubah-status', { body: { uploadId: sel.uploadId, status: 'Perlu Perbaikan', catatan: 'Cek ulang produksi Panti.' } });
  const d = await harus(tok.distan, 'daftar-aliran', { params: { tahun: 2026, triwulan: 4 } });
  const p = d.aliran.find((a) => a.kode === 'PANGAN-TW');
  assert.equal(p.statusOpd.status, 'Perlu Perbaikan');
  assert.equal(p.statusOpd.catatan, 'Cek ulang produksi Panti.');
});

await uji('admin menambah aliran baru tanpa ubah kode, template ikut terbentuk', async () => {
  const kode = `UJI-${Date.now().toString(36).toUpperCase()}`;
  const r = await harus(tok.admin, 'simpan-aliran', {
    body: {
      kode, nama: 'Aliran Uji Otomatis', periode: 'tahunan', opdIds: ['opd-3'],
      kolom: [
        { kode: 'nama_sekolah', label: 'Nama Sekolah', tipe: 'teks', wajib: true, nilaiMaks: 100 },
        { kode: 'jumlah_murid', label: 'Jumlah Murid', tipe: 'bulat', wajib: true, nilaiMin: 0, dijumlah: true }
      ]
    }
  });
  assert.equal(r.aliran.versiTemplate, 1);
  const t = await api(tok.admin, 'template', { params: { id: r.aliran.id } });
  assert.equal(t.status, 200);
  const ubah = await harus(tok.admin, 'simpan-aliran', {
    body: { id: r.aliran.id, kode, nama: 'Aliran Uji Otomatis', periode: 'tahunan', opdIds: ['opd-3'], kolom: [...r.aliran.kolom, { kode: 'catatan', label: 'Catatan', tipe: 'teks' }] }
  });
  assert.equal(ubah.aliran.versiTemplate, 2);
  assert.equal(ubah.versiNaik, true);
  await harus(tok.admin, 'simpan-aliran', { body: { kode, nama: 'Duplikat', periode: 'tahunan', opdIds: ['opd-3'], kolom: r.aliran.kolom } }, 409);
  const h = await harus(tok.admin, 'hapus-aliran', { body: { id: r.aliran.id } });
  assert.equal(h.dihapus, true);
  assert.equal((await api(tok.distan, 'simpan-aliran', { body: { kode: 'X1', nama: 'x', periode: 'tahunan', opdIds: ['opd-8'], kolom: [] } })).status, 403);
});

console.log('Matriks dan unggah langsung');
const rsi = identitas({ nama: 'Operator RSI', peran: 'operator', opdId: 'opd-28' });
await uji('matriks: template tahunan diisi, diunggah, lalu tampil sebagai tabel dengan total', async () => {
  const d = await harus(rsi, 'daftar-aliran', { params: { tahun: 2026, triwulan: 4 } });
  const pasien = d.aliran.find((a) => a.kode === 'RSI-PASIEN');
  assert.ok(pasien, 'jalankan dulu: node scripts/impor-referensi.mjs --definisi');
  const t = await api(rsi, 'template', { params: { id: pasien.id, tahun: 2026 } });
  assert.equal(t.status, 200);
  assert.match(t.header.get('content-disposition'), /Template_RSI-PASIEN_2026/);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(t.isi);
  const ws = wb.getWorksheet('Data');
  // Baris data mulai di baris 6 (judul 2 baris + kosong + header 2 tingkat), kolom nilai mulai D.
  ws.getCell('D6').value = 492; ws.getCell('E6').value = 405; ws.getCell('F6').value = 356;
  ws.getCell('D7').value = 3684; ws.getCell('D8').value = '1.200.000';
  const salah = Buffer.from(await wb.xlsx.writeBuffer());
  const ctx = { aliranId: pasien.id, tahun: 2026 };
  const p1 = await unggah(rsi, ctx, 'rsi-salah.xlsx', salah);
  const v1 = await harus(rsi, 'validasi', { body: { ...ctx, path: p1 } });
  assert.equal(v1.lolos, false);
  assert.equal(v1.galat[0].pesan, 'IGD: harus berupa angka tanpa pemisah ribuan');
  ws.getCell('D8').value = 1200;
  const benar = Buffer.from(await wb.xlsx.writeBuffer());
  writeFileSync('contoh/aliran-opd/contoh-matriks-RSI-PASIEN.xlsx', benar);
  const p2 = await unggah(rsi, ctx, 'rsi-benar.xlsx', benar);
  const v2 = await harus(rsi, 'validasi', { body: { ...ctx, path: p2 } });
  assert.equal(v2.lolos, true, JSON.stringify(v2.galat));
  assert.equal(v2.bentuk, 'matriks');
  assert.equal(v2.jumlahBaris, 5);
  await harus(rsi, 'simpan', { body: { ...ctx, path: p2, namaFile: 'rsi-benar.xlsx', konfirmasiTimpa: Boolean(v2.versiAktif) } });
  const data = await harus(rsi, 'data', { params: { aliranId: pasien.id, tahun: 2026 } });
  assert.equal(data.bentuk, 'matriks');
  assert.equal(data.sel.length, 5);
  assert.ok(data.sel.some((s) => s.v === 'igd' && s.w === 'B01' && s.n === 1200));
  const x = await api(rsi, 'ekspor', { params: { aliranId: pasien.id, tahun: 2026, format: 'xlsx' } });
  const wbx = new ExcelJS.Workbook();
  await wbx.xlsx.load(x.isi);
  assert.equal(wbx.getWorksheet('Data').getCell('G6').value.result, 1253);
});

let idLangsung;
await uji('unggah langsung: file bebas tersimpan dan tampil per sheet', async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Rekap Bebas');
  ws.mergeCells('A1:C1');
  ws.getCell('A1').value = 'Data tanpa template';
  ws.getRow(2).values = ['Kecamatan', 'Jumlah', 'Catatan'];
  ws.getRow(3).values = ['Rao', 12, '=1+1'];
  const buf = Buffer.from(await wb.xlsx.writeBuffer());
  const siap = await harus(tok.distan, 'siapkan-unggah-langsung', { body: { namaFile: 'bebas.xlsx', ukuran: buf.length } });
  assert.ok(siap.path.startsWith('langsung/opd-8/'));
  const { error } = await storage.storage.from(siap.bucket).uploadToSignedUrl(siap.path, siap.token, buf, {
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  assert.ifError(error);
  const r = await harus(tok.distan, 'simpan-unggah-langsung', { body: { path: siap.path, judul: 'Uji unggah langsung', tahun: 2026, periodeLabel: 'Triwulan IV', namaFile: 'bebas.xlsx' } });
  idLangsung = r.id;
  const daftar = await harus(tok.distan, 'daftar-unggah-langsung', { params: { cari: 'Uji unggah' } });
  assert.ok(daftar.daftar.some((u) => u.id === idLangsung));
  const detail = await harus(tok.distan, 'detail-unggah-langsung', { params: { id: idLangsung } });
  assert.equal(detail.sheets[0].nama, 'Rekap Bebas');
  assert.deepEqual(detail.sheets[0].gabung, [{ r: 0, c: 0, rs: 1, cs: 3 }]);
  assert.equal(detail.sheets[0].sel[2][1], 12);
});

await uji('unggah langsung: OPD lain tidak melihat, file palsu ditolak, hapus berhasil', async () => {
  assert.equal((await api(tok.dinkes, 'detail-unggah-langsung', { params: { id: idLangsung } })).status, 404);
  const dk = await harus(tok.dinkes, 'daftar-unggah-langsung', {});
  assert.ok(dk.daftar.every((u) => u.opdId === 'opd-4'));
  const siap = await harus(tok.distan, 'siapkan-unggah-langsung', { body: { namaFile: 'palsu.xlsx', ukuran: 10 } });
  await storage.storage.from(siap.bucket).uploadToSignedUrl(siap.path, siap.token, Buffer.from('bukan excel'), {
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  await harus(tok.distan, 'simpan-unggah-langsung', { body: { path: siap.path, judul: 'Palsu', namaFile: 'palsu.xlsx' } }, 415);
  await harus(tok.distan, 'hapus-unggah-langsung', { body: { id: idLangsung } });
  assert.equal((await api(tok.distan, 'detail-unggah-langsung', { params: { id: idLangsung } })).status, 404);
});

await uji('log audit mencatat unggah, ubah status, dan perubahan aliran', async () => {
  const a = await harus(tok.admin, 'audit', {});
  const aksi = new Set(a.log.map((l) => l.aksi));
  for (const x of ['unggah', 'ubah-status', 'buat', 'ubah', 'hapus', 'ekspor']) assert.ok(aksi.has(x), `audit tidak mencatat ${x}`);
  assert.equal((await api(tok.distan, 'audit', {})).status, 403);
});

console.log(`\n${lulus} uji lulus${process.exitCode ? ', ada yang gagal' : ''}.`);
