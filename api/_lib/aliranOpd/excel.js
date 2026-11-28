import ExcelJS from 'exceljs';
import { BARIS_MAKS } from './dasar.js';
import { TIPE_KOLOM, aturanKolom, judulKolom, normalisasiJudul } from './kolom.js';
import { bacaMatriks } from './excelMatriks.js';

const SHEET_DATA = 'Data';
const SHEET_META = '_meta';
const SHEET_OPSI = '_opsi';
const BARIS_TERVALIDASI = 1000;
const GALAT_MAKS_DIKIRIM = 300;
const WARNA_JUDUL = 'FFF79039';
const WARNA_JUDUL_OPSIONAL = 'FFFCE3CC';

const hurufKolom = (n) => {
  let s = '';
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  return s;
};

const namaPeriodeJenis = (p) => (p === 'tahunan' ? 'Tahunan' : 'Triwulanan (TW I sampai TW IV)');

export async function buatTemplate(aliran, kolom) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SIMPONITAS BPS Kabupaten Pasaman';
  wb.created = new Date();

  const kunci = kolom.filter((k) => k.kunciUnik).map((k) => k.label);
  const petunjuk = wb.addWorksheet('Petunjuk', { properties: { tabColor: { argb: WARNA_JUDUL } } });
  petunjuk.columns = [
    { width: 5 }, { width: 28 }, { width: 22 }, { width: 9 }, { width: 44 }, { width: 22 }, { width: 50 }
  ];
  petunjuk.addRow([`Template Aliran Data: ${aliran.nama}`]).font = { bold: true, size: 14 };
  petunjuk.addRow([`Kode ${aliran.kode}  |  Periode ${namaPeriodeJenis(aliran.periode)}  |  Versi template ${aliran.versi_template}`])
    .font = { color: { argb: 'FF475569' } };
  if (aliran.deskripsi) petunjuk.addRow([aliran.deskripsi]);
  petunjuk.addRow([]);
  petunjuk.addRow(['Cara mengisi']).font = { bold: true, size: 12 };
  const langkah = [
    'Isi data pada sheet "Data" mulai baris 2. Jangan mengubah, menambah, atau menghapus kolom pada baris judul.',
    'Satu baris untuk satu catatan. Baris yang seluruh selnya kosong diabaikan.',
    'Kolom bertanda * wajib diisi.',
    'Kolom pilihan diisi lewat daftar (dropdown) pada sel. Isian di luar daftar akan ditolak.',
    'Angka desimal boleh memakai titik atau koma, misalnya 12.5 atau 12,5. Jangan memakai pemisah ribuan.',
    'Tanggal ditulis dengan format dd/mm/yyyy, misalnya 31/12/2026.',
    kunci.length
      ? `Kombinasi ${kunci.join(' + ')} tidak boleh muncul lebih dari sekali.`
      : 'Baris yang isinya sama persis dengan baris lain dianggap duplikat.',
    'Jika menyalin dari file lain, tempel sebagai nilai (Paste Special > Values) agar rumus tidak ikut.',
    'Simpan sebagai .xlsx (maksimal 5 MB), lalu unggah di menu Aliran Data Excel SIMPONITAS.',
    'Jangan mengganti nama atau menghapus sheet. Jika admin mengubah kolom, template lama tidak bisa dipakai lagi.'
  ];
  langkah.forEach((t, i) => {
    const r = petunjuk.addRow([`${i + 1}.`, t]);
    petunjuk.mergeCells(r.number, 2, r.number, 7);
    r.getCell(2).alignment = { wrapText: true, vertical: 'top' };
  });
  petunjuk.addRow([]);
  petunjuk.addRow(['Daftar kolom']).font = { bold: true, size: 12 };
  const kepala = petunjuk.addRow(['No', 'Judul kolom', 'Tipe data', 'Wajib', 'Aturan', 'Contoh isian', 'Keterangan']);
  kepala.eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
  });
  kolom.forEach((k, i) => {
    const r = petunjuk.addRow([
      i + 1, judulKolom(k), TIPE_KOLOM[k.tipe], k.wajib ? 'Ya' : 'Tidak', aturanKolom(k) || '-', k.contoh || '-', k.keterangan || '-'
    ]);
    r.eachCell((c) => { c.alignment = { wrapText: true, vertical: 'top' }; });
  });

  const data = wb.addWorksheet(SHEET_DATA, { views: [{ state: 'frozen', ySplit: 1 }] });
  const opsi = wb.addWorksheet(SHEET_OPSI, { state: 'veryHidden' });
  let kolomOpsi = 0;

  kolom.forEach((k, i) => {
    const n = i + 1;
    const col = data.getColumn(n);
    col.width = Math.min(Math.max(judulKolom(k).length + 4, 14), 40);
    const judul = data.getCell(1, n);
    judul.value = judulKolom(k);
    judul.font = { bold: true, color: { argb: k.wajib ? 'FFFFFFFF' : 'FF7C2D12' } };
    judul.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: k.wajib ? WARNA_JUDUL : WARNA_JUDUL_OPSIONAL } };
    judul.alignment = { wrapText: true, vertical: 'middle' };
    const catatan = [TIPE_KOLOM[k.tipe], aturanKolom(k), k.keterangan].filter(Boolean).join('\n');
    if (catatan) judul.note = catatan;

    let validasi = null;
    const pesanGalat = (teks) => ({ showErrorMessage: true, errorStyle: 'stop', errorTitle: k.label, error: teks });
    const min = k.nilaiMin ?? (k.tipe === 'persen' ? 0 : null);
    const maks = k.nilaiMaks ?? (k.tipe === 'persen' ? 100 : null);
    if (['angka', 'bulat', 'persen'].includes(k.tipe)) {
      col.numFmt = k.tipe === 'bulat' ? '0' : '#,##0.##';
      const jenis = k.tipe === 'bulat' ? 'whole' : 'decimal';
      const batas = min !== null && maks !== null
        ? { operator: 'between', formulae: [min, maks] }
        : min !== null ? { operator: 'greaterThanOrEqual', formulae: [min] }
          : maks !== null ? { operator: 'lessThanOrEqual', formulae: [maks] }
            : { operator: 'between', formulae: [-1e15, 1e15] };
      validasi = { type: jenis, allowBlank: true, ...batas, ...pesanGalat(`${TIPE_KOLOM[k.tipe]}. ${aturanKolom(k)}`) };
    } else if (k.tipe === 'tanggal') {
      col.numFmt = 'dd/mm/yyyy';
      validasi = {
        type: 'date', allowBlank: true, operator: 'greaterThan', formulae: [new Date(Date.UTC(1900, 0, 1))],
        ...pesanGalat('Isi tanggal dengan format dd/mm/yyyy.')
      };
    } else if (k.tipe === 'pilihan') {
      kolomOpsi += 1;
      k.opsi.forEach((o, j) => { opsi.getCell(j + 1, kolomOpsi).value = o; });
      const huruf = hurufKolom(kolomOpsi);
      validasi = {
        type: 'list', allowBlank: true, formulae: [`'${SHEET_OPSI}'!$${huruf}$1:$${huruf}$${k.opsi.length}`],
        ...pesanGalat('Pilih salah satu isian dari daftar.')
      };
    } else {
      col.numFmt = '@';
      if (k.nilaiMaks !== null) {
        validasi = {
          type: 'textLength', allowBlank: true, operator: 'lessThanOrEqual', formulae: [k.nilaiMaks],
          ...pesanGalat(`Maksimal ${k.nilaiMaks} karakter.`)
        };
      }
    }
    if (validasi) {
      for (let r = 2; r <= BARIS_TERVALIDASI + 1; r += 1) data.getCell(r, n).dataValidation = validasi;
    }
  });
  data.getRow(1).height = 32;

  const meta = wb.addWorksheet(SHEET_META, { state: 'veryHidden' });
  meta.addRows([
    ['kode_aliran', aliran.kode],
    ['versi_template', aliran.versi_template],
    ['periode', aliran.periode],
    ['dibuat_pada', new Date().toISOString()],
    ['sumber', 'SIMPONITAS']
  ]);

  wb.views = [{ activeTab: 1 }];
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function teksSel(cell) {
  const v = cell?.value;
  if (v && typeof v === 'object' && 'richText' in v) return v.richText.map((t) => t.text).join('');
  return v === null || v === undefined ? '' : String(v);
}

