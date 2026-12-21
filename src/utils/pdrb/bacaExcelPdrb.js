// Membaca "Database PDRB" BPS (satu sheet berisi Tabel 1 s.d. 11 yang bertumpuk) menjadi
// deret ADHB dan ADHK per triwulan untuk setiap baris lapangan usaha.
// Hanya Tabel 1 (harga berlaku) dan Tabel 2 (harga konstan) yang dipakai; share, laju
// pertumbuhan, indeks implisit, dan sumber pertumbuhan dihitung ulang di hitungPdrb.js
// supaya selalu konsisten dengan nilai dasarnya.
// Tidak bergantung pada pustaka apa pun: pemanggil menyerahkan grid nilai sel
// (lihat gridDariWorksheet di ../tebakTemplateExcel.js).

const ROMAWI = { I: 1, II: 2, III: 3, IV: 4 };
const POLA_KATEGORI = /^[A-Z](\s*,\s*[A-Z])*$/;
const POLA_PDRB = /^produk domestik regional bruto/i;

const teks = (v) => {
  if (v == null) return '';
  if (typeof v === 'object' && v.rumus) return '';
  return String(v).replace(/\s+/g, ' ').trim();
};

// Sel rumus tanpa hasil tersimpan (baris migas yang memang kosong) dianggap tidak ada angka.
const angka = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (v && typeof v === 'object' && v.rumus) return typeof v.hasil === 'number' ? v.hasil : null;
  if (typeof v === 'string' && /^-?\d+([.,]\d+)?$/.test(v.trim())) return Number(v.trim().replace(',', '.'));
  return null;
};

const rapikanNama = (s) => s.replace(/^[a-z]\.\s*/, '').replace(/\s+/g, ' ').trim();

/**
 * Membaca satu tabel bertumpuk yang judulnya cocok dengan `polaJudul`.
 * Mengembalikan { baris: [{ kode, nama, level, induk }], periode: [{ tahun, tw, kolom }], nilai: number[][] }.
 */
export function bacaTabel(grid, polaJudul) {
  const rJudul = grid.findIndex((row) => polaJudul.test(teks(row[0])));
  if (rJudul < 0) return null;

  // Baris tahun: banyak sel berisi angka tahun; baris di bawahnya berisi I, II, III, IV, Total.
  let rTahun = -1;
  for (let r = rJudul + 1; r < Math.min(grid.length, rJudul + 12); r += 1) {
    const tahun = grid[r].filter((v) => /^(19|20)\d{2}$/.test(teks(v))).length;
    if (tahun >= 8) { rTahun = r; break; }
  }
  if (rTahun < 0) return null;
  const rTw = rTahun + 1;
  const periode = [];
  grid[rTahun].forEach((v, c) => {
    const tahun = Number(teks(v));
    const tw = ROMAWI[teks(grid[rTw][c]).toUpperCase()];
    if (tahun >= 1990 && tw) periode.push({ tahun, tw, kolom: c });
  });
  if (!periode.length) return null;

  const baris = [];
  const nilai = [];
  let kategori = '';
  let sub = '';
  let pdrbKe = 0;
  for (let r = rTw + 1; r < grid.length; r += 1) {
    const row = grid[r];
    const a = teks(row[0]);
    const b = teks(row[1]);
    const c = teks(row[2]);
    // Tabel berikutnya dimulai: berhenti.
    if (r > rTw + 2 && /^tabel\s+\d+/i.test(a)) break;
    let entri = null;
    if (POLA_PDRB.test(a)) {
      pdrbKe += 1;
      entri = pdrbKe === 1
        ? { kode: 'PDRB', nama: 'Produk Domestik Regional Bruto', level: 0, induk: null }
        : { kode: 'PDRB_NM', nama: 'PDRB Tanpa Migas', level: 0, induk: null };
    } else if (POLA_KATEGORI.test(a)) {
      kategori = a.replace(/\s+/g, '');
      sub = '';
      entri = { kode: kategori, nama: c || b, level: 1, induk: null };
    } else if (kategori && /^\d{1,2}$/.test(b)) {
      sub = `${kategori}.${b}`;
      entri = { kode: sub, nama: rapikanNama(c), level: 2, induk: kategori };
    } else if (sub && /^[a-z]\.\s*/.test(c)) {
      entri = { kode: `${sub}.${c[0]}`, nama: rapikanNama(c), level: 3, induk: sub };
    }
    if (!entri || !entri.nama) continue;
    baris.push(entri);
    nilai.push(periode.map((p) => angka(row[p.kolom])));
    if (pdrbKe >= 2) break;
  }
  return { baris, periode, nilai };
}

