import { supabase } from '../lib/supabaseClient';

const ENDPOINT = '/api/aliran-opd';
let headerPengguna = '';

export class GalatPermintaan extends Error {
  constructor(status, pesan, detail) {
    super(pesan);
    this.status = status;
    this.detail = detail;
  }
}

// Identitas pengguna yang dikirim ke server pada setiap permintaan.
// Dienkode base64 agar nama dengan karakter non-ASCII aman dipakai sebagai header.
export function aturPengguna({ id, nama, peran, opdId }) {
  const bita = new TextEncoder().encode(JSON.stringify({ id, nama, peran, opdId }));
  headerPengguna = btoa(String.fromCharCode(...bita));
}

const urlAksi = (aksi, params = {}) => {
  const q = new URLSearchParams({ aksi });
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') q.set(k, String(v));
  });
  return `${ENDPOINT}?${q}`;
};

async function panggil(aksi, { params, body } = {}) {
  const res = await fetch(urlAksi(aksi, params), {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      'X-Adopd-Pengguna': headerPengguna
    },
    body: body ? JSON.stringify(body) : undefined
  }).catch(() => {
    throw new GalatPermintaan(0, 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.');
  });

  const jenis = res.headers.get('Content-Type') || '';
  if (!res.ok) {
    const isi = jenis.includes('application/json') ? await res.json().catch(() => ({})) : {};
    throw new GalatPermintaan(res.status, isi.pesan || `Permintaan gagal (${res.status}).`, isi.detail);
  }
  if (jenis.includes('application/json')) return res.json();
  return res;
}

async function simpanBerkas(res) {
  const cd = res.headers.get('Content-Disposition') || '';
  const m = cd.match(/filename\*=UTF-8''([^;]+)/) || cd.match(/filename="([^"]+)"/);
  const nama = m ? decodeURIComponent(m[1]) : 'unduhan';
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = nama;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return nama;
}

export const api = {
  profil: () => panggil('profil'),
  referensi: () => panggil('referensi'),
  daftarAliran: (params) => panggil('daftar-aliran', { params }),
  detailAliran: (id) => panggil('detail-aliran', { params: { id } }),
  simpanAliran: (body) => panggil('simpan-aliran', { body }),
  hapusAliran: (id) => panggil('hapus-aliran', { body: { id } }),
  unduhTemplate: async (id, tahun) => simpanBerkas(await panggil('template', { params: { id, tahun } })),
  data: (params) => panggil('data', { params }),
  ekspor: async (params) => simpanBerkas(await panggil('ekspor', { params })),
  status: (params) => panggil('status', { params }),
  ubahStatus: (body) => panggil('ubah-status', { body }),
  riwayat: (params) => panggil('riwayat', { params }),
  unduhFileAsli: async (uploadId) => {
    const { url } = await panggil('unduh-file', { params: { uploadId } });
    window.location.assign(url);
  },
  periode: (params) => panggil('periode', { params }),
  buatPeriode: (tahun) => panggil('buat-periode', { body: { tahun } }),
  simpanPeriode: (body) => panggil('simpan-periode', { body }),
  audit: (params) => panggil('audit', { params }),
  validasi: (body) => panggil('validasi', { body }),
  simpan: (body) => panggil('simpan', { body }),
  batalUnggah: (path) => panggil('batal-unggah', { body: { path } }).catch(() => null),

  daftarLangsung: (params) => panggil('daftar-unggah-langsung', { params }),
  detailLangsung: (id) => panggil('detail-unggah-langsung', { params: { id } }),
  hapusLangsung: (id) => panggil('hapus-unggah-langsung', { body: { id } }),
  unduhLangsung: async (id) => {
    const { url } = await panggil('unduh-unggah-langsung', { params: { id } });
    window.location.assign(url);
  },
  async unggahLangsung({ opdId, judul, keterangan, tahun, periodeLabel }, file) {
    if (!supabase) throw new GalatPermintaan(0, 'Penyimpanan berkas belum dikonfigurasi (VITE_SUPABASE_ANON_KEY kosong).');
    const siap = await panggil('siapkan-unggah-langsung', { body: { opdId, namaFile: file.name, ukuran: file.size } });
    const { error } = await supabase.storage.from(siap.bucket).uploadToSignedUrl(siap.path, siap.token, file, {
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    if (error) throw new GalatPermintaan(0, `Gagal mengunggah file: ${error.message}`);
    try {
      return await panggil('simpan-unggah-langsung', { body: { path: siap.path, opdId, judul, keterangan, tahun, periodeLabel, namaFile: file.name } });
    } catch (e) {
      api.batalUnggah(siap.path);
      throw e;
    }
  },

  // File dikirim langsung ke Supabase Storage lewat signed URL agar tidak
  // terkena batas body 4,5 MB pada serverless function.
  async unggahBerkas(konteks, file) {
    if (!supabase) throw new GalatPermintaan(0, 'Penyimpanan berkas belum dikonfigurasi (VITE_SUPABASE_ANON_KEY kosong).');
    const siap = await panggil('siapkan-unggah', { body: { ...konteks, namaFile: file.name, ukuran: file.size } });
    const { error } = await supabase.storage.from(siap.bucket).uploadToSignedUrl(siap.path, siap.token, file, {
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    if (error) throw new GalatPermintaan(0, `Gagal mengunggah file: ${error.message}`);
    return siap.path;
  }
};
