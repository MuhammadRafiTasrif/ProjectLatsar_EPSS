// Satu serverless function untuk seluruh fitur Aliran Data Excel (dipilih lewat ?aksi=...),
// agar tidak menambah jumlah function di Vercel.
import { GalatApi, MIME_XLSX } from './_lib/aliranOpd/dasar.js';
import { penggunaDariPermintaan } from './_lib/aliranOpd/auth.js';
import { aksi } from './_lib/aliranOpd/aksi.js';

const METODE = {
  'simpan-aliran': 'POST',
  'hapus-aliran': 'POST',
  'siapkan-unggah': 'POST',
  validasi: 'POST',
  simpan: 'POST',
  'batal-unggah': 'POST',
  'ubah-status': 'POST',
  'buat-periode': 'POST',
  'simpan-periode': 'POST',
  'siapkan-unggah-langsung': 'POST',
  'simpan-unggah-langsung': 'POST',
  'hapus-unggah-langsung': 'POST'
};
const BATAS_BODY = 2 * 1024 * 1024;

async function bacaBody(req) {
  if (req.body !== undefined) {
    return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  }
  const potongan = [];
  let ukuran = 0;
  for await (const p of req) {
    ukuran += p.length;
    if (ukuran > BATAS_BODY) throw new GalatApi(413, 'Permintaan terlalu besar.');
    potongan.push(p);
  }
  const teks = Buffer.concat(potongan).toString('utf8');
  return teks ? JSON.parse(teks) : {};
}

function kirimJson(res, status, isi) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(isi));
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const url = new URL(req.url, 'http://localhost');
  const query = Object.fromEntries(url.searchParams);
  const nama = query.aksi;
  const fn = aksi[nama];

  try {
    if (!fn) throw new GalatApi(404, 'Aksi tidak dikenal.');
    const metode = METODE[nama] || 'GET';
    if (req.method !== metode) throw new GalatApi(405, `Gunakan metode ${metode}.`);

    let body = {};
    if (metode === 'POST') {
      try {
        body = await bacaBody(req);
      } catch (e) {
        if (e instanceof GalatApi) throw e;
        throw new GalatApi(400, 'Format permintaan tidak valid.');
      }
    }
    const pengguna = await penggunaDariPermintaan(req);
    const hasil = await fn({ req, pengguna, query, body });

    if (hasil?.berkas) {
      res.statusCode = 200;
      res.setHeader('Content-Type', hasil.mime || MIME_XLSX);
      res.setHeader('Content-Disposition', `attachment; filename="${hasil.nama.replace(/[^\w.-]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(hasil.nama)}`);
      res.setHeader('Content-Length', hasil.berkas.length);
      res.end(hasil.berkas);
      return;
    }
    kirimJson(res, 200, hasil);
  } catch (e) {
    if (e instanceof GalatApi) {
      kirimJson(res, e.status, { pesan: e.message, detail: e.detail ?? null });
      return;
    }
    console.error('[aliran-opd] galat tak terduga', e);
    kirimJson(res, 500, { pesan: 'Terjadi kesalahan pada server. Coba lagi beberapa saat.' });
  }
}
