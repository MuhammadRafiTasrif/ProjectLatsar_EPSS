import { randomUUID } from 'node:crypto';
import { BUCKET, UKURAN_MAKS_BYTE, GalatApi, db, cek, tulisAudit } from './dasar.js';
import { angkaBulat, idValid, tentukanOpd, petaNama, unduhStaging, bersihkanNamaFile } from './bantu.js';
import { bacaGrid } from './grid.js';

const PER_HALAMAN = 20;

async function pastikanOpd(opdId) {
  const o = cek(await db().from('opd').select('id').eq('id', opdId).maybeSingle());
  if (!o) throw new GalatApi(400, 'OPD tidak ditemukan.');
}

async function ambil(pengguna, id) {
  if (!idValid(id)) throw new GalatApi(400, 'Unggahan tidak valid.');
  const u = cek(await db().from('adopd_unggah_langsung').select('*').eq('id', id).maybeSingle());
  if (!u || (pengguna.peran === 'operator' && u.opd_id !== pengguna.opdId)) throw new GalatApi(404, 'Unggahan tidak ditemukan.');
  return u;
}

// Simpan file bebas: grid setiap sheet disimpan agar bisa ditampilkan tanpa membuka Excel.
export async function simpanUnggahLangsung({ opdId, judul, keterangan, tahun, periodeLabel, namaFile, path, buffer, penggunaId }) {
  let sheets;
  try {
    sheets = await bacaGrid(buffer);
  } catch {
    throw new GalatApi(415, 'File tidak dapat dibaca. Pastikan berformat .xlsx, tidak rusak, dan tidak dikunci kata sandi.');
  }
  if (!sheets.length) throw new GalatApi(422, 'Semua sheet di file ini kosong.');
  const baris = cek(await db().from('adopd_unggah_langsung').insert({
    opd_id: opdId,
    judul,
    keterangan: keterangan || null,
    tahun,
    periode_label: periodeLabel || null,
    nama_file: namaFile,
    storage_path: path,
    ukuran_byte: buffer.length,
    sheets,
    ringkasan: sheets.map((s) => ({ nama: s.nama, baris: s.baris, kolom: s.kolom, terpotong: s.terpotong })),
    diunggah_oleh: penggunaId
  }).select('id, diunggah_pada').single(), 'Gagal menyimpan unggahan.');
  return { ...baris, jumlahSheet: sheets.length };
}

