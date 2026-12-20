// Menebak rancangan template Aliran Data dari file Excel yang sudah dipakai OPD.
// Hasilnya mengisi form Tambah Template, lalu admin memeriksa dan merapikannya.
// Tidak bergantung pada pustaka apa pun: pembaca Excel cukup menyerahkan grid nilai sel,
// sehingga modul ini juga bisa diuji di Node dengan file contoh di folder referensi/.

const BULAN = [
  ['januari', 'jan'], ['februari', 'feb', 'pebruari'], ['maret', 'mar'], ['april', 'apr'], ['mei'], ['juni', 'jun'],
  ['juli', 'jul'], ['agustus', 'agu', 'agt', 'agust', 'ags'], ['september', 'sep', 'sept'], ['oktober', 'okt'],
  ['november', 'nov', 'nop'], ['desember', 'des']
];
const ROMAWI = { i: 1, ii: 2, iii: 3, iv: 4 };
// Kepala kolom waktu yang berarti ringkasan, mis. "Total", "Jumlah", "Tw 1 Total".
const POLA_TOTAL = /^(jumlah|total|grand total|sub ?total|rata-rata|rerata)\b/i;
// Baris atau rincian yang hanya berisi kata total. "Jumlah Kunjungan Rawat" tetap variabel.
const POLA_TOTAL_PERSIS = /^(jumlah|total|grand total|sub ?total|jumlah total|total jumlah)(\s+(keseluruhan|seluruhnya|semua))?\s*:?$/i;
const POLA_RATA = /^(rata-rata|rata rata|rerata)\b/i;
const POLA_PENUTUP = /^(sumber|keterangan|ket\s*[.:]|catatan|note)\b/i;
const POLA_NOMOR = /^(no|no\.|nomor|no urut)$/i;
const POLA_SATUAN = /satuan|^unit$/i;
const POLA_TAHUN = /^(tahun|thn)$/i;
const MAKS_VARIABEL = 200;
const MAKS_RINCIAN = 10;
const MAKS_KOLOM = 60;

const kecil = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();
const potong = (s, n) => (s.length > n ? s.slice(0, n).trim() : s);
const tanpaNomor = (s) => s.replace(/^(\d{1,3}|[a-z])[.)]\s+/i, '').trim();

function bulanDari(teks) {
  const t = kecil(teks).replace(/[^a-z ]/g, ' ').trim();
  const kata = t.split(' ').filter(Boolean);
  if (!kata.length || kata.length > 3) return null;
  const i = BULAN.findIndex((nama) => nama.includes(kata[0]));
  return i >= 0 ? i + 1 : null;
}

// Mengenali isi sel kepala yang menunjuk waktu: bulan, triwulan, atau kolom total.
export function tokenWaktu(nilai) {
  if (typeof nilai !== 'string') {
    if (typeof nilai === 'number' && nilai >= 1990 && nilai <= 2100 && Number.isInteger(nilai)) return { jenis: 'tahun' };
    return null;
  }
  const t = kecil(nilai);
  if (!t) return null;
  // "Januari-Maret" dan sejenisnya berarti satu triwulan.
  const rentang = t.split(/\s*(?:-|s\.?d\.?|sampai)\s*/).filter(Boolean);
  if (rentang.length === 2) {
    const a = bulanDari(rentang[0]);
    const b = bulanDari(rentang[1]);
    if (a && b && b - a === 2 && a % 3 === 1) return { jenis: 'tw', ke: (a + 2) / 3 };
  }
  const tw = t.match(/^(?:tw|triwulan|tri wulan|trw|kuartal|q)\s*[.-]?\s*(iv|iii|ii|i|[1-4])\b/);
  if (tw) return { jenis: 'tw', ke: ROMAWI[tw[1]] || Number(tw[1]) };
  if (POLA_TOTAL.test(t)) return { jenis: 'total' };
  if (/^(19|20)\d{2}$/.test(t)) return { jenis: 'tahun' };
  const b = bulanDari(t);
  if (b) return { jenis: 'bulan', ke: b };
  return null;
}

