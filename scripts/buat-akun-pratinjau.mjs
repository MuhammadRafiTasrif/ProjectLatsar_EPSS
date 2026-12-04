// Membuat peran dan akun "Pratinjau": melihat semua tampilan admin tanpa bisa mengubah data.
// Akun ini untuk dibagikan ke pihak yang ingin mempelajari atau menduplikasi SIMPONITAS.
//
//   node scripts/buat-akun-pratinjau.mjs <sandi> [--reset]
//
// --reset : sandi akun yang sudah ada diganti dengan sandi baru.
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import { PANJANG_MIN_SANDI, pastikanAkun } from '../api/_lib/akun.js';

const [sandi, ...opsi] = process.argv.slice(2);
if (!sandi || sandi.length < PANJANG_MIN_SANDI) {
  console.error(`Pakai: node scripts/buat-akun-pratinjau.mjs <sandi minimal ${PANJANG_MIN_SANDI} karakter> [--reset]`);
  process.exit(1);
}

const env = Object.fromEntries(fs.readFileSync('.env', 'utf8').split(/\r?\n/)
  .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
  .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const db = createClient(env.SUPABASE_URL || env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const cek = ({ data, error }) => { if (error) throw error; return data; };

const ID = 'usr-pratinjau';
const USERNAME = 'pratinjau';

cek(await db.from('roles').upsert({
  id: 'role-pratinjau',
  name: 'Pratinjau (Hanya Lihat)',
  badge: 'Hanya Lihat',
  description: 'Melihat semua tampilan admin tanpa bisa menyimpan, mengubah, atau menghapus data.',
  permissions: {}
}));

const ada = cek(await db.from('users').select('id').eq('id', ID).maybeSingle());
if (!ada) {
  cek(await db.from('users').insert({
    id: ID, nip: USERNAME, nama: 'Akun Pratinjau', email: '', instansi: 'Pratinjau SIMPONITAS',
    opd_id: null, role_id: 'role-pratinjau', password: '', status: 'Aktif'
  }));
}
const hasil = await pastikanAkun(db, ID, sandi, { timpa: opsi.includes('--reset') });
console.log(`Akun ${USERNAME}: ${hasil.status}`);
