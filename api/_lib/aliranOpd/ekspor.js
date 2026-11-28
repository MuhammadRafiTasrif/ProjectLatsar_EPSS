import ExcelJS from 'exceljs';

// Teks yang diawali = + - @ (atau tab/CR) bisa dieksekusi sebagai rumus saat file
// dibuka di aplikasi spreadsheet. Awali dengan apostrof agar dibaca sebagai teks.
export function amankanSel(v) {
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(v)) return `'${v}`;
  return v;
}

const tanggalIndo = (iso) => (typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : iso);

/**
 * kolom: [{ kode, label, tipe }], baris: objek datar { kode: nilai }.
 * info: pasangan [label, nilai] yang ditulis di sheet "Info".
 */
export async function eksporXlsx({ kolom, baris, info, total }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SIMPONITAS BPS Kabupaten Pasaman';
  const ws = wb.addWorksheet('Data', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = kolom.map((k) => ({
    header: k.label,
    key: k.kode,
    width: Math.min(Math.max(k.label.length + 4, 12), 42),
    style: ['angka', 'persen'].includes(k.tipe) ? { numFmt: '#,##0.##' } : k.tipe === 'bulat' ? { numFmt: '#,##0' } : {}
  }));
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFCE3CC' } };
  for (const b of baris) {
    const r = {};
    for (const k of kolom) r[k.kode] = amankanSel(k.tipe === 'tanggal' ? tanggalIndo(b[k.kode]) : b[k.kode] ?? null);
    ws.addRow(r);
  }
  if (total) {
    const r = ws.addRow(Object.fromEntries(kolom.map((k, i) => [k.kode, i === 0 ? 'Total' : total[k.kode] ?? null])));
    r.font = { bold: true };
  }
  const infoWs = wb.addWorksheet('Info');
  infoWs.columns = [{ width: 22 }, { width: 60 }];
  info.forEach(([a, b]) => infoWs.addRow([a, amankanSel(String(b ?? ''))]));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function eksporCsv({ kolom, baris }) {
  const sel = (v) => {
    if (v === null || v === undefined) return '';
    const s = String(amankanSel(v));
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const isi = [kolom.map((k) => sel(k.label)).join(',')];
  for (const b of baris) {
    isi.push(kolom.map((k) => sel(k.tipe === 'tanggal' ? tanggalIndo(b[k.kode]) : b[k.kode])).join(','));
  }
  // BOM agar Excel membaca UTF-8 dengan benar.
  return Buffer.from(`﻿${isi.join('\r\n')}\r\n`, 'utf8');
}