// Nilai sel yang dianggap isian data: angka, teks angka ("402,42"), tanda "-", atau rumus.
export function adaNilai(v) {
  if (v == null || v === '') return false;
  if (typeof v === 'number') return true;
  if (typeof v === 'object' && v.rumus) return true;
  if (typeof v !== 'string') return false;
  const t = v.trim();
  return t === '-' || /^-?[\d.]+(,\d+)?$/.test(t) || /^-?\d+(\.\d+)?$/.test(t);
}

const teksSel = (v) => {
  if (v == null) return '';
  if (typeof v === 'object' && v.rumus) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).replace(/\s+/g, ' ').trim();
};

// Mengubah worksheet ExcelJS menjadi grid nilai polos. Sel gabungan ikut berisi nilai sel induknya.
export function gridDariWorksheet(ws, maksBaris = 400) {
  const baris = Math.min(ws.rowCount, maksBaris);
  const kolom = Math.min(ws.columnCount, 120);
  const grid = [];
  for (let r = 1; r <= baris; r += 1) {
    const isi = [];
    for (let c = 1; c <= kolom; c += 1) {
      const v = ws.getCell(r, c).value;
      if (v && typeof v === 'object' && !(v instanceof Date)) {
        if ('formula' in v || 'sharedFormula' in v) isi.push({ rumus: true, hasil: v.result ?? null });
        else if (Array.isArray(v.richText)) isi.push(v.richText.map((p) => p.text).join(''));
        else if ('text' in v) isi.push(String(v.text));
        else if ('result' in v) isi.push(v.result);
        else isi.push(null);
      } else isi.push(v ?? null);
    }
    grid.push(isi);
  }
  return grid;
}

function rapikanGrid(grid) {
  const g = grid.map((r) => r.map((v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : v)));
  const kosongBaris = (r) => r.every((v) => v == null || v === '');
  while (g.length && kosongBaris(g[g.length - 1])) g.pop();
  let lebar = 0;
  g.forEach((r) => r.forEach((v, c) => { if (v != null && v !== '') lebar = Math.max(lebar, c + 1); }));
  return g.map((r) => Array.from({ length: lebar }, (_, c) => r[c] ?? null));
}

const teksBaris = (row) => row.map(teksSel).filter(Boolean);

// Baris judul: semua sel terisi bernilai sama (biasanya hasil merge selebar tabel) atau hanya satu sel.
function barisJudul(row) {
  const isi = teksBaris(row);
  if (!isi.length) return false;
  if (row.some((v) => typeof v === 'number')) return false;
  return new Set(isi).size === 1 && (isi.length === 1 || isi.length >= row.length / 2);
}

// Baris nomor kolom seperti 1 | 2 | 3 | 4 di bawah kepala tabel.
function barisNomor(row) {
  const angka = row.map((v) => (typeof v === 'number' ? Math.abs(v) : (typeof v === 'string' && /^\(?-?\d+\)?$/.test(v) ? Number(v.replace(/\D/g, '')) : null)))
    .filter((v) => v != null);
  if (angka.length < 4) return false;
  let naik = 0;
  for (let i = 1; i < angka.length; i += 1) if (angka[i] === angka[i - 1] + 1) naik += 1;
  return naik >= angka.length - 2 && teksBaris(row).every((t) => /^\(?-?\d+\)?$/.test(t) || tokenWaktu(t));
}

function namaDariJudul(judul, cadangan) {
  const kandidat = judul
    .map((t) => t.replace(/\b(tahun|thn)\s*(19|20)\d{2}\b/gi, '').replace(/\b(19|20)\d{2}\b\s*$/, '').replace(/\s+/g, ' ').replace(/[\s,:-]+$/, '').trim())
    .filter((t) => t.length > 3 && !/^lampiran\b/i.test(t));
  const nama = kandidat.sort((a, b) => b.length - a.length)[0] || cadangan;
  // Judul berhuruf kapital semua dibuat huruf awal kapital agar enak dibaca di daftar template.
  const rapi = nama === nama.toUpperCase()
    ? nama.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_, a, b) => a + b.toUpperCase())
    : nama;
  return potong(rapi, 150);
}