// Ambil nilai "mentah" sebuah sel: hasil rumus, teks dari rich text/hyperlink, atau galat Excel.
function nilaiSel(cell) {
  let v = cell.value;
  if (v === null || v === undefined) return { kosong: true };
  if (typeof v === 'object' && !(v instanceof Date)) {
    if ('error' in v) return { galat: `berisi galat Excel ${v.error}` };
    if ('formula' in v || 'sharedFormula' in v) {
      v = v.result;
      if (v && typeof v === 'object' && 'error' in v) return { galat: `rumus menghasilkan galat ${v.error}` };
      if (v === null || v === undefined) {
        return { galat: 'berisi rumus tanpa nilai. Tempel sebagai nilai (Paste Values) lalu simpan ulang' };
      }
    } else if ('richText' in v) v = v.richText.map((t) => t.text).join('');
    else if ('text' in v) v = v.text;
    else v = String(v);
  }
  if (typeof v === 'string') {
    v = v.trim();
    if (v === '') return { kosong: true };
  }
  if (typeof v === 'boolean') v = v ? 'TRUE' : 'FALSE';
  return { v };
}

const MS_HARI = 86400000;
const EPOCH_EXCEL = Date.UTC(1899, 11, 30);

function isoTanggal(ms) {
  return new Date(Math.round(ms / MS_HARI) * MS_HARI).toISOString().slice(0, 10);
}

