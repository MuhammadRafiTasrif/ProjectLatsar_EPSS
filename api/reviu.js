// Reviu Pembinaan: catatan apakah rekomendasi pembinaan sudah ditindaklanjuti OPD, beserta buktinya.
// Semua pengguna yang login boleh membaca (Produsen Data hanya reviu instansinya sendiri);
// hanya admin yang boleh mengisi, mengubah, dan menghapus.
import { randomUUID } from 'node:crypto';
import { GalatApi, db } from './_lib/aliranOpd/dasar.js';
import { idDariEmail } from './_lib/akun.js';

const BUCKET = 'reviu-bukti';
const PERAN_ADMIN = ['role-admin'];
const PERAN_OPD = ['role-produsen-opd'];
const TERPENUHI = ['ya', 'tidak', ''];
const VERIFIKASI = ['menunggu', 'diterima', 'perbaikan'];
const UKURAN_MAKS = 5 * 1024 * 1024;
const TIPE_BOLEH = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx'
};
const MAKS_BUTIR = 40;

const cek = ({ data, error }, pesan = 'Gagal mengakses database.') => {
  if (error) {
    console.error('[reviu]', pesan, error);
    // 42P01 / PGRST205: tabel belum dibuat (migrasi belum dijalankan).
    if (error.code === '42P01' || error.code === 'PGRST205') {
      throw new GalatApi(503, 'Tabel reviu belum dibuat. Jalankan supabase/migrations/20261130_reviu_pembinaan.sql di Supabase.');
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
  const teks = Buffer.concat(potongan).toString('utf8');
  return teks ? JSON.parse(teks) : {};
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
  return { id: u.id, admin: PERAN_ADMIN.includes(u.role_id), opdId: PERAN_OPD.includes(u.role_id) ? u.opd_id || '-' : null };
}

const wajibAdmin = (p) => {
  if (!p.admin) throw new GalatApi(403, 'Hanya admin yang boleh mengisi reviu.');
};

async function ambilPembinaan(id) {
  const p = cek(await db().from('pembinaan').select('id, opd_id, status').eq('id', id).maybeSingle());
  if (!p) throw new GalatApi(404, 'Pembinaan tidak ditemukan.');
  return p;
}

const keBaris = (r) => ({
  pembinaanId: r.pembinaan_id,
  tanggalReviu: r.tanggal_reviu,
  kesimpulan: r.kesimpulan || '',
  indikator: Array.isArray(r.indikator) ? r.indikator : [],
  rekomendasi: Array.isArray(r.rekomendasi) ? r.rekomendasi : [],
  diperbaruiPada: r.updated_at
});

const teks = (v, maks) => String(v ?? '').trim().slice(0, maks);

const tanggalAtauKosong = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '');

// Bukti berupa satu berkas (di bucket, dalam folder pembinaan) dan/atau satu tautan.
function bersihkanBukti(r, pembinaanId, label) {
  const buktiTautan = teks(r.buktiTautan, 1000);
  if (buktiTautan && !/^https?:\/\//i.test(buktiTautan)) {
    throw new GalatApi(422, `Tautan bukti ${label} harus diawali http:// atau https://`);
  }
  const buktiPath = teks(r.buktiPath, 300);
  if (buktiPath && !buktiPath.startsWith(`${pembinaanId}/`)) throw new GalatApi(400, 'Berkas bukti tidak valid.');
  return { buktiTautan, buktiPath, buktiNama: buktiPath ? teks(r.buktiNama, 200) : '' };
}

function cekDaftar(daftar, nama) {
  if (!Array.isArray(daftar)) throw new GalatApi(400, `Daftar ${nama} tidak valid.`);
  if (daftar.length > MAKS_BUTIR) throw new GalatApi(422, `Maksimal ${MAKS_BUTIR} ${nama}.`);
  return daftar;
}

function bersihkanIndikator(daftar, pembinaanId) {
  return cekDaftar(daftar ?? [], 'indikator').map((r, i) => {
    const nama = teks(r?.nama, 300);
    if (!nama) throw new GalatApi(422, `Indikator nomor ${i + 1} belum diisi.`);
    return {
      id: teks(r.id, 64) || randomUUID(),
      nama,
      terpenuhi: TERPENUHI.includes(r.terpenuhi) ? r.terpenuhi : '',
      catatan: teks(r.catatan, 2000),
      ...bersihkanBukti(r, pembinaanId, `indikator nomor ${i + 1}`)
    };
  });
}

function bersihkanRekomendasi(daftar, pembinaanId, idIndikator) {
  return cekDaftar(daftar ?? [], 'rekomendasi').map((r, i) => {
    const isi = teks(r?.teks, 500);
    if (!isi) throw new GalatApi(422, `Rekomendasi nomor ${i + 1} belum diisi.`);
    const tindakLanjut = teks(r.tindakLanjut, 3000);
    let verifikasi = VERIFIKASI.includes(r.verifikasi) ? r.verifikasi : 'menunggu';
    // Perbaikan baru bisa diverifikasi setelah OPD menindaklanjutinya.
    if (!tindakLanjut) verifikasi = 'menunggu';
    const indikatorId = teks(r.indikatorId, 64);
    return {
      id: teks(r.id, 64) || randomUUID(),
      teks: isi,
      indikatorId: idIndikator.has(indikatorId) ? indikatorId : '',
      tindakLanjut,
      tanggalTindakLanjut: tindakLanjut ? tanggalAtauKosong(r.tanggalTindakLanjut) : '',
      ...bersihkanBukti(r, pembinaanId, `perbaikan rekomendasi nomor ${i + 1}`),
      verifikasi,
      catatanVerifikasi: teks(r.catatanVerifikasi, 2000),
      tanggalVerifikasi: verifikasi === 'menunggu' ? '' : tanggalAtauKosong(r.tanggalVerifikasi)
    };
  });
}

// Hapus berkas di folder pembinaan yang tidak lagi dipakai (diganti, dihapus, atau unggahan yang batal).
async function rapikanBerkas(pembinaanId, dipakai) {
  const { data } = await db().storage.from(BUCKET).list(pembinaanId, { limit: 1000 });
  const buang = (data || []).map((f) => `${pembinaanId}/${f.name}`).filter((p) => !dipakai.has(p));
  if (buang.length) await db().storage.from(BUCKET).remove(buang);
}

const AKSI = {
  async daftar(req, p) {
    const baris = cek(await db().from('reviu_pembinaan').select('*'));
    if (!p.opdId) return { reviu: baris.map(keBaris) };
    const milik = cek(await db().from('pembinaan').select('id').eq('opd_id', p.opdId));
    const izin = new Set(milik.map((m) => m.id));
    return { reviu: baris.filter((r) => izin.has(r.pembinaan_id)).map(keBaris) };
  },

  async simpan(req, p) {
    wajibAdmin(p);
    const body = await bacaBody(req).catch(() => { throw new GalatApi(400, 'Isi permintaan tidak valid.'); });
    const pembinaanId = teks(body.pembinaanId, 64);
    const pem = await ambilPembinaan(pembinaanId);
    if (pem.status !== 'Selesai') throw new GalatApi(422, 'Reviu hanya untuk pembinaan yang sudah selesai.');
    const tanggal = teks(body.tanggalReviu, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) throw new GalatApi(422, 'Tanggal reviu belum diisi.');
    const indikator = bersihkanIndikator(body.indikator, pembinaanId);
    const rekomendasi = bersihkanRekomendasi(body.rekomendasi, pembinaanId, new Set(indikator.map((x) => x.id)));
    if (!indikator.length && !rekomendasi.length) throw new GalatApi(422, 'Isi minimal satu indikator atau rekomendasi.');
    const baris = cek(await db().from('reviu_pembinaan').upsert({
      pembinaan_id: pembinaanId,
      tanggal_reviu: tanggal,
      kesimpulan: teks(body.kesimpulan, 3000),
      indikator,
      rekomendasi,
      diperbarui_oleh: p.id,
      updated_at: new Date().toISOString()
    }).select('*').single(), 'Reviu gagal disimpan.');
    await rapikanBerkas(pembinaanId, new Set([...indikator, ...rekomendasi].map((r) => r.buktiPath).filter(Boolean))).catch((e) => console.error('[reviu] rapikan', e));
    return { reviu: keBaris(baris) };
  },

  async hapus(req, p) {
    wajibAdmin(p);
    const body = await bacaBody(req).catch(() => ({}));
    const pembinaanId = teks(body.pembinaanId, 64);
    if (!pembinaanId) throw new GalatApi(400, 'Pembinaan belum dipilih.');
    cek(await db().from('reviu_pembinaan').delete().eq('pembinaan_id', pembinaanId), 'Reviu gagal dihapus.');
    await rapikanBerkas(pembinaanId, new Set()).catch((e) => console.error('[reviu] rapikan', e));
    return { ok: true };
  },

  async 'siapkan-unggah'(req, p) {
    wajibAdmin(p);
    const body = await bacaBody(req).catch(() => ({}));
    const pembinaanId = teks(body.pembinaanId, 64);
    await ambilPembinaan(pembinaanId);
    const ext = TIPE_BOLEH[body.tipe];
    if (!ext) throw new GalatApi(422, 'Jenis berkas harus PDF, gambar (JPG/PNG/WebP), Word, atau Excel.');
    if (!(Number(body.ukuran) > 0) || Number(body.ukuran) > UKURAN_MAKS) throw new GalatApi(422, 'Ukuran berkas maksimal 5 MB.');
    const path = `${pembinaanId}/${randomUUID()}.${ext}`;
    const hasil = cek(await db().storage.from(BUCKET).createSignedUploadUrl(path), 'Gagal menyiapkan unggahan.');
    return { bucket: BUCKET, path, token: hasil.token };
  },

  async unduh(req, p, q) {
    const pembinaanId = teks(q.get('pembinaanId'), 64);
    const path = teks(q.get('path'), 300);
    const pem = await ambilPembinaan(pembinaanId);
    if (p.opdId && pem.opd_id !== p.opdId) throw new GalatApi(403, 'Anda tidak punya akses ke bukti ini.');
    const r = cek(await db().from('reviu_pembinaan').select('indikator, rekomendasi').eq('pembinaan_id', pembinaanId).maybeSingle());
    const rek = [...(r?.indikator || []), ...(r?.rekomendasi || [])].find((x) => x.buktiPath === path);
    if (!rek) throw new GalatApi(404, 'Berkas bukti tidak ditemukan.');
    const hasil = cek(await db().storage.from(BUCKET).createSignedUrl(path, 60, { download: rek.buktiNama || true }), 'Berkas gagal dibuka.');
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
    if (status === 500) console.error('[reviu]', e);
    kirim(res, status, { pesan: status === 500 ? 'Galat server. Coba lagi.' : e.message });
  }
}