// Sama dengan kodeDariLabel di KelolaAliran.jsx, ditambah akhiran _2, _3 bila kodenya kembar.
function kodeKolomUnik(label, terpakai) {
  const dasar = label.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '').replace(/^(\d)/, 'k_$1').slice(0, 36) || 'kolom';
  let kode = dasar;
  for (let i = 2; terpakai.has(kode); i += 1) kode = `${dasar}_${i}`;
  terpakai.add(kode);
  return kode;
}

const KATA_ABAI = new Set(['dan', 'di', 'per', 'yang', 'dari', 'ke', 'untuk', 'kabupaten', 'kab', 'pasaman', 'data', 'jumlah', 'tahun']);
function kodeDariNama(nama) {
  const kata = nama.toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').split(' ').filter((k) => k && !KATA_ABAI.has(k.toLowerCase()));
  const kode = kata.slice(0, 3).join('-').slice(0, 40).replace(/-+$/, '');
  return kode.length >= 2 ? kode : 'DATA-OPD';
}

// ---------------------------------------------------------------------------
// Waktu di kolom: variabel ke bawah, bulan atau triwulan ke samping.

function cariBarisWaktu(g, batas) {
  let terbaik = null;
  for (let r = 0; r < Math.min(g.length, batas); r += 1) {
    const token = g[r].map(tokenWaktu);
    const bulan = new Set(token.filter((t) => t?.jenis === 'bulan').map((t) => t.ke)).size;
    const tw = new Set(token.filter((t) => t?.jenis === 'tw').map((t) => t.ke)).size;
    const skor = bulan >= 3 ? 100 + bulan : tw >= 2 ? 50 + tw : 0;
    if (skor && (!terbaik || skor > terbaik.skor)) terbaik = { r, skor, waktu: bulan >= 3 ? 'bulanan' : 'triwulanan', token };
  }
  return terbaik;
}