function keTanggal(v) {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : isoTanggal(v.getTime());
  if (typeof v === 'number') return v > 0 && v < 2958466 ? isoTanggal(EPOCH_EXCEL + v * MS_HARI) : null;
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  let y; let bln; let h;
  if (m) [, h, bln, y] = m.map(Number);
  else if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [, y, bln, h] = m.map(Number);
  else return null;
  const d = new Date(Date.UTC(y, bln - 1, h));
  if (d.getUTCFullYear() !== y || d.getUTCMonth() !== bln - 1 || d.getUTCDate() !== h) return null;
  return d.toISOString().slice(0, 10);
}

function keAngka(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (v instanceof Date) return null;
  const s = String(v).replace(/\s/g, '').replace(/%$/, '');
  if (!/^[-+]?\d+([.,]\d+)?$/.test(s)) return null;
  return Number(s.replace(',', '.'));
}

const formatAngka = (n) => String(n).replace('.', ',');

function periksaRentang(n, min, maks) {
  if (min !== null && maks !== null && (n < min || n > maks)) return `harus antara ${formatAngka(min)} dan ${formatAngka(maks)}`;
  if (min !== null && n < min) return `minimal ${formatAngka(min)}`;
  if (maks !== null && n > maks) return `maksimal ${formatAngka(maks)}`;
  return null;
}

