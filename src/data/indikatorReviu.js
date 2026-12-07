// Indikator reviu Kompromin, dipakai halaman Reviu dan api/reviu-kompromin.js.
// Kode indikator disimpan di database, jadi jangan diubah setelah ada reviu.
export const DOMAIN_REVIU = [
  {
    id: 'sdi',
    nama: 'Prinsip Satu Data Indonesia',
    indikator: [
      'Standar Data Statistik',
      'Metadata Statistik',
      'Interoperabilitas Data',
      'Kode Referensi dan/atau Data Induk'
    ]
  },
  {
    id: 'kualitas',
    nama: 'Kualitas Data',
    indikator: [
      'Proses Identifikasi Kebutuhan Data',
      'Penilaian Akurasi Data',
      'Penjaminan Aktualitas',
      'Pemantauan Ketepatan Waktu Diseminasi',
      'Ketersediaan Data untuk Pengguna Data',
      'Akses Media Penyebarluasan Data',
      'Penyediaan Format Data',
      'Keterbandingan Data',
      'Konsistensi Statistik',
      'Relevansi Data Terhadap Pengguna'
    ]
  },
  {
    id: 'bisnis',
    nama: 'Proses Bisnis Statistik',
    indikator: [
      'Pendefinisian Kebutuhan Statistik',
      'Desain Statistik',
      'Penyiapan Instrumen',
      'Proses Pengumpulan Data/Akuisisi Data',
      'Pengolahan Data',
      'Analisis Data',
      'Diseminasi Data'
    ]
  },
  {
    id: 'lembaga',
    nama: 'Kelembagaan',
    indikator: [
      'Penjaminan Transparansi Informasi Statistik',
      'Penjaminan Netralitas dan Objektivitas terhadap Penggunaan Sumber Data dan Metodologi'
    ]
  },
  {
    id: 'nasional',
    nama: 'Statistik Nasional',
    indikator: [
      'Sosialisasi dan Literasi Hasil Statistik',
      'Pelaksanaan Rekomendasi Kegiatan Statistik'
    ]
  }
].map((d) => ({ ...d, indikator: d.indikator.map((nama, i) => ({ kode: `${d.id}-${i + 1}`, nama })) }));

export const SEMUA_INDIKATOR = DOMAIN_REVIU.flatMap((d) => d.indikator);
export const KODE_INDIKATOR = new Set(SEMUA_INDIKATOR.map((i) => i.kode));

export const PIHAK_REVIU = [
  { id: 'walidata', label: 'Walidata', lengkap: 'Walidata (Diskominfo)' },
  { id: 'bps', label: 'BPS', lengkap: 'Tim Statistik Sektoral BPS' }
];

// Kompromin direviu setiap tahun mulai tahun terbitnya. Tahun data di masa depan
// (misalnya RKPD untuk tahun depan) dihitung terbit tahun ini.
export const tahunAwalReviu = (tahunData, tahunIni = new Date().getFullYear()) =>
  Math.min(Number(tahunData) || tahunIni, tahunIni);
