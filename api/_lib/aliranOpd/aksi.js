import { randomUUID } from 'node:crypto';
import {
  BUCKET, UKURAN_MAKS_BYTE, GalatApi, db, cek, ambilSemua, namaPeriode, tulisAudit
} from './dasar.js';
import { kolomDariDb, judulKolom, periksaDefinisi, strukturBerubah } from './kolom.js';
import {
  wajibAdmin, angkaBulat, idValid, ambilAliran, pastikanAkses, tentukanOpd, cariPeriode, petaNama, unduhStaging, bersihkanNamaFile
} from './bantu.js';
import { buatTemplate, bacaUnggahan } from './excel.js';
import { eksporXlsx, eksporCsv } from './ekspor.js';
import { buatTemplateMatriks } from './excelMatriks.js';
import { siapkanMatriks, eksporMatriks } from './dataMatriks.js';
import { aksiUnggahLangsung } from './unggahLangsung.js';

const STATUS_UPLOAD = ['Sudah Mengirim', 'Perlu Perbaikan', 'Terverifikasi'];
const UKURAN_HALAMAN = [10, 25, 50, 100];

// Pemeriksaan bersama untuk siapkan-unggah, validasi, dan simpan.
async function konteksUnggah(pengguna, body) {
  const data = await ambilAliran(body.aliranId);
  pastikanAkses(pengguna, data);
  if (!data.aliran.aktif) throw new GalatApi(409, 'Aliran data ini sudah dinonaktifkan.');
  const opdId = tentukanOpd(pengguna, data, body.opdId);
  const tahun = angkaBulat(body.tahun, 'Tahun', { wajib: true, min: 2000, max: 2100 });
  const triwulan = data.aliran.periode === 'triwulanan'
    ? angkaBulat(body.triwulan, 'Triwulan', { wajib: true, min: 1, max: 4 })
    : null;
  const periode = await cariPeriode(data.aliran.periode, tahun, triwulan);
  if (periode.status !== 'buka') {
    throw new GalatApi(409, `Periode ${namaPeriode(periode)} sudah ditutup. Hubungi admin BPS bila perlu mengirim data.`);
  }
  return { ...data, opdId, periode, prefiks: `${data.aliran.id}/${periode.id}/${opdId}/` };
}

function periksaPath(konteks, path) {
  if (typeof path !== 'string' || !path.startsWith(konteks.prefiks) || path.includes('..') || !/\.xlsx$/.test(path)) {
    throw new GalatApi(400, 'Berkas unggahan tidak valid. Ulangi proses unggah.');
  }
}

async function versiAktif(aliranId, opdId, periodeId) {
  return cek(await db().from('adopd_upload')
    .select('id, versi, status, diunggah_pada, jumlah_baris')
    .eq('aliran_id', aliranId).eq('opd_id', opdId).eq('periode_id', periodeId).eq('is_aktif', true)
    .maybeSingle());
}

const ringkasVersi = (v) => v && ({ versi: v.versi, status: v.status, diunggahPada: v.diunggah_pada, jumlahBaris: v.jumlah_baris });

const aliranKeKlien = (a, kolom, opdIds) => ({
  id: a.id,
  kode: a.kode,
  nama: a.nama,
  deskripsi: a.deskripsi,
  periode: a.periode,
  versiTemplate: a.versi_template,
  aktif: a.aktif,
  bentuk: a.bentuk || 'daftar',
  matriks: a.matriks || null,
  kolom,
  opdIds
});

