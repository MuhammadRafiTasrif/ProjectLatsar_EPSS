import React, { useState } from 'react';
import { ScrollText } from 'lucide-react';
import { api } from '../../services/aliranOpdApi';
import { Galat, Kosong, Memuat, Paginasi, fmtWaktu, useMuat } from './Bersama';

const LABEL_AKSI = {
  buat: 'Membuat',
  ubah: 'Mengubah',
  hapus: 'Menghapus',
  nonaktifkan: 'Menonaktifkan',
  unggah: 'Mengunggah',
  'ubah-status': 'Mengubah status',
  ekspor: 'Mengekspor'
};

const ringkasDetail = (d) =>
  Object.entries(d || {})
    .filter(([, v]) => v !== null && v !== '' && v !== undefined)
    .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
    .join(' · ');

export default function LogAudit() {
  const [hal, setHal] = useState(1);
  const hasil = useMuat(() => api.audit({ hal }), [hal]);
  const d = hasil.data;

  return (
    <div className="adopd-panel adopd-panel-tabel">
      <div className="adopd-panel-kepala">
        <div>
          <h3>Log Audit</h3>
          <p className="adopd-teks-redup">Catatan unggah, perubahan definisi, perubahan status, penghapusan, dan ekspor.</p>
        </div>
      </div>
      {hasil.galat && <Galat galat={hasil.galat} onUlang={hasil.muatUlang} />}
      {hasil.memuat && !d && <Memuat />}
      {d && d.total === 0 && <Kosong ikon={ScrollText} judul="Belum ada aktivitas tercatat" />}
      {d && d.total > 0 && (
        <>
          <div className={`table-responsive ${hasil.memuat ? 'adopd-redup-memuat' : ''}`}>
            <table className="custom-table adopd-tabel-rapat">
              <thead>
                <tr>
                  <th scope="col">Waktu</th>
                  <th scope="col">Pengguna</th>
                  <th scope="col">Aksi</th>
                  <th scope="col">Objek</th>
                  <th scope="col">Rincian</th>
                </tr>
              </thead>
              <tbody>
                {d.log.map((l) => (
                  <tr key={l.id}>
                    <td className="adopd-nowrap">{fmtWaktu(l.waktu)}</td>
                    <td>{l.user_nama || '-'}<span className="adopd-teks-redup adopd-blok">{l.peran}{l.opd_id ? ` · ${l.opd_id}` : ''}</span></td>
                    <td>{LABEL_AKSI[l.aksi] || l.aksi}</td>
                    <td>{l.entitas}</td>
                    <td className="adopd-pecah-kata adopd-teks-kecil">{ringkasDetail(l.detail) || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Paginasi hal={d.hal} per={d.per} total={d.total} onHal={setHal} />
        </>
      )}
    </div>
  );
}
