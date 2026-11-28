import React, { useState } from 'react';
import { Download, History } from 'lucide-react';
import { api } from '../../services/aliranOpdApi';
import { BadgeStatus, Galat, Kosong, Memuat, Paginasi, fmtUkuran, fmtWaktu, useMuat } from './Bersama';

export default function RiwayatUnggahan({ pengguna, referensi, daftarAliran }) {
  const admin = pengguna.peran === 'admin';
  const [f, setF] = useState({ aliranId: '', tahun: '', opdId: '', hal: 1 });
  const [galatUnduh, setGalatUnduh] = useState('');
  const hasil = useMuat(() => api.riwayat(f), [f.aliranId, f.tahun, f.opdId, f.hal]);
  const d = hasil.data;
  const ubah = (patch) => setF((x) => ({ ...x, hal: 1, ...patch }));

  const unduh = async (id) => {
    setGalatUnduh('');
    try {
      await api.unduhFileAsli(id);
    } catch (e) {
      setGalatUnduh(e.message);
    }
  };

  return (
    <div className="adopd-tumpuk">
      <div className="riwayat-controls-bar adopd-filter">
        <div className="adopd-filter-pilih">
          <label htmlFor="rw-aliran">Aliran</label>
          <select id="rw-aliran" className="form-select adopd-select-kecil adopd-select-lebar" value={f.aliranId} onChange={(e) => ubah({ aliranId: e.target.value })}>
            <option value="">Semua aliran</option>
            {daftarAliran.map((a) => <option key={a.id} value={a.id}>{a.kode} · {a.nama}</option>)}
          </select>
          <label htmlFor="rw-tahun">Tahun</label>
          <select id="rw-tahun" className="form-select adopd-select-kecil" value={f.tahun} onChange={(e) => ubah({ tahun: e.target.value })}>
            <option value="">Semua</option>
            {referensi.tahun.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          {admin && (
            <>
              <label htmlFor="rw-opd">OPD</label>
              <select id="rw-opd" className="form-select adopd-select-kecil adopd-select-lebar" value={f.opdId} onChange={(e) => ubah({ opdId: e.target.value })}>
                <option value="">Semua OPD</option>
                {referensi.opd.map((o) => <option key={o.id} value={o.id}>{o.nama}</option>)}
              </select>
            </>
          )}
        </div>
      </div>

      {galatUnduh && <div className="adopd-alert adopd-alert-galat" role="alert">{galatUnduh}</div>}
      <div className="adopd-panel adopd-panel-tabel">
        {hasil.galat && <Galat galat={hasil.galat} onUlang={hasil.muatUlang} />}
        {hasil.memuat && !d && <Memuat teks="Memuat riwayat unggahan..." />}
        {d && d.total === 0 && (
          <Kosong ikon={History} judul="Belum ada unggahan" deskripsi="Setiap file yang disimpan, termasuk versi yang sudah digantikan, tercatat di sini." />
        )}
        {d && d.total > 0 && (
          <>
            <div className={`table-responsive ${hasil.memuat ? 'adopd-redup-memuat' : ''}`}>
              <table className="custom-table adopd-tabel-rapat">
                <caption className="adopd-sr">Riwayat unggahan</caption>
                <thead>
                  <tr>
                    <th scope="col">Waktu</th>
                    <th scope="col">Aliran</th>
                    {admin && <th scope="col">OPD</th>}
                    <th scope="col">Periode</th>
                    <th scope="col" className="adopd-angka">Versi</th>
                    <th scope="col">File</th>
                    <th scope="col" className="adopd-angka">Baris</th>
                    <th scope="col">Pengunggah</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {d.riwayat.map((r) => (
                    <tr key={r.id} className={r.aktif ? '' : 'adopd-baris-arsip'}>
                      <td className="adopd-nowrap">{fmtWaktu(r.diunggahPada)}</td>
                      <td><span className="adopd-kode">{r.aliranKode}</span></td>
                      {admin && <td>{r.opdNama}</td>}
                      <td className="adopd-nowrap">{r.periode}</td>
                      <td className="adopd-angka">{r.versi}</td>
                      <td>
                        <button type="button" className="adopd-tautan" onClick={() => unduh(r.id)} title="Unduh file asli">
                          <Download size={13} aria-hidden="true" /> <span className="adopd-pecah-kata">{r.namaFile}</span>
                        </button>
                        <span className="adopd-teks-redup adopd-blok">{fmtUkuran(r.ukuran)}</span>
                      </td>
                      <td className="adopd-angka">{r.jumlahBaris}</td>
                      <td>{r.pengunggah}</td>
                      <td>
                        {r.aktif ? <BadgeStatus status={r.status} kecil /> : <span className="adopd-status adopd-status-arsip adopd-status-kecil">Diarsipkan</span>}
                        {r.catatan && <span className="adopd-teks-redup adopd-blok">Catatan: {r.catatan}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Paginasi hal={d.hal} per={d.per} total={d.total} onHal={(hal) => setF((x) => ({ ...x, hal }))} />
          </>
        )}
      </div>
    </div>
  );
}
