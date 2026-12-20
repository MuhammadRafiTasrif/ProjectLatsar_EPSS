// Membuat public/contoh/Contoh-Template-Aliran-Data.xlsx: satu sheet untuk setiap bentuk tabel
// yang dikenali tombol "Ambil dari Excel" di form Tambah Template. Tim EPSS menyalin sheet
// yang paling mirip, mengganti judul, variabel, dan satuannya, lalu mengunggahnya.
// Semua angka adalah data rekaan.
//
// Jalankan: node scripts/buat-contoh-template-excel.mjs
// Setelah mengubah skrip ini, pastikan setiap sheet masih terbaca:
//   node scripts/buat-contoh-template-excel.mjs --periksa
import ExcelJS from 'exceljs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const akar = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TUJUAN = path.join(akar, 'public/contoh/Contoh-Template-Aliran-Data.xlsx');
const TAHUN = 2026;
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const TW = ['Triwulan I', 'Triwulan II', 'Triwulan III', 'Triwulan IV'];
const KECAMATAN = ['Lubuk Sikaping', 'Bonjol', 'Panti', 'Rao', 'Rao Selatan', 'Rao Utara', 'Mapat Tunggul', 'Padang Gelugur', 'Tigo Nagari', 'Duo Koto'];

// Angka rekaan yang sama setiap kali skrip dijalankan.
let benih = 20261221;
const acak = (min, maks, desimal = 0) => {
  benih = (benih * 1103515245 + 12345) % 2147483648;
  const n = min + (benih / 2147483648) * (maks - min);
  return Number(n.toFixed(desimal));
};

const GARIS = { style: 'thin', color: { argb: 'FFB8C2CC' } };
const KOTAK = { top: GARIS, left: GARIS, bottom: GARIS, right: GARIS };
const ISI_KEPALA = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F1F8' } };
const ISI_RINGKAS = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
const huruf = (n) => {
  let s = '';
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  return s;
};

function judul(ws, baris, teks, lebar) {
  ws.mergeCells(baris, 1, baris, lebar);
  const sel = ws.getCell(baris, 1);
  sel.value = teks;
  sel.font = { bold: true, size: baris === 1 ? 13 : 11 };
  sel.alignment = { horizontal: 'center' };
}

function kepala(ws, baris, kolom, teks, { sampaiBaris = baris, sampaiKolom = kolom } = {}) {
  if (sampaiBaris !== baris || sampaiKolom !== kolom) ws.mergeCells(baris, kolom, sampaiBaris, sampaiKolom);
  const sel = ws.getCell(baris, kolom);
  sel.value = teks;
  for (let r = baris; r <= sampaiBaris; r += 1) {
    for (let c = kolom; c <= sampaiKolom; c += 1) {
      const s = ws.getCell(r, c);
      s.font = { bold: true };
      s.fill = ISI_KEPALA;
      s.border = KOTAK;
      s.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    }
  }
}

function isi(ws, baris, kolom, nilai, { ringkas = false, tebal = false } = {}) {
  const sel = ws.getCell(baris, kolom);
  sel.value = nilai;
  sel.border = KOTAK;
  if (ringkas) sel.fill = ISI_RINGKAS;
  if (tebal || ringkas) sel.font = { bold: true };
  if (typeof nilai === 'number' || nilai?.formula) sel.numFmt = Number.isInteger(nilai?.result ?? nilai) ? '#,##0' : '#,##0.00';
}

const jumlah = (sel, nilai) => ({ formula: `SUM(${sel.join(',')})`, result: nilai.reduce((a, b) => a + b, 0) });
const rataRata = (sel, nilai) => ({ formula: `AVERAGE(${sel.join(',')})`, result: Math.round(nilai.reduce((a, b) => a + b, 0) / nilai.length) });

// ---------------------------------------------------------------------------

