import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { modeLihat, PESAN_LIHAT } from '../utils/modeLihat';

// Setiap baris tabel users punya akun Supabase Auth dengan email buatan dari id-nya.
// Pengguna tetap login memakai username/NIP; email ini tidak pernah ditampilkan.
export const DOMAIN_AKUN = 'akun.simponitas.id';
export const emailAkun = (userId) => `${String(userId).toLowerCase()}@${DOMAIN_AKUN}`;

const KUNCI_SESI = 'simponitas_auth';

const lolosPola = (t) => t.replace(/[\\%_]/g, (c) => `\\${c}`);

const barisKePengguna = (u) => ({
  id: u.id,
  nip: u.nip,
  nama: u.nama,
  email: u.email || '',
  instansi: u.instansi || '',
  opdId: u.opd_id || '',
  roleId: u.role_id || ''
});

async function cariBaris(identitas) {
  const kunci = lolosPola(identitas.trim());
  const kolom = 'id, nip, nama, email, instansi, opd_id, role_id, status';
  const lewatNip = await supabase.from('users').select(kolom).ilike('nip', kunci).limit(2);
  if (lewatNip.error) throw new Error('Server tidak dapat dihubungi. Periksa koneksi internet lalu coba lagi.');
  if (lewatNip.data.length) return lewatNip.data[0];
  if (!identitas.includes('@')) return null;
  const lewatEmail = await supabase.from('users').select(kolom).ilike('email', kunci).limit(2);
  if (lewatEmail.error) throw new Error('Server tidak dapat dihubungi. Periksa koneksi internet lalu coba lagi.');
  return lewatEmail.data[0] || null;
}

const GAGAL = 'Username atau kata sandi salah.';

export async function masuk(identitas, sandi) {
  if (!isSupabaseConfigured) throw new Error('Aplikasi belum terhubung ke database.');
  const baris = await cariBaris(identitas);
  if (!baris) throw new Error(GAGAL);
  if (baris.status === 'Nonaktif') throw new Error('Akun ini dinonaktifkan. Hubungi admin BPS.');
  const { error } = await supabase.auth.signInWithPassword({ email: emailAkun(baris.id), password: sandi });
  if (error) {
    if (/fetch|network/i.test(error.message)) throw new Error('Server tidak dapat dihubungi. Periksa koneksi internet lalu coba lagi.');
    throw new Error(GAGAL);
  }
  return barisKePengguna(baris);
}

export async function keluar() {
  try { sessionStorage.removeItem(KUNCI_SESI); } catch { /* abaikan */ }
  if (isSupabaseConfigured) await supabase.auth.signOut().catch(() => {});
}

export async function adaSesiAuth() {
  if (!isSupabaseConfigured) return false;
  const { data } = await supabase.auth.getSession();
  return Boolean(data.session);
}

// Sandi lama diperiksa ulang supaya orang lain yang memakai komputer yang sama tidak bisa menggantinya.
export async function gantiSandi(userId, sandiLama, sandiBaru) {
  if (modeLihat()) throw new Error(PESAN_LIHAT);
  const cek = await supabase.auth.signInWithPassword({ email: emailAkun(userId), password: sandiLama });
  if (cek.error) throw new Error('Kata sandi lama salah.');
  const { error } = await supabase.auth.updateUser({ password: sandiBaru });
  if (error) {
    if (/different from the old/i.test(error.message)) throw new Error('Kata sandi baru harus berbeda dari yang lama.');
    if (/weak|short|at least/i.test(error.message)) throw new Error('Kata sandi baru terlalu lemah. Pakai minimal 8 karakter.');
    throw new Error('Kata sandi gagal diubah. Coba lagi.');
  }
}

// Dipakai admin di Manajemen Pengguna untuk membuat atau mengganti sandi akun lain.
export async function aturSandiPengguna(userId, sandi) {
  if (modeLihat()) throw new Error(PESAN_LIHAT);
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sesi login habis. Silakan login ulang.');
  const res = await fetch('/api/akun?aksi=atur-sandi', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ userId, sandi })
  });
  const isi = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(isi.pesan || 'Kata sandi gagal disimpan.');
  return isi;
}
