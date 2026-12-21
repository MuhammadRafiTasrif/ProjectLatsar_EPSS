import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { modeLihat, PESAN_LIHAT } from '../utils/modeLihat';

const PESAN_TABEL = 'Data Pertumbuhan Ekonomi belum bisa dimuat. Admin perlu menjalankan migrasi database 20261221_pertumbuhan_ekonomi.sql.';

async function tulis(aksi, body) {
  if (modeLihat()) throw new Error(PESAN_LIHAT);
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sesi login habis. Silakan login ulang.');
  const res = await fetch(`/api/pdrb?aksi=${encodeURIComponent(aksi)}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }).catch(() => {
    throw new Error('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.');
  });
  const isi = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(isi.pesan || `Permintaan gagal (${res.status}).`);
  return isi;
}

const periksa = ({ data, error }) => {
  if (error) {
    console.error('[pdrb]', error);
    throw new Error(error.code === '42P01' || error.code === 'PGRST205' ? PESAN_TABEL : 'Data Pertumbuhan Ekonomi gagal dimuat. Coba muat ulang halaman.');
  }
  return data;
};

export const pdrbApi = {
  // Unggahan terbaru beserta semua narasi. Mengembalikan { unggahan: null } bila belum ada data.
  async muat() {
    if (!isSupabaseConfigured) throw new Error('Database belum terhubung.');
    const [u, n] = await Promise.all([
      supabase.from('pdrb_unggahan').select('data, nama_file, diunggah_pada').order('diunggah_pada', { ascending: false }).limit(1),
      supabase.from('pdrb_narasi').select('tahun, tw, ringkasan, sektor, status_angka, diperbarui_pada')
    ]);
    const unggahan = periksa(u)[0] || null;
    const narasi = periksa(n) || [];
    return { unggahan, narasi };
  },
  simpanData: (data, namaFile) => tulis('simpan-data', { data, namaFile }),
  simpanNarasi: (isi) => tulis('simpan-narasi', isi).then((r) => r.narasi)
};