function sheetPetunjuk(wb) {
  const ws = wb.addWorksheet('Petunjuk');
  ws.getColumn(1).width = 110;
  const baris = [
    ['CONTOH TABEL UNTUK TOMBOL "AMBIL DARI EXCEL"', { bold: true, size: 13 }],
    [''],
    ['File ini berisi satu sheet untuk setiap bentuk tabel yang bisa dibaca SIMPONITAS. Semua angka adalah data rekaan.'],
    [''],
    ['Cara memakai', { bold: true }],
    ['1. Pilih sheet yang bentuknya paling mirip dengan data OPD yang akan dikumpulkan.'],
    ['2. Ganti judul di baris paling atas. Judul ini menjadi nama template.'],
    ['3. Ganti, tambah, atau hapus baris variabel dan satuannya. Angka contoh boleh dihapus atau dibiarkan.'],
    ['4. Simpan sebagai .xlsx. Sheet lain boleh dihapus.'],
    ['5. Di SIMPONITAS buka Aliran Data > Atur Template > Tambah Template > Pilih file Excel, lalu pilih sheet-nya.'],
    ['6. Periksa hasilnya di form, pilih instansi yang mengisi, lalu simpan.'],
    [''],
    ['Aturan agar terbaca dengan baik', { bold: true }],
    ['- Judul tabel di baris atas, digabung (merge) selebar tabel. Baris "Tahun 2026" boleh ada.'],
    ['- Nama bulan ditulis lengkap atau disingkat (Januari / Jan). Triwulan ditulis "Triwulan I" atau "TW 1".'],
    ['- Kolom atau baris berjudul "Jumlah", "Total", atau "Rata-rata" dianggap ringkasan dan dihitung otomatis oleh template.'],
    ['- Baris judul kelompok (mis. "Perikanan Budidaya") dibiarkan tanpa satuan dan tanpa angka.'],
    ['- Satu sheet berisi satu tabel. Bila ada tabel kedua di bawahnya, hanya tabel pertama yang dibaca.'],
    ['- Catatan atau sumber data ditulis di bawah tabel, setelah satu baris kosong.'],
    [''],
    ['Daftar sheet', { bold: true }],
    ['1 Bulanan + kelompok: variabel ke bawah dengan kelompok, bulan ke samping, ada jumlah per triwulan dan setahun.'],
    ['2 Bulanan sederhana: variabel ke bawah, bulan Januari sampai Desember ke samping.'],
    ['3 Triwulanan: variabel ke bawah, Triwulan I sampai IV ke samping.'],
    ['4 Triwulan + rincian: setiap triwulan dirinci Laki-laki dan Perempuan.'],
    ['5 Bulanan + rincian: setiap bulan dirinci beberapa ukuran (Rawat Jalan, Rawat Inap).'],
    ['6 Harga rata-rata: harga bulanan, ringkasannya rata-rata, bukan jumlah.'],
    ['7 Waktu di baris: bulan ke bawah, variabel dan kelompoknya ke samping.'],
    ['8 Daftar: satu baris satu catatan dengan kolom tetap (teks, pilihan, tanggal, angka).']
  ];
  baris.forEach(([teks, font], i) => {
    const sel = ws.getCell(i + 1, 1);
    sel.value = teks;
    if (font) sel.font = font;
  });
}

