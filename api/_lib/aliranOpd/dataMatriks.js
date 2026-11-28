import ExcelJS from 'exceljs';
import { db, cek, ambilSemua, namaPeriode } from './dasar.js';
import { angkaBulat, pastikanAkses, cariPeriode, petaNama } from './bantu.js';
import { tulisTabelMatriks } from './excelMatriks.js';
import { eksporCsv } from './ekspor.js';
import { kunciSel, lengkapiMatriks, slotWaktu } from '../../../shared/matriksAliran.js';

/**
 * Data tabel matriks untuk satu OPD dan satu tahun (file tahunan versi aktif).
 * Admin boleh memilih OPD; bila tidak memilih, dipakai OPD pertama yang sudah mengirim.
 */
export async function siapkanMatriks({ pengguna, query }, { aliran, opdIds }) {
  pastikanAkses(pengguna, { aliran, opdIds });
  const tahun = angkaBulat(query.tahun, 'Tahun', { wajib: true, min: 2000, max: 2100 });
  const periode = await cariPeriode('tahunan', tahun, null, { wajibAda: false });
  const ringkasAliran = { id: aliran.id, kode: aliran.kode, nama: aliran.nama, periode: aliran.periode };

  const ids = pengguna.peran === 'operator' ? [pengguna.opdId] : opdIds;
  const upload = periode
    ? cek(await db().from('adopd_upload').select('id, opd_id, versi, status, diunggah_pada')
      .eq('aliran_id', aliran.id).eq('periode_id', periode.id).eq('is_aktif', true).in('opd_id', ids.length ? ids : ['-']))
    : [];
  const namaOpd = await petaNama('opd', ids);
  let opdId = pengguna.peran === 'operator' ? pengguna.opdId : null;
  if (!opdId) opdId = ids.includes(query.opdId) ? query.opdId : (upload[0]?.opd_id || ids[0] || null);
  const u = upload.find((x) => x.opd_id === opdId);
  const sel = u
    ? (await ambilSemua(() => db().from('adopd_data_isian').select('id, nilai').eq('upload_id', u.id).order('id'))).map((r) => r.nilai)
    : [];

  return {
    bentuk: 'matriks',
    aliran: ringkasAliran,
    matriks: aliran.matriks,
    tahun,
    opdId,
    opdNama: namaOpd.get(opdId) || opdId,
    opdPilihan: ids.map((id) => ({ id, nama: namaOpd.get(id) || id, adaData: upload.some((x) => x.opd_id === id) })),
    sel,
    totalBaris: sel.length,
    sumber: u ? [{ opd: namaOpd.get(opdId), periode: namaPeriode(periode), versi: u.versi, status: u.status }] : []
  };
}

export async function eksporMatriks(aliran, m, format) {
  const nama = `${aliran.kode}_${m.tahun}_${(m.opdNama || '').replace(/[^\w]+/g, '_').slice(0, 40)}`;
  const peta = new Map(m.sel.map((s) => [kunciSel(s.v, s.w, s.r), s.n]));
  if (format === 'csv') {
    const cfg = lengkapiMatriks(aliran.matriks);
    const varPeta = new Map(cfg.variabel.map((v) => [v.kode, v]));
    const waktuPeta = new Map(slotWaktu(cfg.waktu, m.tahun).map((s) => [s.kode, s.label]));
    const rinPeta = new Map(cfg.rincian.map((r) => [r.kode, r.label]));
    const kolom = ['opd', 'tahun', 'kelompok', 'variabel', 'satuan', 'waktu', 'rincian', 'nilai']
      .map((k) => ({ kode: k, label: k[0].toUpperCase() + k.slice(1), tipe: k === 'nilai' ? 'angka' : 'teks' }));
    const baris = m.sel.map((s) => {
      const v = varPeta.get(s.v) || {};
      return {
        opd: m.opdNama, tahun: m.tahun, kelompok: v.kelompok || '', variabel: v.label || s.v, satuan: v.satuan || '',
        waktu: waktuPeta.get(s.w) || s.w, rincian: s.r ? rinPeta.get(s.r) || s.r : '', nilai: s.n
      };
    });
    return { berkas: eksporCsv({ kolom, baris }), nama: `${nama}.csv`, mime: 'text/csv; charset=utf-8' };
  }
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SIMPONITAS BPS Kabupaten Pasaman';
  const ws = wb.addWorksheet('Data');
  tulisTabelMatriks(ws, { ...aliran, nama: `${aliran.nama} - ${m.opdNama}` }, m.tahun, { nilai: peta, kunci: false });
  return { berkas: Buffer.from(await wb.xlsx.writeBuffer()), nama: `${nama}.xlsx` };
}
