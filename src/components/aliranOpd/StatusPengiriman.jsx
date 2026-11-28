import React, { useState } from 'react';
import { CheckCircle2, Download, Loader2, MessageSquareWarning, RotateCcw, Table2, LayoutGrid } from 'lucide-react';
import Modal from '../Modal';
import { api } from '../../services/aliranOpdApi';
import { BadgeStatus, Galat, Kosong, Memuat, fmtTanggal, fmtWaktu, useMuat } from './Bersama';

const URUTAN_STATUS = ['Belum Mengirim', 'Sudah Mengirim', 'Perlu Perbaikan', 'Terverifikasi'];

export default function StatusPengiriman({ pengguna, referensi, daftarAliran, tahunAwal, onLihatData }) {
  const admin = pengguna.peran === 'admin';
  const [tahun, setTahun] = useState(tahunAwal);
  const [aliranId, setAliranId] = useState('');
  const [pilihan, setPilihan] = useState(null);
  const hasil = useMuat(() => api.status({ tahun, aliranId }), [tahun, aliranId]);
  const d = hasil.data;
  const tahunPilihan = [...new Set([...referensi.tahun, new Date().getFullYear()])].sort((a, b) => b - a);

  return (
    <div className="adopd-tumpuk">
      <div className="riwayat-controls-bar adopd-filter">
        <div className="adopd-filter-pilih">
          <label htmlFor="st-tahun">Tahun</label>
          <select id="st-tahun" className="form-select adopd-select-kecil" value={tahun} onChange={(e) => setTahun(Number(e.target.value))}>
            {tahunPilihan.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <label htmlFor="st-aliran">Aliran</label>
          <select id="st-aliran" className="form-select adopd-select-kecil adopd-select-lebar" value={aliranId} onChange={(e) => setAliranId(e.target.value)}>
            <option value="">Semua aliran aktif</option>
            {daftarAliran.filter((a) => a.aktif).map((a) => <option key={a.id} value={a.id}>{a.kode} · {a.nama}</option>)}
          </select>
        </div>
      </div>

      {hasil.galat && <Galat galat={hasil.galat} onUlang={hasil.muatUlang} />}
      {hasil.memuat && !d && <Memuat teks="Menghitung status pengiriman..." />}

      {d && (
        <>
          <dl className="adopd-ringkasan" aria-label={`Ringkasan status ${tahun}`}>
            {URUTAN_STATUS.map((s) => (
              <div key={s} className="adopd-ringkasan-item">
                <dt><BadgeStatus status={s} kecil /></dt>
                <dd>{d.ringkasan[s]}</dd>
              </div>
            ))}
          </dl>
          <p className="adopd-teks-redup adopd-catatan-ringkasan">
            Dihitung per kombinasi aliran data, OPD, dan periode yang sudah dibuat untuk tahun {tahun}.
          </p>

          {d.aliran.length === 0 && (
            <div className="adopd-panel">
              <Kosong ikon={LayoutGrid} judul="Belum ada aliran data aktif yang ditugaskan" deskripsi="Status akan tampil setelah aliran data ditugaskan ke OPD." />
            </div>
          )}

          {d.aliran.map((a) => (
            <section key={a.id} className="adopd-panel adopd-panel-tabel" aria-labelledby={`st-${a.id}`}>
              <div className="adopd-panel-kepala">
                <div>
                  <h3 id={`st-${a.id}`}><span className="adopd-kode">{a.kode}</span> {a.nama}</h3>
                  <p className="adopd-teks-redup">{a.periode === 'tahunan' ? 'Tahunan' : 'Triwulanan'}</p>
                </div>
                <button type="button" className="btn btn-secondary adopd-btn-kecil" onClick={() => onLihatData(a.id)}>
                  <Table2 size={14} aria-hidden="true" /> Lihat Data
                </button>
              </div>
              {a.kolomPeriode.length === 0 ? (
                <p className="adopd-teks-redup">Periode {a.periode} untuk tahun {tahun} belum dibuat.{admin ? ' Buat di tab Atur Periode.' : ''}</p>
              ) : (
                <div className="table-responsive">
                  <table className="custom-table adopd-tabel-rapat adopd-tabel-status">
                    <thead>
                      <tr>
                        <th scope="col">OPD</th>
                        {a.kolomPeriode.map((p) => (
                          <th scope="col" key={p.id}>
                            {p.nama}
                            <span className="adopd-th-sub">{p.status === 'buka' ? 'Dibuka' : 'Ditutup'}{p.tenggat ? ` · ${fmtTanggal(p.tenggat)}` : ''}</span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {a.baris.map((b) => (
                        <tr key={b.opdId}>
                          <th scope="row" className="adopd-th-baris">{b.opdNama}</th>
                          {a.kolomPeriode.map((p) => {
                            const sel = b.sel[p.id];
                            return (
                              <td key={p.id}>
                                {sel.uploadId ? (
                                  <button
                                    type="button"
                                    className="adopd-sel-status"
                                    onClick={() => setPilihan({ aliran: a, opdNama: b.opdNama, periode: p, sel })}
                                    aria-label={`${b.opdNama}, ${p.nama}: ${sel.status}. Lihat detail`}
                                  >
                                    <BadgeStatus status={sel.status} kecil />
                                    <span className="adopd-teks-redup">v{sel.versi}</span>
                                  </button>
                                ) : (
                                  <BadgeStatus status="Belum Mengirim" kecil />
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}
        </>
      )}

      {pilihan && (
        <DetailKiriman
          admin={admin}
          pilihan={pilihan}
          onTutup={() => setPilihan(null)}
          onBerubah={() => {
            setPilihan(null);
            hasil.muatUlang();
          }}
          onLihatData={() => {
            setPilihan(null);
            onLihatData(pilihan.aliran.id);
          }}
        />
      )}
    </div>
  );
}

function DetailKiriman({ admin, pilihan, onTutup, onBerubah, onLihatData }) {
  const { aliran, opdNama, periode, sel } = pilihan;
  const [catatan, setCatatan] = useState(sel.catatan || '');
  const [proses, setProses] = useState('');
  const [galat, setGalat] = useState('');

  const ubah = async (status) => {
    setGalat('');
    if (status === 'Perlu Perbaikan' && !catatan.trim()) {
      setGalat('Tuliskan catatan perbaikan agar OPD tahu apa yang harus diperbaiki.');
      return;
    }
    setProses(status);
    try {
      await api.ubahStatus({ uploadId: sel.uploadId, status, catatan });
      onBerubah();
    } catch (e) {
      setGalat(e.message);
      setProses('');
    }
  };

  const unduh = async () => {
    setGalat('');
    try {
      await api.unduhFileAsli(sel.uploadId);
    } catch (e) {
      setGalat(e.message);
    }
  };

  return (
    <Modal isOpen onClose={proses ? undefined : onTutup} title={`${aliran.kode} · ${opdNama}`}>
      <dl className="adopd-detail">
        <div><dt>Periode</dt><dd>{periode.nama}</dd></div>
        <div><dt>Status</dt><dd><BadgeStatus status={sel.status} /></dd></div>
        <div><dt>Versi</dt><dd>{sel.versi}</dd></div>
        <div><dt>Jumlah baris</dt><dd>{sel.jumlahBaris}</dd></div>
        <div><dt>File</dt><dd className="adopd-pecah-kata">{sel.namaFile}</dd></div>
        <div><dt>Diunggah</dt><dd>{sel.pengunggah}, {fmtWaktu(sel.diunggahPada)}</dd></div>
      </dl>

      {admin ? (
        <div className="form-group">
          <label className="form-label" htmlFor="catatan-verif">Catatan untuk OPD</label>
          <textarea
            id="catatan-verif"
            className="form-textarea"
            rows={3}
            maxLength={1000}
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
            placeholder="Wajib diisi jika meminta perbaikan, misalnya: Produksi Jagung Kec. Rao jauh di atas TW lalu, mohon dicek."
          />
        </div>
      ) : (
        sel.catatan && <div className="adopd-alert adopd-alert-peringatan"><strong>Catatan BPS:</strong> {sel.catatan}</div>
      )}
      {galat && <div className="adopd-alert adopd-alert-galat" role="alert">{galat}</div>}

      <div className="adopd-modal-aksi adopd-modal-aksi-bungkus">
        <button type="button" className="btn btn-secondary" onClick={unduh}><Download size={16} aria-hidden="true" /> File asli</button>
        <button type="button" className="btn btn-secondary" onClick={onLihatData}><Table2 size={16} aria-hidden="true" /> Lihat data</button>
        {admin && sel.status !== 'Sudah Mengirim' && (
          <button type="button" className="btn btn-secondary" onClick={() => ubah('Sudah Mengirim')} disabled={!!proses}>
            {proses === 'Sudah Mengirim' ? <Loader2 size={16} className="kompromin-spin" aria-hidden="true" /> : <RotateCcw size={16} aria-hidden="true" />}
            Batalkan penilaian
          </button>
        )}
        {admin && (
          <button type="button" className="btn btn-secondary" onClick={() => ubah('Perlu Perbaikan')} disabled={!!proses}>
            {proses === 'Perlu Perbaikan' ? <Loader2 size={16} className="kompromin-spin" aria-hidden="true" /> : <MessageSquareWarning size={16} aria-hidden="true" />}
            Minta perbaikan
          </button>
        )}
        {admin && (
          <button type="button" className="btn btn-primary" onClick={() => ubah('Terverifikasi')} disabled={!!proses}>
            {proses === 'Terverifikasi' ? <Loader2 size={16} className="kompromin-spin" aria-hidden="true" /> : <CheckCircle2 size={16} aria-hidden="true" />}
            Verifikasi
          </button>
        )}
      </div>
    </Modal>
  );
}
