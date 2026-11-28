// Uji generator template dan validator unggahan tanpa database.
// Jalankan: node scripts/uji-validasi-aliran-opd.mjs
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { buatTemplate, bacaUnggahan } from '../api/_lib/aliranOpd/excel.js';
import { eksporCsv, eksporXlsx, amankanSel } from '../api/_lib/aliranOpd/ekspor.js';
import { periksaDefinisi, strukturBerubah } from '../api/_lib/aliranOpd/kolom.js';

const aliran = { kode: 'PANGAN-TW', nama: 'Produksi Tanaman Pangan', periode: 'triwulanan', versi_template: 1, deskripsi: '' };
const kolom = [
  { kode: 'kecamatan', label: 'Kecamatan', tipe: 'pilihan', wajib: true, nilaiMin: null, nilaiMaks: null, pola: '', opsi: ['Rao', 'Panti', 'Bonjol'], satuan: '', kunciUnik: true },
  { kode: 'komoditas', label: 'Komoditas', tipe: 'pilihan', wajib: true, nilaiMin: null, nilaiMaks: null, pola: '', opsi: ['Padi Sawah', 'Jagung'], satuan: '', kunciUnik: true },
  { kode: 'produksi', label: 'Produksi', tipe: 'angka', wajib: true, nilaiMin: 0, nilaiMaks: 1000000, pola: '', opsi: [], satuan: 'ton', dijumlah: true },
  { kode: 'jumlah_unit', label: 'Jumlah Unit', tipe: 'bulat', wajib: false, nilaiMin: 0, nilaiMaks: null, pola: '', opsi: [], satuan: '' },
  { kode: 'tanggal', label: 'Tanggal', tipe: 'tanggal', wajib: false, nilaiMin: null, nilaiMaks: null, pola: '', opsi: [], satuan: '' },
  { kode: 'nik', label: 'Kode Desa', tipe: 'teks', wajib: false, nilaiMin: null, nilaiMaks: 10, pola: '^\\d{10}$', opsi: [], satuan: '' }
];

let lulus = 0;
async function uji(nama, fn) {
  try {
    await fn();
    lulus += 1;
    console.log(`  ok  ${nama}`);
  } catch (e) {
    console.error(`  GAGAL  ${nama}\n${e.stack}`);
    process.exitCode = 1;
  }
}

async function isi(barisData, ubah) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await buatTemplate(aliran, kolom));
  const ws = wb.getWorksheet('Data');
  barisData.forEach((b, i) => { ws.getRow(i + 2).values = b; });
  if (ubah) ubah(wb);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const cari = (h, baris, kolomLabel) => h.galat.find((g) => g.baris === baris && g.kolom === kolomLabel);

console.log('Template');
await uji('berisi sheet Petunjuk, Data, dan metadata tersembunyi', async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await buatTemplate(aliran, kolom));
  assert.deepEqual(wb.worksheets.map((w) => [w.name, w.state]), [
    ['Petunjuk', 'visible'], ['Data', 'visible'], ['_opsi', 'veryHidden'], ['_meta', 'veryHidden']
  ]);
  const data = wb.getWorksheet('Data');
  assert.equal(data.getCell('A1').value, 'Kecamatan *');
  assert.equal(data.getCell('C1').value, 'Produksi (ton) *');
  assert.equal(data.getCell('A2').dataValidation.type, 'list');
  assert.equal(data.getCell('C2').dataValidation.type, 'decimal');
  assert.equal(data.getCell('E2').dataValidation.type, 'date');
  assert.equal(wb.getWorksheet('_meta').getCell('B1').value, 'PANGAN-TW');
});

console.log('Validasi');
await uji('file valid lolos dan nilai dinormalisasi', async () => {
  const h = await bacaUnggahan(await isi([
    ['Rao', 'Padi Sawah', 1250.5, 3, new Date(Date.UTC(2026, 11, 31)), '1309010001'],
    ['panti', 'jagung', '12,5', '7', '15/03/2026', null]
  ]), aliran, kolom);
  assert.equal(h.totalGalat, 0, JSON.stringify(h.galat));
  assert.deepEqual(h.baris[1].nilai, { kecamatan: 'Panti', komoditas: 'Jagung', produksi: 12.5, jumlah_unit: 7, tanggal: '2026-03-15', nik: null });
  assert.equal(h.baris[0].nilai.tanggal, '2026-12-31');
});

