import { supabase } from '../lib/supabaseClient';
import { modeLihat } from '../utils/modeLihat';

async function panggil(aksi, body) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sesi login habis. Silakan login ulang.');
  const res = await fetch(`/api/notifikasi?aksi=${aksi}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined
  }).catch(() => {
    throw new Error('Tidak dapat terhubung ke server.');
  });
  const isi = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(isi.pesan || `Permintaan gagal (${res.status}).`);
  return isi;
}

export const notifikasiApi = {
  daftar: () => panggil('daftar').then((r) => r.notifikasi),
  // Akun pratinjau tidak menyimpan apa pun; tanda dibaca hanya berlaku di layar.
  baca: (ids) => (modeLihat() || !ids.length ? Promise.resolve() : panggil('baca', { ids }))
};