// Variabel ke bawah, waktu ke samping. `periode`: [{ label, sub: [label...] }]; `ringkas`: kolom
// ringkasan setelah setiap periode (subtotal triwulan) dan di akhir (setahun).
function sheetMatriks(wb, nama, { judulTabel, judulVariabel, satuan = true, kelompok, periode, subtotal = null, akhir = 'Jumlah', rata = false, rentang }) {
  const ws = wb.addWorksheet(nama);
  const kolAwal = satuan ? 4 : 3;
  const kolom = [];
  periode.forEach((p, i) => {
    p.sub.forEach((s) => kolom.push({ p: i, label: s }));
    if (subtotal && (i + 1) % 3 === 0) kolom.push({ p: i, label: subtotal, ringkas: true, tw: (i + 1) / 3 });
  });
  if (akhir) kolom.push({ label: akhir, ringkas: true, akhir: true });
  const lebar = kolAwal - 1 + kolom.length;
  judul(ws, 1, judulTabel, lebar);
  judul(ws, 2, `Tahun ${TAHUN}`, lebar);

  const dua = Boolean(subtotal) || periode.some((p) => p.sub.length > 1);
  const rKepala = 4;
  const rBawah = dua ? 5 : 4;
  kepala(ws, rKepala, 1, 'No', { sampaiBaris: rBawah });
  kepala(ws, rKepala, 2, judulVariabel, { sampaiBaris: rBawah });
  if (satuan) kepala(ws, rKepala, 3, 'Satuan', { sampaiBaris: rBawah });
  if (dua && subtotal) {
    // Baris atas: Triwulan I-IV selebar 3 bulan + kolom jumlahnya; baris bawah: nama bulan.
    for (let t = 0; t < 4; t += 1) kepala(ws, rKepala, kolAwal + t * 4, TW[t], { sampaiKolom: kolAwal + t * 4 + 3 });
    kolom.forEach((k, i) => { if (!k.akhir) kepala(ws, rBawah, kolAwal + i, k.label); });
  } else if (dua) {
    // Baris atas: periode selebar rinciannya; baris bawah: nama rincian.
    let c = kolAwal;
    periode.forEach((p) => {
      kepala(ws, rKepala, c, p.label, { sampaiKolom: c + p.sub.length - 1 });
      p.sub.forEach((s, j) => kepala(ws, rBawah, c + j, s));
      c += p.sub.length;
    });
  } else {
    kolom.forEach((k, i) => { if (!k.akhir) kepala(ws, rKepala, kolAwal + i, k.label); });
  }
  kepala(ws, rKepala, lebar, akhir, { sampaiBaris: rBawah });

  let r = rBawah + 1;
  let nomor = 0;
  const barisAngka = [];
  for (const g of kelompok) {
    if (g.nama) {
      isi(ws, r, 1, '');
      ws.mergeCells(r, 2, r, satuan ? 3 : 2);
      isi(ws, r, 2, g.nama, { tebal: true });
      for (let c = kolAwal; c <= lebar; c += 1) isi(ws, r, c, null);
      r += 1;
    }
    for (const v of g.variabel) {
      nomor += 1;
      isi(ws, r, 1, nomor);
      isi(ws, r, 2, v.label);
      if (satuan) isi(ws, r, 3, v.satuan);
      const nilaiBiasa = [];
      const selBiasa = [];
      let selTw = [];
      let nilaiTw = [];
      kolom.forEach((k, i) => {
        const c = kolAwal + i;
        const ref = `${huruf(c)}${r}`;
        if (k.akhir) {
          isi(ws, r, c, rata ? rataRata(selBiasa, nilaiBiasa) : jumlah(selBiasa, nilaiBiasa), { ringkas: true });
        } else if (k.ringkas) {
          isi(ws, r, c, rata ? rataRata(selTw, nilaiTw) : jumlah(selTw, nilaiTw), { ringkas: true });
          selTw = [];
          nilaiTw = [];
        } else {
          const n = acak(v.min, v.maks, v.desimal || 0);
          isi(ws, r, c, n);
          nilaiBiasa.push(n);
          selBiasa.push(ref);
          selTw.push(ref);
          nilaiTw.push(n);
        }
      });
      barisAngka.push(r);
      r += 1;
    }
  }
  if (!rata) {
    isi(ws, r, 1, '');
    ws.mergeCells(r, 2, r, satuan ? 3 : 2);
    isi(ws, r, 2, 'Jumlah', { ringkas: true });
    for (let c = kolAwal; c <= lebar; c += 1) {
      const sel = barisAngka.map((b) => `${huruf(c)}${b}`);
      const nilai = barisAngka.map((b) => ws.getCell(b, c).value).map((v) => (typeof v === 'number' ? v : v?.result || 0));
      isi(ws, r, c, jumlah(sel, nilai), { ringkas: true });
    }
    r += 1;
  }
  ws.getCell(r + 1, 1).value = `Sumber: ${rentang}. Data rekaan untuk contoh.`;
  ws.getCell(r + 1, 1).font = { italic: true, color: { argb: 'FF6B7280' } };

  ws.getColumn(1).width = 5;
  ws.getColumn(2).width = 34;
  if (satuan) ws.getColumn(3).width = 10;
  for (let c = kolAwal; c <= lebar; c += 1) ws.getColumn(c).width = 12;
  ws.views = [{ state: 'frozen', xSplit: kolAwal - 1, ySplit: rBawah }];
}

