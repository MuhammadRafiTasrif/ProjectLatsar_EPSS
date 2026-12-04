import { beriPesan } from './pesan';

// Akun pratinjau melihat semua tampilan admin, tapi tidak boleh mengubah data apa pun.
// Penjaga ini dipasang di setiap jalur tulis (Supabase langsung dan API) di sisi browser.
export const PERAN_PRATINJAU = 'role-pratinjau';
export const PESAN_LIHAT = 'Akun pratinjau hanya bisa melihat. Perubahan tidak disimpan.';

let aktif = false;

export const aturModeLihat = (nilai) => { aktif = Boolean(nilai); };
export const modeLihat = () => aktif;

export function tolakJikaLihat() {
  if (!aktif) return false;
  beriPesan(PESAN_LIHAT, 'galat');
  return true;
}
