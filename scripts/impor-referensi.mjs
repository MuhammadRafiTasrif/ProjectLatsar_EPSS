// Impor bahan dari folder referensi/ ke Supabase:
//   1. definisi aliran data (template) dari scripts/data/aliran-referensi.mjs
//   2. setiap file Excel referensi sebagai "unggah langsung" milik instansinya
// Aman dijalankan ulang: kode aliran atau file yang sudah ada dilewati.
//
// node scripts/impor-referensi.mjs            -> definisi + file
// node scripts/impor-referensi.mjs --definisi -> definisi saja
// node scripts/impor-referensi.mjs --file     -> file saja
// node scripts/impor-referensi.mjs --cek      -> hanya memeriksa definisi, tanpa database
import { existsSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

for (const baris of (existsSync('.env') ? readFileSync('.env', 'utf8') : '').split(/\r?\n/)) {
  const m = baris.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
  if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
}

const { DEFINISI, FILE_REFERENSI } = await import('./data/aliran-referensi.mjs');
const { periksaDefinisi } = await import('../api/_lib/aliranOpd/kolom.js');

const argumen = new Set(process.argv.slice(2));
const semua = !argumen.has('--definisi') && !argumen.has('--file');

console.log('Memeriksa definisi');
const siap = [];
let galatDefinisi = 0;
for (const d of DEFINISI) {
  try {
    siap.push(periksaDefinisi(d));
  } catch (e) {
    galatDefinisi += 1;
    console.error(`  GAGAL ${d.kode}: ${e.message}\n    ${(e.detail || []).join('\n    ')}`);
  }
}
console.log(`  ${siap.length} definisi valid${galatDefinisi ? `, ${galatDefinisi} gagal` : ''}.`);
if (galatDefinisi) process.exit(1);
if (argumen.has('--cek')) process.exit(0);

const { db, BUCKET, MIME_XLSX } = await import('../api/_lib/aliranOpd/dasar.js');
const { simpanUnggahLangsung } = await import('../api/_lib/aliranOpd/unggahLangsung.js');

if (semua || argumen.has('--definisi')) {
  console.log('Definisi aliran data');
  const { data: ada, error } = await db().from('adopd_aliran').select('kode');
  if (error) throw new Error(`Gagal membaca adopd_aliran: ${error.message}. Sudah menjalankan migrasi 20261127?`);
  const kodeAda = new Set(ada.map((a) => a.kode));
  for (const def of siap) {
    if (kodeAda.has(def.aliran.kode)) {
      console.log(`  lewati ${def.aliran.kode} (sudah ada)`);
      continue;
    }
    const { error: e } = await db().rpc('adopd_simpan_aliran', {
      p_id: null, p_aliran: def.aliran, p_kolom: def.kolom, p_opd: def.opdIds, p_naikkan_versi: false, p_user_id: 'usr-1'
    });
    if (e) {
      console.error(`  GAGAL ${def.aliran.kode}: ${e.message}`);
      process.exitCode = 1;
    } else {
      console.log(`  dibuat ${def.aliran.kode} (${def.aliran.bentuk})`);
    }
  }
}

if (semua || argumen.has('--file')) {
  console.log('File referensi sebagai unggah langsung');
  for (const [nama, info] of Object.entries(FILE_REFERENSI)) {
    const lokasi = `referensi/${nama}`;
    if (!existsSync(lokasi)) {
      console.log(`  lewati ${nama} (file tidak ada)`);
      continue;
    }
    const { data: ada } = await db().from('adopd_unggah_langsung').select('id').eq('opd_id', info.opdId).eq('nama_file', nama).limit(1);
    if (ada?.length) {
      console.log(`  lewati ${nama} (sudah diimpor)`);
      continue;
    }
    const buffer = readFileSync(lokasi);
    const path = `langsung/${info.opdId}/${Date.now()}-${randomUUID()}.xlsx`;
    const { error: eUnggah } = await db().storage.from(BUCKET).upload(path, buffer, { contentType: MIME_XLSX });
    if (eUnggah) {
      console.error(`  GAGAL ${nama}: ${eUnggah.message}`);
      process.exitCode = 1;
      continue;
    }
    try {
      const h = await simpanUnggahLangsung({
        opdId: info.opdId,
        judul: info.judul,
        keterangan: 'Diimpor dari berkas referensi yang dikumpulkan BPS Kabupaten Pasaman.',
        tahun: info.tahun ?? null,
        periodeLabel: info.periode,
        namaFile: nama,
        path,
        buffer,
        penggunaId: null
      });
      console.log(`  diimpor ${nama} (${h.jumlahSheet} sheet)`);
    } catch (e) {
      await db().storage.from(BUCKET).remove([path]);
      console.error(`  GAGAL ${nama}: ${e.message}`);
      process.exitCode = 1;
    }
  }
}
