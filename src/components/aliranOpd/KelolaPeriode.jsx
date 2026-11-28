import React, { useState } from 'react';
import { CalendarPlus, CalendarRange, Loader2, Save } from 'lucide-react';
import { api } from '../../services/aliranOpdApi';
import { Galat, Kosong, Memuat, useMuat } from './Bersama';

export default function KelolaPeriode({ referensi, onBerubah }) {
  const tahunIni = new Date().getFullYear();
  const pilihanTahun = [...new Set([...referensi.tahun, tahunIni, tahunIni + 1])].sort((a, b) => b - a);
  const [tahun, setTahun] = useState(tahunIni);
  const [draf, setDraf] = useState({});
  const [proses, setProses] = useState('');
  const [pesan, setPesan] = useState(null);
  const hasil = useMuat(() => api.periode({ tahun }).then((r) => r.periode), [tahun]);

  const nilai = (p) => ({ status: p.status, tenggat: p.tenggat || '', ...draf[p.id] });
  const berubah = (p) => {
    const n = nilai(p);
    return n.status !== p.status || n.tenggat !== (p.tenggat || '');
  };

  const simpan = async (p) => {
    setPesan(null);
    setProses(p.id);
    try {
      await api.simpanPeriode({ id: p.id, ...nilai(p), tenggat: nilai(p).tenggat || null });
      setDraf((d) => ({ ...d, [p.id]: undefined }));
      setPesan({ jenis: 'sukses', teks: `${p.nama} disimpan.` });
      hasil.muatUlang();
      onBerubah();
    } catch (e) {
      setPesan({ jenis: 'galat', teks: e.message });
    } finally {
      setProses('');
    }
  };

  const buat = async () => {
    setPesan(null);
    setProses('buat');
    try {
      const r = await api.buatPeriode(tahun);
      setPesan({ jenis: 'sukses', teks: r.dibuat ? `${r.dibuat} periode tahun ${tahun} dibuat dengan status ditutup. Buka periode saat OPD sudah boleh mengirim.` : `Semua periode tahun ${tahun} sudah ada.` });
      hasil.muatUlang();
      onBerubah();
    } catch (e) {
      setPesan({ jenis: 'galat', teks: e.message });
    } finally {
      setProses('');
    }
  };

  return (
    <div className="adopd-panel adopd-panel-tabel">
      <div className="adopd-panel-kepala">
        <div>
          <h3>Periode Pelaporan</h3>
          <p className="adopd-teks-redup">OPD hanya dapat mengunggah pada periode berstatus dibuka.</p>
        </div>
        <div className="adopd-aksi-baris">
          <label className="adopd-sr" htmlFor="per-tahun">Tahun</label>
          <select id="per-tahun" className="form-select adopd-select-kecil" value={tahun} onChange={(e) => { setTahun(Number(e.target.value)); setDraf({}); }}>
            {pilihanTahun.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <button type="button" className="btn btn-secondary adopd-btn-kecil" onClick={buat} disabled={!!proses}>
            {proses === 'buat' ? <Loader2 size={14} className="kompromin-spin" aria-hidden="true" /> : <CalendarPlus size={14} aria-hidden="true" />}
            Buat periode {tahun}
          </button>
        </div>
      </div>
      {pesan && <div className={`adopd-alert adopd-alert-${pesan.jenis}`} role={pesan.jenis === 'galat' ? 'alert' : 'status'}>{pesan.teks}</div>}
      {hasil.galat && <Galat galat={hasil.galat} onUlang={hasil.muatUlang} />}
      {hasil.memuat && !hasil.data && <Memuat />}
      {hasil.data && hasil.data.length === 0 && (
        <Kosong ikon={CalendarRange} judul={`Belum ada periode tahun ${tahun}`} deskripsi="Tekan Buat periode untuk membuat TW I sampai TW IV dan periode tahunan." />
      )}
      {hasil.data && hasil.data.length > 0 && (
        <div className="table-responsive">
          <table className="custom-table adopd-tabel-rapat">
            <thead>
              <tr><th scope="col">Periode</th><th scope="col">Status</th><th scope="col">Tenggat</th><th scope="col"><span className="adopd-sr">Aksi</span></th></tr>
            </thead>
            <tbody>
              {hasil.data.map((p) => {
                const n = nilai(p);
                return (
                  <tr key={p.id}>
                    <th scope="row" className="adopd-th-baris">{p.nama}</th>
                    <td>
                      <select
                        className="form-select adopd-select-kecil"
                        aria-label={`Status ${p.nama}`}
                        value={n.status}
                        onChange={(e) => setDraf((d) => ({ ...d, [p.id]: { ...d[p.id], status: e.target.value } }))}
                      >
                        <option value="buka">Dibuka</option>
                        <option value="tutup">Ditutup</option>
                      </select>
                    </td>
                    <td>
                      <input
                        type="date"
                        className="form-input adopd-select-kecil"
                        aria-label={`Tenggat ${p.nama}`}
                        value={n.tenggat}
                        onChange={(e) => setDraf((d) => ({ ...d, [p.id]: { ...d[p.id], tenggat: e.target.value } }))}
                      />
                    </td>
                    <td>
                      <button type="button" className="btn btn-primary adopd-btn-kecil" onClick={() => simpan(p)} disabled={!berubah(p) || !!proses}>
                        {proses === p.id ? <Loader2 size={14} className="kompromin-spin" aria-hidden="true" /> : <Save size={14} aria-hidden="true" />} Simpan
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
