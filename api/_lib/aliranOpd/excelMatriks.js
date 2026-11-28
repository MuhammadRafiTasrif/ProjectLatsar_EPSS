import ExcelJS from 'exceljs';
import { daunDalam, jenisSel, susunMatriks, kunciSel, hitungSel } from '../../../shared/matriksAliran.js';

const BARIS_AWAL = 4;
const WARNA_KEPALA = 'FFFCE3CC';
const WARNA_KELOMPOK = 'FFF1F5F9';
const WARNA_HITUNG = 'FFE2E8F0';
const GARIS = { style: 'thin', color: { argb: 'FFCBD5E1' } };
const BINGKAI = { top: GARIS, left: GARIS, bottom: GARIS, right: GARIS };

const huruf = (n) => {
  let s = '';
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  return s;
};

// Posisi tabel di sheet: baris data mulai setelah header, kolom data setelah kolom label.
function posisi(tata) {
  const barisData = BARIS_AWAL + tata.kepala.kedalaman;
  const kolomData = tata.labelKolom.length + 1;
  return { barisData, kolomData, alamat: (bi, ki) => `${huruf(kolomData + ki)}${barisData + bi}` };
}

// Ringkas daftar alamat dalam satu baris/kolom menjadi rentang (A1:A5) agar rumus pendek.
function rentang(alamat) {
  const parse = (a) => {
    const m = a.match(/^([A-Z]+)(\d+)$/);
    return { kol: m[1], baris: Number(m[2]) };
  };
  const indeksKol = (k) => [...k].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
  const hasil = [];
  let awal = null;
  let akhir = null;
  for (const a of alamat) {
    const p = parse(a);
    if (akhir && ((p.kol === akhir.kol && p.baris === akhir.baris + 1) || (p.baris === akhir.baris && indeksKol(p.kol) === indeksKol(akhir.kol) + 1))
      && (p.kol === awal.kol || p.baris === awal.baris)) {
      akhir = p;
    } else {
      if (awal) hasil.push(awal === akhir ? `${awal.kol}${awal.baris}` : `${awal.kol}${awal.baris}:${akhir.kol}${akhir.baris}`);
      awal = p;
      akhir = p;
    }
  }
  if (awal) hasil.push(awal === akhir ? `${awal.kol}${awal.baris}` : `${awal.kol}${awal.baris}:${akhir.kol}${akhir.baris}`);
  return hasil;
}

// Rumus sel hitungan. Hitungan x hitungan mengacu ke sel hitungan sumbu baris, supaya
// jumlah argumen tetap kecil.
function rumus(tata, bi, ki, pos) {
  const b = tata.baris[bi];
  const k = tata.kolom[ki];
  let alamat;
  if (k.hitung) alamat = daunDalam(tata.kolom, k.sets).map((j) => pos.alamat(bi, j));
  else alamat = daunDalam(tata.baris, b.sets).map((i) => pos.alamat(i, ki));
  if (!alamat.length) return null;
  const arg = rentang(alamat).join(',');
  const fungsi = tata.cfg.agregasi === 'rata' ? 'AVERAGE' : 'SUM';
  return `IF(COUNT(${arg})=0,"",${fungsi}(${arg}))`;
}

/**
 * Tulis tabel matriks ke worksheet. `nilai` (opsional) = Map kunciSel -> angka untuk ekspor.
 * Mengembalikan posisi agar pemanggil bisa menambah hal lain di bawah tabel.
 */
