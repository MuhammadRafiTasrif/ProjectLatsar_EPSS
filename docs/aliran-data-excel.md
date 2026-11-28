# Aliran Data OPD

Fitur untuk menghimpun data OPD lewat template Excel: OPD mengunduh template, mengisinya, lalu mengunggah kembali. Server memeriksa isi file, menyimpannya per versi, dan menampilkannya sebagai tabel. Menu: **Aliran Data OPD** di sidebar. Modul lama dengan nama yang sama sudah dihapus.

Ada tiga cara mengirim data:

| Cara | Untuk | Hasil di aplikasi |
|---|---|---|
| Template **daftar** | Data berbentuk daftar (sekolah, laporan usaha) | Tabel bisa dicari, diurutkan, dijumlah, diekspor |
| Template **matriks** | Tabel rekap variabel x waktu (produksi bulanan, kunjungan, harga) | Tabel seperti di Excel dengan total otomatis |
| **Unggah langsung** | File apa pun yang belum punya template | Setiap sheet ditampilkan apa adanya, file asli bisa diunduh |

## Menyiapkan

1. Jalankan di Supabase Dashboard > SQL Editor, berurutan (keduanya aman dijalankan ulang):
   - `supabase/migrations/20261126_aliran_data_opd.sql`: tabel `adopd_*`, fungsi, bucket Storage privat `aliran-opd`, data contoh.
   - `supabase/migrations/20261127_aliran_matriks_unggah_langsung.sql`: bentuk matriks, tabel unggah langsung, dan enam instansi (BPJS Ketenagakerjaan, Kemenag, PDAM, PT Pos, RSI Ibnu Sina, RSUD Tuanku Imam Bonjol).
2. Isi `SUPABASE_SERVICE_ROLE_KEY` di `.env` (Project Settings > API > `service_role`). Kunci ini hanya dipakai di folder `api/` dan tidak pernah dikirim ke browser.
3. Untuk Vercel, tambahkan variabel yang sama di Project Settings > Environment Variables.
4. `npm install`, lalu `npm run dev`. Dev server Vite ikut menyajikan `api/aliran-opd.js`, jadi `vercel dev` tidak diperlukan.

## Peran

Fitur ini tidak memakai login atau hak akses sendiri. Peran diambil dari login utama atau dari pemilih peran di sidebar:

- `role-admin` dan `role-ketua-tim`: admin, melihat dan mengelola semua OPD.
- `role-produsen-opd` dan `role-walidata-opd`: operator untuk `opd_id` akunnya. Jika akun belum punya OPD, halaman meminta memilih OPD.
- `role-publik`: menu tidak ditampilkan.

Peran dan OPD dikirim browser lewat header `X-Adopd-Pengguna` tanpa verifikasi. Pemisahan data antar OPD hanya berlaku di tampilan, sehingga cocok untuk demo atau penggunaan internal, bukan untuk data yang perlu dilindungi.

Akun operator contoh (sandi `bps1309pasaman`): 199003152018011010 (Dinas Pertanian), 199208222016042005 (Dinas Kesehatan), 199106202019022011 (Dinas Pendidikan).

## Menguji

```bash
npm run uji:aliran        # generator template + validator, tanpa database
npm run uji:aliran-e2e    # alur lengkap lewat API; butuh migrasi dan `npm run dev` berjalan
```

Uji E2E menulis data uji ke TW IV 2026 milik Dinas Pertanian dan menyimpan contoh file di `contoh/aliran-opd/`.

## Data dari folder referensi

`node scripts/impor-referensi.mjs` memasukkan 24 definisi aliran yang disusun dari 12 file di `referensi/` (21 matriks, 3 daftar) dan mengimpor ke-12 file itu sebagai unggah langsung milik instansinya. Definisinya ada di `scripts/data/aliran-referensi.mjs`. Folder `referensi/` tidak ikut ke git karena berisi nama pelaku usaha dan NIB.