function tebakWaktuDiKolom(g, bw, catatan) {
  const { r: rW, waktu, token } = bw;
  const lebar = g[0].length;
  const jenisUtama = waktu === 'bulanan' ? 'bulan' : 'tw';
  const kolUtama = token.map((t, c) => (t?.jenis === jenisUtama ? c : -1)).filter((c) => c >= 0);
  const kolPertama = kolUtama[0];

  // Baris kepala di bawah baris waktu (mis. Laki-laki/Perempuan), lalu baris nomor kolom.
  let bawah = rW;
  for (let r = rW + 1; r < g.length; r += 1) {
    if (barisNomor(g[r])) { bawah = r; continue; }
    const sel = kolUtama.map((c) => g[r][c]);
    const teks = sel.filter((v) => typeof v === 'string' && v && !adaNilai(v));
    if (teks.length >= Math.ceil(kolUtama.length / 2) && !sel.some(adaNilai)) { bawah = r; continue; }
    break;
  }
  const subKepala = bawah > rW ? [...Array(bawah - rW).keys()].map((i) => rW + 1 + i).filter((r) => !barisNomor(g[r])) : [];
  const barisSub = subKepala.length ? subKepala[subKepala.length - 1] : null;

  // Baris kepala di atas baris waktu sampai bertemu baris judul.
  let atas = rW;
  while (atas > 0 && !barisJudul(g[atas - 1]) && teksBaris(g[atas - 1]).length) atas -= 1;
  const judul = g.slice(0, atas).filter(barisJudul).map((row) => teksBaris(row)[0]);
  const kepala = [];
  for (let r = atas; r <= bawah; r += 1) if (!barisNomor(g[r])) kepala.push(r);
  const mulaiData = bawah + 1;

  const kepalaKolom = (c) => [...new Set(kepala.map((r) => teksSel(g[r][c])).filter(Boolean))];
  const adaWaktuDiKepala = (c) => kepala.some((r) => tokenWaktu(g[r][c]) && !POLA_TOTAL.test(teksSel(g[r][c])));

  // Kolom label di kiri kolom waktu pertama.
  const kolLabel = [];
  const kolNomor = [];
  let kolSatuan = -1;
  let judulVariabel = '';
  for (let c = 0; c < kolPertama; c += 1) {
    if (adaWaktuDiKepala(c)) { catatan.push(`Kolom "${kepalaKolom(c).join(' / ')}" dilewati karena berisi periode di luar tahun template.`); continue; }
    const kepalaTeks = kepalaKolom(c).join(' ');
    const isi = g.slice(mulaiData).map((row) => row[c]).filter((v) => v != null && v !== '');
    if (!isi.length && !kepalaTeks) continue;
    if (POLA_SATUAN.test(kepalaTeks)) { kolSatuan = c; continue; }
    const angka = isi.filter((v) => typeof v === 'number' || adaNilai(v) || /^\d+[.)]?$/.test(String(v))).length;
    if (POLA_NOMOR.test(kepalaKolom(c)[0] || '') || (isi.length && angka / isi.length >= 0.8)) { kolNomor.push(c); continue; }
    kolLabel.push(c);
    if (!judulVariabel) judulVariabel = kepalaKolom(c)[0] || '';
  }
  if (!kolLabel.length) return null;

  // Kelompok kolom per periode (sel kepala waktu yang sama berurutan = satu periode).
  const periode = [];
  for (let c = kolPertama; c < lebar; c += 1) {
    const t = token[c];
    const teks = teksSel(g[rW][c]);
    const akhir = periode[periode.length - 1];
    if (akhir && akhir.teks === teks && teks) { akhir.kol.push(c); continue; }
    periode.push({ teks, token: t, kol: [c] });
  }
  const utama = periode.filter((p) => p.token?.jenis === jenisUtama);
  const totalSesudah = (p) => {
    const i = periode.indexOf(p);
    return periode.slice(i + 1).some((q) => q.token?.jenis === jenisUtama);
  };
  let subtotalTriwulan = false;
  let totalTahun = false;
  // Kolom ringkasan berjudul "Rata-rata" (tabel harga) berarti nilai ringkasnya rata-rata.
  const ringkasRata = periode.some((p) => p.token?.jenis === 'total' && POLA_RATA.test(p.teks));
  periode.forEach((p) => {
    if (p.token?.jenis === jenisUtama) return;
    if (!p.token && !p.teks) return;
    const ringkas = ['total', 'tw', 'tahun'].includes(p.token?.jenis);
    if (!ringkas) return;
    if (waktu === 'bulanan' && totalSesudah(p)) subtotalTriwulan = true;
    else if (!totalSesudah(p)) totalTahun = true;
    else if (waktu === 'bulanan') subtotalTriwulan = true;
  });
  // Kolom subtotal triwulan setelah Desember juga berarti ada subtotal.
  if (waktu === 'bulanan' && periode.some((p) => p.token?.jenis === 'tw')) subtotalTriwulan = true;

  const twBeda = new Set(utama.map((p) => p.token.ke));
  if (utama.length > twBeda.size) {
    catatan.push(`Ada ${utama.length} kolom ${waktu === 'bulanan' ? 'bulan' : 'triwulan'} untuk ${twBeda.size} periode (lebih dari satu tahun). Template memakai satu tahun per file.`);
  }

  // Rincian: beberapa kolom di bawah satu periode dengan judul berbeda (Laki-laki/Perempuan, PMDN/PMA, ...).
  let rincian = [];
  let jumlahRincian = false;
  const contohPeriode = utama[0];
  if (barisSub != null && contohPeriode.kol.length > 1) {
    const label = contohPeriode.kol.map((c) => teksSel(g[barisSub][c])).filter(Boolean);
    jumlahRincian = label.some((l) => POLA_TOTAL_PERSIS.test(l));
    rincian = [...new Set(label.filter((l) => !POLA_TOTAL_PERSIS.test(l)))].map((l) => ({ label: potong(l, 60) }));
    if (rincian.length > MAKS_RINCIAN) {
      catatan.push(`Ada ${rincian.length} rincian per periode; hanya ${MAKS_RINCIAN} pertama yang dipakai.`);
      rincian = rincian.slice(0, MAKS_RINCIAN);
    }
    if (rincian.length < 2) { rincian = []; jumlahRincian = false; }
  }

  // Baris variabel.
  const kolNilai = utama.flatMap((p) => p.kol);
  const baris = [];
  let kosongBeruntun = 0;
  let jeda = false;
  let sebelumnya = kolLabel.map(() => '');
  for (let r = mulaiData; r < g.length; r += 1) {
    const row = g[r];
    if (barisNomor(row)) continue;
    // Judul selebar tabel atau kepala yang berulang menandai tabel kedua di sheet yang sama.
    const isiBaris = teksBaris(row);
    const kepalaUlang = judulVariabel && kolLabel.some((c) => teksSel(row[c]) === judulVariabel);
    if (baris.length && ((barisJudul(row) && isiBaris.length >= row.length / 2) || kepalaUlang)) {
      catatan.push('Sheet ini berisi tabel kedua di bawah tabel pertama. Hanya tabel pertama yang dipakai; buat template terpisah untuk tabel kedua.');
      break;
    }
    let bagian = kolLabel.map((c) => teksSel(row[c]));
    // Judul kelompok kadang ditulis di kolom nomor (mis. "Perikanan Budidaya" di kolom No).
    const teksNomor = kolNomor.map((c) => teksSel(row[c])).find((t) => t && !/^\d+[.)]?$/.test(t));
    if (bagian.every((b) => !b) && teksNomor) bagian = [teksNomor, ...bagian.slice(1)];
    const berisi = kolNilai.some((c) => adaNilai(row[c]));
    if (bagian.every((b) => !b)) {
      if (!berisi) {
        kosongBeruntun += 1;
        jeda = true;
        if (baris.length && kosongBeruntun >= 3) break;
      }
      continue;
    }
    kosongBeruntun = 0;
    const pertama = bagian.find(Boolean);
    if (POLA_PENUTUP.test(pertama)) break;
    // Kolom label pertama kosong di baris lanjutan (mis. VOLUME lalu NILAI di bawahnya): ambil dari baris sebelumnya.
    if (kolLabel.length > 1 && !bagian[0] && bagian.slice(1).some(Boolean)) bagian = [sebelumnya[0], ...bagian.slice(1)];
    sebelumnya = bagian;
    const unik = [...new Set(bagian.filter(Boolean).map(tanpaNomor))];
    let satuan = kolSatuan >= 0 ? teksSel(row[kolSatuan]) : '';
    if (unik.includes(satuan) || POLA_TOTAL_PERSIS.test(satuan)) satuan = '';
    baris.push({ unik, satuan, berisi, jeda: jeda && baris.length > 0, bernomor: /^(\d{1,3}|[a-z])[.)]\s+/i.test(pertama) });
    jeda = false;
  }

  // Judul kelompok: baris tanpa isian dan tanpa satuan. Pada template kosong (sebagian besar baris
  // belum berisi angka) yang dipakai adalah penomoran, mis. "1. Pembayaran Klaim" di atas rinciannya.
  const terisi = baris.filter((b) => b.berisi || b.satuan).length;
  const templateKosong = terisi < baris.length / 2;
  const adaBernomor = baris.some((b) => b.bernomor) && !baris.every((b) => b.bernomor);
  const variabel = [];
  let kelompok = '';
  let totalVariabel = false;
  let agregasi = ringkasRata ? 'rata' : 'jumlah';
  let lewatTotal = 0;
  for (const [i, b] of baris.entries()) {
    const label = b.unik.join(' - ');
    // Kalimat panjang tanpa angka setelah baris kosong adalah catatan kaki, bukan variabel.
    if (b.jeda && !b.berisi && !b.satuan && label.length > 30) {
      catatan.push('Catatan di bawah tabel dilewati.');
      break;
    }
    if (POLA_TOTAL_PERSIS.test(b.unik[0])) { totalVariabel = true; lewatTotal += 1; continue; }
    // Baris "Rata-rata harga" berarti nilai ringkasnya rata-rata, bukan jumlah.
    if (POLA_RATA.test(b.unik[0])) { totalVariabel = true; agregasi = 'rata'; lewatTotal += 1; continue; }
    const tanpaIsi = !b.berisi && !b.satuan && b.unik.length === 1;
    const berikut = baris[i + 1];
    const judulKelompok = tanpaIsi && berikut && (templateKosong ? adaBernomor && b.bernomor : true);
    if (judulKelompok) { kelompok = potong(b.unik[0], 120); continue; }
    variabel.push({ label: potong(label, 150), satuan: potong(b.satuan, 40), kelompok });
  }
  // Kelompok yang hanya punya judul tanpa variabel tidak berarti apa-apa.
  if (variabel.length && new Set(variabel.map((v) => v.kelompok)).size === 1 && variabel[0].kelompok) {
    variabel.forEach((v) => { v.kelompok = ''; });
  }
  if (lewatTotal) catatan.push(`${lewatTotal} baris jumlah atau total dilewati; total dihitung otomatis oleh template.`);

  return {
    judul,
    bentuk: 'matriks',
    matriks: {
      waktu,
      orientasi: 'kolom',
      agregasi,
      judulVariabel: potong(tanpaNomor(judulVariabel) || 'Uraian', 60),
      rincian,
      jumlahRincian,
      subtotalTriwulan: waktu === 'bulanan' && subtotalTriwulan,
      totalTahun,
      totalVariabel,
      totalPerKelompok: false,
      nilaiMin: 0,
      variabel
    }
  };
}

