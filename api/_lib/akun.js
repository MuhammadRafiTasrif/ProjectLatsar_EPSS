// Pengelolaan akun login (Supabase Auth). Dipakai oleh api/akun.js dan skrip pembuatan akun OPD.
export const DOMAIN_AKUN = 'akun.simponitas.id';
export const emailAkun = (userId) => `${String(userId).toLowerCase()}@${DOMAIN_AKUN}`;
export const PANJANG_MIN_SANDI = 8;

export function idDariEmail(email = '') {
  const [nama, domain] = String(email).toLowerCase().split('@');
  return domain === DOMAIN_AKUN ? nama : null;
}

export async function cariAkunAuth(db, email) {
  const target = email.toLowerCase();
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const ada = data.users.find((u) => (u.email || '').toLowerCase() === target);
    if (ada) return ada;
    if (data.users.length < 1000) return null;
  }
  return null;
}

// Membuat akun bila belum ada. Bila sudah ada, sandinya diganti hanya kalau timpa = true.
export async function pastikanAkun(db, userId, sandi, { timpa = false } = {}) {
  const email = emailAkun(userId);
  const dibuat = await db.auth.admin.createUser({ email, password: sandi, email_confirm: true });
  if (!dibuat.error) return { status: 'dibuat' };
  if (!/already|registered|exists/i.test(dibuat.error.message)) throw dibuat.error;
  if (!timpa) return { status: 'sudah-ada' };
  const akun = await cariAkunAuth(db, email);
  if (!akun) throw new Error(`Akun ${email} tidak ditemukan.`);
  const { error } = await db.auth.admin.updateUserById(akun.id, { password: sandi });
  if (error) throw error;
  return { status: 'diperbarui' };
}