function sheetWaktuDiBaris(wb) {
  const ws = wb.addWorksheet('7 Waktu di baris');
  const grup = [
    { nama: 'Wisatawan Nusantara', objek: ['Rimbo Panti', 'Museum Imam Bonjol', 'Danau Bunta'] },
    { nama: 'Wisatawan Mancanegara', objek: ['Rimbo Panti', 'Museum Imam Bonjol', 'Danau Bunta'] }
  ];
  const lebar = 1 + grup.reduce((a, g) => a + g.objek.length + 1, 0) + 1;
  judul(ws, 1, 'Kunjungan Wisatawan per Objek Wisata', lebar);
  judul(ws, 2, `Tahun ${TAHUN}`, lebar);
  kepala(ws, 4, 1, 'Bulan', { sampaiBaris: 5 });
  let c = 2;
  grup.forEach((g) => {
    kepala(ws, 4, c, g.nama, { sampaiKolom: c + g.objek.length });
    g.objek.forEach((o, i) => kepala(ws, 5, c + i, o));
    kepala(ws, 5, c + g.objek.length, 'Jumlah');
    c += g.objek.length + 1;
  });
  kepala(ws, 4, lebar, 'Total', { sampaiBaris: 5 });

  let r = 6;
  const barisBulan = [];
  BULAN.forEach((b) => {
    isi(ws, r, 1, b);
    let k = 2;
    const selJumlah = [];
    const nilaiJumlah = [];
    grup.forEach((g, gi) => {
      const sel = [];
      const nilai = [];
      g.objek.forEach(() => {
        const n = gi === 0 ? acak(300, 2500) : acak(0, 60);
        isi(ws, r, k, n);
        sel.push(`${huruf(k)}${r}`);
        nilai.push(n);
        k += 1;
      });
      const j = jumlah(sel, nilai);
      isi(ws, r, k, j, { ringkas: true });
      selJumlah.push(`${huruf(k)}${r}`);
      nilaiJumlah.push(j.result);
      k += 1;
    });
    isi(ws, r, k, jumlah(selJumlah, nilaiJumlah), { ringkas: true });
    barisBulan.push(r);
    r += 1;
  });
  isi(ws, r, 1, 'Jumlah', { ringkas: true });
  for (let k = 2; k <= lebar; k += 1) {
    const sel = barisBulan.map((b) => `${huruf(k)}${b}`);
    const nilai = barisBulan.map((b) => ws.getCell(b, k).value).map((v) => (typeof v === 'number' ? v : v?.result || 0));
    isi(ws, r, k, jumlah(sel, nilai), { ringkas: true });
  }
  ws.getCell(r + 2, 1).value = 'Sumber: Dinas Pariwisata (rekaan). Data rekaan untuk contoh.';
  ws.getCell(r + 2, 1).font = { italic: true, color: { argb: 'FF6B7280' } };
  ws.getColumn(1).width = 14;
  for (let k = 2; k <= lebar; k += 1) ws.getColumn(k).width = 15;
  ws.views = [{ state: 'frozen', xSplit: 1, ySplit: 5 }];
}

