import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Loader2, Search, Table2 } from 'lucide-react';
import { api } from '../../services/aliranOpdApi';
import { Galat, Kosong, Memuat, NAMA_TW, Paginasi, fmtAngka, fmtNilai, useMuat } from './Bersama';
import TabelMatriks from './TabelMatriks';

const angka = (k) => ['angka', 'bulat', 'persen'].includes(k.tipe);

export default function TabelData({ pengguna, referensi, daftarAliran, aliranAwal, tahunAwal, opdAwal = '', terkunci = false }) {
  const admin = pengguna.peran === 'admin';
  const [f, setF] = useState(() => ({
    aliranId: aliranAwal || daftarAliran[0]?.id || '',
    tahun: tahunAwal,
    triwulan: '',
    opdId: opdAwal,
    urut: '',
    arah: 'asc',
    hal: 1,
    per: 25
  }));
  const [ketikan, setKetikan] = useState('');
  const [cari, setCari] = useState('');
  const [mengekspor, setMengekspor] = useState('');
  const [galatEkspor, setGalatEkspor] = useState('');

  useEffect(() => {
    if (!f.aliranId && daftarAliran[0]) setF((x) => ({ ...x, aliranId: daftarAliran[0].id }));
  }, [daftarAliran, f.aliranId]);

  useEffect(() => {
    const t = setTimeout(() => {
      setCari(ketikan.trim());
      setF((x) => ({ ...x, hal: 1 }));
    }, 350);
    return () => clearTimeout(t);
  }, [ketikan]);

  const aliran = daftarAliran.find((a) => a.id === f.aliranId);
  const params = { ...f, cari, triwulan: aliran?.periode === 'triwulanan' ? f.triwulan : '' };
  const hasil = useMuat(
    () => (f.aliranId ? api.data(params) : Promise.resolve(null)),
    [f.aliranId, f.tahun, params.triwulan, f.opdId, f.urut, f.arah, f.hal, f.per, cari]
  );
  const d = hasil.data;
  const matriks = aliran?.bentuk === 'matriks';
  const dDaftar = d && d.bentuk !== 'matriks' ? d : null;
  const dMatriks = d && d.bentuk === 'matriks' ? d : null;

  const ubah = (patch) => setF((x) => ({ ...x, hal: 1, ...patch }));
  const urutkan = (kode) => setF((x) => ({
    ...x,
    hal: 1,
    urut: kode,
    arah: x.urut === kode && x.arah === 'asc' ? 'desc' : 'asc'
  }));

  const ekspor = async (format) => {
    setGalatEkspor('');
    setMengekspor(format);
    try {
      await api.ekspor({ ...params, opdId: dMatriks?.opdId || params.opdId, format, hal: undefined, per: undefined });
    } catch (e) {
      setGalatEkspor(`Ekspor gagal: ${e.message}`);
    } finally {
      setMengekspor('');
    }
  };

  const tahunPilihan = [...new Set([...referensi.tahun, new Date().getFullYear()])].sort((a, b) => b - a);
  const opdPilihan = aliran ? referensi.opd.filter((o) => aliran.opdIds.includes(o.id)) : [];
  const tampilOpd = admin && !f.opdId;
  const tampilPeriode = aliran?.periode === 'triwulanan' && !f.triwulan;

  const kepalaUrut = (kode, label, kanan) => {
    const aktif = f.urut === kode;
    const Ikon = !aktif ? ArrowUpDown : f.arah === 'asc' ? ArrowUp : ArrowDown;
    return (
      <th key={kode} scope="col" aria-sort={aktif ? (f.arah === 'asc' ? 'ascending' : 'descending') : 'none'} className={kanan ? 'adopd-angka' : ''}>
        <button type="button" className="adopd-urut" onClick={() => urutkan(kode)}>
          {label} <Ikon size={13} aria-hidden="true" />
        </button>
      </th>
    );
  };

  if (!daftarAliran.length) {
    return (
      <div className="adopd-panel">
        <Kosong ikon={Table2} judul="Belum ada aliran data" deskripsi="Tabel data akan muncul setelah ada aliran data yang ditugaskan." />
      </div>
    );
  }

  return (
    <div className="adopd-tumpuk">
      <div className="riwayat-controls-bar adopd-filter adopd-filter-tabel">
        <div className="adopd-filter-pilih">
          {!terkunci && (
            <>
              <label htmlFor="tbl-aliran">Data</label>
              <select id="tbl-aliran" className="form-select adopd-select-kecil adopd-select-lebar" value={f.aliranId}
                onChange={(e) => ubah({ aliranId: e.target.value, urut: '', opdId: '' })}>
                {daftarAliran.map((a) => <option key={a.id} value={a.id}>{a.nama}</option>)}
              </select>
            </>
          )}
          <label htmlFor="tbl-tahun">Tahun</label>
          <select id="tbl-tahun" className="form-select adopd-select-kecil" value={f.tahun} onChange={(e) => ubah({ tahun: Number(e.target.value) })}>
            {tahunPilihan.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          {aliran?.periode === 'triwulanan' && (
            <>
              <label htmlFor="tbl-tw">Triwulan</label>
              <select id="tbl-tw" className="form-select adopd-select-kecil" value={f.triwulan} onChange={(e) => ubah({ triwulan: e.target.value })}>
                <option value="">Semua</option>
                {NAMA_TW.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
              </select>
            </>
          )}
          {admin && (
            <>
              <label htmlFor="tbl-opd">Instansi</label>
              <select id="tbl-opd" className="form-select adopd-select-kecil adopd-select-lebar" value={matriks ? (dMatriks?.opdId || f.opdId) : f.opdId} onChange={(e) => ubah({ opdId: e.target.value })}>
                {matriks
                  ? (dMatriks?.opdPilihan || opdPilihan).map((o) => <option key={o.id} value={o.id}>{o.nama}{o.adaData === false ? ' (belum mengirim)' : ''}</option>)
                  : <><option value="">Semua OPD</option>{opdPilihan.map((o) => <option key={o.id} value={o.id}>{o.nama}</option>)}</>}
              </select>
            </>
          )}
        </div>
        {!matriks && <div className="adopd-cari">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            className="form-input"
            placeholder="Cari isi tabel"
            aria-label="Cari isi tabel"
            value={ketikan}
            onChange={(e) => setKetikan(e.target.value)}
          />
        </div>}
      </div>

      <div className="adopd-panel adopd-panel-tabel">
        <div className="adopd-panel-kepala">
          <div>
            <h3>{terkunci ? 'Isi data' : aliran?.nama}</h3>
            {d?.sumber?.length > 0 && (
              <p className="adopd-teks-redup">
                Dikirim oleh: {d.sumber.map((s) => `${s.opd}, ${s.periode} (versi ${s.versi})`).join("; ")}
              </p>
            )}
          </div>
          <div className="adopd-aksi-baris">
            <button type="button" className="btn btn-secondary adopd-btn-kecil" onClick={() => ekspor('xlsx')} disabled={!d?.totalBaris || !!mengekspor}>
              {mengekspor === 'xlsx' ? <Loader2 size={14} className="kompromin-spin" aria-hidden="true" /> : <Download size={14} aria-hidden="true" />} Excel
            </button>
            <button type="button" className="btn btn-secondary adopd-btn-kecil" onClick={() => ekspor('csv')} disabled={!d?.totalBaris || !!mengekspor}>
              {mengekspor === 'csv' ? <Loader2 size={14} className="kompromin-spin" aria-hidden="true" /> : <Download size={14} aria-hidden="true" />} CSV
            </button>
          </div>
        </div>
        {galatEkspor && <div className="adopd-alert adopd-alert-galat" role="alert">{galatEkspor}</div>}
        {hasil.galat && <Galat galat={hasil.galat} onUlang={hasil.muatUlang} />}
        {hasil.memuat && !d && <Memuat />}
        {dMatriks && dMatriks.sel.length === 0 && (
          <Kosong ikon={Table2} judul={`Belum ada data ${dMatriks.tahun}`}
            deskripsi={`${dMatriks.opdNama || 'Instansi ini'} belum mengunggah file tahun ${dMatriks.tahun}. Tabel di bawah menunjukkan strukturnya.`} />
        )}
        {dMatriks && (
          <div className={hasil.memuat ? 'adopd-redup-memuat' : ''} aria-busy={hasil.memuat}>
            <TabelMatriks matriks={dMatriks.matriks} tahun={dMatriks.tahun} sel={dMatriks.sel} judul={`${aliran?.nama} ${dMatriks.opdNama}`} />
          </div>
        )}
        {dDaftar && dDaftar.totalBaris === 0 && (
          <Kosong
            ikon={Table2}
            judul={cari ? `Tidak ada baris yang cocok dengan "${cari}"` : 'Belum ada data terkirim'}
            deskripsi={cari ? 'Coba kata kunci lain atau hapus pencarian.' : 'Data muncul di sini setelah OPD mengunggah file untuk periode yang dipilih.'}
          />
        )}
        {dDaftar && dDaftar.totalBaris > 0 && (
          <>
            <div className={`table-responsive ${hasil.memuat ? 'adopd-redup-memuat' : ''}`} aria-busy={hasil.memuat}>
              <table className="custom-table adopd-tabel-rapat">
                <caption className="adopd-sr">Data {aliran?.nama}</caption>
                <thead>
                  <tr>
                    {tampilOpd && kepalaUrut('_opd', 'OPD')}
                    {tampilPeriode && kepalaUrut('_periode', 'Periode')}
                    {d.kolom.map((k) => (
                      kepalaUrut(k.kode, `${k.label}${k.satuan ? ` (${k.satuan})` : ''}`, angka(k))
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {d.baris.map((b) => (
                    <tr key={b._id}>
                      {tampilOpd && <td>{b._opd}</td>}
                      {tampilPeriode && <td className="adopd-nowrap">{b._periode}</td>}
                      {d.kolom.map((k) => (
                        <td key={k.kode} className={angka(k) ? 'adopd-angka' : ''}>{fmtNilai(k, b[k.kode])}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
                {Object.keys(d.total).length > 0 && (
                  <tfoot>
                    <tr className="adopd-baris-total">
                      {tampilOpd && <td>Total</td>}
                      {tampilPeriode && <td>{tampilOpd ? '' : 'Total'}</td>}
                      {d.kolom.map((k, i) => (
                        <td key={k.kode} className={angka(k) ? 'adopd-angka' : ''}>
                          {k.kode in d.total ? fmtAngka(d.total[k.kode], 4) : (!tampilOpd && !tampilPeriode && i === 0 ? 'Total' : '')}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            <Paginasi
              hal={d.hal}
              per={d.per}
              total={d.totalBaris}
              onHal={(hal) => setF((x) => ({ ...x, hal }))}
              onPer={(per) => ubah({ per })}
            />
            {Object.keys(d.total).length > 0 && (
              <p className="adopd-teks-redup">Total dihitung dari seluruh {d.totalBaris.toLocaleString('id-ID')} baris hasil filter, bukan hanya halaman ini.</p>
            )}
          </>
        )}
      </div>

      {dDaftar?.subtotal?.length > 0 && (
        <div className="adopd-panel adopd-panel-tabel">
          <div className="adopd-panel-kepala"><h3>Subtotal per OPD</h3></div>
          <div className="table-responsive">
            <table className="custom-table adopd-tabel-rapat">
              <thead>
                <tr>
                  <th scope="col">OPD</th>
                  <th scope="col" className="adopd-angka">Baris</th>
                  {d.kolom.filter((k) => k.kode in d.total).map((k) => (
                    <th scope="col" key={k.kode} className="adopd-angka">{k.label}{k.satuan ? ` (${k.satuan})` : ''}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {d.subtotal.map((s) => (
                  <tr key={s.opdId}>
                    <td>{s.opd}</td>
                    <td className="adopd-angka">{s.jumlahBaris}</td>
                    {d.kolom.filter((k) => k.kode in d.total).map((k) => (
                      <td key={k.kode} className="adopd-angka">{fmtAngka(s[k.kode], 4)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
