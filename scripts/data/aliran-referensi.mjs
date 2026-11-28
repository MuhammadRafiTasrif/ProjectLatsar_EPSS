// Definisi aliran data yang disusun dari file Excel OPD di folder referensi/.
// Satuan yang tidak tercantum di file asli dibiarkan kosong agar tidak menebak.
// Dipakai oleh scripts/seed-aliran-referensi.mjs.

const KECAMATAN = [
  'Lubuk Sikaping', 'Tigo Nagari', 'Panti', 'Rao', 'Bonjol', 'Padang Gelugur',
  'II Koto', 'Rao Selatan', 'Rao Utara', 'Simpang Alahan Mati', 'Mapat Tunggul Selatan', 'Mapat Tunggul'
];

const v = (label, satuan = '', kelompok = '') => ({ label, satuan, kelompok });
const daftarV = (labels, satuan, kelompok = '') => labels.map((l) => v(l, satuan, kelompok));

const IKAN_BUDIDAYA = ['Ikan Mas', 'Nila', 'Nilem/Paweh', 'Mujair', 'Gurame', 'Lele', 'Betutu/Rutiang Binguang', 'Gabus'];
const IKAN_TANGKAP = ['Tawes', 'Gabus', 'Ikan Lainnya'];
const KOMODITI_TERNAK = ['Daging Sapi', 'Daging Kerbau', 'Daging Kambing', 'Daging Ayam Buras', 'Daging Ayam Ras Pedaging', 'Daging Ayam Ras Petelur', 'Telur Ayam Ras', 'Daging Itik'];
const KATEGORI_PDAM = ['Sosial', 'Rumah Tangga', 'Instansi Pemerintah', 'Niaga', 'Industri', 'Khusus', 'Lainnya'];

const matriks = (opsi) => ({ bentuk: 'matriks', periode: 'tahunan', matriks: { agregasi: 'jumlah', orientasi: 'kolom', nilaiMin: 0, ...opsi } });
const pesertaDidikKemenag = (kode, jenjang) => ({
  kode,
  nama: `Peserta Didik ${jenjang} (Kemenag)`,
  deskripsi: `Jumlah peserta didik ${jenjang} menurut kecamatan dan jenis kelamin, per triwulan.`,
  opdIds: ['opd-25'],
  ...matriks({
    waktu: 'triwulanan', judulVariabel: 'Kecamatan', rincian: [{ label: 'Laki-laki' }, { label: 'Perempuan' }],
    jumlahRincian: true, totalVariabel: true, variabel: daftarV(KECAMATAN, 'Orang')
  })
});

