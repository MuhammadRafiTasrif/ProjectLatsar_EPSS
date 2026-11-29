// Aksi akun yang butuh hak server: admin membuat atau mengganti kata sandi pengguna lain.
// Login dan ganti sandi sendiri berjalan langsung lewat Supabase Auth di browser.
import { GalatApi, db } from './_lib/aliranOpd/dasar.js';
import { PANJANG_MIN_SANDI, idDariEmail, pastikanAkun } from './_lib/akun.js';

const PERAN_ADMIN = ['role-admin'];

async function bacaBody(req) {
  if (req.body !== undefined) {
    return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  }
  const potongan = [];
  for await (const p of req) potongan.push(p);
  const teks = Buffer.concat(potongan).toString('utf8');
  return teks ? JSON.parse(teks) : {};
}

function kirim(res, status, isi) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(isi));
}

async function wajibAdmin(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) throw new GalatApi(401, 'Silakan login dulu.');
  const { data, error } = await db().auth.getUser(token);
  if (error || !data?.user) throw new GalatApi(401, 'Sesi login habis. Silakan login ulang.');
  const userId = idDariEmail(data.user.email);
  if (!userId) throw new GalatApi(403, 'Akun tidak dikenal.');
  const { data: baris } = await db().from('users').select('id, role_id, status').eq('id', userId).maybeSingle();
  if (!baris || baris.status === 'Nonaktif' || !PERAN_ADMIN.includes(baris.role_id)) {
    throw new GalatApi(403, 'Hanya admin yang boleh mengatur kata sandi pengguna lain.');
  }
}

export default async function handler(req, res) {
  try {
    const aksi = new URL(req.url, 'http://localhost').searchParams.get('aksi');
    if (aksi !== 'atur-sandi') throw new GalatApi(404, 'Aksi tidak dikenal.');
    if (req.method !== 'POST') throw new GalatApi(405, 'Gunakan metode POST.');
    await wajibAdmin(req);

    let body;
    try { body = await bacaBody(req); } catch { throw new GalatApi(400, 'Isi permintaan tidak valid.'); }
    const userId = String(body.userId || '');
    const sandi = String(body.sandi || '');
    if (!userId) throw new GalatApi(400, 'Pengguna belum dipilih.');
    if (sandi.length < PANJANG_MIN_SANDI) throw new GalatApi(422, `Kata sandi minimal ${PANJANG_MIN_SANDI} karakter.`);

    const { data: target } = await db().from('users').select('id').eq('id', userId).maybeSingle();
    if (!target) throw new GalatApi(404, 'Pengguna tidak ditemukan. Simpan data pengguna dulu.');

    const hasil = await pastikanAkun(db(), userId, sandi, { timpa: true });
    // Pastikan tidak ada sisa sandi teks biasa di tabel users.
    await db().from('users').update({ password: '' }).eq('id', userId);
    kirim(res, 200, { ok: true, status: hasil.status });
  } catch (e) {
    const status = e instanceof GalatApi ? e.status : 500;
    if (status === 500) console.error('[akun]', e);
    kirim(res, status, { pesan: status === 500 ? 'Galat server. Coba lagi.' : e.message });
  }
}
