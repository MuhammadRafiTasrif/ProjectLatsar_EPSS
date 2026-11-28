import { GalatApi } from './dasar.js';

export const TIPE_KOLOM = {
  teks: 'Teks',
  angka: 'Angka desimal',
  bulat: 'Bilangan bulat',
  persen: 'Persen (0-100)',
  tanggal: 'Tanggal (dd/mm/yyyy)',
  pilihan: 'Pilihan dari daftar'
};

const POLA_KODE_ALIRAN = /^[A-Z0-9][A-Z0-9_-]{1,39}$/;
const POLA_KODE_KOLOM = /^[a-z][a-z0-9_]{0,39}$/;

const angkaAtauNull = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

export function kolomDariDb(k) {
  return {
    kode: k.kode,
    label: k.label,
    tipe: k.tipe,
    wajib: k.wajib,
    nilaiMin: angkaAtauNull(k.nilai_min),
    nilaiMaks: angkaAtauNull(k.nilai_maks),
    pola: k.pola || '',
    opsi: Array.isArray(k.opsi) ? k.opsi : [],
    satuan: k.satuan || '',
    contoh: k.contoh || '',
    keterangan: k.keterangan || '',
    kunciUnik: k.kunci_unik,
    dijumlah: k.dijumlah
  };
}

// Teks judul kolom di template. Validator membandingkan judul dengan teks ini.
export function judulKolom(k) {
  return `${k.label}${k.satuan ? ` (${k.satuan})` : ''}${k.wajib ? ' *' : ''}`;
}