function ubahNilai(k, mentah) {
  const v = mentah;
  switch (k.tipe) {
    case 'angka':
    case 'persen':
    case 'bulat': {
      const n = keAngka(v);
      if (n === null) {
        const s = typeof v === 'string' ? v.replace(/\s/g, '') : '';
        if (/^[-+]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) || /^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
          return { galat: 'harus berupa angka tanpa pemisah ribuan' };
        }
        return { galat: k.tipe === 'bulat' ? 'harus berupa bilangan bulat' : 'harus berupa angka' };
      }
      if (k.tipe === 'bulat' && !Number.isInteger(n)) return { galat: 'harus berupa bilangan bulat' };
      const min = k.nilaiMin ?? (k.tipe === 'persen' ? 0 : null);
      const maks = k.nilaiMaks ?? (k.tipe === 'persen' ? 100 : null);
      const galatRentang = periksaRentang(n, min, maks);
      return galatRentang ? { galat: galatRentang } : { nilai: n };
    }
    case 'tanggal': {
      const t = keTanggal(v);
      return t ? { nilai: t } : { galat: 'harus berupa tanggal valid dengan format dd/mm/yyyy' };
    }
    case 'pilihan': {
      const s = String(v instanceof Date ? isoTanggal(v.getTime()) : v).replace(/\s+/g, ' ').trim();
      const cocok = k.opsi.find((o) => o.toLowerCase() === s.toLowerCase());
      return cocok ? { nilai: cocok } : { galat: `"${s}" tidak ada dalam daftar pilihan` };
    }
    default: {
      const s = v instanceof Date ? isoTanggal(v.getTime()).split('-').reverse().join('/') : String(v);
      if (k.nilaiMaks !== null && s.length > k.nilaiMaks) return { galat: `maksimal ${k.nilaiMaks} karakter (saat ini ${s.length})` };
      if (k.nilaiMin !== null && s.length < k.nilaiMin) return { galat: `minimal ${k.nilaiMin} karakter` };
      if (k.pola && !new RegExp(k.pola).test(s)) return { galat: 'formatnya tidak sesuai aturan kolom' };
      return { nilai: s };
    }
  }
}

/**
 * Baca dan validasi file unggahan terhadap definisi aliran.
 * Hasil `galatBerkas` berarti file ditolak utuh (bukan template, versi lama, dsb.).
 * `galat` berisi masalah per baris/kolom; nomor baris mengikuti nomor baris di Excel.
 */