await uji('galat dilaporkan per baris dan kolom', async () => {
  const h = await bacaUnggahan(await isi([
    ['Rao', 'Padi Sawah', 'abc', 1.5, '31/02/2026', '12345'],
    [null, 'Kedelai', -5, null, null, null],
    ['Rao', 'Padi Sawah', '1.234.567', null, null, null]
  ]), aliran, kolom);
  assert.equal(cari(h, 2, 'Produksi').pesan, 'harus berupa angka');
  assert.equal(cari(h, 2, 'Jumlah Unit').pesan, 'harus berupa bilangan bulat');
  assert.match(cari(h, 2, 'Tanggal').pesan, /tanggal valid/);
  assert.match(cari(h, 2, 'Kode Desa').pesan, /format/);
  assert.equal(cari(h, 3, 'Kecamatan').pesan, 'wajib diisi');
  assert.match(cari(h, 3, 'Komoditas').pesan, /tidak ada dalam daftar/);
  assert.equal(cari(h, 3, 'Produksi').pesan, 'harus antara 0 dan 1000000');
  assert.equal(cari(h, 4, 'Produksi').pesan, 'harus berupa angka tanpa pemisah ribuan');
});

await uji('duplikat kunci unik terdeteksi', async () => {
  const h = await bacaUnggahan(await isi([
    ['Rao', 'Padi Sawah', 1], ['Bonjol', 'Jagung', 2], ['rao', 'padi sawah', 3]
  ]), aliran, kolom);
  assert.equal(cari(h, 4, 'Kecamatan + Komoditas').pesan, 'duplikat dengan baris 2');
});

await uji('baris kosong diabaikan, isian di luar kolom ditolak', async () => {
  const h = await bacaUnggahan(await isi([['Rao', 'Jagung', 1], [], ['Panti', 'Jagung', 2, null, null, null, 'lebih']]), aliran, kolom);
  assert.equal(h.baris.length, 2);
  assert.equal(cari(h, 4, 'G').pesan, 'ada isian di luar kolom template. Hapus isian tersebut');
});

await uji('rumus tanpa nilai ditolak', async () => {
  const h = await bacaUnggahan(await isi([['Rao', 'Jagung', { formula: 'SUM(1,2)' }]]), aliran, kolom);
  assert.match(cari(h, 2, 'Produksi').pesan, /rumus tanpa nilai/);
});

await uji('judul kolom yang diubah ditolak sebelum memeriksa baris', async () => {
  const h = await bacaUnggahan(await isi([['Rao', 'Jagung', 1]], (wb) => {
    wb.getWorksheet('Data').getCell('C1').value = 'Produksi Total';
  }), aliran, kolom);
  assert.equal(h.galat.length, 1);
  assert.equal(h.galat[0].baris, 1);
  assert.match(h.galat[0].pesan, /seharusnya "Produksi \(ton\) \*"/);
});

await uji('kode aliran, versi template, file bukan template, file rusak', async () => {
  const buf = await isi([['Rao', 'Jagung', 1]]);
  assert.match((await bacaUnggahan(buf, { ...aliran, kode: 'LAIN' }, kolom)).galatBerkas, /milik aliran data PANGAN-TW/);
  assert.match((await bacaUnggahan(buf, { ...aliran, versi_template: 2 }, kolom)).galatBerkas, /versi 1 sudah tidak berlaku/);
  const polos = new ExcelJS.Workbook();
  polos.addWorksheet('Data').addRow(['Kecamatan']);
  assert.match((await bacaUnggahan(Buffer.from(await polos.xlsx.writeBuffer()), aliran, kolom)).galatBerkas, /bukan template/);
  assert.match((await bacaUnggahan(Buffer.from('bukan excel'), aliran, kolom)).galatBerkas, /tidak dapat dibaca/);
});

