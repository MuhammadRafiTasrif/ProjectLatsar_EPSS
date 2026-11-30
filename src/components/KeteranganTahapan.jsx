import React, { useState } from 'react';
import { ChevronDown, Info } from 'lucide-react';

// Penjelasan empat tahapan penyusunan Kompromin. Warna mengikuti grafik distribusi di atas tabel.
const TAHAPAN = [
  {
    kunci: 'perencanaan',
    judul: 'Perencanaan Data',
    kolom: 'Perencanaan',
    ringkas: 'Menetapkan tujuan, cakupan, sumber data, dan metode.',
    isi: 'Perencanaan data adalah tahap awal dalam penyusunan publikasi statistik, di mana tujuan, cakupan, dan metodologi penelitian ditetapkan. Pada fase ini, instansi atau lembaga statistik menentukan jenis data yang dibutuhkan, sumber data (primer atau sekunder), metode pengumpulan (sensus, survei, atau administrasi), serta populasi dan sampel yang akan digunakan. Selain itu, disusun juga jadwal pelaksanaan, anggaran, dan indikator yang akan diukur. Perencanaan yang matang sangat penting untuk memastikan data yang dihasilkan relevan, akurat, dan dapat diandalkan.'
  },
  {
    kunci: 'pengumpulan',
    judul: 'Pengumpulan Data',
    kolom: 'Pengumpulan',
    ringkas: 'Mengambil data dari responden atau catatan administrasi.',
    isi: 'Setelah perencanaan selesai, tahap selanjutnya adalah pengumpulan data. Proses ini melibatkan pengambilan informasi dari responden atau sumber data yang telah ditentukan. Metode pengumpulan dapat berupa wawancara langsung, kuesioner online, observasi lapangan, atau pengambilan data dari catatan administrasi (seperti data kependudukan atau catatan bisnis). Kualitas data sangat bergantung pada teknik pengumpulan, sehingga diperlukan pelatihan bagi petugas lapangan dan penggunaan alat bantu yang standar untuk meminimalkan kesalahan.'
  },
  {
    kunci: 'pemeriksaan',
    judul: 'Pemeriksaan dan Analisis Data',
    kolom: 'Pemeriksaan',
    ringkas: 'Membersihkan data yang keliru, lalu menganalisisnya.',
    isi: 'Data yang telah terkumpul harus melalui proses pemeriksaan untuk memastikan keakuratan, konsistensi, dan kelengkapan. Tahap ini meliputi identifikasi dan koreksi terhadap data yang tidak valid, seperti duplikasi, kesalahan input, atau outlier (data ekstrem). Setelah data bersih, dilanjutkan dengan analisis data, di mana metode statistik digunakan untuk menggali makna, menemukan pola, dan hubungan dari data yang telah divalidasi. Proses ini krusial untuk menghasilkan laporan statistik yang akurat dan dapat dipertanggungjawabkan, menjadi dasar penting bagi berbagai keperluan.'
  },
  {
    kunci: 'publikasi',
    judul: 'Penyebarluasan Data',
    kolom: 'Publikasi',
    ringkas: 'Menerbitkan hasil beserta metadata untuk pengguna data.',
    isi: 'Tahap terakhir adalah penyebarluasan data kepada publik atau pemangku kepentingan. Publikasi statistik dapat disajikan dalam bentuk laporan, dashboard interaktif, infografis, atau dataset terbuka. Diseminasi harus dilakukan secara transparan dan mudah diakses, dengan memperhatikan aspek privasi (misalnya, anonimisasi data sensitif). Selain itu, lembaga statistik juga perlu menyediakan metadata (keterangan tentang metodologi, definisi variabel, dan periode pengumpulan) agar pengguna data dapat memahami dan memanfaatkannya dengan benar.'
  }
];

function Penjelasan({ tahap, nomor, kelas }) {
  return (
    <div className={`ktp-penjelasan ${kelas} ktp-${tahap.kunci}`} role="region" aria-label={`Penjelasan ${tahap.judul}`}>
      <h4>{nomor}. {tahap.judul}</h4>
      <p>{tahap.isi}</p>
    </div>
  );
}

const KUNCI_SIMPAN = 'simponitas_keterangan_tahapan';

function bacaTerbuka() {
  try { return localStorage.getItem(KUNCI_SIMPAN) !== 'tutup'; } catch { return true; }
}

export default function KeteranganTahapan() {
  const [terbuka, setTerbuka] = useState(bacaTerbuka);
  const [dibaca, setDibaca] = useState(null);

  const ubahTerbuka = () => {
    const baru = !terbuka;
    setTerbuka(baru);
    try { localStorage.setItem(KUNCI_SIMPAN, baru ? 'buka' : 'tutup'); } catch { /* abaikan */ }
  };

  const aktif = TAHAPAN.find((t) => t.kunci === dibaca);

  return (
    <section className="ktp" aria-labelledby="ktp-judul">
      <button
        type="button"
        className="ktp-kepala"
        onClick={ubahTerbuka}
        aria-expanded={terbuka}
        aria-controls="ktp-isi"
      >
        <Info size={15} aria-hidden="true" />
        <span id="ktp-judul" className="ktp-judul">Keterangan tahapan</span>
        <span className="ktp-sub">Arti setiap kolom tahapan di tabel</span>
        <ChevronDown size={16} className={`ktp-panah${terbuka ? ' ktp-panah-buka' : ''}`} aria-hidden="true" />
      </button>

      {terbuka && (
        <div id="ktp-isi">
          <ol className="ktp-alur">
            {TAHAPAN.map((t, i) => {
              const dipilih = dibaca === t.kunci;
              return (
                <li key={t.kunci} className={`ktp-kartu ktp-${t.kunci}${dipilih ? ' ktp-dipilih' : ''}`}>
                  <div className="ktp-nomor" aria-hidden="true">{i + 1}</div>
                  <div className="ktp-teks">
                    <span className="ktp-kolom">Kolom {t.kolom}</span>
                    <h4>{t.judul}</h4>
                    <p>{t.ringkas}</p>
                    <button
                      type="button"
                      className="ktp-baca"
                      onClick={() => setDibaca(dipilih ? null : t.kunci)}
                      aria-expanded={dipilih}
                    >
                      {dipilih ? 'Tutup penjelasan' : 'Baca penjelasan'}
                    </button>
                    {dipilih && <Penjelasan tahap={t} nomor={i + 1} kelas="ktp-penjelasan-hp" />}
                  </div>
                </li>
              );
            })}
          </ol>

          {aktif && <Penjelasan tahap={aktif} nomor={TAHAPAN.indexOf(aktif) + 1} kelas="ktp-penjelasan-lebar" />}
        </div>
      )}
    </section>
  );
}
