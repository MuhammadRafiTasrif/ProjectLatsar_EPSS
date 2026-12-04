import { supabase } from '../lib/supabaseClient';
import { modeLihat, PESAN_LIHAT } from '../utils/modeLihat';

// Token opsional: tamu tetap bisa membaca daftar feedback.
async function token() {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token || null;
}

async function panggil(aksi, body) {
  if (body && modeLihat()) throw new Error(PESAN_LIHAT);
  const t = await token();
  if (body && !t) throw new Error('Sesi login habis. Silakan login ulang.');
  const res = await fetch(`/api/feedback?aksi=${aksi}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(t ? { Authorization: `Bearer ${t}` } : {}),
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

export const feedbackApi = {
  daftar: () => panggil('daftar').then((r) => r.feedback),
  kirim: (data) => panggil('kirim', data).then((r) => r.feedback),
  balas: (id, balasan) => panggil('balas', { id, balasan }).then((r) => r.feedback),
  hapus: (id) => panggil('hapus', { id })
};
