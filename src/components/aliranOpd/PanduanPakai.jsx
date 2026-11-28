import React, { useState } from 'react';
import Modal from '../Modal';

const LANGKAH_OPD = [
  { judul: 'Buka tab Data', isi: 'Yang muncul hanya data yang ditugaskan BPS ke instansi Anda.' },
  { judul: 'Klik nama data, lalu Unduh Template', isi: 'Anda mendapat file Excel yang kolomnya sudah disiapkan BPS.' },
  { judul: 'Isi file di Excel', isi: 'Kolom berwarna oranye wajib diisi. Jangan mengubah baris judul kolom di baris pertama.' },
  { judul: 'Tekan Kirim Data dan pilih filenya', isi: 'Sistem langsung memeriksa isinya. Kalau ada yang salah, misalnya kolom wajib kosong atau isian bukan angka, muncul pesan yang menyebut baris dan kolomnya. Perbaiki di Excel, lalu kirim lagi.' },
  { judul: 'Selesai', isi: 'Tabelnya langsung tampil di halaman data itu.' }
];

const LANGKAH_ADMIN = [
  { judul: 'Buat template di tab Atur Template', isi: 'Tekan Tambah. Isi nama data, pilih bentuk Daftar (satu baris per data) atau Matriks (tabel bertingkat per tahun), pilih dikirim per triwulan atau setahun sekali, tambahkan kolom, lalu pilih instansi yang wajib mengisi. Pratinjau Excel di sebelah kanan menunjukkan file yang nanti diterima instansi.' },
  { judul: 'Pantau di tab Status Kiriman', isi: 'Terlihat instansi mana yang sudah dan belum mengirim.' },
  { judul: 'Periksa isinya', isi: 'Klik salah satu kotak status untuk melihat detail kiriman, atau buka datanya di tab Data.' },
  { judul: 'Verifikasi atau minta perbaikan', isi: 'Tekan Verifikasi kalau datanya sudah benar. Tekan Minta perbaikan dan tulis catatannya kalau ada yang salah. Instansi akan melihat catatan itu di halaman datanya.' },
  { judul: 'Lacak perubahan', isi: 'Tab Riwayat menyimpan semua versi lama. Tab Catatan Aktivitas mencatat siapa mengubah apa dan kapan.' }
];

function Langkah({ daftar }) {
  return (
    <ol className="adopd-panduan-langkah">
      {daftar.map((l, i) => (
        <li key={l.judul}>
          <span className="adopd-panduan-nomor" aria-hidden="true">{i + 1}</span>
          <div>
            <strong>{l.judul}</strong>
            <p>{l.isi}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

// Panduan singkat untuk orang yang baru pertama kali memakai menu ini. Isinya mengikuti peran.
export default function PanduanPakai({ admin, onTutup }) {
  const [bagian, setBagian] = useState(admin ? 'admin' : 'opd');

  return (
    <Modal isOpen onClose={onTutup} title="Cara Pakai Aliran Data OPD" className="adopd-modal-lebar">
      {admin && (
        <div className="segmented-tabs adopd-panduan-pilih" role="tablist" aria-label="Panduan untuk">
          {[['admin', 'Untuk BPS'], ['opd', 'Untuk instansi']].map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={bagian === id}
              className={`segmented-tab-btn ${bagian === id ? 'active' : ''}`} onClick={() => setBagian(id)}>
              {label}
            </button>
          ))}
        </div>
      )}

      {bagian === 'admin' ? <Langkah daftar={LANGKAH_ADMIN} /> : <Langkah daftar={LANGKAH_OPD} />}

      {bagian === 'opd' && (
        <div className="adopd-panduan-catatan">
          <p><strong>Memperbarui data.</strong> Buka datanya lagi, tekan Perbarui Data, lalu unggah file yang baru. Data bisa dikirim kapan saja tanpa batas waktu. Versi lama tetap tersimpan di Riwayat.</p>
          <p><strong>Diminta perbaikan.</strong> Data yang perlu diperbaiki ditandai di daftar. Buka datanya untuk membaca catatan dari BPS.</p>
          <p><strong>Data tanpa template.</strong> Tekan Unggah File Tanpa Template di tab Data. File masuk ke daftar instansi Anda dengan label "Tanpa template".</p>
        </div>
      )}

      <div className="adopd-modal-aksi">
        <button type="button" className="btn btn-primary" onClick={onTutup}>Mengerti</button>
      </div>
    </Modal>
  );
}
