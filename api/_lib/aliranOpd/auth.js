import { db, cek, GalatApi } from './dasar.js';

// Tanpa hak akses: identitas (peran dan OPD) dikirim halaman lewat header
// X-Adopd-Pengguna dan dipercaya apa adanya. Pembatasan per OPD di server hanya
// menjaga tampilan tetap rapi, bukan pengaman, karena header bisa diubah siapa pun.
export async function penggunaDariPermintaan(req) {
  const mentah = req.headers['x-adopd-pengguna'];
  if (!mentah) throw new GalatApi(400, 'Identitas pengguna tidak terkirim. Muat ulang halaman.');
  let p;
  try {
    p = JSON.parse(Buffer.from(String(mentah), 'base64').toString('utf8'));
  } catch {
    throw new GalatApi(400, 'Identitas pengguna tidak terbaca. Muat ulang halaman.');
  }

  const peran = p.peran === 'admin' || p.peran === 'operator' ? p.peran : null;
  if (!peran) throw new GalatApi(403, 'Peran ini tidak menggunakan Aliran Data Excel.');

  let opdId = null;
  if (peran === 'operator') {
    opdId = String(p.opdId || '');
    if (!opdId) throw new GalatApi(400, 'Pilih OPD terlebih dahulu.');
    const opd = cek(await db().from('opd').select('id').eq('id', opdId).maybeSingle());
    if (!opd) throw new GalatApi(400, 'OPD tidak ditemukan.');
  }

  // id hanya dipakai untuk mencatat pengunggah; abaikan bila tidak ada di tabel users.
  let id = null;
  if (p.id) {
    const u = cek(await db().from('users').select('id').eq('id', String(p.id)).maybeSingle());
    id = u?.id ?? null;
  }
  return { id, nama: String(p.nama || 'Pengguna').slice(0, 120), peran, opdId };
}