export function tulisTabelMatriks(ws, aliran, tahun, { nilai = null, kunci = true } = {}) {
  const tata = susunMatriks(aliran.matriks, tahun);
  const pos = posisi(tata);
  const lebarTotal = tata.labelKolom.length + tata.kolom.length;

  ws.mergeCells(1, 1, 1, Math.max(lebarTotal, 1));
  const judul = ws.getCell(1, 1);
  judul.value = `${aliran.nama}${tahun ? ` Tahun ${tahun}` : ''}`;
  judul.font = { bold: true, size: 13 };
  ws.getCell(2, 1).value = kunci
    ? 'Isi sel putih saja. Sel abu-abu dihitung otomatis. Kosongkan atau isi "-" bila belum ada data.'
    : `Diekspor dari SIMPONITAS pada ${new Date().toLocaleString('id-ID')}`;
  ws.getCell(2, 1).font = { italic: true, size: 9, color: { argb: 'FF475569' } };

  const gayaKepala = (c) => {
    c.font = { bold: true };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: WARNA_KEPALA } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = BINGKAI;
  };
  tata.labelKolom.forEach((t, i) => {
    const c = i + 1;
    if (tata.kepala.kedalaman > 1) ws.mergeCells(BARIS_AWAL, c, BARIS_AWAL + tata.kepala.kedalaman - 1, c);
    ws.getCell(BARIS_AWAL, c).value = t;
    for (let r = 0; r < tata.kepala.kedalaman; r += 1) gayaKepala(ws.getCell(BARIS_AWAL + r, c));
  });
  for (const s of tata.kepala.sel) {
    const r1 = BARIS_AWAL + s.baris;
    const c1 = pos.kolomData + s.kolom;
    if (s.rowspan > 1 || s.colspan > 1) ws.mergeCells(r1, c1, r1 + s.rowspan - 1, c1 + s.colspan - 1);
    ws.getCell(r1, c1).value = s.teks;
    for (let r = 0; r < s.rowspan; r += 1) for (let c = 0; c < s.colspan; c += 1) gayaKepala(ws.getCell(r1 + r, c1 + c));
  }

  tata.baris.forEach((b, bi) => {
    const r = pos.barisData + bi;
    if (b.jenis === 'kelompok') {
      ws.mergeCells(r, 1, r, lebarTotal);
      const c = ws.getCell(r, 1);
      c.value = b.label;
      c.font = { bold: true };
      for (let x = 1; x <= lebarTotal; x += 1) {
        ws.getCell(r, x).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: WARNA_KELOMPOK } };
        ws.getCell(r, x).border = BINGKAI;
      }
      return;
    }
    const label = tata.kolomOr ? [b.hitung ? '' : b.nomor, b.label, ...(tata.labelKolom.length > 2 ? [b.satuan || ''] : [])] : [b.label];
    label.forEach((t, i) => {
      const c = ws.getCell(r, i + 1);
      c.value = t === '' ? null : t;
      c.border = BINGKAI;
      c.alignment = { vertical: 'middle', wrapText: i === 1 };
      if (b.hitung) {
        c.font = { bold: true };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: WARNA_HITUNG } };
      }
    });
    tata.kolom.forEach((k, ki) => {
      const c = ws.getCell(r, pos.kolomData + ki);
      const s = jenisSel(b, k);
      c.border = BINGKAI;
      c.numFmt = '#,##0.##';
      if (s.jenis === 'isi') {
        if (nilai) {
          const x = nilai.get(kunciSel(s.v, s.w, s.r));
          c.value = typeof x === 'number' ? x : null;
        }
        if (kunci) {
          c.protection = { locked: false };
          const min = tata.cfg.nilaiMin;
          c.dataValidation = {
            type: 'decimal',
            allowBlank: true,
            operator: min === null || min === undefined ? 'between' : 'greaterThanOrEqual',
            formulae: min === null || min === undefined ? [-1e15, 1e15] : [min],
            showErrorMessage: true,
            errorTitle: 'Isian harus angka',
            error: min === null || min === undefined ? 'Isi dengan angka.' : `Isi dengan angka minimal ${min}.`
          };
        }
      } else {
        const f = rumus(tata, bi, ki, pos);
        if (nilai) {
          c.value = f ? { formula: f, result: hitungSel(s.sets, nilai, tata.cfg.agregasi) ?? '' } : null;
        } else if (f) {
          c.value = { formula: f };
        }
        c.font = { bold: true };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: WARNA_HITUNG } };
      }
    });
  });

  ws.getColumn(1).width = tata.kolomOr ? 5 : 18;
  if (tata.kolomOr) {
    ws.getColumn(2).width = 34;
    if (tata.labelKolom.length > 2) ws.getColumn(3).width = 12;
  }
  for (let ki = 0; ki < tata.kolom.length; ki += 1) ws.getColumn(pos.kolomData + ki).width = 13;
  ws.views = [{ state: 'frozen', xSplit: tata.labelKolom.length, ySplit: pos.barisData - 1 }];
  return { tata, pos };
}

