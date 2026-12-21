// Mencocokkan hitungan menu Pertumbuhan Ekonomi dengan tabel resmi di Database PDRB BPS.
// Pembaca hanya memakai Tabel 1 (ADHB) dan Tabel 2 (ADHK); skrip ini membandingkan hasil
// hitungan share, laju, implisit, dan sumber pertumbuhan dengan Tabel 3-11 di file yang sama.
//
// Jalankan: node scripts/uji-pdrb.mjs "<path Database PDRB.xlsx>"
import ExcelJS from 'exceljs';
import { gridDariWorksheet } from '../src/utils/tebakTemplateExcel.js';
import { bacaDatabasePdrb, bacaTabel } from '../src/utils/pdrb/bacaExcelPdrb.js';
import { siapkanPdrb, formatPersen, formatRupiahJuta } from '../src/utils/pdrb/hitungPdrb.js';

const berkas = process.argv[2];
if (!berkas) {
  console.error('Pakai: node scripts/uji-pdrb.mjs "<path Database PDRB.xlsx>"');
  process.exit(1);
}

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(berkas);
const grid = gridDariWorksheet(wb.worksheets[0], 2000);
const { data, catatan } = bacaDatabasePdrb(grid);
const h = siapkanPdrb(data);
const j = h.terakhir;
const P = h.iPdrb;

console.log(`Wilayah: ${data.wilayah}`);
console.log(`Periode: ${h.labelPeriode(0)} s.d. ${h.labelPeriode(j)} (${data.periode.length} triwulan)`);
console.log(`Baris: ${data.baris.length} (${data.baris.filter((b) => b.level === 1).length} kategori)`);
console.log(`PDRB ${h.labelPeriode(j)}: ADHB ${formatRupiahJuta(h.adhb(P, j))}, YoY ${formatPersen(h.yoy(P, j))}, QoQ ${formatPersen(h.qoq(P, j))}, CtoC ${formatPersen(h.ctoc(P, j))}`);
catatan.forEach((c) => console.log(`! ${c}`));

const pembanding = [
  ['Tabel 3 distribusi', /^tabel 3\./i, h.share],
  ['Tabel 4 q-to-q', /^tabel 4\./i, h.qoq],
  ['Tabel 5 y-on-y', /^tabel 5\./i, h.yoy],
  ['Tabel 6 c-to-c', /^tabel 6\./i, h.ctoc],
  ['Tabel 7 indeks implisit', /^tabel 7\./i, h.implisit],
  ['Tabel 9 sumber q-to-q', /^tabel 9\./i, h.sumberQoq],
  ['Tabel 10 sumber y-on-y', /^tabel 10\./i, h.sumberYoy],
  ['Tabel 11 sumber c-to-c', /^tabel 11\./i, h.sumberCtoc]
];

let gagal = 0;
for (const [nama, pola, fungsi] of pembanding) {
  const t = bacaTabel(grid, pola);
  if (!t) { console.log(`- ${nama}: tabel tidak ada, dilewati`); continue; }
  let dicek = 0;
  let beda = 0;
  let contoh = '';
  data.baris.forEach((b, i) => {
    const iT = t.baris.findIndex((x) => x.kode === b.kode);
    if (iT < 0) return;
    data.periode.forEach((p, jj) => {
      const kol = t.periode.findIndex((x) => x.tahun === p.tahun && x.tw === p.tw);
      const resmi = kol < 0 ? null : t.nilai[iT][kol];
      const hitung = fungsi(i, jj);
      if (resmi == null || hitung == null || !Number.isFinite(resmi)) return;
      dicek += 1;
      if (Math.abs(resmi - hitung) > 0.005) {
        beda += 1;
        if (!contoh) contoh = `${b.kode} ${h.labelPendek(jj)}: resmi ${resmi.toFixed(4)}, hitung ${hitung.toFixed(4)}`;
      }
    });
  });
  if (beda) gagal += 1;
  console.log(`- ${nama}: ${dicek} sel dicek, ${beda} berbeda${contoh ? ` (mis. ${contoh})` : ''}`);
}
if (gagal) process.exitCode = 1;