export function normalisasiJudul(s) {
  return String(s ?? '').replace(/\*/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function aturanKolom(k) {
  const aturan = [];
  const angka = ['angka', 'bulat', 'persen'].includes(k.tipe);
  const min = k.nilaiMin ?? (k.tipe === 'persen' ? 0 : null);
  const maks = k.nilaiMaks ?? (k.tipe === 'persen' ? 100 : null);
  if (angka && min !== null && maks !== null) aturan.push(`Nilai ${min} sampai ${maks}`);
  else if (angka && min !== null) aturan.push(`Minimal ${min}`);
  else if (angka && maks !== null) aturan.push(`Maksimal ${maks}`);
  if (k.tipe === 'teks' && k.nilaiMaks !== null) aturan.push(`Maksimal ${k.nilaiMaks} karakter`);
  if (k.tipe === 'teks' && k.nilaiMin !== null && k.nilaiMin > 0) aturan.push(`Minimal ${k.nilaiMin} karakter`);
  if (k.tipe === 'pilihan') aturan.push(`Salah satu dari: ${k.opsi.join(', ')}`);
  if (k.pola) aturan.push(`Pola: ${k.pola}`);
  if (k.kunciUnik) aturan.push('Bagian dari kunci unik baris');
  return aturan.join('. ');
}

const kodeDariLabel = (s) => {
  const k = String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 36);
  return /^[a-z]/.test(k) ? k : `v_${k}`.slice(0, 40);
};

const unikkan = (kode, terpakai) => {
  let hasil = kode || 'v';
  for (let i = 2; terpakai.has(hasil); i += 1) hasil = `${kode.slice(0, 36)}_${i}`;
  terpakai.add(hasil);
  return hasil;
};

// Normalisasi konfigurasi matriks dari editor admin. Kode variabel dan rincian yang
// sudah ada dipertahankan agar data lama tetap terpetakan saat label diubah.
export function periksaMatriks(m, galat) {
  const cfg = m || {};
  if (!['bulanan', 'triwulanan', 'tahunan'].includes(cfg.waktu)) galat.push('Satuan waktu harus bulanan, triwulanan, atau tahunan.');
  if (!['kolom', 'baris'].includes(cfg.orientasi || 'kolom')) galat.push('Letak waktu harus di kolom atau di baris.');
  if (!['jumlah', 'rata'].includes(cfg.agregasi || 'jumlah')) galat.push('Hitungan total harus jumlah atau rata-rata.');

  const kodeV = new Set();
  const labelPerKelompok = new Set();
  const variabel = (Array.isArray(cfg.variabel) ? cfg.variabel : [])
    .map((v) => ({ ...v, label: String(v.label || '').trim() }))
    .filter((v) => v.label)
    .map((v, i) => {
      const kelompok = String(v.kelompok || '').trim().slice(0, 120);
      const kunci = `${kelompok}|${v.label.toLowerCase()}`;
      if (labelPerKelompok.has(kunci)) galat.push(`Variabel "${v.label}" muncul dua kali${kelompok ? ` di kelompok ${kelompok}` : ''}.`);
      labelPerKelompok.add(kunci);
      if (v.label.length > 150) galat.push(`Variabel ${i + 1}: label maksimal 150 karakter.`);
      const asal = /^[a-z][a-z0-9_]{0,39}$/.test(v.kode || '') ? v.kode : kodeDariLabel(v.label);
      return { kode: unikkan(asal, kodeV), label: v.label, satuan: String(v.satuan || '').trim().slice(0, 40), kelompok };
    });
  if (!variabel.length) galat.push('Isi minimal satu variabel.');
  if (variabel.length > 200) galat.push('Maksimal 200 variabel.');

  const kodeR = new Set();
  const rincian = (Array.isArray(cfg.rincian) ? cfg.rincian : [])
    .map((r) => (typeof r === 'string' ? { label: r } : r))
    .map((r) => ({ ...r, label: String(r.label || '').trim() }))
    .filter((r) => r.label)
    .map((r) => ({ kode: unikkan(/^[a-z][a-z0-9_]{0,39}$/.test(r.kode || '') ? r.kode : kodeDariLabel(r.label), kodeR), label: r.label.slice(0, 60) }));
  if (rincian.length > 10) galat.push('Maksimal 10 rincian.');

  const nilaiMin = cfg.nilaiMin === '' || cfg.nilaiMin === null || cfg.nilaiMin === undefined ? null : Number(cfg.nilaiMin);
  if (nilaiMin !== null && !Number.isFinite(nilaiMin)) galat.push('Nilai minimal harus angka.');

  return {
    waktu: cfg.waktu,
    orientasi: cfg.orientasi === 'baris' ? 'baris' : 'kolom',
    agregasi: cfg.agregasi === 'rata' ? 'rata' : 'jumlah',
    judulVariabel: String(cfg.judulVariabel || 'Uraian').trim().slice(0, 60) || 'Uraian',
    rincian,
    jumlahRincian: Boolean(cfg.jumlahRincian) && rincian.length > 1,
    subtotalTriwulan: Boolean(cfg.subtotalTriwulan) && cfg.waktu === 'bulanan',
    totalTahun: Boolean(cfg.totalTahun) && cfg.waktu !== 'tahunan',
    totalVariabel: Boolean(cfg.totalVariabel),
    totalPerKelompok: Boolean(cfg.totalPerKelompok),
    nilaiMin,
    variabel
  };
}

// Validasi input admin saat menyimpan definisi aliran data.
export function periksaDefinisi(input) {
  const galat = [];
  const kode = String(input.kode || '').trim().toUpperCase();
  const nama = String(input.nama || '').trim();
  const bentuk = input.bentuk === 'matriks' ? 'matriks' : 'daftar';
  if (!POLA_KODE_ALIRAN.test(kode)) galat.push('Kode aliran 2-40 karakter: huruf kapital, angka, tanda - atau _.');
  if (!nama) galat.push('Nama aliran data wajib diisi.');
  // Matriks memakai satu file per tahun; isian bulan/triwulan ada di dalam file.
  const periode = bentuk === 'matriks' ? 'tahunan' : input.periode;
  if (!['triwulanan', 'tahunan'].includes(periode)) galat.push('Periode harus triwulanan atau tahunan.');
  const opdIdsAwal = [...new Set((input.opdIds || []).map(String))];
  if (opdIdsAwal.length === 0) galat.push('Pilih minimal satu OPD yang wajib mengisi.');

  if (bentuk === 'matriks') {
    const matriks = periksaMatriks(input.matriks, galat);
    if (galat.length) throw new GalatApi(422, 'Definisi aliran data belum valid.', galat);
    return {
      aliran: { kode, nama, deskripsi: String(input.deskripsi || '').trim(), periode, aktif: input.aktif !== false, bentuk, matriks },
      kolom: [],
      opdIds: opdIdsAwal
    };
  }

  const daftar = Array.isArray(input.kolom) ? input.kolom : [];
  if (daftar.length === 0) galat.push('Minimal satu kolom.');
  if (daftar.length > 60) galat.push('Maksimal 60 kolom.');

  const kodeTerpakai = new Set();
  const judulTerpakai = new Set();
  const kolom = daftar.map((k, i) => {
    const n = i + 1;
    const hasil = {
      kode: String(k.kode || '').trim(),
      label: String(k.label || '').trim(),
      tipe: k.tipe,
      wajib: Boolean(k.wajib),
      nilaiMin: angkaAtauNull(k.nilaiMin),
      nilaiMaks: angkaAtauNull(k.nilaiMaks),
      pola: String(k.pola || '').trim(),
      opsi: k.tipe === 'pilihan'
        ? [...new Set((Array.isArray(k.opsi) ? k.opsi : String(k.opsi || '').split('\n')).map((o) => String(o).trim()).filter(Boolean))]
        : [],
      satuan: String(k.satuan || '').trim(),
      contoh: String(k.contoh || '').trim(),
      keterangan: String(k.keterangan || '').trim(),
      kunciUnik: Boolean(k.kunciUnik),
      dijumlah: Boolean(k.dijumlah) && ['angka', 'bulat'].includes(k.tipe)
    };
    if (!POLA_KODE_KOLOM.test(hasil.kode)) galat.push(`Kolom ${n}: kode harus diawali huruf kecil, hanya huruf kecil, angka, dan _.`);
    else if (kodeTerpakai.has(hasil.kode)) galat.push(`Kolom ${n}: kode "${hasil.kode}" dipakai lebih dari sekali.`);
    kodeTerpakai.add(hasil.kode);
    if (!hasil.label) galat.push(`Kolom ${n}: label wajib diisi.`);
    const judul = normalisasiJudul(judulKolom(hasil));
    if (hasil.label && judulTerpakai.has(judul)) galat.push(`Kolom ${n}: judul "${hasil.label}" sama dengan kolom lain.`);
    judulTerpakai.add(judul);
    if (!TIPE_KOLOM[hasil.tipe]) galat.push(`Kolom ${n}: tipe data tidak dikenal.`);
    if (hasil.tipe === 'pilihan' && hasil.opsi.length === 0) galat.push(`Kolom ${n}: isi minimal satu pilihan.`);
    if (hasil.opsi.some((o) => o.length > 120)) galat.push(`Kolom ${n}: setiap pilihan maksimal 120 karakter.`);
    for (const [nama, v] of [['minimal', hasil.nilaiMin], ['maksimal', hasil.nilaiMaks]]) {
      if (v !== null && !Number.isFinite(v)) galat.push(`Kolom ${n}: nilai ${nama} harus angka.`);
    }
    if (hasil.nilaiMin !== null && hasil.nilaiMaks !== null && hasil.nilaiMin > hasil.nilaiMaks) {
      galat.push(`Kolom ${n}: nilai minimal lebih besar dari maksimal.`);
    }
    if (hasil.pola) {
      if (hasil.pola.length > 200) galat.push(`Kolom ${n}: pola maksimal 200 karakter.`);
      try { new RegExp(hasil.pola); } catch { galat.push(`Kolom ${n}: pola (regex) tidak valid.`); }
    }
    return hasil;
  });

  if (galat.length) throw new GalatApi(422, 'Definisi aliran data belum valid.', galat);
  return {
    aliran: {
      kode,
      nama,
      deskripsi: String(input.deskripsi || '').trim(),
      periode,
      aktif: input.aktif !== false,
      bentuk,
      matriks: null
    },
    kolom,
    opdIds: opdIdsAwal
  };
}

// Perubahan yang memengaruhi isi template atau aturan validasi menaikkan versi template.
export function strukturBerubah(lama, baru) {
  const sidik = (daftar) => JSON.stringify(daftar.map((k) => [
    k.kode, k.label, k.tipe, k.wajib, k.nilaiMin, k.nilaiMaks, k.pola, k.opsi, k.satuan, k.kunciUnik
  ]));
  return sidik(lama) !== sidik(baru);
}