export const DEFINISI = [
  {
    kode: 'BPJSTK-BULANAN',
    nama: 'Klaim, Peserta, dan Iuran BPJS Ketenagakerjaan',
    deskripsi: 'Pembayaran klaim per program jaminan, jumlah peserta per segmen, dan iuran yang dibayarkan peserta setiap bulan.',
    opdIds: ['opd-24'],
    ...matriks({
      waktu: 'bulanan', subtotalTriwulan: true, totalPerKelompok: true, judulVariabel: 'Jenis Data',
      variabel: [
        ...daftarV(['Jaminan Kecelakaan Kerja', 'Jaminan Hari Tua', 'Jaminan Pensiun', 'Jaminan Kematian'], '', 'Pembayaran Klaim'),
        ...daftarV(['Penerima Upah', 'Bukan Penerima Upah', 'Jasa Konstruksi', 'Pekerja Migran'], '', 'Jumlah Peserta'),
        v('Iuran yang dibayarkan peserta', '', 'Iuran')
      ]
    })
  },
  {
    kode: 'DINKES-KUNJUNGAN-PKM',
    nama: 'Kunjungan Puskesmas dan FKTP',
    deskripsi: 'Jumlah kunjungan rawat jalan, rawat inap, dan rujukan per puskesmas setiap bulan.',
    opdIds: ['opd-4'],
    ...matriks({
      waktu: 'bulanan', judulVariabel: 'Puskesmas/FKTP', totalVariabel: true,
      rincian: [{ label: 'Rawat Jalan' }, { label: 'Rawat Inap' }, { label: 'Rujukan' }],
      variabel: daftarV(['Ladang Panjang', 'Simpati', 'Kumpulan', 'Bonjol', 'Lubuk Sikaping', 'Sundatar', 'Pegang Baru', 'Kuamang',
        'Tapus', 'Lansat Kadap', 'Rao', 'Koto Rajo', 'Pintu Padang', 'Silayang', 'Cubadak', 'Simpang Tonang'], 'Kunjungan')
    })
  },
  {
    kode: 'DISDIK-PESERTA-DIDIK',
    nama: 'Peserta Didik per Satuan Pendidikan',
    deskripsi: 'Daftar satuan pendidikan (KB, TK, TPA, SD, SMP) beserta jumlah peserta didik laki-laki dan perempuan.',
    opdIds: ['opd-3'],
    bentuk: 'daftar',
    periode: 'triwulanan',
    kolom: [
      { kode: 'nama_satuan', label: 'Nama Satuan Pendidikan', tipe: 'teks', wajib: true, nilaiMaks: 150, kunciUnik: true },
      { kode: 'bentuk', label: 'Bentuk Pendidikan', tipe: 'pilihan', wajib: true, opsi: ['KB', 'TK', 'TPA', 'SD', 'SMP'], kunciUnik: true },
      { kode: 'kecamatan', label: 'Kecamatan', tipe: 'pilihan', wajib: true, opsi: KECAMATAN, kunciUnik: true },
      { kode: 'pd_l', label: 'Peserta Didik Laki-laki', tipe: 'bulat', wajib: true, nilaiMin: 0, satuan: 'orang', dijumlah: true },
      { kode: 'pd_p', label: 'Peserta Didik Perempuan', tipe: 'bulat', wajib: true, nilaiMin: 0, satuan: 'orang', dijumlah: true }
    ]
  },
  {
    kode: 'DISDIK-BIAYA',
    nama: 'Biaya Pendidikan per Orang (Dinas Pendidikan)',
    deskripsi: 'Rata-rata biaya pendidikan per orang per bulan menurut jenjang.',
    opdIds: ['opd-3'],
    ...matriks({
      waktu: 'tahunan', judulVariabel: 'Jenjang Pendidikan',
      variabel: daftarV(['Kelompok Bermain/TK', 'Sekolah Dasar Swasta', 'SMP Swasta', 'SMA Swasta'], 'Rp/Orang/Bulan')
    })
  },
  {
    kode: 'DISPARPORA-WISATAWAN',
    nama: 'Kunjungan Wisatawan Equator Bonjol dan Rimbo Panti',
    deskripsi: 'Kunjungan wisatawan mancanegara dan nusantara ke Rimbo Panti, Museum, dan Planetarium setiap bulan.',
    opdIds: ['opd-9'],
    ...matriks({
      waktu: 'bulanan', orientasi: 'baris', subtotalTriwulan: true, totalTahun: true, totalVariabel: true, jumlahRincian: true,
      rincian: [{ label: 'Rimbo Panti' }, { label: 'Museum' }, { label: 'Planetarium' }],
      variabel: daftarV(['Wisatawan Mancanegara', 'Wisatawan Nusantara'], 'Orang')
    })
  },
  {
    kode: 'DPMPTSP-REALISASI',
    nama: 'Realisasi Investasi Non UMK',
    deskripsi: 'Rekap Laporan Kegiatan Penanaman Modal (LKPM) non UMK per triwulan menurut status PMDN dan PMA.',
    opdIds: ['opd-16'],
    ...matriks({
      waktu: 'triwulanan', totalTahun: true, jumlahRincian: true,
      rincian: [{ label: 'PMDN' }, { label: 'PMA' }],
      variabel: [
        v('Realisasi investasi', 'Rupiah'),
        v('Jumlah KBLI yang dilaporkan', 'KBLI'),
        v('Jumlah perusahaan/pelaku usaha yang melapor', 'Unit'),
        v('Jumlah realisasi tenaga kerja', 'Orang')
      ]
    })
  },
  {
    kode: 'DPMPTSP-LKPM-NONUMK',
    nama: 'Daftar Laporan Kegiatan Penanaman Modal Non UMK',
    deskripsi: 'Daftar pelaku usaha PMDN dan PMA yang menyampaikan LKPM per triwulan.',
    opdIds: ['opd-16'],
    bentuk: 'daftar',
    periode: 'triwulanan',
    kolom: [
      { kode: 'no_laporan', label: 'No Laporan', tipe: 'teks', wajib: true, nilaiMaks: 30 },
      { kode: 'tanggal_laporan', label: 'Tanggal Laporan', tipe: 'tanggal', wajib: true },
      { kode: 'nama_pelaku_usaha', label: 'Nama Pelaku Usaha', tipe: 'teks', wajib: true, nilaiMaks: 200 },
      { kode: 'no_kode_proyek', label: 'No Kode Proyek', tipe: 'teks', nilaiMaks: 40 },
      { kode: 'kbli', label: 'KBLI', tipe: 'teks', pola: '^\\d{5}$', keterangan: 'Lima digit kode KBLI.' },
      { kode: 'rincian_kbli', label: 'Rincian KBLI', tipe: 'teks', nilaiMaks: 300 },
      { kode: 'status_pm', label: 'Status PM', tipe: 'pilihan', wajib: true, opsi: ['PMDN', 'PMA'] },
      { kode: 'alamat', label: 'Alamat', tipe: 'teks', nilaiMaks: 300 },
      { kode: 'kelurahan', label: 'Kelurahan/Nagari', tipe: 'teks', nilaiMaks: 100 },
      { kode: 'kecamatan', label: 'Kecamatan', tipe: 'teks', nilaiMaks: 100 },
      { kode: 'kewenangan', label: 'Kewenangan', tipe: 'pilihan', opsi: ['Bupati/Walikota', 'Gubernur', 'Menteri/Kepala Badan'] },
      { kode: 'tahap_laporan', label: 'Tahap Laporan', tipe: 'pilihan', opsi: ['Konstruksi', 'Produksi'] },
      { kode: 'status_laporan', label: 'Status Laporan', tipe: 'pilihan', opsi: ['Disetujui', 'Perlu Perbaikan'] },
      { kode: 'modal_tetap', label: 'Tambahan Modal Tetap Realisasi', tipe: 'angka', nilaiMin: 0, satuan: 'Rp', dijumlah: true },
      { kode: 'penjelasan_modal', label: 'Penjelasan Modal Tetap', tipe: 'teks', nilaiMaks: 500 },
      { kode: 'tki', label: 'Realisasi TKI', tipe: 'bulat', nilaiMin: 0, satuan: 'orang', dijumlah: true },
      { kode: 'tka', label: 'Realisasi TKA', tipe: 'bulat', nilaiMin: 0, satuan: 'orang', dijumlah: true },
      { kode: 'catatan', label: 'Catatan Permasalahan Perusahaan', tipe: 'teks', nilaiMaks: 500 }
    ]
  },
  {
    kode: 'DPMPTSP-LKPM-UMK',
    nama: 'Daftar Laporan Kegiatan Usaha Mikro dan Kecil',
    deskripsi: 'Daftar LKPM pelaku usaha mikro dan kecil per semester.',
    opdIds: ['opd-16'],
    bentuk: 'daftar',
    periode: 'tahunan',
    kolom: [
      { kode: 'id_laporan', label: 'ID Laporan', tipe: 'teks', wajib: true, nilaiMaks: 30 },
      { kode: 'periode_laporan', label: 'Periode Laporan', tipe: 'pilihan', wajib: true, opsi: ['Semester I', 'Semester II'] },
      { kode: 'tanggal_laporan', label: 'Tanggal Laporan', tipe: 'tanggal', wajib: true },
      { kode: 'nama_pelaku_usaha', label: 'Nama Pelaku Usaha', tipe: 'teks', wajib: true, nilaiMaks: 200 },
      { kode: 'nib', label: 'Nomor Induk Berusaha', tipe: 'teks', nilaiMaks: 20 },
      { kode: 'no_kode_proyek', label: 'No Kode Proyek', tipe: 'teks', nilaiMaks: 40 },
      { kode: 'skala_risiko', label: 'Skala Risiko', tipe: 'pilihan', opsi: ['Rendah', 'Menengah Rendah', 'Menengah Tinggi', 'Tinggi'] },
      { kode: 'kbli', label: 'KBLI', tipe: 'teks', nilaiMaks: 300 },
      { kode: 'modal_tetap', label: 'Modal Tetap Periode Pelaporan', tipe: 'angka', nilaiMin: 0, satuan: 'Rp', dijumlah: true },
      { kode: 'modal_kerja', label: 'Modal Kerja Periode Pelaporan', tipe: 'angka', nilaiMin: 0, satuan: 'Rp', dijumlah: true },
      { kode: 'tki_l', label: 'Tambahan TKI Laki-laki', tipe: 'bulat', nilaiMin: 0, satuan: 'orang', dijumlah: true },
      { kode: 'tki_p', label: 'Tambahan TKI Perempuan', tipe: 'bulat', nilaiMin: 0, satuan: 'orang', dijumlah: true },
      { kode: 'alamat', label: 'Alamat', tipe: 'teks', nilaiMaks: 300 },
      { kode: 'kelurahan', label: 'Kelurahan/Nagari', tipe: 'teks', nilaiMaks: 100 },
      { kode: 'kecamatan', label: 'Kecamatan', tipe: 'teks', nilaiMaks: 100 },
      { kode: 'status_laporan', label: 'Status Laporan', tipe: 'teks', nilaiMaks: 50 },
      { kode: 'catatan', label: 'Catatan Permasalahan Perusahaan', tipe: 'teks', nilaiMaks: 500 }
    ]
  },
  {
    kode: 'PERIKANAN-PRODUKSI',
    nama: 'Produksi Perikanan per Jenis Ikan',
    deskripsi: 'Produksi perikanan budidaya dan tangkap per jenis ikan setiap bulan.',
    opdIds: ['opd-12'],
    ...matriks({
      waktu: 'bulanan', subtotalTriwulan: true, totalVariabel: true, judulVariabel: 'Jenis Ikan',
      variabel: [...daftarV(IKAN_BUDIDAYA, 'Ton', 'Perikanan Budidaya'), ...daftarV(IKAN_TANGKAP, 'Ton', 'Perikanan Tangkap')]
    })
  },
  {
    kode: 'PERIKANAN-HARGA',
    nama: 'Harga Perikanan per Jenis Ikan',
    deskripsi: 'Harga ikan budidaya dan tangkap setiap bulan; total triwulan berupa rata-rata.',
    opdIds: ['opd-12'],
    ...matriks({
      waktu: 'bulanan', agregasi: 'rata', subtotalTriwulan: true, totalVariabel: true, judulVariabel: 'Jenis Ikan',
      variabel: [...daftarV(IKAN_BUDIDAYA, 'Rp/Ton', 'Perikanan Budidaya'), ...daftarV(IKAN_TANGKAP, 'Rp/Ton', 'Perikanan Tangkap')]
    })
  },
  {
    kode: 'PERTANIAN-PRODUKSI-TERNAK',
    nama: 'Produksi Komoditi Peternakan',
    deskripsi: 'Produksi daging dan telur setiap bulan.',
    opdIds: ['opd-8'],
    ...matriks({
      waktu: 'bulanan', subtotalTriwulan: true, judulVariabel: 'Komoditi',
      variabel: daftarV(KOMODITI_TERNAK.map((k) => `Produksi ${k}`), 'Kg')
    })
  },
  {
    kode: 'PERTANIAN-HARGA-TERNAK',
    nama: 'Harga Komoditi Peternakan',
    deskripsi: 'Harga daging dan telur setiap bulan; kolom triwulan berupa rata-rata.',
    opdIds: ['opd-8'],
    ...matriks({
      waktu: 'bulanan', agregasi: 'rata', subtotalTriwulan: true, judulVariabel: 'Komoditi',
      variabel: daftarV(KOMODITI_TERNAK, 'Rp/Kg')
    })
  },
  {
    kode: 'PERTANIAN-POPULASI-TERNAK',
    nama: 'Populasi Ternak Belum Menghasilkan',
    deskripsi: 'Populasi ternak menurut jenis hewan per triwulan.',
    opdIds: ['opd-8'],
    ...matriks({
      waktu: 'triwulanan', judulVariabel: 'Jenis Hewan',
      variabel: daftarV(['Sapi Perah', 'Sapi Potong', 'Kuda', 'Kerbau', 'Kambing', 'Domba', 'Babi', 'Ayam Buras', 'Ayam Ras Petelur',
        'Itik', 'Itik Manila', 'Kelinci', 'Puyuh', 'Merpati'], 'Ekor')
    })
  },
  pesertaDidikKemenag('KEMENAG-PD-RA', 'Raudhatul Athfal (RA)'),
  pesertaDidikKemenag('KEMENAG-PD-MI-MTS', 'MIN/MIS/MTsS/MTsN'),
  pesertaDidikKemenag('KEMENAG-PD-MA', 'MAN/MAS'),
  pesertaDidikKemenag('KEMENAG-PD-PESANTREN', 'Pesantren dan Diniyah'),
  {
    kode: 'KEMENAG-BIAYA',
    nama: 'Biaya Pendidikan per Orang (Kemenag)',
    deskripsi: 'Rata-rata biaya pendidikan per orang per bulan menurut jenjang di bawah Kementerian Agama.',
    opdIds: ['opd-25'],
    ...matriks({
      waktu: 'tahunan', judulVariabel: 'Jenjang Pendidikan',
      variabel: daftarV(['Raudatul Athfal (RA)/Bustanul Athfal (BA)', 'Madrasah Ibtidaiyah (MI) Swasta', 'Madrasah Tsanawiyah (MTs) Swasta',
        'Madrasah Aliyah (MA) Swasta', 'Pondok Pesantren', 'Madrasah Diniyah', "Taman Pendidikan Qur'an"], 'Rp/Orang/Bulan')
    })
  },
  {
    kode: 'PDAM-AIR-BERSIH',
    nama: 'Survei Triwulan Perusahaan Air Bersih',
    deskripsi: 'Produksi air bersih serta volume dan nilai air yang disalurkan menurut kategori pelanggan setiap bulan.',
    opdIds: ['opd-26'],
    ...matriks({
      waktu: 'bulanan', totalPerKelompok: true,
      variabel: [
        v('Produksi air bersih', 'M3', 'Produksi'),
        ...daftarV(KATEGORI_PDAM, 'M3', 'Volume air bersih yang disalurkan'),
        ...daftarV(KATEGORI_PDAM, 'Rp', 'Nilai air bersih yang disalurkan')
      ]
    })
  },
  {
    kode: 'PTPOS-OUTPUT',
    nama: 'Output Keuangan PT Pos Lubuk Sikaping',
    deskripsi: 'Output pengiriman paket dan berat paket terkirim per triwulan.',
    opdIds: ['opd-27'],
    ...matriks({
      waktu: 'triwulanan', judulVariabel: 'Produk',
      variabel: [v('Pengiriman paket (output pengiriman paket)', 'Rupiah'), v('Jumlah paket terkirim (total berat paket)', 'Kg')]
    })
  },
  {
    kode: 'RSI-PASIEN',
    nama: 'Kunjungan Pasien RSI Ibnu Sina Panti',
    deskripsi: 'Jumlah pasien rawat inap, rawat jalan, dan IGD setiap bulan.',
    opdIds: ['opd-28'],
    ...matriks({
      waktu: 'bulanan', subtotalTriwulan: true, totalVariabel: true, judulVariabel: 'Jenis Output',
      variabel: daftarV(['Pasien Rawat Inap', 'Pasien Rawat Jalan', 'IGD'], 'Orang')
    })
  },
  {
    kode: 'RSI-TENAGA',
    nama: 'Tenaga Kesehatan RSI Ibnu Sina Panti',
    deskripsi: 'Jumlah tenaga kesehatan ASN dan non ASN per triwulan.',
    opdIds: ['opd-28'],
    ...matriks({
      waktu: 'triwulanan', totalVariabel: true, judulVariabel: 'Tenaga Kesehatan',
      rincian: [{ label: 'ASN' }, { label: 'Non ASN' }],
      variabel: daftarV(['Dokter Spesialis', 'Dokter Umum', 'Perawat', 'Bidan', 'Farmasi', 'Kesehatan Masyarakat', 'Kesehatan Lingkungan',
        'Gizi', 'Fisioterapi', 'Teknis Medik', 'Teknik Biomedika'], 'Orang')
    })
  },
  {
    kode: 'RSI-PENDAPATAN',
    nama: 'Pendapatan Pelayanan RSI Ibnu Sina Panti',
    deskripsi: 'Pendapatan pelayanan menurut jenis layanan dan sumber pembayaran per triwulan.',
    opdIds: ['opd-28'],
    ...matriks({
      waktu: 'triwulanan', judulVariabel: 'Pelayanan',
      rincian: [{ label: 'BPJS' }, { label: 'Umum' }],
      variabel: daftarV(['Rawat Jalan', 'IGD', 'Rawat Inap', 'Rawat Intensif', 'Rawat Khusus', 'Administrasi', 'Layanan lain RS'], 'Rupiah')
    })
  },
  {
    kode: 'RSUD-KUNJUNGAN',
    nama: 'Kunjungan Pasien BPJS dan Umum RSUD Tuanku Imam Bonjol',
    deskripsi: 'Kunjungan rawat jalan, rawat inap, dan UGD setiap bulan.',
    opdIds: ['opd-29'],
    ...matriks({
      waktu: 'bulanan', orientasi: 'baris', subtotalTriwulan: true, totalVariabel: true,
      variabel: daftarV(['Rawat Jalan', 'Rawat Inap', 'UGD'], 'Kunjungan')
    })
  }
];

