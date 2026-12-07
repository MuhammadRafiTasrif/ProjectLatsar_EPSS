// Kompres PDF di browser sebelum diunggah.
// Tahap 1 (tanpa mengubah isi): simpan ulang dengan object stream, membuang data sisa.
// Tahap 2 (hanya bila masih di atas AMBANG_GAMBAR): halaman dirender ulang menjadi gambar JPEG.
// Teks di hasil tahap 2 tidak bisa lagi disalin, jadi tahap ini hanya untuk berkas besar
// (biasanya hasil pindai) dan hasilnya dipakai hanya bila benar-benar lebih kecil.
import * as pdfjs from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

const AMBANG_GAMBAR = 2 * 1024 * 1024;
const LEBAR_RENDER = 1400; // piksel, kira-kira 165 dpi untuk A4
const MUTU_JPEG = 0.7;
const MAKS_HALAMAN_GAMBAR = 150;

async function simpanUlang(data) {
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.load(data, { ignoreEncryption: true, updateMetadata: false });
  return doc.save({ useObjectStreams: true });
}

async function jadikanGambar(data) {
  const { PDFDocument } = await import('pdf-lib');
  pdfjs.GlobalWorkerOptions.workerSrc = pdfjsWorker;
  const tugas = pdfjs.getDocument({ data: data.slice() });
  try {
    return await renderSemua(PDFDocument, await tugas.promise);
  } finally {
    await tugas.destroy();
  }
}

async function renderSemua(PDFDocument, sumber) {
  if (sumber.numPages > MAKS_HALAMAN_GAMBAR) return null;
  const hasil = await PDFDocument.create();
  const kanvas = document.createElement('canvas');
  const ctx = kanvas.getContext('2d');
  for (let n = 1; n <= sumber.numPages; n += 1) {
    const halaman = await sumber.getPage(n);
    const asli = halaman.getViewport({ scale: 1 });
    const vp = halaman.getViewport({ scale: Math.min(LEBAR_RENDER / asli.width, 3) });
    kanvas.width = Math.ceil(vp.width);
    kanvas.height = Math.ceil(vp.height);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, kanvas.width, kanvas.height);
    await halaman.render({ canvasContext: ctx, viewport: vp }).promise;
    const blob = await new Promise((r) => kanvas.toBlob(r, 'image/jpeg', MUTU_JPEG));
    const jpg = await hasil.embedJpg(await blob.arrayBuffer());
    hasil.addPage([asli.width, asli.height]).drawImage(jpg, { x: 0, y: 0, width: asli.width, height: asli.height });
    halaman.cleanup();
  }
  return hasil.save({ useObjectStreams: true });
}

// Mengembalikan { file, awal, akhir }. Bila kompres gagal atau tidak lebih kecil, file asli dipakai.
export async function kompresPdf(file) {
  const awal = file.size;
  const data = new Uint8Array(await file.arrayBuffer());
  let terbaik = data;
  try {
    const ulang = await simpanUlang(data);
    if (ulang.length < terbaik.length) terbaik = ulang;
  } catch (e) {
    console.warn('[kompresPdf] simpan ulang gagal', e);
  }
  if (terbaik.length > AMBANG_GAMBAR) {
    try {
      const gambar = await jadikanGambar(data);
      if (gambar && gambar.length < terbaik.length * 0.8) terbaik = gambar;
    } catch (e) {
      console.warn('[kompresPdf] render gambar gagal', e);
    }
  }
  if (terbaik === data) return { file, awal, akhir: awal };
  return {
    file: new File([terbaik], file.name, { type: 'application/pdf', lastModified: Date.now() }),
    awal,
    akhir: terbaik.length
  };
}

export const ukuranMb = (b) => `${(b / 1024 / 1024).toLocaleString('id-ID', { maximumFractionDigits: 1 })} MB`;