export const aksiUnggahLangsung = {
  async 'siapkan-unggah-langsung'({ pengguna, body }) {
    if (!/\.xlsx$/i.test(String(body.namaFile || ''))) throw new GalatApi(415, 'Hanya file .xlsx yang diterima.');
    const ukuran = Number(body.ukuran);
    if (!Number.isFinite(ukuran) || ukuran <= 0) throw new GalatApi(400, 'File kosong.');
    if (ukuran > UKURAN_MAKS_BYTE) throw new GalatApi(413, 'Ukuran file melebihi 5 MB.');
    const opdId = tentukanOpd(pengguna, {}, body.opdId);
    await pastikanOpd(opdId);
    const path = `langsung/${opdId}/${Date.now()}-${randomUUID()}.xlsx`;
    const { data, error } = await db().storage.from(BUCKET).createSignedUploadUrl(path);
    if (error) throw new GalatApi(500, 'Gagal menyiapkan tempat unggah. Pastikan bucket "aliran-opd" sudah dibuat.');
    return { bucket: BUCKET, path: data.path, token: data.token };
  },

  async 'simpan-unggah-langsung'({ req, pengguna, body }) {
    const opdId = tentukanOpd(pengguna, {}, body.opdId);
    await pastikanOpd(opdId);
    const path = String(body.path || '');
    if (!path.startsWith(`langsung/${opdId}/`) || path.includes('..') || !/\.xlsx$/.test(path)) {
      throw new GalatApi(400, 'Berkas unggahan tidak valid. Ulangi proses unggah.');
    }
    const judul = String(body.judul || '').trim().slice(0, 200);
    if (!judul) throw new GalatApi(400, 'Judul wajib diisi.');
    const tahun = angkaBulat(body.tahun, 'Tahun', { min: 2000, max: 2100 });
    const buffer = await unduhStaging(path);
    let hasil;
    try {
      hasil = await simpanUnggahLangsung({
        opdId,
        judul,
        keterangan: String(body.keterangan || '').trim().slice(0, 1000),
        tahun,
        periodeLabel: String(body.periodeLabel || '').trim().slice(0, 80),
        namaFile: bersihkanNamaFile(body.namaFile),
        path,
        buffer,
        penggunaId: pengguna.id
      });
    } catch (e) {
      await db().storage.from(BUCKET).remove([path]);
      throw e;
    }
    await tulisAudit(req, pengguna, 'unggah', 'unggah-langsung', hasil.id, { opd: opdId, judul, sheet: hasil.jumlahSheet });
    return { id: hasil.id, jumlahSheet: hasil.jumlahSheet };
  },

  async 'daftar-unggah-langsung'({ pengguna, query }) {
    const hal = angkaBulat(query.hal, 'Halaman', { min: 1 }) || 1;
    // semua=1 dipakai daftar data yang dikelompokkan per instansi.
    const per = query.semua === '1' ? 500 : PER_HALAMAN;
    let q = db().from('adopd_unggah_langsung')
      .select('id, opd_id, judul, keterangan, tahun, periode_label, nama_file, ukuran_byte, ringkasan, diunggah_oleh, diunggah_pada', { count: 'exact' })
      .order('diunggah_pada', { ascending: false });
    if (pengguna.peran === 'operator') q = q.eq('opd_id', pengguna.opdId);
    else if (query.opdId) q = q.eq('opd_id', query.opdId);
    if (query.tahun) q = q.eq('tahun', angkaBulat(query.tahun, 'Tahun', { min: 2000, max: 2100 }));
    const cari = String(query.cari || '').trim().replace(/[%,()*]/g, ' ').slice(0, 80);
    if (cari) q = q.or(`judul.ilike.%${cari}%,nama_file.ilike.%${cari}%`);
    const { data, error, count } = await q.range((hal - 1) * per, hal * per - 1);
    if (error) throw new GalatApi(500, 'Gagal memuat daftar unggahan.');
    const namaOpd = await petaNama('opd', data.map((u) => u.opd_id));
    const namaUser = await petaNama('users', data.map((u) => u.diunggah_oleh));
    return {
      total: count ?? 0,
      hal,
      per,
      daftar: data.map((u) => ({
        id: u.id,
        opdId: u.opd_id,
        opdNama: namaOpd.get(u.opd_id) || u.opd_id,
        judul: u.judul,
        keterangan: u.keterangan,
        tahun: u.tahun,
        periodeLabel: u.periode_label,
        namaFile: u.nama_file,
        ukuran: u.ukuran_byte,
        ringkasan: u.ringkasan,
        pengunggah: namaUser.get(u.diunggah_oleh) || '-',
        diunggahPada: u.diunggah_pada
      }))
    };
  },

  async 'detail-unggah-langsung'({ pengguna, query }) {
    const u = await ambil(pengguna, query.id);
    const namaOpd = await petaNama('opd', [u.opd_id]);
    return {
      id: u.id,
      judul: u.judul,
      keterangan: u.keterangan,
      tahun: u.tahun,
      periodeLabel: u.periode_label,
      namaFile: u.nama_file,
      opdNama: namaOpd.get(u.opd_id),
      diunggahPada: u.diunggah_pada,
      sheets: u.sheets
    };
  },

  async 'hapus-unggah-langsung'({ req, pengguna, body }) {
    const u = await ambil(pengguna, body.id);
    cek(await db().from('adopd_unggah_langsung').delete().eq('id', u.id), 'Gagal menghapus unggahan.');
    await db().storage.from(BUCKET).remove([u.storage_path]);
    await tulisAudit(req, pengguna, 'hapus', 'unggah-langsung', u.id, { judul: u.judul, opd: u.opd_id, namaFile: u.nama_file });
    return { ok: true };
  },

  async 'unduh-unggah-langsung'({ pengguna, query }) {
    const u = await ambil(pengguna, query.id);
    const { data, error } = await db().storage.from(BUCKET).createSignedUrl(u.storage_path, 60, { download: u.nama_file });
    if (error) throw new GalatApi(404, 'File asli tidak ditemukan di penyimpanan.');
    return { url: data.signedUrl };
  }
};