// Pemetaan file referensi ke instansi untuk impor unggah langsung.
export const FILE_REFERENSI = {
  'BPJS Ketenagakerjaan.xlsx': { opdId: 'opd-24', judul: 'Lampiran Permintaan Data BPJS Ketenagakerjaan', periode: 'Bulanan 2025-2026' },
  'Dina Pendidikan.xlsx': { opdId: 'opd-3', judul: 'Peserta Didik dan Biaya Pendidikan', periode: 'Triwulan III', tahun: 2026 },
  'Dinas Kesehatan.xlsx': { opdId: 'opd-4', judul: 'Kunjungan Puskesmas/FKTP', periode: 'Bulanan 2025-2026' },
  'Dinas Pemuda Olah Raga.xlsx': { opdId: 'opd-9', judul: 'Kunjungan Wisatawan Equator Bonjol dan Rimbo Panti', periode: 'Bulanan', tahun: 2026 },
  'Dinas Penanaman Modal dan Pelayanan Terpadu Satu Pintu.xlsx': { opdId: 'opd-16', judul: 'Realisasi Investasi (LKPM)', periode: 'Triwulan I-III', tahun: 2026 },
  'Dinas Perikanan.xlsx': { opdId: 'opd-12', judul: 'Produksi dan Harga Perikanan per Jenis Ikan', periode: 'Bulanan', tahun: 2026 },
  'Dinas Pertanian.xlsx': { opdId: 'opd-8', judul: 'Produksi, Harga, dan Populasi Ternak', periode: 'Bulanan', tahun: 2026 },
  'Kemenag.xlsx': { opdId: 'opd-25', judul: 'Peserta Didik dan Biaya Pendidikan Kemenag', periode: 'Triwulanan', tahun: 2026 },
  'PDAM.xlsx': { opdId: 'opd-26', judul: 'Survei Triwulan Perusahaan Air Bersih', periode: 'Bulanan', tahun: 2026 },
  'PT POS.xlsx': { opdId: 'opd-27', judul: 'Output Keuangan PT Pos Lubuk Sikaping', periode: 'Triwulanan', tahun: 2026 },
  'RSI Ibuni Sina Panti Yarsi Sumbar.xlsx': { opdId: 'opd-28', judul: 'Pasien, Tenaga Kesehatan, dan Pendapatan RSI Ibnu Sina', periode: 'Bulanan dan Triwulanan', tahun: 2026 },
  'RSUD Tuanku Imam Bonjol.xlsx': { opdId: 'opd-29', judul: 'Kunjungan Pasien BPJS dan Umum', periode: 'Bulanan 2025-2026' }
};