export async function buatTemplateMatriks(aliran, tahun) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SIMPONITAS BPS Kabupaten Pasaman';
  const petunjuk = wb.addWorksheet('Petunjuk');
  const data = wb.addWorksheet('Data');
  const { tata } = tulisTabelMatriks(data, aliran, tahun);
  // Tanpa kata sandi: cukup mencegah label dan rumus terhapus tidak sengaja.
  await data.protect('', { selectLockedCells: true, selectUnlockedCells: true, formatColumns: true, formatRows: true });

  petunjuk.columns = [{ width: 5 }, { width: 40 }, { width: 18 }, { width: 30 }];
  petunjuk.addRow([`Template Aliran Data: ${aliran.nama}`]).font = { bold: true, size: 14 };
  petunjuk.addRow([`Kode ${aliran.kode}  |  Satu file per tahun${tahun ? ` (${tahun})` : ''}  |  Versi template ${aliran.versi_template}`]).font = { color: { argb: 'FF475569' } };
  if (aliran.deskripsi) petunjuk.addRow([aliran.deskripsi]);
  petunjuk.addRow([]);
  petunjuk.addRow(['Cara mengisi']).font = { bold: true, size: 12 };
  [
    'Isi angka pada sel putih di sheet "Data". Sel abu-abu (total, rata-rata) terisi otomatis.',
    'Bulan atau triwulan yang belum ada datanya boleh dikosongkan atau diisi "-".',
    'Setiap triwulan, perbarui file yang sama lalu unggah ulang. Versi sebelumnya tersimpan di riwayat.',
    'Angka desimal boleh memakai titik atau koma. Jangan memakai pemisah ribuan.',
    'Jangan mengubah judul baris, judul kolom, atau menyisipkan baris dan kolom baru.',
    'Simpan sebagai .xlsx (maksimal 5 MB) lalu unggah di menu Aliran Data Excel SIMPONITAS.'
  ].forEach((t, i) => {
    const r = petunjuk.addRow([`${i + 1}.`, t]);
    petunjuk.mergeCells(r.number, 2, r.number, 4);
    r.getCell(2).alignment = { wrapText: true };
  });
  petunjuk.addRow([]);
  petunjuk.addRow(['Daftar variabel']).font = { bold: true, size: 12 };
  const kepala = petunjuk.addRow(['No', 'Variabel', 'Satuan', 'Kelompok']);
  kepala.font = { bold: true };
  tata.cfg.variabel.forEach((v, i) => petunjuk.addRow([i + 1, v.label, v.satuan || '-', v.kelompok || '-']));
  if (tata.cfg.rincian.length) {
    petunjuk.addRow([]);
    petunjuk.addRow([`Setiap variabel dirinci menurut: ${tata.cfg.rincian.map((r) => r.label).join(', ')}`]);
  }

  const meta = wb.addWorksheet('_meta', { state: 'veryHidden' });
  meta.addRows([
    ['kode_aliran', aliran.kode],
    ['versi_template', aliran.versi_template],
    ['bentuk', 'matriks'],
    ['tahun', tahun || ''],
    ['dibuat_pada', new Date().toISOString()],
    ['sumber', 'SIMPONITAS']
  ]);
  wb.views = [{ activeTab: 1 }];
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const teks = (cell) => {
  const v = cell?.value;
  if (v && typeof v === 'object' && 'richText' in v) return v.richText.map((t) => t.text).join('');
  if (v && typeof v === 'object' && 'result' in v) return v.result === undefined || v.result === null ? '' : String(v.result);
  return v === null || v === undefined ? '' : String(v);
};
const sama = (a, b) => String(a).replace(/\s+/g, ' ').trim().toLowerCase() === String(b).replace(/\s+/g, ' ').trim().toLowerCase();