## Membuat template matriks (variabel x waktu)

1. **Kelola Aliran > Tambah Aliran Data**, pilih bentuk **Matriks**.
2. Tentukan satuan waktu (bulanan, triwulanan, tahunan), letak waktu (kolom atau baris), dan apakah total dihitung sebagai jumlah atau rata-rata.
3. Isi variabel beserta satuan dan kelompoknya. Untuk daftar panjang, pakai **Tempel daftar**: satu variabel per baris, `Nama ; Satuan`, dan baris `# Nama kelompok` untuk memulai kelompok baru.
4. Opsional: rincian per variabel (misalnya Laki-laki/Perempuan), total per triwulan, total setahun, total semua variabel, total per kelompok.
5. Pratinjau di bagian bawah editor menunjukkan susunan tabel yang akan diterima OPD.

OPD mengunduh template untuk tahun tertentu, mengisi sel putih, lalu mengunggah ulang file yang sama setiap ada data baru. Versi sebelumnya otomatis diarsipkan. Sel abu-abu berisi rumus total dan dikunci (tanpa kata sandi) agar tidak terhapus tidak sengaja.

## Menambah aliran data baru (bentuk daftar)

Tidak perlu mengubah kode.

1. Masuk sebagai admin, buka **Aliran Data OPD > Atur Template > Tambah Aliran Data**.
2. Isi kode (misalnya `KOPERASI-THN`), nama, periode, dan centang OPD yang wajib mengisi.
3. Tambahkan kolom. Untuk tiap kolom tentukan label, tipe (teks, angka, bilangan bulat, persen, tanggal, pilihan), wajib atau tidak, batas nilai, dan daftar pilihan bila tipenya pilihan. Centang **Kunci unik** pada kolom yang kombinasinya tidak boleh berulang, dan **Tampilkan total** pada kolom angka yang perlu dijumlahkan.
4. Simpan. Template langsung bisa diunduh OPD.
5. Pastikan periodenya ada dan berstatus dibuka di tab **Periode**. Tombol "Buat periode" membuat TW I sampai IV dan tahunan untuk satu tahun, dengan status awal ditutup.

Mengubah kode, label, tipe, aturan, atau urutan kolom menaikkan versi template. File dari template versi lama akan ditolak dengan pesan agar OPD mengunduh template baru. Mengubah deskripsi, contoh, atau keterangan tidak menaikkan versi.

Menghapus aliran yang sudah punya unggahan hanya menonaktifkannya. Data dan riwayatnya tetap tersimpan.

## Cara kerja singkat

- **Unggah**: browser meminta signed URL ke server, mengunggah file langsung ke Storage (menghindari batas body 4,5 MB di Vercel), lalu server mengunduh file itu untuk divalidasi. File yang gagal validasi atau dibatalkan dihapus dari Storage.
- **Validasi** (`api/_lib/aliranOpd/excel.js`): kode aliran dan versi dari sheet tersembunyi `_meta`, judul kolom, kolom wajib, tipe, rentang, pola, daftar pilihan, isian di luar kolom, rumus tanpa nilai, dan duplikat kunci. Satu kesalahan saja membuat file tidak disimpan.
- **Versi**: unggah ulang pada periode yang sama memerlukan konfirmasi. Versi lama ditandai tidak aktif (`is_aktif = false`) dan tetap bisa dilihat serta diunduh di Riwayat Unggahan.
- **Database**: tabel `adopd_*` memakai RLS tanpa policy dan hanya diakses server dengan service role key, sehingga validasi tidak bisa dilewati dengan menulis langsung ke database.
- **Ekspor**: teks yang diawali `=`, `+`, `-`, `@`, tab, atau CR diberi awalan apostrof di CSV dan Excel.
- **Audit**: unggah, ekspor, ubah status, serta buat, ubah, dan hapus aliran maupun periode dicatat di `adopd_audit_log` dan tampil di tab Log Audit.
