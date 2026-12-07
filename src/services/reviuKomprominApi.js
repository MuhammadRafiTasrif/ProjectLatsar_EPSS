import { supabase } from '../lib/supabaseClient';
import { modeLihat, PESAN_LIHAT } from '../utils/modeLihat';

async function token() {
  const { data } = await supabase.auth.getSession();
  const t = data.session?.access_token;
  if (!t) throw new Error('Sesi login habis. Silakan login ulang.');
  return t;
}

async function panggil(aksi, { params = {}, body } = {}) {
  if (body && modeLihat()) throw new Error(PESAN_LIHAT);
  const q = new URLSearchParams({ aksi, ...params });
  const res = await fetch(`/api/reviu-kompromin?${q}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${await token()}`,
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  }).catch(() => {
    throw new Error('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.');
  });
  const isi = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(isi.pesan || `Permintaan gagal (${res.status}).`);
  return isi;
}

// sasaran: { komprominId, tahun, indikator }
export const reviuKomprominApi = {
  daftar: () => panggil('daftar').then((r) => r.reviu),

  // Unggah PDF langsung ke Storage lewat URL bertanda tangan, lalu catat di tabel reviu.
  async kirimReviu(sasaran, pihak, file, catatan) {
    let path = '';
    if (file) {
      const siap = await panggil('siapkan-unggah', { body: { ...sasaran, pihak, tipe: file.type, ukuran: file.size } });
      const { error } = await supabase.storage.from(siap.bucket).uploadToSignedUrl(siap.path, siap.token, file, {
        contentType: file.type
      });
      if (error) throw new Error('PDF gagal diunggah. Coba lagi.');
      path = siap.path;
    }
    const r = await panggil('simpan-reviu', { body: { ...sasaran, pihak, path, nama: file?.name, catatan } });
    return r.reviu;
  },

  hapusReviu: (sasaran, pihak) => panggil('hapus-reviu', { body: { ...sasaran, pihak } }).then((r) => r.reviu),

  tindakLanjut: (sasaran, status, catatan) =>
    panggil('tindak-lanjut', { body: { ...sasaran, status, catatan } }).then((r) => r.reviu),

  async buka(sasaran, pihak) {
    const { url } = await panggil('unduh', { params: { ...sasaran, pihak } });
    // Tautan unduhan (bukan jendela baru), supaya tidak diblokir browser setelah menunggu server.
    const a = document.createElement('a');
    a.href = url;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
};
