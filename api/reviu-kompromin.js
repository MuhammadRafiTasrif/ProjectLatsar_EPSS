// Reviu Kompromin tahunan. Walidata (Diskominfo) dan Tim Statistik Sektoral BPS masing-masing
// mengunggah satu PDF hasil reviu per indikator, lalu OPD pemilik Kompromin mengonfirmasi
// apakah rekomendasinya sudah ditindaklanjuti.
// Produsen Data hanya melihat Kompromin instansinya sendiri; akun lain melihat semuanya.
import { randomUUID } from 'node:crypto';
import { GalatApi, db } from './_lib/aliranOpd/dasar.js';
import { idDariEmail } from './_lib/akun.js';
import { KODE_INDIKATOR, tahunAwalReviu } from '../src/data/indikatorReviu.js';

const BUCKET = 'reviu-kompromin';
const UKURAN_MAKS = 10 * 1024 * 1024;
// Peran yang boleh mengisi kolom reviu masing-masing pihak. Admin BPS boleh mengisi keduanya.
const PENGISI = {
  walidata: ['role-walidata-opd', 'role-admin'],
  bps: ['role-ketua-tim', 'role-admin']
};
const PERAN_OPD = ['role-produsen-opd', 'role-walidata-opd'];
const STATUS_TL = ['sudah', 'belum'];

const cek = ({ data, error }, pesan = 'Gagal mengakses database.') => {
  if (error) {
    console.error('[reviu-kompromin]', pesan, error);
    if (error.code === '42P01' || error.code === 'PGRST205') {
      throw new GalatApi(503, 'Tabel reviu belum dibuat. Jalankan supabase/migrations/20261207_reviu_kompromin.sql di Supabase.');
    }
    throw new GalatApi(500, pesan);
  }
  return data;
};

async function bacaBody(req) {
  try {
    if (req.body !== undefined) {
      return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    }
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
    peran: u.role_id,
    opdId: PERAN_OPD.includes(u.role_id) ? u.opd_id || '-' : null,
    // Walidata Diskominfo perlu melihat semua Kompromin untuk mereviunya.
    hanyaMilikSendiri: u.role_id === 'role-produsen-opd'
  };
}

const teks = (v, maks) => String(v ?? '').trim().slice(0, maks);

// Memeriksa Kompromin, tahun, dan indikator yang diminta, lalu mengembalikan Kompromin-nya.
async function sasaran(body) {
  const komprominId = teks(body.komprominId, 64);
  const tahun = Number(body.tahun);
  const indikator = teks(body.indikator, 32);
  if (!KODE_INDIKATOR.has(indikator)) throw new GalatApi(422, 'Indikator tidak dikenal.');
  const k = cek(await db().from('kompromin').select('id, opd_id, tahun, status_verifikasi, dibina_bps').eq('id', komprominId).maybeSingle());
  if (!k) throw new GalatApi(404, 'Kompromin tidak ditemukan.');
  if (k.status_verifikasi !== 'Terverifikasi') throw new GalatApi(422, 'Reviu hanya untuk Kompromin yang sudah terbit.');
  if (!k.dibina_bps) throw new GalatApi(422, 'Reviu hanya untuk Kompromin yang dibina BPS.');
  const tahunIni = new Date().getFullYear();
  if (!Number.isInteger(tahun) || tahun < tahunAwalReviu(k.tahun, tahunIni) || tahun > tahunIni) {
    throw new GalatApi(422, 'Tahun reviu tidak valid untuk Kompromin ini.');
  }
  return { k, komprominId, tahun, indikator };
}

const kunci = ({ komprominId, tahun, indikator }) => ({ kompromin_id: komprominId, tahun, indikator });

async function ambilBaris(s) {
  return cek(await db().from('reviu_kompromin').select('*').match(kunci(s)).maybeSingle());
}

function pihakDari(body, p) {
  const pihak = body.pihak;
  if (!PENGISI[pihak]) throw new GalatApi(400, 'Pihak peninjau tidak dikenal.');
  if (!PENGISI[pihak].includes(p.peran)) {
    throw new GalatApi(403, pihak === 'bps' ? 'Hanya Tim Statistik Sektoral BPS dan admin yang boleh mengisi kolom ini.' : 'Hanya Walidata dan admin yang boleh mengisi kolom ini.');
  }
  return pihak;
}