await uji('template kosong ditolak', async () => {
  assert.match((await bacaUnggahan(await isi([]), aliran, kolom)).galatBerkas, /tidak berisi baris data/);
});

console.log('Ekspor');
await uji('sel berawalan = + - @ diberi apostrof', async () => {
  assert.equal(amankanSel('=HYPERLINK("x")'), "'=HYPERLINK(\"x\")");
  assert.equal(amankanSel('+62812'), "'+62812");
  assert.equal(amankanSel('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(amankanSel(-5), -5);
  const csv = eksporCsv({ kolom: [{ kode: 'a', label: 'A', tipe: 'teks' }], baris: [{ a: '-1+1' }, { a: 'x,"y"' }] }).toString('utf8');
  assert.equal(csv, '﻿A\r\n\'-1+1\r\n"x,""y"""\r\n');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await eksporXlsx({ kolom: [{ kode: 'a', label: 'A', tipe: 'teks' }], baris: [{ a: '=1+1' }], info: [] }));
  assert.equal(wb.getWorksheet('Data').getCell('A2').value, "'=1+1");
});

console.log('Definisi aliran');
await uji('definisi tidak valid ditolak dengan daftar galat', async () => {
  assert.throws(() => periksaDefinisi({ kode: 'x', nama: '', periode: 'bulanan', kolom: [{ kode: '1a', label: '', tipe: 'pilihan' }], opdIds: [] }),
    (e) => e.status === 422 && e.detail.length >= 6);
});
await uji('perubahan struktur kolom terdeteksi untuk menaikkan versi', async () => {
  const def = periksaDefinisi({ kode: 'UJI', nama: 'Uji', periode: 'tahunan', kolom: kolom.map((k) => ({ ...k })), opdIds: ['opd-1'] });
  assert.equal(strukturBerubah(def.kolom, def.kolom.map((k) => ({ ...k, keterangan: 'baru' }))), false);
  assert.equal(strukturBerubah(def.kolom, def.kolom.map((k, i) => (i === 2 ? { ...k, nilaiMaks: 5 } : k))), true);
  assert.equal(strukturBerubah(def.kolom, [...def.kolom].reverse()), true);
});

console.log('Matriks');
const { DEFINISI } = await import('./data/aliran-referensi.mjs');
const { buatTemplateMatriks } = await import('../api/_lib/aliranOpd/excelMatriks.js');
const { susunMatriks, selIsian, hitungSel, jenisSel, kunciSel } = await import('../shared/matriksAliran.js');
const { bacaGrid } = await import('../api/_lib/aliranOpd/grid.js');
const definisiMatriks = DEFINISI.map((d) => periksaDefinisi(d)).filter((d) => d.aliran.bentuk === 'matriks')
  .map((d) => ({ ...d.aliran, versi_template: 1 }));

async function isiMatriks(aliran, tahun, isiSel) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await buatTemplateMatriks(aliran, tahun));
  const tata = susunMatriks(aliran.matriks, tahun);
  const ws = wb.getWorksheet('Data');
  const r0 = 4 + tata.kepala.kedalaman;
  const c0 = tata.labelKolom.length + 1;
  for (const s of selIsian(tata)) {
    const nilai = isiSel(s);
    if (nilai !== undefined) ws.getCell(r0 + s.bi, c0 + s.ki).value = nilai;
  }
  return { buf: Buffer.from(await wb.xlsx.writeBuffer()), tata, ws, r0, c0 };
}

await uji(`template ${definisiMatriks.length} definisi referensi bisa diisi dan dibaca ulang`, async () => {
  for (const aliran of definisiMatriks) {
    let n = 0;
    const { buf, tata } = await isiMatriks(aliran, 2026, () => (n += 1));
    const h = await bacaUnggahan(buf, aliran, [], 2026);
    assert.equal(h.galatBerkas, undefined, `${aliran.kode}: ${h.galatBerkas}`);
    assert.equal(h.totalGalat, 0, `${aliran.kode}: ${JSON.stringify(h.galat?.slice(0, 2))}`);
    assert.equal(h.baris.length, selIsian(tata).length, aliran.kode);
    assert.equal(h.baris[0].nilai.n, 1, aliran.kode);
  }
});