export async function bacaUnggahan(buffer, aliran, kolom, tahun = null) {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer);
  } catch {
    return { galatBerkas: 'File tidak dapat dibaca. Pastikan berformat .xlsx, tidak rusak, dan tidak dikunci kata sandi.' };
  }

  const meta = wb.getWorksheet(SHEET_META);
  const nilaiMeta = (kunci) => {
    if (!meta) return null;
    for (let r = 1; r <= meta.rowCount; r += 1) {
      if (teksSel(meta.getCell(r, 1)) === kunci) return teksSel(meta.getCell(r, 2));
    }
    return null;
  };
  const kodeFile = nilaiMeta('kode_aliran');
  if (!kodeFile) {
    return { galatBerkas: 'File ini bukan template SIMPONITAS. Unduh template dari menu Aliran Data Excel, lalu pindahkan isian Anda ke template tersebut.' };
  }
  if (kodeFile !== aliran.kode) {
    return { galatBerkas: `Template ini milik aliran data ${kodeFile}, bukan ${aliran.kode}. Periksa kembali aliran data yang dipilih.` };
  }
  const versiFile = Number(nilaiMeta('versi_template'));
  if (versiFile !== aliran.versi_template) {
    return {
      galatBerkas: `Template versi ${versiFile || '?'} sudah tidak berlaku karena kolom aliran data telah diubah (versi saat ini ${aliran.versi_template}). Unduh template terbaru lalu pindahkan isian Anda.`
    };
  }

  if (aliran.bentuk === 'matriks') {
    const tahunFile = Number(nilaiMeta('tahun')) || null;
    if (tahunFile && tahun && tahunFile !== Number(tahun)) {
      return { galatBerkas: `Template ini dibuat untuk tahun ${tahunFile}, sedangkan Anda memilih tahun ${tahun}. Pilih tahun yang sesuai atau unduh template tahun ${tahun}.` };
    }
    const h = bacaMatriks(wb, aliran, tahunFile || tahun);
    if (h.galatBerkas) return h;
    return { galat: h.galat, totalGalat: h.totalGalat, baris: h.sel };
  }

  const ws = wb.getWorksheet(SHEET_DATA);
  if (!ws) return { galatBerkas: `Sheet "${SHEET_DATA}" tidak ditemukan. Jangan mengganti nama atau menghapus sheet pada template.` };

  const galat = [];
  const catat = (baris, kolomLabel, pesan) => galat.push({ baris, kolom: kolomLabel, pesan });

  kolom.forEach((k, i) => {
    const ada = teksSel(ws.getCell(1, i + 1));
    if (normalisasiJudul(ada) !== normalisasiJudul(judulKolom(k))) {
      catat(1, hurufKolom(i + 1), ada
        ? `judul "${ada}" tidak sesuai, seharusnya "${judulKolom(k)}"`
        : `judul kolom kosong, seharusnya "${judulKolom(k)}"`);
    }
  });
  const kolomTerakhir = Math.max(ws.columnCount, kolom.length);
  for (let c = kolom.length + 1; c <= kolomTerakhir; c += 1) {
    const ada = teksSel(ws.getCell(1, c)).trim();
    if (ada) catat(1, hurufKolom(c), `kolom tambahan "${ada}" tidak dikenal. Hapus kolom ini`);
  }
  if (galat.length) return { galat, totalGalat: galat.length, baris: [] };

  const baris = [];
  for (let r = 2; r <= ws.rowCount; r += 1) {
    const row = ws.getRow(r);
    const mentah = kolom.map((_, i) => nilaiSel(row.getCell(i + 1)));
    const lebih = [];
    for (let c = kolom.length + 1; c <= kolomTerakhir; c += 1) {
      if (!nilaiSel(row.getCell(c)).kosong) lebih.push(hurufKolom(c));
    }
    if (mentah.every((m) => m.kosong) && lebih.length === 0) continue;
    if (baris.length >= BARIS_MAKS) {
      return { galatBerkas: `Jumlah baris melebihi batas ${BARIS_MAKS.toLocaleString('id-ID')}. Pecah data menjadi beberapa aliran atau hubungi admin.` };
    }
    if (lebih.length) catat(r, lebih.join(', '), 'ada isian di luar kolom template. Hapus isian tersebut');

    const nilai = {};
    const galatBaris = new Set();
    kolom.forEach((k, i) => {
      const m = mentah[i];
      if (m.galat) { catat(r, k.label, m.galat); galatBaris.add(k.kode); return; }
      if (m.kosong) {
        nilai[k.kode] = null;
        if (k.wajib) { catat(r, k.label, 'wajib diisi'); galatBaris.add(k.kode); }
        return;
      }
      const hasil = ubahNilai(k, m.v);
      if (hasil.galat) { catat(r, k.label, hasil.galat); galatBaris.add(k.kode); return; }
      nilai[k.kode] = hasil.nilai;
    });
    baris.push({ baris: r, nilai, galatKolom: galatBaris });
  }

  if (baris.length === 0 && galat.length === 0) {
    return { galatBerkas: 'Sheet Data tidak berisi baris data. Isi data mulai baris 2.' };
  }

  const kolomKunci = kolom.some((k) => k.kunciUnik) ? kolom.filter((k) => k.kunciUnik) : kolom;
  const labelKunci = kolom.some((k) => k.kunciUnik) ? kolomKunci.map((k) => k.label).join(' + ') : 'Seluruh kolom';
  const pertama = new Map();
  for (const b of baris) {
    if (kolomKunci.some((k) => b.galatKolom.has(k.kode))) continue;
    const kunci = JSON.stringify(kolomKunci.map((k) => {
      const v = b.nilai[k.kode];
      return typeof v === 'string' ? v.toLowerCase() : v;
    }));
    if (pertama.has(kunci)) catat(b.baris, labelKunci, `duplikat dengan baris ${pertama.get(kunci)}`);
    else pertama.set(kunci, b.baris);
  }

  galat.sort((a, b) => a.baris - b.baris);
  return {
    galat: galat.slice(0, GALAT_MAKS_DIKIRIM),
    totalGalat: galat.length,
    baris: baris.map(({ baris: nomor, nilai }) => ({ baris: nomor, nilai }))
  };
}
