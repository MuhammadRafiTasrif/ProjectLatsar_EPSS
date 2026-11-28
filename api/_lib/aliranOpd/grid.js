import ExcelJS from 'exceljs';

const BARIS_MAKS = 1500;
const KOLOM_MAKS = 60;
const SEL_MAKS_TOTAL = 250000;

const tanggal = (d) => {
  const t = new Date(Math.round(d.getTime() / 86400000) * 86400000);
  return `${String(t.getUTCDate()).padStart(2, '0')}/${String(t.getUTCMonth() + 1).padStart(2, '0')}/${t.getUTCFullYear()}`;
};

// Nilai tampilan sebuah sel: hasil rumus, teks rich text/hyperlink, tanggal dd/mm/yyyy.
function nilaiTampil(cell) {
  let v = cell.value;
  if (v === null || v === undefined) return null;
  if (typeof v === 'object' && !(v instanceof Date)) {
    if ('error' in v) return v.error;
    if ('formula' in v || 'sharedFormula' in v) {
      v = v.result;
      if (v && typeof v === 'object' && 'error' in v) return v.error;
    } else if ('richText' in v) v = v.richText.map((t) => t.text).join('');
    else if ('text' in v) v = v.text;
    else v = null;
  }
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : tanggal(v);
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 1e6) / 1e6 : null;
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  const s = String(v).trim();
  return s === '' ? null : s.slice(0, 500);
}

const indeksKolom = (huruf) => [...huruf].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
function parseRentang(r) {
  const m = String(r).match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/);
  if (!m) return null;
  return { r1: Number(m[2]), c1: indeksKolom(m[1]), r2: Number(m[4]), c2: indeksKolom(m[3]) };
}

/**
 * Ubah workbook bebas menjadi daftar sheet berisi grid nilai dan sel gabungan.
 * Sheet tersembunyi dilewati. Baris/kolom kosong di ujung dipangkas.
 */
export async function bacaGrid(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const sheets = [];
  let totalSel = 0;
  for (const ws of wb.worksheets) {
    if (ws.state && ws.state !== 'visible') continue;
    const batasR = Math.min(ws.rowCount, BARIS_MAKS);
    const batasK = Math.min(ws.columnCount, KOLOM_MAKS);
    const merges = (ws.model.merges || []).map(parseRentang).filter(Boolean);
    const anak = new Set();
    for (const m of merges) {
      for (let r = m.r1; r <= m.r2; r += 1) for (let c = m.c1; c <= m.c2; c += 1) if (r !== m.r1 || c !== m.c1) anak.add(`${r},${c}`);
    }
    const sel = [];
    let barisAkhir = 0;
    let kolomAkhir = 0;
    for (let r = 1; r <= batasR; r += 1) {
      const row = ws.getRow(r);
      const isi = [];
      for (let c = 1; c <= batasK; c += 1) {
        const x = anak.has(`${r},${c}`) ? null : nilaiTampil(row.getCell(c));
        isi.push(x);
        if (x !== null) { barisAkhir = Math.max(barisAkhir, r); kolomAkhir = Math.max(kolomAkhir, c); }
      }
      sel.push(isi);
    }
    if (!barisAkhir) continue;
    const grid = sel.slice(0, barisAkhir).map((isi) => isi.slice(0, kolomAkhir));
    totalSel += barisAkhir * kolomAkhir;
    if (totalSel > SEL_MAKS_TOTAL) break;
    sheets.push({
      nama: ws.name,
      baris: barisAkhir,
      kolom: kolomAkhir,
      terpotong: ws.rowCount > BARIS_MAKS || ws.columnCount > KOLOM_MAKS,
      sel: grid,
      gabung: merges
        .filter((m) => m.r1 <= barisAkhir && m.c1 <= kolomAkhir)
        .map((m) => ({ r: m.r1 - 1, c: m.c1 - 1, rs: Math.min(m.r2, barisAkhir) - m.r1 + 1, cs: Math.min(m.c2, kolomAkhir) - m.c1 + 1 }))
        .filter((m) => m.rs > 1 || m.cs > 1)
    });
  }
  return sheets;
}
