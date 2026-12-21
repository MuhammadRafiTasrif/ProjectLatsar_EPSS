// Menu Pertumbuhan Ekonomi: admin BPS menyimpan data PDRB hasil bacaan Excel dan narasi per triwulan.
// Membaca tidak lewat sini: tabel pdrb_unggahan dan pdrb_narasi boleh dibaca publik langsung dari Supabase.
import { GalatApi, db } from './_lib/aliranOpd/dasar.js';
import { idDariEmail } from './_lib/akun.js';

const PERAN_ADMIN = ['role-admin', 'role-ketua-tim'];
const POLA_KATEGORI = /^[A-Z](,[A-Z])*$/;
const POLA_KODE = /^([A-Z](,[A-Z])*(\.\d{1,2}(\.[a-z])?)?|PDRB|PDRB_NM)$/;

const cek = ({ data, error }, pesan = 'Gagal mengakses database.') => {
  if (error) {
    console.error('[pdrb]', pesan, error);
    if (error.code === '42P01' || error.code === 'PGRST205') {
      throw new GalatApi(503, 'Tabel Pertumbuhan Ekonomi belum dibuat. Jalankan supabase/migrations/20261221_pertumbuhan_ekonomi.sql di Supabase.');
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

async function adminMasuk(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) throw new GalatApi(401, 'Silakan login dulu.');
  const { data, error } = await db().auth.getUser(token);
  if (error || !data?.user) throw new GalatApi(401, 'Sesi login habis. Silakan login ulang.');
  const userId = idDariEmail(data.user.email);
  const { data: u } = userId
    ? await db().from('users').select('id, role_id, status').eq('id', userId).maybeSingle()
    : { data: null };
  if (!u || u.status === 'Nonaktif') throw new GalatApi(403, 'Akun tidak dikenal atau nonaktif.');
  if (!PERAN_ADMIN.includes(u.role_id)) throw new GalatApi(403, 'Hanya admin BPS yang boleh mengubah data Pertumbuhan Ekonomi.');
  return { id: u.id };
}

const teks = (v, maks) => String(v ?? '').trim().slice(0, maks);

// Data dibaca di browser; server memastikan bentuknya utuh sebelum disimpan.
function periksaData(d) {
  if (!d || typeof d !== 'object') throw new GalatApi(422, 'Data PDRB kosong.');
  const { periode, baris, adhb, adhk } = d;
  if (!Array.isArray(periode) || !periode.length || periode.length > 240) throw new GalatApi(422, 'Daftar triwulan tidak valid.');
  if (!Array.isArray(baris) || !baris.length || baris.length > 150) throw new GalatApi(422, 'Daftar lapangan usaha tidak valid.');
  periode.forEach((p) => {
    if (!Number.isInteger(p?.tahun) || p.tahun < 2000 || p.tahun > 2100 || ![1, 2, 3, 4].includes(p.tw)) throw new GalatApi(422, 'Ada triwulan yang tidak valid.');
  });
  baris.forEach((b) => {
    if (!POLA_KODE.test(String(b?.kode)) || ![0, 1, 2, 3].includes(b.level) || !teks(b.nama, 200)) {
      throw new GalatApi(422, `Baris lapangan usaha "${String(b?.kode).slice(0, 20)}" tidak valid.`);
    }
  });
  if (!baris.some((b) => b.kode === 'PDRB')) throw new GalatApi(422, 'Baris PDRB tidak ada.');
  for (const m of [adhb, adhk]) {
    if (!Array.isArray(m) || m.length !== baris.length) throw new GalatApi(422, 'Ukuran tabel nilai tidak sesuai.');
    m.forEach((row) => {
      if (!Array.isArray(row) || row.length !== periode.length) throw new GalatApi(422, 'Ukuran tabel nilai tidak sesuai.');
      row.forEach((v) => {
        if (v !== null && (typeof v !== 'number' || !Number.isFinite(v))) throw new GalatApi(422, 'Ada nilai yang bukan angka.');
      });
    });
  }
  return {
    wilayah: teks(d.wilayah, 80),
    periode: periode.map(({ tahun, tw }) => ({ tahun, tw })),
    baris: baris.map(({ kode, nama, level, induk }) => ({ kode, nama: teks(nama, 200), level, induk: induk ?? null })),
    adhb,
    adhk
  };
}

const AKSI = {
  async 'simpan-data'(req, p) {
    const body = await bacaBody(req);
    const data = periksaData(body.data);
    const akhir = data.periode[data.periode.length - 1];
    const baris = cek(await db().from('pdrb_unggahan').insert({
      wilayah: data.wilayah,
      periode_akhir: `${akhir.tahun}-${akhir.tw}`,
      nama_file: teks(body.namaFile, 200),
      data,
      diunggah_oleh: p.id
    }).select('id, diunggah_pada').single(), 'Data PDRB gagal disimpan.');
    return { id: baris.id, diunggahPada: baris.diunggah_pada };
  },

  async 'simpan-narasi'(req, p) {
    const body = await bacaBody(req);
    const tahun = Number(body.tahun);
    const tw = Number(body.tw);
    if (!Number.isInteger(tahun) || tahun < 2000 || tahun > 2100 || ![1, 2, 3, 4].includes(tw)) throw new GalatApi(422, 'Triwulan tidak valid.');
    const sektor = {};
    Object.entries(body.sektor && typeof body.sektor === 'object' ? body.sektor : {}).slice(0, 30).forEach(([k, v]) => {
      const isi = teks(v, 1500);
      if (POLA_KATEGORI.test(k) && isi) sektor[k] = isi;
    });
    const baris = cek(await db().from('pdrb_narasi').upsert({
      tahun,
      tw,
      ringkasan: teks(body.ringkasan, 3000) || null,
      sektor,
      status_angka: teks(body.statusAngka, 60) || null,
      diperbarui_oleh: p.id,
      diperbarui_pada: new Date().toISOString()
    }).select('*').single(), 'Narasi gagal disimpan.');
    return { narasi: baris };
  }
};

export default async function handler(req, res) {
  try {
    const aksi = new URL(req.url, 'http://localhost').searchParams.get('aksi');
    const fungsi = Object.hasOwn(AKSI, aksi) ? AKSI[aksi] : null;
    if (!fungsi) throw new GalatApi(404, 'Aksi tidak dikenal.');
    if (req.method !== 'POST') throw new GalatApi(405, 'Gunakan metode POST.');
    const p = await adminMasuk(req);
    kirim(res, 200, await fungsi(req, p));
  } catch (e) {
    const status = e instanceof GalatApi ? e.status : 500;
    if (status === 500) console.error('[pdrb]', e);
    kirim(res, status, { pesan: status === 500 ? 'Galat server. Coba lagi.' : e.message });
  }
}