export const aksi = {
  async profil({ pengguna }) {
    const peta = await petaNama('opd', [pengguna.opdId]);
    return { pengguna: { ...pengguna, opdNama: peta.get(pengguna.opdId) ?? null } };
  },

  async referensi({ pengguna }) {
    let q = db().from('opd').select('id, nama, kode').order('nama');
    if (pengguna.peran === 'operator') q = q.eq('id', pengguna.opdId);
    const opd = cek(await q);
    const periode = cek(await db().from('adopd_periode').select('*').order('tahun', { ascending: false }).order('triwulan'));
    return {
      opd,
      periode: periode.map((p) => ({ ...p, nama: namaPeriode(p) })),
      tahun: [...new Set(periode.map((p) => p.tahun))].sort((a, b) => b - a)
    };
  },

  async 'daftar-aliran'({ pengguna, query }) {
    const tahun = angkaBulat(query.tahun, 'Tahun', { min: 2000, max: 2100 });
    const triwulan = angkaBulat(query.triwulan, 'Triwulan', { min: 1, max: 4 });
    let q = db().from('adopd_aliran').select('*').order('nama');
    if (query.jenis === 'triwulanan' || query.jenis === 'tahunan') q = q.eq('periode', query.jenis);
    if (pengguna.peran === 'operator') {
      const milik = cek(await db().from('adopd_aliran_opd').select('aliran_id').eq('opd_id', pengguna.opdId)).map((r) => r.aliran_id);
      if (!milik.length) return { aliran: [] };
      q = q.in('id', milik).eq('aktif', true);
    } else if (query.semua !== '1') {
      q = q.eq('aktif', true);
    }
    const daftar = cek(await q);
    if (!daftar.length) return { aliran: [] };
    const ids = daftar.map((a) => a.id);
    const kolom = cek(await db().from('adopd_kolom').select('*').in('aliran_id', ids).order('urutan'));
    const penugasan = cek(await db().from('adopd_aliran_opd').select('aliran_id, opd_id').in('aliran_id', ids));

    let periodeTahun = [];
    let upload = [];
    if (tahun) {
      periodeTahun = cek(await db().from('adopd_periode').select('*').eq('tahun', tahun));
      if (periodeTahun.length) {
        let qu = db().from('adopd_upload')
          .select('aliran_id, opd_id, periode_id, versi, status, diunggah_pada, catatan_verifikasi')
          .in('aliran_id', ids).in('periode_id', periodeTahun.map((p) => p.id)).eq('is_aktif', true);
        if (pengguna.peran === 'operator') qu = qu.eq('opd_id', pengguna.opdId);
        upload = cek(await qu);
      }
    }

    return {
      aliran: daftar.map((a) => {
        const opdIds = penugasan.filter((p) => p.aliran_id === a.id).map((p) => p.opd_id);
        const periode = periodeTahun.find((p) => p.jenis === a.periode && (a.periode === 'tahunan' || p.triwulan === triwulan));
        const item = aliranKeKlien(a, kolom.filter((k) => k.aliran_id === a.id).map(kolomDariDb), opdIds);
        item.periodeTerpilih = periode ? { id: periode.id, nama: namaPeriode(periode), status: periode.status, tenggat: periode.tenggat } : null;
        const terkirim = periode ? upload.filter((u) => u.aliran_id === a.id && u.periode_id === periode.id) : [];
        if (pengguna.peran === 'operator') {
          const u = terkirim[0];
          item.statusOpd = u
            ? { status: u.status, versi: u.versi, diunggahPada: u.diunggah_pada, catatan: u.catatan_verifikasi }
            : { status: 'Belum Mengirim' };
        } else {
          const relevan = terkirim.filter((u) => opdIds.includes(u.opd_id));
          item.rekap = {
            jumlahOpd: opdIds.length,
            terkirim: relevan.length,
            terverifikasi: relevan.filter((u) => u.status === 'Terverifikasi').length,
            perluPerbaikan: relevan.filter((u) => u.status === 'Perlu Perbaikan').length
          };
        }
        return item;
      })
    };
  },

  async 'detail-aliran'({ pengguna, query }) {
    const data = await ambilAliran(query.id);
    pastikanAkses(pengguna, data);
    const { count } = await db().from('adopd_upload').select('id', { count: 'exact', head: true }).eq('aliran_id', data.aliran.id);
    return { aliran: { ...aliranKeKlien(data.aliran, data.kolom, data.opdIds), jumlahUpload: count ?? 0 } };
  },

  async 'simpan-aliran'({ req, pengguna, body }) {
    wajibAdmin(pengguna);
    const def = periksaDefinisi(body);
    const opdAda = cek(await db().from('opd').select('id').in('id', def.opdIds)).map((o) => o.id);
    const hilang = def.opdIds.filter((id) => !opdAda.includes(id));
    if (hilang.length) throw new GalatApi(422, 'Sebagian OPD tidak ditemukan.', hilang);

    let naikkan = false;
    if (body.id) {
      const lama = await ambilAliran(body.id);
      const bentukLama = lama.aliran.bentuk || 'daftar';
      naikkan = strukturBerubah(lama.kolom, def.kolom)
        || lama.aliran.periode !== def.aliran.periode
        || bentukLama !== def.aliran.bentuk
        || JSON.stringify(lama.aliran.matriks || null) !== JSON.stringify(def.aliran.matriks || null);
      if (lama.aliran.periode !== def.aliran.periode || bentukLama !== def.aliran.bentuk) {
        const { count } = await db().from('adopd_upload').select('id', { count: 'exact', head: true }).eq('aliran_id', body.id);
        if (count) throw new GalatApi(409, 'Bentuk tabel dan jenis periode tidak dapat diubah karena aliran ini sudah memiliki data unggahan.');
      }
    }
    const { data: id, error } = await db().rpc('adopd_simpan_aliran', {
      p_id: body.id || null,
      p_aliran: def.aliran,
      p_kolom: def.kolom,
      p_opd: def.opdIds,
      p_naikkan_versi: naikkan,
      p_user_id: pengguna.id
    });
    if (error) {
      if (error.code === '23505') throw new GalatApi(409, `Kode ${def.aliran.kode} sudah dipakai aliran data lain.`);
      console.error('[aliran-opd] simpan aliran', error);
      throw new GalatApi(500, 'Gagal menyimpan aliran data.');
    }
    const baru = await ambilAliran(id);
    await tulisAudit(req, pengguna, body.id ? 'ubah' : 'buat', 'aliran', id, {
      kode: def.aliran.kode, bentuk: def.aliran.bentuk, versiTemplate: baru.aliran.versi_template, versiNaik: naikkan,
      jumlahKolom: def.kolom.length, jumlahVariabel: def.aliran.matriks?.variabel.length ?? null
    });
    return { aliran: aliranKeKlien(baru.aliran, baru.kolom, baru.opdIds), versiNaik: naikkan };
  },

  async 'hapus-aliran'({ req, pengguna, body }) {
    wajibAdmin(pengguna);
    const { aliran } = await ambilAliran(body.id);
    const { count } = await db().from('adopd_upload').select('id', { count: 'exact', head: true }).eq('aliran_id', aliran.id);
    if (count) {
      cek(await db().from('adopd_aliran').update({ aktif: false, updated_at: new Date().toISOString() }).eq('id', aliran.id));
      await tulisAudit(req, pengguna, 'nonaktifkan', 'aliran', aliran.id, { kode: aliran.kode, alasan: 'memiliki data unggahan' });
      return { dinonaktifkan: true };
    }
    cek(await db().from('adopd_aliran').delete().eq('id', aliran.id));
    await tulisAudit(req, pengguna, 'hapus', 'aliran', aliran.id, { kode: aliran.kode, nama: aliran.nama });
    return { dihapus: true };
  },

  async template({ pengguna, query }) {
    const data = await ambilAliran(query.id);
    pastikanAkses(pengguna, data);
    if (data.aliran.bentuk === 'matriks') {
      const tahun = angkaBulat(query.tahun, 'Tahun', { min: 2000, max: 2100 });
      const buffer = await buatTemplateMatriks(data.aliran, tahun);
      return { berkas: buffer, nama: `Template_${data.aliran.kode}${tahun ? `_${tahun}` : ''}_v${data.aliran.versi_template}.xlsx` };
    }
    const buffer = await buatTemplate(data.aliran, data.kolom);
    return { berkas: buffer, nama: `Template_${data.aliran.kode}_v${data.aliran.versi_template}.xlsx` };
  },

  async 'siapkan-unggah'({ pengguna, body }) {
    const nama = String(body.namaFile || '');
    if (!/\.xlsx$/i.test(nama)) throw new GalatApi(415, 'Hanya file .xlsx yang diterima.');
    const ukuran = Number(body.ukuran);
    if (!Number.isFinite(ukuran) || ukuran <= 0) throw new GalatApi(400, 'File kosong.');
    if (ukuran > UKURAN_MAKS_BYTE) throw new GalatApi(413, 'Ukuran file melebihi 5 MB.');
    const k = await konteksUnggah(pengguna, body);
    const path = `${k.prefiks}${Date.now()}-${randomUUID()}.xlsx`;
    const { data, error } = await db().storage.from(BUCKET).createSignedUploadUrl(path);
    if (error) {
      console.error('[aliran-opd] signed upload', error);
      throw new GalatApi(500, 'Gagal menyiapkan tempat unggah. Pastikan bucket "aliran-opd" sudah dibuat.');
    }
    return { bucket: BUCKET, path: data.path, token: data.token };
  },

  async validasi({ pengguna, body }) {
    const k = await konteksUnggah(pengguna, body);
    periksaPath(k, body.path);
    const buffer = await unduhStaging(body.path);
    const hasil = await bacaUnggahan(buffer, k.aliran, k.kolom, k.periode.tahun);
    const lolos = !hasil.galatBerkas && hasil.totalGalat === 0;
    if (!lolos) await db().storage.from(BUCKET).remove([body.path]);
    const matriks = k.aliran.bentuk === 'matriks';
    return {
      lolos,
      galatBerkas: hasil.galatBerkas ?? null,
      galat: hasil.galat ?? [],
      totalGalat: hasil.totalGalat ?? 0,
      jumlahBaris: hasil.baris?.length ?? 0,
      bentuk: matriks ? 'matriks' : 'daftar',
      matriks: matriks ? k.aliran.matriks : null,
      tahun: k.periode.tahun,
      // Matriks perlu semua sel untuk menggambar tabel; daftar cukup 100 baris pertama.
      pratinjau: lolos ? (matriks ? hasil.baris : hasil.baris.slice(0, 100)) : [],
      kolom: k.kolom,
      periode: { id: k.periode.id, nama: namaPeriode(k.periode) },
      versiAktif: ringkasVersi(await versiAktif(k.aliran.id, k.opdId, k.periode.id))
    };
  },

  async simpan({ req, pengguna, body }) {
    const k = await konteksUnggah(pengguna, body);
    periksaPath(k, body.path);
    const buffer = await unduhStaging(body.path);
    const hasil = await bacaUnggahan(buffer, k.aliran, k.kolom, k.periode.tahun);
    if (hasil.galatBerkas || hasil.totalGalat) {
      throw new GalatApi(422, hasil.galatBerkas || `File masih memiliki ${hasil.totalGalat} kesalahan.`);
    }
    const lama = await versiAktif(k.aliran.id, k.opdId, k.periode.id);
    if (lama && body.konfirmasiTimpa !== true) {
      throw new GalatApi(409, `Periode ini sudah memiliki kiriman versi ${lama.versi}. Konfirmasi untuk mengarsipkannya.`, { perluKonfirmasi: true });
    }
    const namaFile = bersihkanNamaFile(body.namaFile);
    const { data: upload, error } = await db().rpc('adopd_simpan_upload', {
      p_aliran_id: k.aliran.id,
      p_opd_id: k.opdId,
      p_periode_id: k.periode.id,
      p_user_id: pengguna.id,
      p_nama_file: namaFile,
      p_storage_path: body.path,
      p_ukuran: buffer.length,
      p_versi_template: k.aliran.versi_template,
      p_baris: hasil.baris
    });
    if (error) {
      console.error('[aliran-opd] simpan upload', error);
      throw new GalatApi(500, 'Gagal menyimpan data. Coba lagi.');
    }
    await tulisAudit(req, pengguna, 'unggah', 'upload', upload.id, {
      aliran: k.aliran.kode, opd: k.opdId, periode: namaPeriode(k.periode), versi: upload.versi,
      jumlahBaris: upload.jumlah_baris, namaFile, menggantikanVersi: lama?.versi ?? null
    });
    return { upload: { id: upload.id, versi: upload.versi, jumlahBaris: upload.jumlah_baris, status: upload.status } };
  },

  async 'batal-unggah'({ pengguna, body }) {
    const path = String(body.path || '');
    const bagian = path.split('/');
    const langsung = bagian[0] === 'langsung';
    if (bagian.length !== (langsung ? 3 : 4) || path.includes('..')) throw new GalatApi(400, 'Path tidak valid.');
    const opdPath = langsung ? bagian[1] : bagian[2];
    if (pengguna.peran === 'operator' && opdPath !== pengguna.opdId) throw new GalatApi(403, 'Akses ditolak.');
    const tabel = langsung ? 'adopd_unggah_langsung' : 'adopd_upload';
    const dipakai = cek(await db().from(tabel).select('id').eq('storage_path', path).limit(1));
    if (!dipakai.length) await db().storage.from(BUCKET).remove([path]);
    return { ok: true };
  },

  async data(konteks) {
    const data = await ambilAliran(konteks.query.aliranId);
    if (data.aliran.bentuk === 'matriks') return siapkanMatriks(konteks, data);
    return siapkanData(konteks, { halaman: true });
  },

  async ekspor(konteks) {
    const { req, pengguna, query } = konteks;
    const data = await ambilAliran(query.aliranId);
    if (data.aliran.bentuk === 'matriks') {
      const m = await siapkanMatriks(konteks, data);
      await tulisAudit(req, pengguna, 'ekspor', 'data', m.aliran.id, { format: query.format, opd: m.opdId, jumlahSel: m.sel.length });
      return eksporMatriks(data.aliran, m, query.format);
    }
    const hasil = await siapkanData(konteks, { halaman: false });
    const kolomEkspor = [
      { kode: '_opd', label: 'OPD', tipe: 'teks' },
      { kode: '_periode', label: 'Periode', tipe: 'teks' },
      ...hasil.kolom.map((k) => ({ kode: k.kode, label: judulKolom({ ...k, wajib: false }), tipe: k.tipe }))
    ];
    const nama = `${hasil.aliran.kode}_${query.tahun}${query.triwulan ? `_TW${query.triwulan}` : ''}`;
    await tulisAudit(req, pengguna, 'ekspor', 'data', hasil.aliran.id, { format: query.format, jumlahBaris: hasil.totalBaris });
    if (query.format === 'csv') {
      return { berkas: eksporCsv({ kolom: kolomEkspor, baris: hasil.baris }), nama: `${nama}.csv`, mime: 'text/csv; charset=utf-8' };
    }
    const berkas = await eksporXlsx({
      kolom: kolomEkspor,
      baris: hasil.baris,
      total: hasil.total && Object.keys(hasil.total).length ? hasil.total : null,
      info: [
        ['Aliran data', `${hasil.aliran.kode} - ${hasil.aliran.nama}`],
        ['Tahun', query.tahun],
        ['Triwulan', query.triwulan || 'Semua'],
        ['Pencarian', query.cari || '-'],
        ['Jumlah baris', hasil.totalBaris],
        ['Diekspor oleh', pengguna.nama],
        ['Diekspor pada', new Date().toISOString()]
      ]
    });
    return { berkas, nama: `${nama}.xlsx` };
  },

  async status({ pengguna, query }) {
    const tahun = angkaBulat(query.tahun, 'Tahun', { wajib: true, min: 2000, max: 2100 });
    let qa = db().from('adopd_aliran').select('id, kode, nama, periode').eq('aktif', true).order('nama');
    if (query.aliranId) {
      if (!idValid(query.aliranId)) throw new GalatApi(400, 'Aliran data tidak valid.');
      qa = qa.eq('id', query.aliranId);
    }
    const daftar = cek(await qa);
    let penugasan = daftar.length
      ? cek(await db().from('adopd_aliran_opd').select('aliran_id, opd_id').in('aliran_id', daftar.map((a) => a.id)))
      : [];
    if (pengguna.peran === 'operator') penugasan = penugasan.filter((p) => p.opd_id === pengguna.opdId);
    const periode = cek(await db().from('adopd_periode').select('*').eq('tahun', tahun).order('triwulan'));
    const upload = penugasan.length && periode.length
      ? cek(await db().from('adopd_upload')
        .select('id, aliran_id, opd_id, periode_id, versi, status, diunggah_pada, jumlah_baris, catatan_verifikasi, nama_file, diunggah_oleh')
        .in('aliran_id', daftar.map((a) => a.id)).in('periode_id', periode.map((p) => p.id)).eq('is_aktif', true))
      : [];
    const namaOpd = await petaNama('opd', penugasan.map((p) => p.opd_id));
    const namaUser = await petaNama('users', upload.map((u) => u.diunggah_oleh));
    const ringkasan = { 'Belum Mengirim': 0, 'Sudah Mengirim': 0, 'Perlu Perbaikan': 0, Terverifikasi: 0 };

    const aliran = daftar.map((a) => {
      const kolomPeriode = periode.filter((p) => p.jenis === a.periode).map((p) => ({ id: p.id, nama: namaPeriode(p), status: p.status, tenggat: p.tenggat }));
      const baris = penugasan.filter((p) => p.aliran_id === a.id)
        .map((p) => ({
          opdId: p.opd_id,
          opdNama: namaOpd.get(p.opd_id) ?? p.opd_id,
          sel: Object.fromEntries(kolomPeriode.map((kp) => {
            const u = upload.find((x) => x.aliran_id === a.id && x.opd_id === p.opd_id && x.periode_id === kp.id);
            const sel = u
              ? {
                status: u.status, uploadId: u.id, versi: u.versi, diunggahPada: u.diunggah_pada, jumlahBaris: u.jumlah_baris,
                catatan: u.catatan_verifikasi, namaFile: u.nama_file, pengunggah: namaUser.get(u.diunggah_oleh) ?? '-'
              }
              : { status: 'Belum Mengirim' };
            ringkasan[sel.status] += 1;
            return [kp.id, sel];
          }))
        }))
        .sort((x, y) => x.opdNama.localeCompare(y.opdNama, 'id'));
      return { id: a.id, kode: a.kode, nama: a.nama, periode: a.periode, kolomPeriode, baris };
    }).filter((a) => a.baris.length);

    return { tahun, aliran, ringkasan };
  },

  async 'ubah-status'({ req, pengguna, body }) {
    wajibAdmin(pengguna);
    if (!STATUS_UPLOAD.includes(body.status)) throw new GalatApi(400, 'Status tidak dikenal.');
    const catatan = String(body.catatan || '').trim().slice(0, 1000);
    if (body.status === 'Perlu Perbaikan' && !catatan) throw new GalatApi(400, 'Tuliskan catatan perbaikan untuk OPD.');
    if (!idValid(body.uploadId)) throw new GalatApi(400, 'Unggahan tidak valid.');
    const u = cek(await db().from('adopd_upload').select('id, status, is_aktif').eq('id', body.uploadId).maybeSingle());
    if (!u) throw new GalatApi(404, 'Unggahan tidak ditemukan.');
    if (!u.is_aktif) throw new GalatApi(409, 'Versi ini sudah diarsipkan. Ubah status pada versi terbaru.');
    cek(await db().from('adopd_upload').update({
      status: body.status,
      catatan_verifikasi: catatan || null,
      diverifikasi_oleh: pengguna.id,
      diverifikasi_pada: new Date().toISOString()
    }).eq('id', u.id));
    await tulisAudit(req, pengguna, 'ubah-status', 'upload', u.id, { dari: u.status, ke: body.status, catatan });
    return { ok: true };
  },

  async riwayat({ pengguna, query }) {
    const hal = angkaBulat(query.hal, 'Halaman', { min: 1 }) || 1;
    const per = 25;
    let q = db().from('adopd_upload').select('*', { count: 'exact' }).order('diunggah_pada', { ascending: false });
    if (pengguna.peran === 'operator') q = q.eq('opd_id', pengguna.opdId);
    else if (query.opdId) q = q.eq('opd_id', query.opdId);
    if (query.aliranId) {
      if (!idValid(query.aliranId)) throw new GalatApi(400, 'Aliran data tidak valid.');
      q = q.eq('aliran_id', query.aliranId);
    }
    if (query.tahun) {
      const tahun = angkaBulat(query.tahun, 'Tahun', { min: 2000, max: 2100 });
      const ids = cek(await db().from('adopd_periode').select('id').eq('tahun', tahun)).map((p) => p.id);
      if (!ids.length) return { riwayat: [], total: 0, hal, per };
      q = q.in('periode_id', ids);
    }
    const { data, error, count } = await q.range((hal - 1) * per, hal * per - 1);
    if (error) throw new GalatApi(500, 'Gagal memuat riwayat.');
    const aliran = cek(await db().from('adopd_aliran').select('id, kode, nama').in('id', [...new Set(data.map((u) => u.aliran_id))]));
    const periode = cek(await db().from('adopd_periode').select('*').in('id', [...new Set(data.map((u) => u.periode_id))]));
    const namaOpd = await petaNama('opd', data.map((u) => u.opd_id));
    const namaUser = await petaNama('users', data.flatMap((u) => [u.diunggah_oleh, u.diverifikasi_oleh]));
    return {
      total: count ?? 0,
      hal,
      per,
      riwayat: data.map((u) => {
        const a = aliran.find((x) => x.id === u.aliran_id);
        return {
          id: u.id,
          aliranKode: a?.kode,
          aliranNama: a?.nama,
          opdNama: namaOpd.get(u.opd_id) ?? u.opd_id,
          periode: namaPeriode(periode.find((p) => p.id === u.periode_id)),
          versi: u.versi,
          namaFile: u.nama_file,
          ukuran: u.ukuran_byte,
          jumlahBaris: u.jumlah_baris,
          status: u.status,
          aktif: u.is_aktif,
          catatan: u.catatan_verifikasi,
          pengunggah: namaUser.get(u.diunggah_oleh) ?? '-',
          diunggahPada: u.diunggah_pada,
          verifikator: namaUser.get(u.diverifikasi_oleh) ?? null,
          diverifikasiPada: u.diverifikasi_pada
        };
      })
    };
  },

  async 'unduh-file'({ pengguna, query }) {
    if (!idValid(query.uploadId)) throw new GalatApi(400, 'Unggahan tidak valid.');
    const u = cek(await db().from('adopd_upload').select('opd_id, storage_path, nama_file').eq('id', query.uploadId).maybeSingle());
    if (!u || (pengguna.peran === 'operator' && u.opd_id !== pengguna.opdId)) throw new GalatApi(404, 'Unggahan tidak ditemukan.');
    const { data, error } = await db().storage.from(BUCKET).createSignedUrl(u.storage_path, 60, { download: u.nama_file });
    if (error) throw new GalatApi(404, 'File asli tidak ditemukan di penyimpanan.');
    return { url: data.signedUrl };
  },

  async periode({ pengguna, query }) {
    wajibAdmin(pengguna);
    let q = db().from('adopd_periode').select('*').order('tahun', { ascending: false }).order('jenis', { ascending: false }).order('triwulan');
    if (query.tahun) q = q.eq('tahun', angkaBulat(query.tahun, 'Tahun', { min: 2000, max: 2100 }));
    return { periode: cek(await q).map((p) => ({ ...p, nama: namaPeriode(p) })) };
  },

  async 'buat-periode'({ req, pengguna, body }) {
    wajibAdmin(pengguna);
    const tahun = angkaBulat(body.tahun, 'Tahun', { wajib: true, min: 2000, max: 2100 });
    const ada = cek(await db().from('adopd_periode').select('jenis, triwulan').eq('tahun', tahun));
    const calon = [1, 2, 3, 4].map((t) => ({ jenis: 'triwulanan', tahun, triwulan: t, status: 'tutup' }))
      .concat([{ jenis: 'tahunan', tahun, triwulan: null, status: 'tutup' }])
      .filter((c) => !ada.some((a) => a.jenis === c.jenis && (a.triwulan ?? null) === c.triwulan));
    if (calon.length) cek(await db().from('adopd_periode').insert(calon));
    await tulisAudit(req, pengguna, 'buat', 'periode', String(tahun), { jumlah: calon.length });
    return { dibuat: calon.length };
  },

  async 'simpan-periode'({ req, pengguna, body }) {
    wajibAdmin(pengguna);
    if (!idValid(body.id)) throw new GalatApi(400, 'Periode tidak valid.');
    if (!['buka', 'tutup'].includes(body.status)) throw new GalatApi(400, 'Status periode harus buka atau tutup.');
    const tenggat = body.tenggat || null;
    if (tenggat && !/^\d{4}-\d{2}-\d{2}$/.test(tenggat)) throw new GalatApi(400, 'Format tenggat tidak valid.');
    const lama = cek(await db().from('adopd_periode').select('*').eq('id', body.id).maybeSingle());
    if (!lama) throw new GalatApi(404, 'Periode tidak ditemukan.');
    cek(await db().from('adopd_periode').update({ status: body.status, tenggat }).eq('id', body.id));
    await tulisAudit(req, pengguna, 'ubah', 'periode', body.id, {
      periode: namaPeriode(lama), dari: { status: lama.status, tenggat: lama.tenggat }, ke: { status: body.status, tenggat }
    });
    return { ok: true };
  },

  async audit({ pengguna, query }) {
    wajibAdmin(pengguna);
    const hal = angkaBulat(query.hal, 'Halaman', { min: 1 }) || 1;
    const per = 50;
    const { data, error, count } = await db().from('adopd_audit_log').select('*', { count: 'exact' })
      .order('waktu', { ascending: false }).range((hal - 1) * per, hal * per - 1);
    if (error) throw new GalatApi(500, 'Gagal memuat log audit.');
    return { log: data, total: count ?? 0, hal, per };
  }
};

