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
  const res = await fetch(`/api/reviu?${q}`, {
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

export const reviuApi = {
  daftar: () => panggil('daftar').then((r) => r.reviu),
  simpan: (data) => panggil('simpan', { body: data }).then((r) => r.reviu),
  hapus: (pembinaanId) => panggil('hapus', { body: { pembinaanId } }),

  // Unggah langsung ke Storage lewat URL bertanda tangan dari server; mengembalikan path berkas.
  async unggahBukti(pembinaanId, file) {
    const siap = await panggil('siapkan-unggah', { body: { pembinaanId, tipe: file.type, ukuran: file.size } });
    const { error } = await supabase.storage.from(siap.bucket).uploadToSignedUrl(siap.path, siap.token, file, {
      contentType: file.type
    });
    if (error) throw new Error('Berkas gagal diunggah. Coba lagi.');
    return siap.path;
  },

  async bukaBukti(pembinaanId, path) {
    const { url } = await panggil('unduh', { params: { pembinaanId, path } });
    // Tautan unduhan (bukan jendela baru), supaya tidak diblokir browser setelah menunggu server.
    const a = document.createElement('a');
    a.href = url;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
};
