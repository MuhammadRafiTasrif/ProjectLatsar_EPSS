import { BUCKET, UKURAN_MAKS_BYTE, GalatApi, db, cek } from './dasar.js';
import { kolomDariDb } from './kolom.js';

export const wajibAdmin = (p) => {
  if (p.peran !== 'admin') throw new GalatApi(403, 'Hanya admin BPS yang dapat melakukan aksi ini.');
};

export function angkaBulat(v, nama, { wajib = false, min, max } = {}) {
  if (v === undefined || v === null || v === '') {
    if (wajib) throw new GalatApi(400, `${nama} wajib diisi.`);
    return null;
  }
  const n = Number(v);
  if (!Number.isInteger(n) || (min !== undefined && n < min) || (max !== undefined && n > max)) {
    throw new GalatApi(400, `${nama} tidak valid.`);
  }
  return n;
}

export const idValid = (v) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);

export async function ambilAliran(id) {
  if (!idValid(id)) throw new GalatApi(400, 'Aliran data tidak valid.');
  const aliran = cek(await db().from('adopd_aliran').select('*').eq('id', id).maybeSingle());
  if (!aliran) throw new GalatApi(404, 'Aliran data tidak ditemukan.');
  const kolom = cek(await db().from('adopd_kolom').select('*').eq('aliran_id', id).order('urutan')).map(kolomDariDb);
  const opdIds = cek(await db().from('adopd_aliran_opd').select('opd_id').eq('aliran_id', id)).map((r) => r.opd_id);
  return { aliran, kolom, opdIds };
}

// Operator hanya boleh menyentuh aliran aktif yang diwajibkan untuk OPD-nya.
export function pastikanAkses(pengguna, { aliran, opdIds }) {
  if (pengguna.peran === 'admin') return;
  if (!aliran.aktif || !opdIds.includes(pengguna.opdId)) {
    throw new GalatApi(403, 'Aliran data ini tidak ditugaskan untuk OPD Anda.');
  }
}

// OPD tujuan selalu diambil dari akun untuk operator; admin wajib memilih OPD yang ditugaskan.
export function tentukanOpd(pengguna, { opdIds }, opdInput) {
  if (pengguna.peran === 'operator') {
    if (opdInput && opdInput !== pengguna.opdId) throw new GalatApi(403, 'Anda hanya dapat mengelola data OPD sendiri.');
    return pengguna.opdId;
  }
  if (!opdInput) throw new GalatApi(400, 'Pilih OPD.');
  if (opdIds && !opdIds.includes(opdInput)) throw new GalatApi(400, 'OPD tersebut tidak ditugaskan pada aliran data ini.');
  return opdInput;
}

// Pengiriman tidak dibatasi waktu: periode (TW I-IV dan tahunan) dibuat otomatis saat pertama dipakai.
export async function pastikanPeriodeTahun(tahun) {
  const ada = cek(await db().from('adopd_periode').select('*').eq('tahun', tahun));
  const calon = [1, 2, 3, 4].map((t) => ({ jenis: 'triwulanan', tahun, triwulan: t, status: 'buka' }))
    .concat([{ jenis: 'tahunan', tahun, triwulan: null, status: 'buka' }])
    .filter((c) => !ada.some((a) => a.jenis === c.jenis && (a.triwulan ?? null) === c.triwulan));
  if (!calon.length) return ada;
  // Bila dua permintaan membuat periode bersamaan, indeks unik menolak salah satunya; cukup baca ulang.
  await db().from('adopd_periode').insert(calon);
  return cek(await db().from('adopd_periode').select('*').eq('tahun', tahun));
}

export async function cariPeriode(jenis, tahun, triwulan) {
  const semua = await pastikanPeriodeTahun(tahun);
  const p = semua.find((x) => x.jenis === jenis && (jenis === 'tahunan' ? x.triwulan == null : x.triwulan === triwulan));
  if (!p) throw new GalatApi(500, 'Periode gagal disiapkan. Coba lagi.');
  return p;
}

export async function petaNama(tabel, ids, kolom = 'nama') {
  const unik = [...new Set(ids.filter(Boolean))];
  if (!unik.length) return new Map();
  const rows = cek(await db().from(tabel).select(`id, ${kolom}`).in('id', unik));
  return new Map(rows.map((r) => [r.id, r[kolom]]));
}

export async function unduhStaging(path) {
  const { data, error } = await db().storage.from(BUCKET).download(path);
  if (error || !data) throw new GalatApi(404, 'Berkas unggahan tidak ditemukan. Ulangi proses unggah.');
  const buffer = Buffer.from(await data.arrayBuffer());
  if (buffer.length > UKURAN_MAKS_BYTE) throw new GalatApi(413, 'Ukuran file melebihi 5 MB.');
  // File .xlsx adalah arsip ZIP; tanda tangan PK\x03\x04 menolak file lain yang diganti ekstensinya.
  if (buffer.length < 4 || buffer.readUInt32LE(0) !== 0x04034b50) {
    throw new GalatApi(415, 'File bukan .xlsx yang valid. Simpan ulang dari Excel sebagai Excel Workbook (.xlsx).');
  }
  return buffer;
}

export function bersihkanNamaFile(nama) {
  const dasar = String(nama || 'unggahan.xlsx').split(/[\\/]/).pop().replace(/[^\w .()-]/g, '_').slice(-150);
  return /\.xlsx$/i.test(dasar) ? dasar : `${dasar}.xlsx`;
}