await uji('sel total dihitung dari isian (jumlah dan rata-rata)', async () => {
  const pkm = susunMatriks(definisiMatriks.find((a) => a.kode === 'DINKES-KUNJUNGAN-PKM').matriks, 2026);
  const peta = new Map([[kunciSel('ladang_panjang', 'B01', 'rawat_jalan'), 10], [kunciSel('simpati', 'B01', 'rawat_jalan'), 5]]);
  const total = pkm.baris.find((b) => b.hitung);
  const kolomJan = pkm.kolom.findIndex((k) => !k.hitung && k.sets.w[0] === 'B01' && k.sets.r[0] === 'rawat_jalan');
  assert.equal(hitungSel(jenisSel(total, pkm.kolom[kolomJan]).sets, peta, 'jumlah'), 15);
  assert.equal(hitungSel({ v: ['a', 'b'], w: ['B01'] }, new Map([['a|B01|', 10], ['b|B01|', 20]]), 'rata'), 15);
});

await uji('isian "-", kosong, dan teks salah pada matriks', async () => {
  const aliran = definisiMatriks.find((a) => a.kode === 'PERIKANAN-PRODUKSI');
  let i = 0;
  const { buf } = await isiMatriks(aliran, 2026, () => {
    i += 1;
    return i === 1 ? '2093,78' : i === 2 ? '-' : i === 3 ? 'satu ton' : i === 4 ? -2 : undefined;
  });
  const h = await bacaUnggahan(buf, aliran, [], 2026);
  assert.equal(h.totalGalat, 2);
  assert.match(h.galat[0].pesan, /^Ikan Mas: harus berupa angka$/);
  assert.match(h.galat[0].kolom, /Triwulan I \/ Maret/);
  assert.match(h.galat[1].pesan, /minimal 0/);
  const kosong = await bacaUnggahan((await isiMatriks(aliran, 2026, () => undefined)).buf, aliran, [], 2026);
  assert.match(kosong.galatBerkas, /masih kosong/);
});

await uji('judul baris atau kolom matriks yang diubah ditolak', async () => {
  const aliran = definisiMatriks.find((a) => a.kode === 'RSI-PASIEN');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await buatTemplateMatriks(aliran, 2026));
  const tata = susunMatriks(aliran.matriks, 2026);
  wb.getWorksheet('Data').getCell(4 + tata.kepala.kedalaman, 2).value = 'Pasien Lain';
  const h = await bacaUnggahan(Buffer.from(await wb.xlsx.writeBuffer()), aliran, [], 2026);
  assert.match(h.galat[0].pesan, /seharusnya "Pasien Rawat Inap"/);
});

await uji('template berisi rumus total dan sel isian tidak terkunci', async () => {
  const aliran = definisiMatriks.find((a) => a.kode === 'RSUD-KUNJUNGAN');
  const { ws, r0, c0, tata } = await isiMatriks(aliran, 2026, () => undefined);
  const subtotal = tata.baris.findIndex((b) => b.hitung);
  assert.match(ws.getCell(r0 + subtotal, c0).value.formula, /SUM\(B\d+:B\d+\)/);
  assert.equal(ws.getCell(r0, c0).protection?.locked, false);
});

await uji('pembaca grid unggah langsung menyimpan sel gabungan', async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Rekap');
  ws.mergeCells('A1:C1');
  ws.getCell('A1').value = 'Judul';
  ws.getRow(2).values = ['No', 'Nama', 'Nilai'];
  ws.getRow(3).values = [1, 'Rao', { formula: 'SUM(1,2)', result: 3 }];
  wb.addWorksheet('Tersembunyi', { state: 'hidden' }).getCell('A1').value = 'x';
  const [s, lain] = await bacaGrid(Buffer.from(await wb.xlsx.writeBuffer()));
  assert.equal(lain, undefined);
  assert.deepEqual(s.gabung, [{ r: 0, c: 0, rs: 1, cs: 3 }]);
  assert.deepEqual(s.sel[2], [1, 'Rao', 3]);
});

console.log(`\n${lulus} uji lulus${process.exitCode ? ', ada yang gagal' : ''}.`);
