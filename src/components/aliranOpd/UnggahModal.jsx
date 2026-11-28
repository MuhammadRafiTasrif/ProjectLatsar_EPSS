import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Loader2, RotateCcw, Save, Table2, UploadCloud } from 'lucide-react';
import Modal from '../Modal';
import { api } from '../../services/aliranOpdApi';
import { NAMA_TW, fmtNilai, fmtUkuran, fmtWaktu } from './Bersama';
import TabelMatriks from './TabelMatriks';

const UKURAN_MAKS = 5 * 1024 * 1024;

export default function UnggahModal({ pengguna, referensi, daftarAliran, awal, onTutup, onTersimpan, onLihatData }) {
  const admin = pengguna.peran === 'admin';
  const [form, setForm] = useState(() => ({
    aliranId: awal.aliranId || daftarAliran[0]?.id || '',
    opdId: awal.opdId || '',
    tahun: awal.tahun || new Date().getFullYear(),
    triwulan: awal.triwulan || 1
  }));
  const [file, setFile] = useState(null);
  const [galatFile, setGalatFile] = useState('');
  const [tahap, setTahap] = useState('pilih');
  const [hasil, setHasil] = useState(null);
  const [path, setPath] = useState('');
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [galat, setGalat] = useState('');
  const [tersimpan, setTersimpan] = useState(null);
  const [seret, setSeret] = useState(false);
  const inputRef = useRef(null);

  const aliran = daftarAliran.find((a) => a.id === form.aliranId);
  const opdPilihan = useMemo(
    () => (aliran ? referensi.opd.filter((o) => aliran.opdIds.includes(o.id)) : []),
    [aliran, referensi.opd]
  );
  const tahunPilihan = [...new Set([...referensi.tahun, new Date().getFullYear()])].sort((a, b) => b - a);
  const konteks = {
    aliranId: form.aliranId,
    opdId: admin ? form.opdId : undefined,
    tahun: form.tahun,
    triwulan: aliran?.periode === 'triwulanan' ? form.triwulan : undefined
  };

  const pilihFile = (f) => {
    setGalatFile('');
    if (!f) return;
    if (!/\.xlsx$/i.test(f.name)) {
      setGalatFile('Hanya file .xlsx yang diterima. File .xls atau .csv perlu disimpan ulang sebagai Excel Workbook (.xlsx).');
      return;
    }
    if (f.size > UKURAN_MAKS) {
      setGalatFile(`Ukuran file ${fmtUkuran(f.size)} melebihi batas 5 MB.`);
      return;
    }
    if (f.size === 0) {
      setGalatFile('File kosong.');
      return;
    }
    setFile(f);
  };

  const batalkanStaging = () => {
    if (path) api.batalUnggah(path);
    setPath('');
  };

  const tutup = () => {
    if (tahap === 'pratinjau') batalkanStaging();
    onTutup();
  };

  const ulangi = () => {
    batalkanStaging();
    setFile(null);
    setHasil(null);
    setKonfirmasi(false);
    setGalat('');
    setTahap('pilih');
    if (inputRef.current) inputRef.current.value = '';
  };

  const periksa = async () => {
    setGalat('');
    setTahap('mengunggah');
    let p = '';
    try {
      p = await api.unggahBerkas(konteks, file);
      setPath(p);
      setTahap('memeriksa');
      const h = await api.validasi({ ...konteks, path: p });
      setHasil(h);
      if (!h.lolos) setPath('');
      setTahap(h.lolos ? 'pratinjau' : 'galat');
    } catch (e) {
      if (p) api.batalUnggah(p);
      setPath('');
      setGalat(e.message);
      setTahap('pilih');
    }
  };

  const simpan = async () => {
    setGalat('');
    setTahap('menyimpan');
    try {
      const r = await api.simpan({ ...konteks, path, namaFile: file.name, konfirmasiTimpa: konfirmasi });
      setTersimpan(r.upload);
      setPath('');
      setTahap('selesai');
      onTersimpan();
    } catch (e) {
      setGalat(e.message);
      setTahap('pratinjau');
    }
  };

  const formLengkap = aliran && (!admin || form.opdId) && file;
  const sibuk = tahap === 'mengunggah' || tahap === 'memeriksa' || tahap === 'menyimpan';
  const langkahAktif = tahap === 'selesai' ? 3 : (tahap === 'galat' || tahap === 'pratinjau' || tahap === 'menyimpan') ? 2 : 1;
  const [mengunduh, setMengunduh] = useState(false);

  const unduhTemplate = async () => {
    setGalat('');
    setMengunduh(true);
    try {
      await api.unduhTemplate(aliran.id, aliran.bentuk === 'matriks' ? form.tahun : undefined);
    } catch (e) {
      setGalat(`Template gagal diunduh: ${e.message}`);
    } finally {
      setMengunduh(false);
    }
  };

  return (
    <Modal isOpen onClose={sibuk ? undefined : tutup} title={aliran ? `Unggah: ${aliran.nama}` : 'Unggah Data'} className="adopd-modal-lebar">
      <ol className="adopd-langkah" aria-label="Tahapan unggah">
        {['Pilih file', 'Periksa hasil', 'Selesai'].map((t, i) => (
          <li key={t} className={i + 1 === langkahAktif ? 'adopd-langkah-aktif' : i + 1 < langkahAktif ? 'adopd-langkah-lewat' : ''}
            aria-current={i + 1 === langkahAktif ? 'step' : undefined}>
            <span className="adopd-langkah-nomor" aria-hidden="true">{i + 1 < langkahAktif ? <CheckCircle2 size={14} /> : i + 1}</span>
            {t}
          </li>
        ))}
      </ol>
      {daftarAliran.length === 0 && (
        <p className="adopd-teks-redup">Tidak ada data yang bisa diunggah untuk akun ini.</p>
      )}

      {daftarAliran.length > 0 && (tahap === 'pilih' || tahap === 'mengunggah' || tahap === 'memeriksa') && (
        <>
          <div className="adopd-form-grid">
            <div className="form-group">
              <label className="form-label" htmlFor="unggah-aliran">Data yang dikirim</label>
              <select
                id="unggah-aliran"
                className="form-select"
                value={form.aliranId}
                disabled={sibuk}
                onChange={(e) => setForm((f) => ({ ...f, aliranId: e.target.value, opdId: '' }))}
              >
                {daftarAliran.map((a) => <option key={a.id} value={a.id}>{a.nama}</option>)}
              </select>
              {aliran && (
                <button type="button" className="adopd-tautan adopd-mt-kecil" onClick={unduhTemplate} disabled={mengunduh || sibuk}>
                  {mengunduh ? <Loader2 size={13} className="kompromin-spin" aria-hidden="true" /> : <Download size={13} aria-hidden="true" />}
                  Belum punya template? Unduh di sini
                </button>
              )}
            </div>
            {admin && (
              <div className="form-group">
                <label className="form-label" htmlFor="unggah-opd">Atas nama instansi</label>
                <select
                  id="unggah-opd"
                  className="form-select"
                  value={form.opdId}
                  disabled={sibuk}
                  onChange={(e) => setForm((f) => ({ ...f, opdId: e.target.value }))}
                >
                  <option value="">Pilih OPD</option>
                  {opdPilihan.map((o) => <option key={o.id} value={o.id}>{o.nama}</option>)}
                </select>
              </div>
            )}
            {!admin && (
              <div className="form-group">
                <span className="form-label">OPD</span>
                <span className="adopd-nilai-tetap">{pengguna.opdNama}</span>
              </div>
            )}
            <div className="form-group">
              <label className="form-label" htmlFor="unggah-tahun">Tahun</label>
              <select
                id="unggah-tahun"
                className="form-select"
                value={form.tahun}
                disabled={sibuk}
                onChange={(e) => setForm((f) => ({ ...f, tahun: Number(e.target.value) }))}
              >
                {tahunPilihan.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            {aliran?.periode === 'triwulanan' && (
              <div className="form-group">
                <label className="form-label" htmlFor="unggah-tw">Triwulan</label>
                <select
                  id="unggah-tw"
                  className="form-select"
                  value={form.triwulan}
                  disabled={sibuk}
                  onChange={(e) => setForm((f) => ({ ...f, triwulan: Number(e.target.value) }))}
                >
                  {NAMA_TW.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
                </select>
              </div>
            )}
          </div>

          <label
            className={`adopd-dropzone ${seret ? 'adopd-dropzone-aktif' : ''} ${file ? 'adopd-dropzone-terisi' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setSeret(true); }}
            onDragLeave={() => setSeret(false)}
            onDrop={(e) => {
              e.preventDefault();
              setSeret(false);
              if (!sibuk) pilihFile(e.dataTransfer.files?.[0]);
            }}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="adopd-sr"
              disabled={sibuk}
              onChange={(e) => pilihFile(e.target.files?.[0])}
            />
            {file ? (
              <>
                <FileSpreadsheet size={28} aria-hidden="true" />
                <span className="adopd-dropzone-judul">{file.name}</span>
                <span className="adopd-teks-redup">{fmtUkuran(file.size)}. Klik atau seret file lain untuk mengganti.</span>
              </>
            ) : (
              <>
                <UploadCloud size={28} aria-hidden="true" />
                <span className="adopd-dropzone-judul">Seret file .xlsx ke sini, atau klik untuk memilih</span>
                <span className="adopd-teks-redup">Pakai file template yang sudah Anda isi. Maksimal 5 MB.</span>
              </>
            )}
          </label>
          {galatFile && <div className="adopd-alert adopd-alert-galat" role="alert">{galatFile}</div>}
          {galat && <div className="adopd-alert adopd-alert-galat" role="alert">{galat}</div>}

          <div className="adopd-modal-aksi">
            <button type="button" className="btn btn-secondary" onClick={tutup} disabled={sibuk}>Batal</button>
            <button type="button" className="btn btn-primary" onClick={periksa} disabled={!formLengkap || sibuk}>
              {sibuk ? <Loader2 size={16} className="kompromin-spin" aria-hidden="true" /> : <CheckCircle2 size={16} aria-hidden="true" />}
              {tahap === 'mengunggah' ? 'Mengunggah file...' : tahap === 'memeriksa' ? 'Memeriksa isi...' : 'Periksa File'}
            </button>
          </div>
        </>
      )}

      {tahap === 'galat' && hasil && (
        <>
          <div className="adopd-alert adopd-alert-galat" role="alert">
            <AlertTriangle size={18} aria-hidden="true" />
            <div>
              <strong>Data belum disimpan.</strong>{' '}
              {hasil.galatBerkas || `Ditemukan ${hasil.totalGalat.toLocaleString('id-ID')} kesalahan pada file ${file?.name}. Perbaiki di Excel lalu unggah ulang.`}
            </div>
          </div>
          {hasil.galat.length > 0 && (
            <>
              <div className="table-responsive adopd-tabel-scroll">
                <table className="custom-table adopd-tabel-rapat">
                  <caption className="adopd-sr">Daftar kesalahan per baris dan kolom</caption>
                  <thead>
                    <tr><th scope="col">Baris</th><th scope="col">Kolom</th><th scope="col">Masalah</th></tr>
                  </thead>
                  <tbody>
                    {hasil.galat.map((g, i) => (
                      <tr key={i}>
                        <td className="adopd-angka">{g.baris}</td>
                        <td>{g.kolom}</td>
                        <td>{g.pesan.charAt(0).toUpperCase() + g.pesan.slice(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {hasil.totalGalat > hasil.galat.length && (
                <p className="adopd-teks-redup">
                  Menampilkan {hasil.galat.length} dari {hasil.totalGalat.toLocaleString('id-ID')} kesalahan. Perbaiki yang tampil lalu periksa ulang.
                </p>
              )}
            </>
          )}
          <div className="adopd-modal-aksi">
            <button type="button" className="btn btn-secondary" onClick={tutup}>Tutup</button>
            <button type="button" className="btn btn-primary" onClick={ulangi}>
              <RotateCcw size={16} aria-hidden="true" /> Pilih file lain
            </button>
          </div>
        </>
      )}

      {(tahap === 'pratinjau' || tahap === 'menyimpan') && hasil && (
        <>
          <div className="adopd-alert adopd-alert-sukses" role="status">
            <CheckCircle2 size={18} aria-hidden="true" />
            <div>
              <strong>{hasil.jumlahBaris.toLocaleString('id-ID')} {hasil.bentuk === 'matriks' ? 'sel terisi' : 'baris'} lolos pemeriksaan</strong> untuk {aliran?.nama}, {hasil.periode.nama}.
              Periksa pratinjau di bawah, lalu simpan.
            </div>
          </div>
          {hasil.bentuk === 'matriks' ? (
            <div className="adopd-tabel-scroll">
              <TabelMatriks matriks={hasil.matriks} tahun={hasil.tahun} sel={hasil.pratinjau.map((p) => p.nilai)} judul="Pratinjau isi file" padat />
            </div>
          ) : (
            <div className="table-responsive adopd-tabel-scroll">
              <table className="custom-table adopd-tabel-rapat">
                <caption className="adopd-sr">Pratinjau isi file</caption>
                <thead>
                  <tr>
                    <th scope="col">Baris</th>
                    {hasil.kolom.map((k) => <th scope="col" key={k.kode}>{k.label}{k.satuan ? ` (${k.satuan})` : ''}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {hasil.pratinjau.map((b) => (
                    <tr key={b.baris}>
                      <td className="adopd-angka adopd-teks-redup">{b.baris}</td>
                      {hasil.kolom.map((k) => (
                        <td key={k.kode} className={['angka', 'bulat', 'persen'].includes(k.tipe) ? 'adopd-angka' : ''}>
                          {fmtNilai(k, b.nilai[k.kode])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {hasil.bentuk !== 'matriks' && hasil.jumlahBaris > hasil.pratinjau.length && (
            <p className="adopd-teks-redup">Pratinjau menampilkan {hasil.pratinjau.length} baris pertama.</p>
          )}

          {hasil.versiAktif && (
            <div className="adopd-alert adopd-alert-peringatan">
              <AlertTriangle size={18} aria-hidden="true" />
              <div>
                <p>
                  Periode ini sudah memiliki kiriman <strong>versi {hasil.versiAktif.versi}</strong> ({hasil.versiAktif.status},{' '}
                  {hasil.versiAktif.jumlahBaris} baris, {fmtWaktu(hasil.versiAktif.diunggahPada)}). Jika disimpan, versi tersebut
                  diarsipkan dan tetap bisa dilihat di tab Riwayat.
                </p>
                <label className="adopd-cek">
                  <input type="checkbox" checked={konfirmasi} onChange={(e) => setKonfirmasi(e.target.checked)} />
                  Saya mengerti, ganti dengan file ini sebagai versi {hasil.versiAktif.versi + 1}.
                </label>
              </div>
            </div>
          )}
          {galat && <div className="adopd-alert adopd-alert-galat" role="alert">{galat}</div>}

          <div className="adopd-modal-aksi">
            <button type="button" className="btn btn-secondary" onClick={ulangi} disabled={tahap === 'menyimpan'}>Pilih file lain</button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={simpan}
              disabled={tahap === 'menyimpan' || (hasil.versiAktif && !konfirmasi)}
            >
              {tahap === 'menyimpan' ? <Loader2 size={16} className="kompromin-spin" aria-hidden="true" /> : <Save size={16} aria-hidden="true" />}
              {tahap === 'menyimpan' ? 'Menyimpan...' : 'Simpan dan Kirim'}
            </button>
          </div>
        </>
      )}

      {tahap === 'selesai' && tersimpan && (
        <>
          <div className="adopd-selesai">
            <CheckCircle2 size={36} aria-hidden="true" />
            <h4>Data terkirim</h4>
            <p>
              {tersimpan.jumlahBaris.toLocaleString('id-ID')} {aliran?.bentuk === 'matriks' ? 'sel' : 'baris'} {aliran?.nama} tersimpan sebagai versi {tersimpan.versi}
              {' '}dengan status {tersimpan.status}. BPS akan memverifikasi kiriman ini.
            </p>
          </div>
          <div className="adopd-modal-aksi">
            <button type="button" className="btn btn-secondary" onClick={onTutup}>Tutup</button>
            <button type="button" className="btn btn-primary" onClick={() => onLihatData(form.aliranId)}>
              <Table2 size={16} aria-hidden="true" /> Lihat Tabelnya
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
