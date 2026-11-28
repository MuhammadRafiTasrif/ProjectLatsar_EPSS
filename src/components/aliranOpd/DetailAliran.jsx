import React, { useState } from 'react';
import { ArrowLeft, Download, Loader2, RefreshCw } from 'lucide-react';
import { api } from '../../services/aliranOpdApi';
import { BadgeStatus, NAMA_TW, fmtWaktu } from './Bersama';
import { keteranganJadwal } from './DaftarAliran';
import TabelData from './TabelData';

// Satu data: keterangan singkat, tombol perbarui, lalu tabelnya langsung di bawah.
export default function DetailAliran({ pengguna, referensi, aliran, opdId = '', filter, versi, onKembali, onPerbarui }) {
  const admin = pengguna.peran === 'admin';
  const [mengunduh, setMengunduh] = useState(false);
  const [galat, setGalat] = useState('');

  const p = aliran.periodeTerpilih;
  const st = aliran.statusOpd;
  const namaPeriode = aliran.periode === 'tahunan' ? `tahun ${filter.tahun}` : `${NAMA_TW[filter.triwulan - 1]} ${filter.tahun}`;
  const sudahKirim = Boolean(st?.versi);

  const unduh = async () => {
    setGalat('');
    setMengunduh(true);
    try {
      await api.unduhTemplate(aliran.id, aliran.bentuk === 'matriks' ? filter.tahun : undefined);
    } catch (e) {
      setGalat(`Template gagal diunduh: ${e.message}`);
    } finally {
      setMengunduh(false);
    }
  };

  return (
    <div className="adopd-tumpuk">
      <button type="button" className="adopd-tautan adopd-kembali" onClick={onKembali}>
        <ArrowLeft size={16} aria-hidden="true" /> Kembali ke daftar data
      </button>

      <section className="adopd-panel adopd-detail-kepala" aria-labelledby="adopd-detail-judul">
        <div className="adopd-detail-info">
          <h3 id="adopd-detail-judul">{aliran.nama}</h3>
          {admin && opdId && <p className="adopd-detail-instansi">{referensi.opd.find((o) => o.id === opdId)?.nama}</p>}
          {aliran.deskripsi && <p className="adopd-aliran-desk">{aliran.deskripsi}</p>}
          <p className="adopd-meta">
            {keteranganJadwal(aliran)}. Bisa dikirim atau diperbarui kapan saja.
          </p>
          {!admin && st && (
            <p className="adopd-detail-status">
              <span>Status {p ? p.nama : namaPeriode}:</span> <BadgeStatus status={st.status} />
              {sudahKirim && <span className="adopd-teks-redup">Terakhir dikirim {fmtWaktu(st.diunggahPada)}</span>}
            </p>
          )}
          {admin && aliran.rekap && p && (
            <p className="adopd-detail-status">
              <span>{p.nama}: <strong>{aliran.rekap.terkirim}</strong> dari {aliran.rekap.jumlahOpd} instansi sudah mengirim</span>
            </p>
          )}
        </div>

        <div className="adopd-detail-aksi">
          <button type="button" className="btn btn-primary" onClick={onPerbarui}>
            <RefreshCw size={16} aria-hidden="true" /> {sudahKirim || admin ? 'Perbarui Data' : 'Kirim Data'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={unduh} disabled={mengunduh}>
            {mengunduh ? <Loader2 size={16} className="kompromin-spin" aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
            Unduh Template
          </button>
        </div>

        <p className="adopd-teks-redup adopd-detail-catatan">
          Cara memperbarui: unduh template, isi di Excel, lalu tekan <strong>{sudahKirim || admin ? 'Perbarui Data' : 'Kirim Data'}</strong> dan pilih filenya.
          Data lama tetap tersimpan di Riwayat.
        </p>
        {!admin && st?.status === 'Perlu Perbaikan' && st.catatan && (
          <div className="adopd-alert adopd-alert-peringatan adopd-detail-catatan">
            <div><strong>BPS meminta perbaikan:</strong> {st.catatan}</div>
          </div>
        )}
        {galat && <div className="adopd-alert adopd-alert-galat adopd-detail-catatan" role="alert">{galat}</div>}
      </section>

      <TabelData
        key={`${aliran.id}-${opdId}-${versi}`}
        pengguna={pengguna}
        referensi={referensi}
        daftarAliran={[aliran]}
        aliranAwal={aliran.id}
        tahunAwal={filter.tahun}
        opdAwal={admin ? opdId : ''}
        terkunci
      />
    </div>
  );
}