// Satu pihak dianggap sudah mereviu bila mengunggah PDF atau menulis catatan.
const adaReviu = (r, pihak) => Boolean(r?.[`${pihak}_path`] || r?.[`${pihak}_catatan`]);
const isiPihak = (r, pihak) => (adaReviu(r, pihak) ? {
  berkas: Boolean(r[`${pihak}_path`]),
  nama: r[`${pihak}_path`] ? r[`${pihak}_nama`] || 'Hasil reviu.pdf' : '',
  catatan: r[`${pihak}_catatan`] || '',
  pada: r[`${pihak}_pada`]
} : null);

const keBaris = (r) => ({
  komprominId: r.kompromin_id,
  tahun: r.tahun,
  indikator: r.indikator,
  walidata: isiPihak(r, 'walidata'),
  bps: isiPihak(r, 'bps'),
  tindakLanjut: r.tl_status ? { status: r.tl_status, catatan: r.tl_catatan || '', pada: r.tl_pada } : null
});

const hapusBerkas = (path) => (path ? db().storage.from(BUCKET).remove([path]).catch((e) => console.error('[reviu-kompromin] hapus berkas', e)) : null);

const AKSI = {
  async daftar(req, p) {
    let q = db().from('reviu_kompromin').select('*');
    if (p.hanyaMilikSendiri) {
      const milik = cek(await db().from('kompromin').select('id').eq('opd_id', p.opdId));
      if (!milik.length) return { reviu: [] };
      q = q.in('kompromin_id', milik.map((m) => m.id));
    }
    return { reviu: cek(await q).map(keBaris) };
  },

  async 'siapkan-unggah'(req, p) {
    const body = await bacaBody(req);
    const pihak = pihakDari(body, p);
    const s = await sasaran(body);
    if (body.tipe !== 'application/pdf') throw new GalatApi(422, 'Hasil reviu harus berupa PDF.');
    if (!(Number(body.ukuran) > 0) || Number(body.ukuran) > UKURAN_MAKS) throw new GalatApi(422, 'Ukuran PDF maksimal 10 MB.');
    const path = `${s.komprominId}/${s.tahun}/${s.indikator}-${pihak}-${randomUUID()}.pdf`;
    const hasil = cek(await db().storage.from(BUCKET).createSignedUploadUrl(path), 'Gagal menyiapkan unggahan.');
    return { bucket: BUCKET, path, token: hasil.token };
  },

  // Menyimpan PDF yang baru diunggah dan/atau catatan ke kolom pihak peninjau.
  // PDF baru berarti konfirmasi tindak lanjut OPD sebelumnya tidak berlaku lagi.
  async 'simpan-reviu'(req, p) {
    const body = await bacaBody(req);
    const pihak = pihakDari(body, p);
    const s = await sasaran(body);
    const lama = await ambilBaris(s);
    const path = teks(body.path, 300) || lama?.[`${pihak}_path`] || '';
    const catatan = teks(body.catatan, 3000);
    const awalan = `${s.komprominId}/${s.tahun}/${s.indikator}-${pihak}-`;
    if (path && (!path.startsWith(awalan) || !path.endsWith('.pdf'))) throw new GalatApi(422, 'Berkas reviu tidak valid.');
    if (!path && !catatan) throw new GalatApi(422, 'Unggah PDF atau tulis catatan reviu dulu.');
    const berkasBaru = Boolean(path) && path !== lama?.[`${pihak}_path`];
    const baris = cek(await db().from('reviu_kompromin').upsert({
      ...kunci(s),
      [`${pihak}_path`]: path || null,
      [`${pihak}_nama`]: berkasBaru ? teks(body.nama, 200) || 'Hasil reviu.pdf' : lama?.[`${pihak}_nama`] || null,
      [`${pihak}_catatan`]: catatan || null,
      [`${pihak}_oleh`]: p.id,
      [`${pihak}_pada`]: new Date().toISOString(),
      ...(berkasBaru ? { tl_status: null, tl_catatan: null, tl_oleh: null, tl_pada: null } : {})
    }).select('*').single(), 'Reviu gagal disimpan.');
    if (berkasBaru) await hapusBerkas(lama?.[`${pihak}_path`]);
    return { reviu: keBaris(baris) };
  },

  async 'hapus-reviu'(req, p) {
    const body = await bacaBody(req);
    const pihak = pihakDari(body, p);
    const s = await sasaran(body);
    const lama = await ambilBaris(s);
    if (!adaReviu(lama, pihak)) return { reviu: lama ? keBaris(lama) : null };
    const lain = pihak === 'bps' ? 'walidata' : 'bps';
    let hasil = null;
    if (!adaReviu(lama, lain)) {
      // Tidak ada reviu tersisa, jadi konfirmasi tindak lanjut ikut terhapus.
      cek(await db().from('reviu_kompromin').delete().match(kunci(s)), 'Reviu gagal dihapus.');
    } else {
      hasil = keBaris(cek(await db().from('reviu_kompromin').update({
        [`${pihak}_path`]: null, [`${pihak}_nama`]: null, [`${pihak}_catatan`]: null, [`${pihak}_oleh`]: null, [`${pihak}_pada`]: null
      }).match(kunci(s)).select('*').single(), 'Reviu gagal dihapus.'));
    }
    await hapusBerkas(lama[`${pihak}_path`]);
    return { reviu: hasil };
  },

  async 'tindak-lanjut'(req, p) {
    const body = await bacaBody(req);
    const s = await sasaran(body);
    if (!p.opdId || s.k.opd_id !== p.opdId) throw new GalatApi(403, 'Hanya instansi pemilik Kompromin yang boleh mengonfirmasi tindak lanjut.');
    const lama = await ambilBaris(s);
    if (!adaReviu(lama, 'walidata') && !adaReviu(lama, 'bps')) throw new GalatApi(422, 'Indikator ini belum direviu.');
    const status = body.status === null ? null : body.status;
    if (status !== null && !STATUS_TL.includes(status)) throw new GalatApi(422, 'Pilih sudah atau belum ditindaklanjuti.');
    const baris = cek(await db().from('reviu_kompromin').update({
      tl_status: status,
      tl_catatan: status ? teks(body.catatan, 2000) : null,
      tl_oleh: status ? p.id : null,
      tl_pada: status ? new Date().toISOString() : null
    }).match(kunci(s)).select('*').single(), 'Konfirmasi gagal disimpan.');
    return { reviu: keBaris(baris) };
  },

  async unduh(req, p, q) {
    const s = await sasaran(Object.fromEntries(q));
    if (p.hanyaMilikSendiri && s.k.opd_id !== p.opdId) throw new GalatApi(403, 'Anda tidak punya akses ke berkas ini.');
    const pihak = q.get('pihak');
    if (!PENGISI[pihak]) throw new GalatApi(400, 'Pihak peninjau tidak dikenal.');
    const r = await ambilBaris(s);
    const path = r?.[`${pihak}_path`];
    if (!path) throw new GalatApi(404, 'Berkas reviu tidak ditemukan.');
    const hasil = cek(await db().storage.from(BUCKET).createSignedUrl(path, 60, { download: r[`${pihak}_nama`] || true }), 'Berkas gagal dibuka.');
    return { url: hasil.signedUrl };
  }
};

export default async function handler(req, res) {
  try {
    const q = new URL(req.url, 'http://localhost').searchParams;
    const aksi = q.get('aksi');
    const fungsi = Object.hasOwn(AKSI, aksi) ? AKSI[aksi] : null;
    if (!fungsi) throw new GalatApi(404, 'Aksi tidak dikenal.');
    const tulis = aksi !== 'daftar' && aksi !== 'unduh';
    if (tulis && req.method !== 'POST') throw new GalatApi(405, 'Gunakan metode POST.');
    const p = await penggunaMasuk(req);
    kirim(res, 200, await fungsi(req, p, q));
  } catch (e) {
    const status = e instanceof GalatApi ? e.status : 500;
    if (status === 500) console.error('[reviu-kompromin]', e);
    kirim(res, status, { pesan: status === 500 ? 'Galat server. Coba lagi.' : e.message });
  }
}
