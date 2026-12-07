// Notifikasi di dalam web. Setiap akun hanya menerima notifikasi untuk perannya,
// instansinya (akun OPD), atau dirinya sendiri. Notifikasi dibuat oleh trigger database
// (supabase/migrations/20261208_notifikasi.sql).
import { GalatApi, db } from './_lib/aliranOpd/dasar.js';
import { idDariEmail } from './_lib/akun.js';

const PERAN_OPD = ['role-produsen-opd', 'role-walidata-opd'];
const BATAS = 40;
const HARI = 60;

const cek = ({ data, error }, pesan = 'Gagal mengakses database.') => {
  if (error) {
    console.error('[notifikasi]', pesan, error);
    if (error.code === '42P01' || error.code === 'PGRST205') {
      throw new GalatApi(503, 'Tabel notifikasi belum dibuat. Jalankan supabase/migrations/20261208_notifikasi.sql di Supabase.');
    }
    throw new GalatApi(500, pesan);
  }
  return data;
};

async function bacaBody(req) {
  try {
    if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const potongan = [];
    for await (const p of req) potongan.push(p);
    const teks = Buffer.concat(potongan).toString('utf8');
    return teks ? JSON.parse(teks) : {};
  } catch {
    throw new GalatApi(400, 'Isi permintaan tidak valid.');
  }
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
  return {
    id: u.id,
    // Akun pratinjau melihat apa yang dilihat admin.
    peran: u.role_id === 'role-pratinjau' ? 'role-admin' : u.role_id,
    opdId: PERAN_OPD.includes(u.role_id) && u.opd_id ? u.opd_id : null
  };
}

// Filter PostgREST: cocok bila salah satu sasaran mengarah ke akun ini.
const saringan = (p) => [
  `untuk_peran.cs.{${p.peran}}`,
  `untuk_user.eq.${p.id}`,
  ...(p.opdId ? [`untuk_opd.eq.${p.opdId}`] : [])
].join(',');

async function idTerlihat(p, ids) {
  const baris = cek(await db().from('notifikasi').select('id').or(saringan(p)).in('id', ids));
  return baris.map((b) => b.id);
}

const AKSI = {
  async daftar(req, p) {
    const sejak = new Date(Date.now() - HARI * 864e5).toISOString();
    const daftar = cek(await db().from('notifikasi')
      .select('id, jenis, judul, isi, tab, dibuat')
      .or(saringan(p))
      .gte('dibuat', sejak)
      .order('dibuat', { ascending: false })
      .limit(BATAS));
    const dibaca = daftar.length
      ? new Set(cek(await db().from('notifikasi_baca').select('notifikasi_id')
        .eq('user_id', p.id).in('notifikasi_id', daftar.map((n) => n.id))).map((b) => b.notifikasi_id))
      : new Set();
    return { notifikasi: daftar.map((n) => ({ ...n, dibaca: dibaca.has(n.id) })) };
  },

  // body: { ids: [...] } untuk beberapa notifikasi.
  async baca(req, p) {
    const body = await bacaBody(req);
    const ids = Array.isArray(body.ids) ? body.ids.filter((x) => typeof x === 'string').slice(0, 100) : [];
    if (!ids.length) return { ok: true };
    const boleh = await idTerlihat(p, ids);
    if (boleh.length) {
      cek(await db().from('notifikasi_baca').upsert(boleh.map((id) => ({ notifikasi_id: id, user_id: p.id })),
        { onConflict: 'notifikasi_id,user_id', ignoreDuplicates: true }), 'Gagal menandai notifikasi.');
    }
    return { ok: true };
  }
};

export default async function handler(req, res) {
  try {
    const q = new URL(req.url, 'http://localhost').searchParams;
    const aksi = q.get('aksi');
    const fungsi = Object.hasOwn(AKSI, aksi) ? AKSI[aksi] : null;
    if (!fungsi) throw new GalatApi(404, 'Aksi tidak dikenal.');
    if (aksi !== 'daftar' && req.method !== 'POST') throw new GalatApi(405, 'Gunakan metode POST.');
    const p = await penggunaMasuk(req);
    kirim(res, 200, await fungsi(req, p, q));
  } catch (e) {
    const status = e instanceof GalatApi ? e.status : 500;
    if (status === 500) console.error('[notifikasi]', e);
    kirim(res, status, { pesan: status === 500 ? 'Galat server. Coba lagi.' : e.message });
  }
}
