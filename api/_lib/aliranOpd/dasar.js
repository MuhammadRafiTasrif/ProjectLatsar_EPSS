import { createClient } from '@supabase/supabase-js';

export const BUCKET = 'aliran-opd';
export const UKURAN_MAKS_BYTE = 5 * 1024 * 1024;
export const BARIS_MAKS = 10000;
export const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export class GalatApi extends Error {
  constructor(status, pesan, detail) {
    super(pesan);
    this.status = status;
    this.detail = detail;
  }
}

let klien;

export function db() {
  if (!klien) {
    const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
    const kunci = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !kunci) {
      throw new GalatApi(500, 'Server belum dikonfigurasi: SUPABASE_SERVICE_ROLE_KEY belum diisi.');
    }
    klien = createClient(url, kunci, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return klien;
}

// Lempar GalatApi bila query Supabase gagal, supaya handler cukup memakai `await`.
export function cek({ data, error }, pesan = 'Gagal mengakses database.') {
  if (error) {
    console.error('[aliran-opd]', pesan, error);
    throw new GalatApi(500, pesan);
  }
  return data;
}

// PostgREST membatasi 1000 baris per permintaan, jadi ambil bertahap.
export async function ambilSemua(buatQuery, ukuran = 1000) {
  const hasil = [];
  for (let dari = 0; ; dari += ukuran) {
    const potong = cek(await buatQuery().range(dari, dari + ukuran - 1));
    hasil.push(...potong);
    if (potong.length < ukuran) return hasil;
  }
}

export function namaPeriode(p) {
  if (!p) return '-';
  return p.jenis === 'tahunan' ? `Tahunan ${p.tahun}` : `TW ${['I', 'II', 'III', 'IV'][p.triwulan - 1]} ${p.tahun}`;
}

export async function tulisAudit(req, pengguna, aksi, entitas, entitasId, detail = {}) {
  const { error } = await db().from('adopd_audit_log').insert({
    user_id: pengguna?.id ?? null,
    user_nama: pengguna?.nama ?? null,
    peran: pengguna?.peran ?? null,
    opd_id: pengguna?.opdId ?? null,
    aksi,
    entitas,
    entitas_id: entitasId ? String(entitasId) : null,
    detail,
    ip: (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || null
  });
  if (error) console.error('[aliran-opd] audit gagal', error);
}