const dekat = (a, b) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * 0.002);

/**
 * Membaca Database PDRB dari grid sheet.
 * Mengembalikan { data, catatan[] } atau melempar Error dengan pesan yang bisa ditampilkan.
 * data = { wilayah, periode: [{ tahun, tw }], baris: [...], adhb: number[][], adhk: number[][] }
 */
export function bacaDatabasePdrb(grid) {
  const adhb = bacaTabel(grid, /harga berlaku/i);
  const adhk = bacaTabel(grid, /harga konstan/i);
  if (!adhb || !adhk) {
    throw new Error('Tabel PDRB atas dasar harga berlaku dan harga konstan tidak ditemukan. Pastikan file adalah Database PDRB menurut lapangan usaha.');
  }
  const kodeB = adhb.baris.map((b) => b.kode).join('|');
  const kodeK = adhk.baris.map((b) => b.kode).join('|');
  if (kodeB !== kodeK) throw new Error('Baris lapangan usaha di tabel harga berlaku dan harga konstan tidak sama.');
  if (!adhb.baris.some((b) => b.kode === 'PDRB')) throw new Error('Baris "Produk Domestik Regional Bruto" tidak ditemukan.');

  const iPdrb = adhb.baris.findIndex((b) => b.kode === 'PDRB');
  // Pakai rentang triwulan yang PDRB-nya terisi di kedua tabel.
  const terisi = adhb.periode.map((_, j) => adhb.nilai[iPdrb][j] != null && adhk.nilai[iPdrb][j] != null);
  const awal = terisi.indexOf(true);
  const akhir = terisi.lastIndexOf(true);
  if (awal < 0) throw new Error('Nilai PDRB belum terisi di file ini.');
  const potong = (m) => m.map((row) => row.slice(awal, akhir + 1));

  const catatan = [];
  let baris = adhb.baris;
  let nB = potong(adhb.nilai);
  let nK = potong(adhk.nilai);
  // PDRB tanpa migas yang sama dengan PDRB (wilayah tanpa migas) tidak perlu ditampilkan.
  const iNm = baris.findIndex((b) => b.kode === 'PDRB_NM');
  if (iNm >= 0 && nK[iNm].every((v, j) => v != null && Math.abs(v - nK[iPdrb][j]) < 0.01)) {
    baris = baris.filter((_, i) => i !== iNm);
    nB = nB.filter((_, i) => i !== iNm);
    nK = nK.filter((_, i) => i !== iNm);
  }

  // Pemeriksaan: jumlah kategori sama dengan PDRB pada triwulan terakhir.
  const j = akhir - awal;
  const iP = baris.findIndex((b) => b.kode === 'PDRB');
  const kategori = baris.map((b, i) => (b.level === 1 ? i : -1)).filter((i) => i >= 0);
  const jumlahK = kategori.reduce((t, i) => t + (nK[i][j] || 0), 0);
  const jumlahB = kategori.reduce((t, i) => t + (nB[i][j] || 0), 0);
  if (!dekat(jumlahB, nB[iP][j]) || !dekat(jumlahK, nK[iP][j])) {
    catatan.push('Jumlah seluruh kategori tidak sama dengan PDRB pada triwulan terakhir. Periksa kembali file sumbernya.');
  }

  const kab = grid.slice(0, 6).map((row) => row.map(teks)).find((row) => /^kab/i.test(row[0]));
  const wilayah = kab ? (kab.find((t, i) => i > 0 && t && t !== ':') || '').replace(/^\d+\s*/, '') : '';

  return {
    data: {
      wilayah,
      periode: adhb.periode.slice(awal, akhir + 1).map(({ tahun, tw }) => ({ tahun, tw })),
      baris,
      adhb: nB,
      adhk: nK
    },
    catatan
  };
}