function bacaAngka(cell) {
  let v = cell.value;
  if (v === null || v === undefined) return { kosong: true };
  if (typeof v === 'object' && !(v instanceof Date)) {
    if ('error' in v) return { galat: `berisi galat Excel ${v.error}` };
    if ('formula' in v || 'sharedFormula' in v) {
      v = v.result;
      if (v === null || v === undefined || v === '') return { kosong: true };
      if (typeof v === 'object' && 'error' in v) return { galat: `rumus menghasilkan galat ${v.error}` };
    } else if ('richText' in v) v = v.richText.map((t) => t.text).join('');
    else if ('text' in v) v = v.text;
  }
  if (v instanceof Date) return { galat: 'berisi tanggal, seharusnya angka' };
  if (typeof v === 'number') return Number.isFinite(v) ? { n: v } : { galat: 'harus berupa angka' };
  const s = String(v).replace(/\s/g, '');
  if (s === '' || /^[-–—]$/.test(s)) return { kosong: true };
  if (/^[-+]?\d+([.,]\d+)?$/.test(s)) return { n: Number(s.replace(',', '.')) };
  if (/^[-+]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) || /^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
    return { galat: 'harus berupa angka tanpa pemisah ribuan' };
  }
  return { galat: 'harus berupa angka' };
}

/**
 * Baca sheet Data dari template matriks. Struktur dicek terhadap definisi aliran:
 * judul baris dan judul kolom terdalam harus sama dengan template.
 * Mengembalikan { galat, totalGalat, sel: [{ v, w, r, n }] } atau { galatBerkas }.
 */
export function bacaMatriks(wb, aliran, tahun) {
  const ws = wb.getWorksheet('Data');
  if (!ws) return { galatBerkas: 'Sheet "Data" tidak ditemukan. Jangan mengganti nama atau menghapus sheet pada template.' };
  const tata = susunMatriks(aliran.matriks, tahun);
  const pos = posisi(tata);
  const galat = [];

  const kolomLabel = tata.kolomOr ? 2 : 1;
  tata.baris.forEach((b, bi) => {
    const r = pos.barisData + bi;
    const ada = teks(ws.getCell(r, b.jenis === 'kelompok' ? 1 : kolomLabel));
    if (!sama(ada, b.label)) {
      galat.push({ baris: r, kolom: huruf(b.jenis === 'kelompok' ? 1 : kolomLabel), pesan: `judul baris "${ada || '(kosong)'}" seharusnya "${b.label}"` });
    }
  });
  const barisKepalaTerdalam = BARIS_AWAL + tata.kepala.kedalaman - 1;
  for (const s of tata.kepala.sel) {
    if (s.baris + s.rowspan - 1 !== tata.kepala.kedalaman - 1) continue;
    const ada = teks(ws.getCell(barisKepalaTerdalam - s.rowspan + 1, pos.kolomData + s.kolom));
    if (!sama(ada, s.teks)) {
      galat.push({ baris: barisKepalaTerdalam - s.rowspan + 1, kolom: huruf(pos.kolomData + s.kolom), pesan: `judul kolom "${ada || '(kosong)'}" seharusnya "${s.teks}"` });
    }
  }
  if (galat.length) {
    return { galat: galat.slice(0, 300), totalGalat: galat.length, sel: [], strukturBerubah: true };
  }

  const sel = [];
  const min = tata.cfg.nilaiMin;
  tata.baris.forEach((b, bi) => tata.kolom.forEach((k, ki) => {
    const s = jenisSel(b, k);
    if (s.jenis !== 'isi') return;
    const cell = ws.getCell(pos.barisData + bi, pos.kolomData + ki);
    const h = bacaAngka(cell);
    const kolomTeks = k.kepala.filter(Boolean).join(' / ') || k.label;
    const namaBaris = tata.kolomOr ? b.label : `${b.label}`;
    if (h.galat) {
      galat.push({ baris: pos.barisData + bi, kolom: kolomTeks, pesan: `${namaBaris}: ${h.galat}` });
      return;
    }
    if (h.kosong) return;
    if (min !== null && min !== undefined && h.n < min) {
      galat.push({ baris: pos.barisData + bi, kolom: kolomTeks, pesan: `${namaBaris}: minimal ${min}` });
      return;
    }
    sel.push({ baris: pos.barisData + bi, nilai: { v: s.v, w: s.w, r: s.r, n: h.n } });
  }));

  if (!galat.length && !sel.length) {
    return { galatBerkas: 'Tabel masih kosong. Isi minimal satu sel angka sebelum mengunggah.' };
  }
  return { galat: galat.slice(0, 300), totalGalat: galat.length, sel };
}