// ---------------------------------------------------------------------------
// Waktu di baris: bulan ke bawah, variabel ke samping (mis. kunjungan pasien per bulan).

function cariKolomWaktu(g) {
  const lebar = g[0].length;
  let terbaik = null;
  for (let c = 0; c < Math.min(lebar, 6); c += 1) {
    const bulan = new Set(g.map((row) => tokenWaktu(row[c])).filter((t) => t?.jenis === 'bulan').map((t) => t.ke)).size;
    if (bulan >= 3 && (!terbaik || bulan > terbaik.bulan)) terbaik = { c, bulan };
  }
  return terbaik;
}

function tebakWaktuDiBaris(g, kw, catatan) {
  const { c: cW } = kw;
  const rPertama = g.findIndex((row) => tokenWaktu(row[cW])?.jenis === 'bulan');
  let atas = rPertama;
  while (atas > 0 && !barisJudul(g[atas - 1]) && teksBaris(g[atas - 1]).length) atas -= 1;
  const judul = g.slice(0, atas).filter(barisJudul).map((row) => teksBaris(row)[0]);
  const kepala = [];
  for (let r = atas; r < rPertama; r += 1) if (!barisNomor(g[r])) kepala.push(r);
  if (!kepala.length) return null;

  const lebar = g[0].length;
  const kolom = [];
  for (let c = 0; c < lebar; c += 1) {
    if (c === cW) continue;
    const jalur = [];
    kepala.forEach((r) => { const t = teksSel(g[r][c]); if (t && jalur[jalur.length - 1] !== t) jalur.push(t); });
    if (!jalur.length) continue;
    const label = jalur[jalur.length - 1];
    if (POLA_NOMOR.test(label) || POLA_TAHUN.test(label) || tokenWaktu(label)?.jenis === 'bulan') continue;
    const isi = g.slice(rPertama).map((row) => row[c]);
    if (!isi.some(adaNilai)) continue;
    kolom.push({ c, jalur, label });
  }
  if (!kolom.length) return null;

  // Tingkat kepala yang sama di semua kolom (mis. "Jumlah Kunjungan") hanya judul, bukan kelompok.
  const tingkatKelompok = (k) => (k.jalur.length >= 2 ? k.jalur[k.jalur.length - 2] : '');
  const semuaKelompok = new Set(kolom.map(tingkatKelompok));
  const pakaiKelompok = semuaKelompok.size > 1;
  let totalVariabel = false;
  let totalPerKelompok = false;
  const variabel = [];
  kolom.forEach((k) => {
    const kel = pakaiKelompok ? tingkatKelompok(k) : '';
    if (POLA_TOTAL_PERSIS.test(k.label)) {
      if (pakaiKelompok && kel && !POLA_TOTAL.test(kel)) totalPerKelompok = true;
      else totalVariabel = true;
      return;
    }
    variabel.push({ label: potong(k.label, 150), satuan: '', kelompok: potong(POLA_TOTAL.test(kel) ? '' : kel, 120) });
  });
  if (!variabel.length) return null;

  const isiWaktu = g.slice(rPertama).map((row) => row.slice(0, Math.max(cW + 1, 2)).map(teksSel).join(' '));
  const subtotalTriwulan = isiWaktu.some((t) => /\b(tw|triwulan)\b/i.test(t));
  const totalTahun = isiWaktu.some((t) => POLA_TOTAL.test(t.trim()));
  // Tahun hanya dicari di kolom sebelum kolom bulan; angka isian seperti 2048 bukan tahun.
  const tahunBeda = new Set(g.slice(rPertama).map((row) => row.slice(0, cW).find((v) => tokenWaktu(v)?.jenis === 'tahun')).filter(Boolean));
  if (tahunBeda.size > 1) catatan.push(`File berisi data ${[...tahunBeda].join(', ')}. Template memakai satu tahun per file.`);
  if (kolom.length - variabel.length) catatan.push('Kolom jumlah atau total dilewati; total dihitung otomatis oleh template.');

  return {
    judul,
    bentuk: 'matriks',
    matriks: {
      waktu: 'bulanan',
      orientasi: 'baris',
      agregasi: 'jumlah',
      judulVariabel: 'Uraian',
      rincian: [],
      jumlahRincian: false,
      subtotalTriwulan,
      totalTahun,
      totalVariabel,
      totalPerKelompok: pakaiKelompok && totalPerKelompok,
      nilaiMin: 0,
      variabel
    }
  };
}

