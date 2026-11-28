// Status pembinaan dipakai bersama oleh halaman Layanan Pembinaan dan Riwayat Pembinaan.
export const TAHAP = ['Diajukan OPD', 'Disetujui BPS', 'Dilaksanakan', 'Selesai'];

export const INFO_STATUS = {
  'Menunggu Persetujuan': { tahap: 1, kelas: 'rwy-status-tunggu', arti: 'Permohonan OPD sedang ditinjau BPS.' },
  Disetujui: { tahap: 2, kelas: 'rwy-status-setuju', arti: 'Jadwal sudah disetujui, kegiatan belum dilaksanakan.' },
  'Dalam Proses': { tahap: 3, kelas: 'rwy-status-proses', arti: 'Kegiatan sudah berjalan, hasilnya belum dicatat lengkap.' },
  Selesai: { tahap: 4, kelas: 'rwy-status-selesai', arti: 'Kegiatan selesai dan hasilnya sudah dicatat.' }
};

export const PILIHAN_STATUS = [
  { status: 'ALL', label: 'Semua status' },
  { status: 'Menunggu Persetujuan', label: 'Menunggu persetujuan' },
  { status: 'Disetujui', label: 'Dijadwalkan' },
  { status: 'Dalam Proses', label: 'Sedang berjalan' },
  { status: 'Selesai', label: 'Selesai' }
];

export const infoStatus = (s) => INFO_STATUS[s] || INFO_STATUS['Menunggu Persetujuan'];
export const labelStatus = (s) => (s === 'Disetujui' ? 'Dijadwalkan' : s === 'Dalam Proses' ? 'Sedang berjalan' : s);
export const tanggalKegiatan = (it) => (it.tanggalPelaksanaan && it.tanggalPelaksanaan !== '-' ? it.tanggalPelaksanaan : it.tanggalUsulan);
// Teks bawaan "Menunggu ..." diisi saat permohonan dibuat; itu belum termasuk hasil pembinaan.
export const adaNotulen = (it) => Boolean(it.notulen && !/^Menunggu /.test(it.notulen.trim()));