Object.assign(aksi, aksiUnggahLangsung);

async function siapkanData({ pengguna, query }, { halaman }) {
  const { aliran, kolom, opdIds } = await ambilAliran(query.aliranId);
  pastikanAkses(pengguna, { aliran, opdIds });
  const tahun = angkaBulat(query.tahun, 'Tahun', { wajib: true, min: 2000, max: 2100 });
  const triwulan = aliran.periode === 'triwulanan' ? angkaBulat(query.triwulan, 'Triwulan', { min: 1, max: 4 }) : null;
  const opdFilter = pengguna.peran === 'operator' ? pengguna.opdId : query.opdId || null;

  let qp = db().from('adopd_periode').select('*').eq('jenis', aliran.periode).eq('tahun', tahun);
  if (triwulan) qp = qp.eq('triwulan', triwulan);
  const periode = cek(await qp);
  const kosong = { aliran: { id: aliran.id, kode: aliran.kode, nama: aliran.nama, periode: aliran.periode }, kolom, baris: [], totalBaris: 0, total: {}, subtotal: [], sumber: [], hal: 1, per: 25 };
  if (!periode.length) return kosong;

  let qu = db().from('adopd_upload').select('id, opd_id, periode_id, versi, status, diunggah_pada')
    .eq('aliran_id', aliran.id).in('periode_id', periode.map((p) => p.id)).eq('is_aktif', true);
  if (opdFilter) qu = qu.eq('opd_id', opdFilter);
  const upload = cek(await qu);
  if (!upload.length) return kosong;

  const namaOpd = await petaNama('opd', upload.map((u) => u.opd_id));
  const infoUpload = new Map(upload.map((u) => [u.id, u]));
  const isian = [];
  for (let i = 0; i < upload.length; i += 100) {
    const ids = upload.slice(i, i + 100).map((u) => u.id);
    isian.push(...await ambilSemua(() => db().from('adopd_data_isian')
      .select('id, upload_id, nomor_baris, nilai').in('upload_id', ids).order('id')));
  }

  let baris = isian.map((r) => {
    const u = infoUpload.get(r.upload_id);
    const p = periode.find((x) => x.id === u.periode_id);
    return {
      ...r.nilai,
      _id: r.id,
      _opdId: u.opd_id,
      _opd: namaOpd.get(u.opd_id) ?? u.opd_id,
      _periode: namaPeriode(p),
      _urutPeriode: p.triwulan ?? 0,
      _baris: r.nomor_baris
    };
  });

  const cari = String(query.cari || '').trim().toLowerCase();
  if (cari) {
    baris = baris.filter((b) => [b._opd, b._periode, ...kolom.map((k) => b[k.kode])]
      .some((v) => v !== null && v !== undefined && String(v).toLowerCase().includes(cari)));
  }

  const urut = query.urut && (query.urut === '_opd' || query.urut === '_periode' || kolom.some((k) => k.kode === query.urut)) ? query.urut : null;
  const arah = query.arah === 'desc' ? -1 : 1;
  const banding = (a, b) => {
    if (a === b) return 0;
    if (a === null || a === undefined) return 1;
    if (b === null || b === undefined) return -1;
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    return String(a).localeCompare(String(b), 'id', { numeric: true });
  };
  baris.sort((x, y) => {
    if (urut) {
      const h = urut === '_periode' ? x._urutPeriode - y._urutPeriode : banding(x[urut], y[urut]);
      if (h) return h * arah;
    }
    return x._opd.localeCompare(y._opd, 'id') || x._urutPeriode - y._urutPeriode || x._baris - y._baris;
  });

  const kolomJumlah = kolom.filter((k) => k.dijumlah);
  const jumlahkan = (daftar) => Object.fromEntries(kolomJumlah.map((k) => [
    k.kode, Math.round(daftar.reduce((s, b) => s + (typeof b[k.kode] === 'number' ? b[k.kode] : 0), 0) * 1e6) / 1e6
  ]));
  const opdUnik = [...new Set(baris.map((b) => b._opdId))];
  const subtotal = kolomJumlah.length && opdUnik.length > 1
    ? opdUnik.map((id) => {
      const milik = baris.filter((b) => b._opdId === id);
      return { opdId: id, opd: milik[0]._opd, jumlahBaris: milik.length, ...jumlahkan(milik) };
    }).sort((a, b) => a.opd.localeCompare(b.opd, 'id'))
    : [];

  const per = UKURAN_HALAMAN.includes(Number(query.per)) ? Number(query.per) : 25;
  const totalBaris = baris.length;
  const halMaks = Math.max(1, Math.ceil(totalBaris / per));
  const hal = Math.min(angkaBulat(query.hal, 'Halaman', { min: 1 }) || 1, halMaks);

  return {
    aliran: kosong.aliran,
    kolom,
    baris: halaman ? baris.slice((hal - 1) * per, hal * per) : baris,
    totalBaris,
    total: jumlahkan(baris),
    subtotal,
    sumber: upload.map((u) => ({
      opd: namaOpd.get(u.opd_id), periode: namaPeriode(periode.find((p) => p.id === u.periode_id)), versi: u.versi, status: u.status
    })),
    hal,
    per
  };
}