// ---------------------------------------------------------------------------
// Daftar: satu baris satu catatan dengan kolom tetap.

function tebakTipe(nilai) {
  const isi = nilai.filter((v) => v != null && v !== '' && !(typeof v === 'object' && v.rumus));
  if (!isi.length) return { tipe: 'teks' };
  if (isi.every((v) => v instanceof Date)) return { tipe: 'tanggal' };
  if (isi.every((v) => typeof v === 'number' || adaNilai(v))) {
    const angka = isi.filter((v) => typeof v === 'number');
    return { tipe: angka.every(Number.isInteger) ? 'bulat' : 'angka' };
  }
  const teks = isi.map(teksSel);
  const beda = [...new Set(teks)];
  if (teks.length >= 8 && beda.length >= 2 && beda.length <= 15 && beda.length <= teks.length / 3 && beda.every((t) => t.length <= 60)) {
    return { tipe: 'pilihan', opsi: beda.sort((a, b) => a.localeCompare(b, 'id')) };
  }
  return { tipe: 'teks' };
}

function tebakDaftar(g, catatan) {
  const rKepala = g.findIndex((row) => !barisJudul(row) && teksBaris(row).length >= 2 && !row.some((v) => typeof v === 'number'));
  if (rKepala < 0) return null;
  const judul = g.slice(0, rKepala).filter(barisJudul).map((row) => teksBaris(row)[0]);
  // Kepala bertingkat: baris berikutnya ikut kepala bila kolom pertamanya sama (hasil merge ke bawah).
  let mulai = rKepala + 1;
  const kepala = [rKepala];
  while (mulai < g.length && teksSel(g[mulai][0]) && teksSel(g[mulai][0]) === teksSel(g[rKepala][0])) kepala.push(mulai++);
  while (mulai < g.length && barisNomor(g[mulai])) mulai += 1;
  const data = g.slice(mulai, mulai + 300);
  const labelKolom = g[rKepala].map((_, c) => {
    const jalur = [];
    kepala.forEach((r) => { const t = teksSel(g[r][c]); if (t && !jalur.includes(t)) jalur.push(t); });
    return jalur.join(' ');
  });
  const kolom = [];
  const kodeTerpakai = new Set();
  let tanpaJudul = 0;
  labelKolom.forEach((label, c) => {
    if (!label) {
      if (data.some((row) => row[c] != null && row[c] !== '')) tanpaJudul += 1;
      return;
    }
    if (POLA_NOMOR.test(label)) return;
    const isi = data.map((row) => row[c]);
    const kosong = isi.every((v) => v == null || v === '');
    // Kolom tahun yang belum diisi hampir pasti untuk angka.
    const t = kosong && /\b(19|20)\d{2}\b/.test(label) ? { tipe: 'angka' } : tebakTipe(isi);
    const contoh = data.map((row) => teksSel(row[c])).find(Boolean) || '';
    kolom.push({
      kode: kodeKolomUnik(label, kodeTerpakai),
      label: potong(label, 80),
      tipe: t.tipe,
      opsi: t.opsi || [],
      contoh: potong(contoh, 100),
      dijumlah: t.tipe === 'bulat' || t.tipe === 'angka'
    });
  });
  if (tanpaJudul) catatan.push(`${tanpaJudul} kolom tanpa judul dilewati.`);
  if (kolom.length > MAKS_KOLOM) {
    catatan.push(`Ada ${kolom.length} kolom; hanya ${MAKS_KOLOM} pertama yang dipakai.`);
    kolom.length = MAKS_KOLOM;
  }
  return kolom.length ? { judul, bentuk: 'daftar', kolom } : null;
}