function sheetDaftar(wb) {
  const ws = wb.addWorksheet('8 Daftar');
  const kolom = [
    ['No', 5], ['Nama Sekolah', 30], ['Jenjang', 10], ['Status', 10], ['Kecamatan', 18], ['Tanggal Berdiri', 15],
    ['Jumlah Guru', 12], ['Siswa Laki-laki', 14], ['Siswa Perempuan', 15], ['Luas Lahan (m2)', 15]
  ];
  judul(ws, 1, 'Daftar Satuan Pendidikan', kolom.length);
  judul(ws, 2, `Triwulan III ${TAHUN}`, kolom.length);
  kolom.forEach(([label, lebar], i) => {
    kepala(ws, 4, i + 1, label);
    ws.getColumn(i + 1).width = lebar;
  });
  const jenjang = ['SD', 'SD', 'SD', 'SMP', 'SMP', 'SMA'];
  const nama = { SD: 'SD Negeri', SMP: 'SMP Negeri', SMA: 'SMA Negeri' };
  const nomor = { SD: 0, SMP: 0, SMA: 0 };
  for (let i = 0; i < 30; i += 1) {
    const j = jenjang[i % jenjang.length];
    nomor[j] += 1;
    const swasta = i % 5 === 4;
    const r = 5 + i;
    const nilai = [
      i + 1,
      `${swasta ? nama[j].replace('Negeri', 'Swasta') : nama[j]} ${String(nomor[j]).padStart(2, '0')} ${KECAMATAN[i % KECAMATAN.length]}`,
      j,
      swasta ? 'Swasta' : 'Negeri',
      KECAMATAN[i % KECAMATAN.length],
      new Date(Date.UTC(acak(1965, 2015), acak(0, 11), acak(1, 28))),
      acak(8, 40),
      acak(60, 320),
      acak(60, 320),
      acak(1200, 9000, 1)
    ];
    nilai.forEach((v, c) => {
      isi(ws, r, c + 1, v);
      if (v instanceof Date) ws.getCell(r, c + 1).numFmt = 'dd/mm/yyyy';
    });
  }
  ws.views = [{ state: 'frozen', ySplit: 4 }];
}

// ---------------------------------------------------------------------------

async function buat() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SIMPONITAS BPS Kabupaten Pasaman';
  sheetPetunjuk(wb);

  const bulan = BULAN.map((b) => ({ label: b, sub: [b] }));
  sheetMatriks(wb, '1 Bulanan + kelompok', {
    judulTabel: 'Produksi Perikanan per Jenis Ikan',
    judulVariabel: 'Jenis Ikan',
    periode: bulan,
    subtotal: 'Jumlah',
    akhir: 'Jumlah Setahun',
    rentang: 'Dinas Perikanan (rekaan)',
    kelompok: [
      { nama: 'Perikanan Budidaya', variabel: [
        { label: 'Ikan Mas', satuan: 'Ton', min: 1500, maks: 3000, desimal: 2 },
        { label: 'Nila', satuan: 'Ton', min: 1200, maks: 1800, desimal: 2 },
        { label: 'Lele', satuan: 'Ton', min: 800, maks: 1100, desimal: 2 },
        { label: 'Gurame', satuan: 'Ton', min: 10, maks: 15, desimal: 2 }
      ] },
      { nama: 'Perikanan Tangkap', variabel: [
        { label: 'Tawes', satuan: 'Ton', min: 7, maks: 10, desimal: 2 },
        { label: 'Gabus', satuan: 'Ton', min: 5, maks: 7, desimal: 2 },
        { label: 'Ikan Lainnya', satuan: 'Ton', min: 70, maks: 95, desimal: 2 }
      ] }
    ]
  });

  sheetMatriks(wb, '2 Bulanan sederhana', {
    judulTabel: 'Jumlah Kunjungan Pasien Rumah Sakit',
    judulVariabel: 'Jenis Layanan',
    periode: bulan,
    rentang: 'Rumah Sakit (rekaan)',
    kelompok: [{ variabel: [
      { label: 'Pasien Rawat Jalan', satuan: 'Orang', min: 2500, maks: 4000 },
      { label: 'Pasien Rawat Inap', satuan: 'Orang', min: 350, maks: 500 },
      { label: 'Pasien IGD', satuan: 'Orang', min: 1000, maks: 1250 }
    ] }]
  });

  sheetMatriks(wb, '3 Triwulanan', {
    judulTabel: 'Produksi Komoditas Peternakan',
    judulVariabel: 'Komoditas',
    periode: TW.map((t) => ({ label: t, sub: [t] })),
    rentang: 'Dinas Pertanian (rekaan)',
    kelompok: [{ variabel: [
      { label: 'Daging Sapi', satuan: 'Ton', min: 100, maks: 600, desimal: 2 },
      { label: 'Daging Kerbau', satuan: 'Ton', min: 30, maks: 70, desimal: 2 },
      { label: 'Daging Ayam Ras', satuan: 'Ton', min: 400, maks: 500, desimal: 2 },
      { label: 'Telur Ayam Ras', satuan: 'Ton', min: 170, maks: 200, desimal: 2 }
    ] }]
  });

  sheetMatriks(wb, '4 Triwulan + rincian', {
    judulTabel: 'Jumlah Peserta Didik Madrasah per Kecamatan',
    judulVariabel: 'Kecamatan',
    satuan: false,
    periode: TW.map((t) => ({ label: t, sub: ['Laki-laki', 'Perempuan'] })),
    rentang: 'Kantor Kementerian Agama (rekaan)',
    kelompok: [{ variabel: KECAMATAN.map((k) => ({ label: k, min: 20, maks: 180 })) }]
  });

  sheetMatriks(wb, '5 Bulanan + rincian', {
    judulTabel: 'Kunjungan Puskesmas per Bulan',
    judulVariabel: 'Puskesmas',
    satuan: false,
    periode: BULAN.map((b) => ({ label: b, sub: ['Rawat Jalan', 'Rawat Inap'] })),
    rentang: 'Dinas Kesehatan (rekaan)',
    kelompok: [{ variabel: ['Lubuk Sikaping', 'Bonjol', 'Rao', 'Panti', 'Simpang Empat Rao', 'Kumpulan'].map((p) => ({ label: `Puskesmas ${p}`, min: 0, maks: 4500 })) }]
  });

  sheetMatriks(wb, '6 Harga rata-rata', {
    judulTabel: 'Harga Eceran Komoditas di Pasar Lubuk Sikaping',
    judulVariabel: 'Komoditas',
    periode: bulan,
    akhir: 'Rata-rata',
    rata: true,
    rentang: 'Dinas Perdagangan (rekaan)',
    kelompok: [{ variabel: [
      { label: 'Beras Medium', satuan: 'Rp/Kg', min: 12500, maks: 14000 },
      { label: 'Cabai Merah', satuan: 'Rp/Kg', min: 30000, maks: 75000 },
      { label: 'Bawang Merah', satuan: 'Rp/Kg', min: 28000, maks: 45000 },
      { label: 'Daging Sapi', satuan: 'Rp/Kg', min: 130000, maks: 150000 },
      { label: 'Telur Ayam Ras', satuan: 'Rp/Kg', min: 26000, maks: 31000 }
    ] }]
  });

  sheetWaktuDiBaris(wb);
  sheetDaftar(wb);

  fs.mkdirSync(path.dirname(TUJUAN), { recursive: true });
  await wb.xlsx.writeFile(TUJUAN);
  console.log('Tersimpan:', path.relative(akar, TUJUAN));
}

