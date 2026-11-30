// Feedback layanan: siapa pun boleh membaca (termasuk tamu tanpa login),
// akun OPD boleh mengirim dan menghapus miliknya, admin BPS boleh menanggapi dan menghapus.
import { GalatApi, db } from './_lib/aliranOpd/dasar.js';
import { idDariEmail } from './_lib/akun.js';

const PERAN_ADMIN = ['role-admin'];
const PERAN_OPD = ['role-produsen-opd', 'role-walidata-opd'];
const KATEGORI = ['pembinaan', 'aplikasi', 'data', 'lainnya'];
const JEDA_KIRIM_MS = 60 * 1000;

const cek = ({ data, error }, pesan = 'Gagal mengakses database.') => {
  if (error) {
    console.error('[feedback]', pesan, error);
    if (error.code === '42P01' || error.code === 'PGRST205') {
      throw new GalatApi(503, 'Tabel feedback belum dibuat. Jalankan supabase/migrations/20261202_feedback.sql di Supabase.');
    }
    throw new GalatApi(500, pesan);
  }
  return data;
};

async function bacaBody(req) {
  if (req.body !== undefined) {
    return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  }
  const potongan = [];
  for await (const p of req) potongan.push(p);
  const isi = Buffer.concat(potongan).toString('utf8');
  return isi ? JSON.parse(isi) : {};
}

function kirim(res, status, isi) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(isi));
}

async function penggunaMasuk(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) throw new GalatApi(401, 'Silakan login dulu.');
  const { data, error } = await db().auth.getUser(token);
  if (error || !data?.user) throw new GalatApi(401, 'Sesi login habis. Silakan login ulang.');
  const userId = idDariEmail(data.user.email);
  const { data: u } = userId
    ? await db().from('users').select('id, role_id, opd_id, status').eq('id', userId).maybeSingle()
    : { data: null };
  if (!u || u.status === 'Nonaktif') throw new GalatApi(403, 'Akun tidak dikenal atau nonaktif.');
  return { id: u.id, admin: PERAN_ADMIN.includes(u.role_id), opd: PERAN_OPD.includes(u.role_id), opdId: u.opd_id || '' };
}

const teks = (v, maks) => String(v ?? '').trim().slice(0, maks);

async function namaOpd() {
  const baris = cek(await db().from('opd').select('id, nama'));
  return new Map(baris.map((o) => [o.id, o.nama]));
}

// user_id tidak dikirim ke klien; cukup penanda apakah feedback ini milik pengguna yang bertanya.
const keBaris = (r, opd, penanyaId) => ({
  id: r.id,
  opdId: r.opd_id,
  opdNama: opd.get(r.opd_id) || 'OPD',
  kategori: r.kategori,
  rating: r.rating,
  pesan: r.pesan,
  balasan: r.balasan || '',
  dibalasPada: r.dibalas_pada,
  dibuatPada: r.created_at,
  milikSaya: Boolean(penanyaId) && r.user_id === penanyaId
});

async function ambil(id) {
  const r = cek(await db().from('feedback').select('*').eq('id', id).maybeSingle());
  if (!r) throw new GalatApi(404, 'Feedback tidak ditemukan.');
  return r;
}

const AKSI = {
  async daftar(req) {
    // Login tidak wajib; bila ada token yang sah, tandai feedback milik penanya.
    let penanyaId = null;
    if (req.headers.authorization) penanyaId = (await penggunaMasuk(req).catch(() => null))?.id || null;
    const [baris, opd] = await Promise.all([
      db().from('feedback').select('*').order('created_at', { ascending: false }).limit(1000).then(cek),
      namaOpd()
    ]);
    return { feedback: baris.map((r) => keBaris(r, opd, penanyaId)) };
  },

  async kirim(req) {
    const p = await penggunaMasuk(req);
    if (!p.opd || !p.opdId) throw new GalatApi(403, 'Feedback hanya bisa dikirim dari akun OPD.');
    const body = await bacaBody(req).catch(() => { throw new GalatApi(400, 'Isi permintaan tidak valid.'); });
    const rating = Number(body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new GalatApi(422, 'Pilih penilaian bintang 1 sampai 5.');
    if (!KATEGORI.includes(body.kategori)) throw new GalatApi(422, 'Pilih topik feedback.');
    const pesan = teks(body.pesan, 2000);
    if (pesan.length < 10) throw new GalatApi(422, 'Tulis feedback minimal 10 karakter.');

    const terakhir = cek(await db().from('feedback').select('created_at').eq('user_id', p.id)
      .order('created_at', { ascending: false }).limit(1));
    if (terakhir[0] && Date.now() - new Date(terakhir[0].created_at).getTime() < JEDA_KIRIM_MS) {
      throw new GalatApi(429, 'Tunggu sebentar sebelum mengirim feedback lagi.');
    }

    const r = cek(await db().from('feedback').insert({
      user_id: p.id, opd_id: p.opdId, kategori: body.kategori, rating, pesan
    }).select('*').single(), 'Feedback gagal dikirim.');
    return { feedback: keBaris(r, await namaOpd(), p.id) };
  },

  async balas(req) {
    const p = await penggunaMasuk(req);
    if (!p.admin) throw new GalatApi(403, 'Hanya admin yang boleh menanggapi feedback.');
    const body = await bacaBody(req).catch(() => ({}));
    await ambil(teks(body.id, 64));
    const balasan = teks(body.balasan, 2000);
    const r = cek(await db().from('feedback').update({
      balasan,
      dibalas_oleh: balasan ? p.id : null,
      dibalas_pada: balasan ? new Date().toISOString() : null
    }).eq('id', teks(body.id, 64)).select('*').single(), 'Tanggapan gagal disimpan.');
    return { feedback: keBaris(r, await namaOpd(), p.id) };
  },

  async hapus(req) {
    const p = await penggunaMasuk(req);
    const body = await bacaBody(req).catch(() => ({}));
    const r = await ambil(teks(body.id, 64));
    if (!p.admin && r.user_id !== p.id) throw new GalatApi(403, 'Anda hanya boleh menghapus feedback sendiri.');
    cek(await db().from('feedback').delete().eq('id', r.id), 'Feedback gagal dihapus.');
    return { ok: true };
  }
};

export default async function handler(req, res) {
  try {
    const aksi = new URL(req.url, 'http://localhost').searchParams.get('aksi');
    const fungsi = Object.hasOwn(AKSI, aksi) ? AKSI[aksi] : null;
    if (!fungsi) throw new GalatApi(404, 'Aksi tidak dikenal.');
    if (aksi !== 'daftar' && req.method !== 'POST') throw new GalatApi(405, 'Gunakan metode POST.');
    kirim(res, 200, await fungsi(req));
  } catch (e) {
    const status = e instanceof GalatApi ? e.status : 500;
    if (status === 500) console.error('[feedback]', e);
    kirim(res, status, { pesan: status === 500 ? 'Galat server. Coba lagi.' : e.message });
  }
}