// ---------------------------------------------------------------------------

/**
 * Menebak rancangan template dari satu sheet.
 * Mengembalikan { nama, kode, bentuk, periode, kolom?, matriks?, catatan[], ringkasan } atau null bila sheet kosong.
 */
export function tebakTemplate(gridMentah, { namaSheet = '', namaFile = '' } = {}) {
  const g = rapikanGrid(gridMentah);
  if (!g.length || !g[0].length) return null;
  const catatan = [];
  const bw = cariBarisWaktu(g, 25);
  const kw = bw ? null : cariKolomWaktu(g);
  const hasil = (bw && tebakWaktuDiKolom(g, bw, catatan))
    || (kw && tebakWaktuDiBaris(g, kw, catatan))
    || tebakDaftar(g, catatan);
  if (!hasil) return null;

  // Nama sheet seperti "Sheet1", "2026", atau "Triwulan III 2026" bukan nama data; pakai nama file.
  const sheetBernama = namaSheet && !/^sheet\s*\d*$/i.test(namaSheet) && !/\b(19|20)\d{2}\b/.test(namaSheet) && !tokenWaktu(namaSheet);
  const cadangan = sheetBernama ? namaSheet.trim() : namaFile.replace(/\.[^.]+$/, '');
  const nama = namaDariJudul(hasil.judul, cadangan || 'Data OPD');
  const dasar = { nama, kode: kodeDariNama(nama), bentuk: hasil.bentuk, catatan };

  if (hasil.bentuk === 'daftar') {
    const periode = /triwulan|tw\b/i.test(namaSheet) ? 'triwulanan' : 'tahunan';
    return {
      ...dasar,
      periode,
      kolom: hasil.kolom,
      ringkasan: `Daftar dengan ${hasil.kolom.length} kolom`
    };
  }

  const m = hasil.matriks;
  if (m.variabel.length > MAKS_VARIABEL) {
    catatan.push(`Ada ${m.variabel.length} variabel; hanya ${MAKS_VARIABEL} pertama yang dipakai.`);
    m.variabel = m.variabel.slice(0, MAKS_VARIABEL);
  }
  if (!m.variabel.length) return null;
  if (m.variabel.some((v) => /\d{5,}/.test(v.label))) {
    catatan.push('Beberapa nama variabel berisi angka besar. Sheet ini mungkin rekap campuran; periksa hasilnya dengan teliti.');
  }
  const kelompok = new Set(m.variabel.map((v) => v.kelompok).filter(Boolean)).size;
  const bagian = [
    `Matriks ${m.waktu}`,
    m.orientasi === 'baris' ? 'waktu di baris' : null,
    `${m.variabel.length} variabel${kelompok ? ` dalam ${kelompok} kelompok` : ''}`,
    m.rincian.length ? `rincian ${m.rincian.map((r) => r.label).join(', ')}` : null
  ].filter(Boolean);
  return { ...dasar, periode: 'tahunan', matriks: m, ringkasan: bagian.join(', ') };
}