// Membaca ulang file dengan penebak yang dipakai tombol "Ambil dari Excel" dan aturan simpan server.
async function periksa() {
  const { gridDariWorksheet, tebakTemplate } = await import('../src/utils/tebakTemplateExcel.js');
  const { periksaDefinisi } = await import('../api/_lib/aliranOpd/kolom.js');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(TUJUAN);
  let gagal = 0;
  for (const ws of wb.worksheets) {
    const h = tebakTemplate(gridDariWorksheet(ws), { namaSheet: ws.name, namaFile: path.basename(TUJUAN) });
    if (!h) { console.log(`- ${ws.name}: bukan tabel`); continue; }
    try {
      periksaDefinisi({ ...h, opdIds: ['opd-uji'], kolom: (h.kolom || []).map((k) => ({ ...k, wajib: false, kunciUnik: false })) });
      console.log(`- ${ws.name}: ${h.nama} | ${h.ringkasan}`);
      if (h.matriks) {
        const m = h.matriks;
        console.log(`    ringkasan=${m.agregasi} subtotalTW=${m.subtotalTriwulan} totalTahun=${m.totalTahun} totalVariabel=${m.totalVariabel} totalPerKelompok=${m.totalPerKelompok} jumlahRincian=${m.jumlahRincian}`);
      } else console.log(`    ${h.kolom.map((k) => `${k.label}:${k.tipe}`).join(', ')}`);
      h.catatan.forEach((c) => console.log(`    ! ${c}`));
    } catch (e) {
      gagal += 1;
      console.log(`- ${ws.name}: GAGAL ${e.message}`, e.detail || '');
    }
  }
  if (gagal) process.exitCode = 1;
}

await buat();
if (process.argv.includes('--periksa')) await periksa();
