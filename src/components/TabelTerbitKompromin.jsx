import React, { useMemo, useState } from 'react';
import { Check } from 'lucide-react';

const KELOMPOK = [
  { id: 'opd', label: 'OPD' },
  { id: 'stakeholder', label: 'Stakeholder' }
];
// Tabel dimulai dari tahun data 2024.
const TAHUN_AWAL = 2024;
const jenisDari = (o) => (o?.jenis === 'stakeholder' ? 'stakeholder' : 'opd');
const terbit = (k) => k.statusVerifikasi === 'Terverifikasi' || k.publikasiData === 'Telah Terverifikasi';

// Tabel deret waktu: setiap baris satu instansi, setiap kolom satu tahun data.
// Centang berarti instansi itu punya minimal satu Kompromin terverifikasi pada tahun tersebut.
export default function TabelTerbitKompromin({ komprominList = [], opdList = [] }) {
  const [kelompok, setKelompok] = useState('opd');

  const { tahun, peta } = useMemo(() => {
    const daftar = komprominList.filter((k) => terbit(k) && Number(k.tahun));
    const sekarang = new Date().getFullYear();
    const thData = daftar.map((k) => Number(k.tahun));
    const akhir = Math.max(sekarang, ...thData);
    const awal = TAHUN_AWAL;
    const p = new Map();
    daftar.forEach((k) => {
      const kunci = `${k.opdId}|${k.tahun}`;
      p.set(kunci, [...(p.get(kunci) || []), k.judul || k.namaKompromin || 'Kompromin']);
    });
    return { tahun: Array.from({ length: akhir - awal + 1 }, (_, i) => awal + i), peta: p };
  }, [komprominList]);

  const baris = opdList.filter((o) => jenisDari(o) === kelompok);
  const jumlah = (j) => opdList.filter((o) => jenisDari(o) === j).length;
  const terbitPadaTahun = (th) => baris.filter((o) => peta.has(`${o.id}|${th}`)).length;

  return (
    <section className="ttk" aria-labelledby="ttk-judul">
      <div className="ttk-kepala">
        <div>
          <h3 id="ttk-judul">Penerbitan Kompromin per tahun</h3>
          <p>Tanda centang berarti instansi sudah menerbitkan Kompromin terverifikasi untuk tahun data tersebut.</p>
        </div>
        <div className="segmented-tabs ttk-tab" role="tablist" aria-label="Kelompok instansi">
          {KELOMPOK.map((k) => (
            <button key={k.id} type="button" role="tab" aria-selected={kelompok === k.id}
              className={`segmented-tab-btn ${kelompok === k.id ? 'active' : ''}`} onClick={() => setKelompok(k.id)}>
              {k.label} <span className="mop-jumlah">{jumlah(k.id)}</span>
            </button>
          ))}
        </div>
      </div>

      {baris.length === 0 ? (
        <p className="ttk-kosong">Belum ada instansi di kelompok ini.</p>
      ) : (
        <div className="ttk-gulir">
          <table className="ttk-tabel">
            <thead>
              <tr>
                <th scope="col" className="ttk-instansi">Instansi</th>
                {tahun.map((th) => <th key={th} scope="col">{th}</th>)}
              </tr>
            </thead>
            <tbody>
              {baris.map((o) => (
                <tr key={o.id}>
                  <th scope="row" className="ttk-instansi">
                    <span className="ttk-nama">{o.nama}</span>
                    <span className="ttk-kode">{o.kode}</span>
                  </th>
                  {tahun.map((th) => {
                    const judul = peta.get(`${o.id}|${th}`);
                    return (
                      <td key={th} title={judul ? judul.join('\n') : undefined}>
                        {judul ? (
                          <span className="ttk-centang" role="img" aria-label={`Terbit ${th}: ${judul.length} Kompromin`}>
                            <Check size={14} strokeWidth={3} aria-hidden="true" />
                            {judul.length > 1 && <small>{judul.length}</small>}
                          </span>
                        ) : (
                          <span className="ttk-belum" aria-label={`Belum terbit ${th}`}>–</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="ttk-instansi">Jumlah yang terbit</th>
                {tahun.map((th) => <td key={th}>{terbitPadaTahun(th)}<small>/{baris.length}</small></td>)}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}
