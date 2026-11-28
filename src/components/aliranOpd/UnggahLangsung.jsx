import React, { useEffect, useRef, useState } from 'react';
import { Download, Eye, FileSpreadsheet, FolderUp, Loader2, Search, Trash2, UploadCloud } from 'lucide-react';
import Modal from '../Modal';
import { api } from '../../services/aliranOpdApi';
import GridExcel from './GridExcel';
import { Galat, Kosong, Memuat, Paginasi, fmtUkuran, fmtWaktu, useMuat } from './Bersama';

const UKURAN_MAKS = 5 * 1024 * 1024;
const SARAN_PERIODE = ['Triwulan I', 'Triwulan II', 'Triwulan III', 'Triwulan IV', 'Semester I', 'Semester II', 'Tahunan'];

export default function UnggahLangsung({ pengguna, referensi }) {
  const admin = pengguna.peran === 'admin';
  const [f, setF] = useState({ opdId: '', tahun: '', hal: 1 });
  const [ketikan, setKetikan] = useState('');
  const [cari, setCari] = useState('');
  const [form, setForm] = useState(false);
  const [lihat, setLihat] = useState(null);
  const [hapus, setHapus] = useState(null);
  const [pesan, setPesan] = useState('');
  const [galatUnduh, setGalatUnduh] = useState('');
  const hasil = useMuat(() => api.daftarLangsung({ ...f, cari }), [f.opdId, f.tahun, f.hal, cari]);
  const d = hasil.data;

  useEffect(() => {
    const t = setTimeout(() => { setCari(ketikan.trim()); setF((x) => ({ ...x, hal: 1 })); }, 350);
    return () => clearTimeout(t);
  }, [ketikan]);

  const tahunPilihan = [...new Set([...referensi.tahun, new Date().getFullYear()])].sort((a, b) => b - a);

  return (
    <div className="adopd-tumpuk">
      <div className="adopd-panel adopd-langsung-intro">
        <div>
          <h3>Unggah file Excel tanpa template</h3>
          <p className="adopd-teks-redup">
            Untuk data yang belum punya template: unggah file .xlsx apa adanya. Setiap sheet ditampilkan sebagai tabel
            dan file asli tetap bisa diunduh. Isinya tidak divalidasi dan tidak ikut dijumlahkan di tabel data.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => { setPesan(''); setForm(true); }}>
          <FolderUp size={16} aria-hidden="true" /> Unggah File
        </button>
      </div>

      <div className="riwayat-controls-bar adopd-filter adopd-filter-tabel">
        <div className="adopd-filter-pilih">
          {admin && (
            <>
              <label htmlFor="ul-opd">Instansi</label>
              <select id="ul-opd" className="form-select adopd-select-kecil adopd-select-lebar" value={f.opdId}
                onChange={(e) => setF((x) => ({ ...x, opdId: e.target.value, hal: 1 }))}>
                <option value="">Semua instansi</option>
                {referensi.opd.map((o) => <option key={o.id} value={o.id}>{o.nama}</option>)}
              </select>
            </>
          )}
          <label htmlFor="ul-tahun">Tahun</label>
          <select id="ul-tahun" className="form-select adopd-select-kecil" value={f.tahun}
            onChange={(e) => setF((x) => ({ ...x, tahun: e.target.value, hal: 1 }))}>
            <option value="">Semua</option>
            {tahunPilihan.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div className="adopd-cari">
          <Search size={16} aria-hidden="true" />
          <input type="search" className="form-input" placeholder="Cari judul atau nama file" aria-label="Cari judul atau nama file"
            value={ketikan} onChange={(e) => setKetikan(e.target.value)} />
        </div>
      </div>

      {pesan && <div className="adopd-alert adopd-alert-sukses" role="status">{pesan}</div>}
      {galatUnduh && <div className="adopd-alert adopd-alert-galat" role="alert">{galatUnduh}</div>}
      <div className="adopd-panel adopd-panel-tabel">
        {hasil.galat && <Galat galat={hasil.galat} onUlang={hasil.muatUlang} />}
        {hasil.memuat && !d && <Memuat teks="Memuat unggahan..." />}
        {d && d.total === 0 && (
          <Kosong ikon={FileSpreadsheet} judul={cari ? `Tidak ada unggahan yang cocok dengan "${cari}"` : 'Belum ada unggahan langsung'}
            deskripsi="File yang diunggah tanpa template akan muncul di sini." />
        )}
        {d && d.total > 0 && (
          <>
            <ul className={`adopd-langsung-daftar ${hasil.memuat ? 'adopd-redup-memuat' : ''}`}>
              {d.daftar.map((u) => (
                <li key={u.id} className="adopd-langsung-item">
                  <div className="adopd-langsung-utama">
                    <h4>{u.judul}</h4>
                    <p className="adopd-meta">
                      {admin && <>{u.opdNama} · </>}
                      {[u.periodeLabel, u.tahun].filter(Boolean).join(' ') || 'Tanpa periode'} · {u.ringkasan.length} sheet · {fmtUkuran(u.ukuran)}
                    </p>
                    <p className="adopd-teks-redup">
                      <span className="adopd-pecah-kata">{u.namaFile}</span> · {u.pengunggah}, {fmtWaktu(u.diunggahPada)}
                    </p>
                    {u.keterangan && <p className="adopd-langsung-ket">{u.keterangan}</p>}
                  </div>
                  <div className="adopd-aksi-baris">
                    <button type="button" className="btn btn-secondary adopd-btn-kecil" onClick={() => setLihat(u)}>
                      <Eye size={14} aria-hidden="true" /> Lihat tabel
                    </button>
                    <button type="button" className="btn btn-secondary adopd-btn-ikon" aria-label={`Unduh ${u.namaFile}`}
                      onClick={() => { setGalatUnduh(''); api.unduhLangsung(u.id).catch((e) => setGalatUnduh(e.message)); }}>
                      <Download size={15} aria-hidden="true" />
                    </button>
                    <button type="button" className="btn btn-secondary adopd-btn-ikon adopd-btn-bahaya" aria-label={`Hapus ${u.judul}`} onClick={() => setHapus(u)}>
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <Paginasi hal={d.hal} per={d.per} total={d.total} onHal={(hal) => setF((x) => ({ ...x, hal }))} />
          </>
        )}
      </div>

      {form && (
        <FormUnggah
          pengguna={pengguna}
          referensi={referensi}
          tahunPilihan={tahunPilihan}
          onTutup={() => setForm(false)}
          onSelesai={(judul) => { setForm(false); setPesan(`"${judul}" tersimpan.`); hasil.muatUlang(); }}
        />
      )}
      {lihat && <Penampil unggahan={lihat} onTutup={() => setLihat(null)} />}
      {hapus && (
        <KonfirmasiHapus unggahan={hapus} onTutup={() => setHapus(null)}
          onSelesai={() => { setPesan(`"${hapus.judul}" dihapus.`); setHapus(null); hasil.muatUlang(); }} />
      )}
    </div>
  );
}

export function FormUnggah({ pengguna, referensi, tahunPilihan, onTutup, onSelesai }) {
  const admin = pengguna.peran === 'admin';
  const [isi, setIsi] = useState({ opdId: admin ? '' : pengguna.opdId, judul: '', keterangan: '', tahun: new Date().getFullYear(), periodeLabel: '' });
  const [file, setFile] = useState(null);
  const [galat, setGalat] = useState('');
  const [proses, setProses] = useState(false);
  const [seret, setSeret] = useState(false);
  const inputRef = useRef(null);

  const pilih = (fl) => {
    setGalat('');
    if (!fl) return;
    if (!/\.xlsx$/i.test(fl.name)) { setGalat('Hanya file .xlsx yang diterima. File .xls perlu disimpan ulang sebagai Excel Workbook (.xlsx).'); return; }
    if (fl.size > UKURAN_MAKS) { setGalat(`Ukuran file ${fmtUkuran(fl.size)} melebihi batas 5 MB.`); return; }
    setFile(fl);
    if (!isi.judul) setIsi((x) => ({ ...x, judul: fl.name.replace(/\.xlsx$/i, '') }));
  };

  const kirim = async (e) => {
    e.preventDefault();
    setGalat('');
    setProses(true);
    try {
      await api.unggahLangsung(isi, file);
      onSelesai(isi.judul);
    } catch (err) {
      setGalat(err.message);
      setProses(false);
    }
  };

  const lengkap = file && isi.judul.trim() && (!admin || isi.opdId);
  return (
    <Modal isOpen onClose={proses ? undefined : onTutup} title="Unggah File Tanpa Template" className="adopd-modal-lebar">
      <form onSubmit={kirim} noValidate>
        <div className="adopd-form-grid">
          {admin ? (
            <div className="form-group">
              <label className="form-label" htmlFor="ul-f-opd">Instansi</label>
              <select id="ul-f-opd" className="form-select" value={isi.opdId} onChange={(e) => setIsi((x) => ({ ...x, opdId: e.target.value }))}>
                <option value="">Pilih instansi</option>
                {referensi.opd.map((o) => <option key={o.id} value={o.id}>{o.nama}</option>)}
              </select>
            </div>
          ) : (
            <div className="form-group">
              <span className="form-label">Instansi</span>
              <span className="adopd-nilai-tetap">{pengguna.opdNama}</span>
            </div>
          )}
          <div className="form-group">
            <label className="form-label" htmlFor="ul-f-judul">Judul data</label>
            <input id="ul-f-judul" className="form-input" maxLength={200} value={isi.judul}
              placeholder="Contoh: Kunjungan Pasien RSUD 2026" onChange={(e) => setIsi((x) => ({ ...x, judul: e.target.value }))} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="ul-f-tahun">Tahun</label>
            <select id="ul-f-tahun" className="form-select" value={isi.tahun} onChange={(e) => setIsi((x) => ({ ...x, tahun: Number(e.target.value) }))}>
              {tahunPilihan.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="ul-f-periode">Periode (opsional)</label>
            <input id="ul-f-periode" className="form-input" list="ul-saran-periode" maxLength={80} value={isi.periodeLabel}
              placeholder="Triwulan III, Tahunan, ..." onChange={(e) => setIsi((x) => ({ ...x, periodeLabel: e.target.value }))} />
            <datalist id="ul-saran-periode">{SARAN_PERIODE.map((p) => <option key={p} value={p} />)}</datalist>
          </div>
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="ul-f-ket">Keterangan (opsional)</label>
          <textarea id="ul-f-ket" className="form-textarea" rows={2} maxLength={1000} value={isi.keterangan}
            onChange={(e) => setIsi((x) => ({ ...x, keterangan: e.target.value }))} />
        </div>
        <label
          className={`adopd-dropzone ${seret ? 'adopd-dropzone-aktif' : ''} ${file ? 'adopd-dropzone-terisi' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setSeret(true); }}
          onDragLeave={() => setSeret(false)}
          onDrop={(e) => { e.preventDefault(); setSeret(false); if (!proses) pilih(e.dataTransfer.files?.[0]); }}
        >
          <input ref={inputRef} type="file" className="adopd-sr" disabled={proses}
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => pilih(e.target.files?.[0])} />
          {file ? <FileSpreadsheet size={28} aria-hidden="true" /> : <UploadCloud size={28} aria-hidden="true" />}
          <span className="adopd-dropzone-judul">{file ? file.name : 'Seret file .xlsx ke sini, atau klik untuk memilih'}</span>
          <span className="adopd-teks-redup">{file ? `${fmtUkuran(file.size)}. Klik untuk mengganti.` : 'Format bebas, maksimal 5 MB.'}</span>
        </label>
        {galat && <div className="adopd-alert adopd-alert-galat" role="alert">{galat}</div>}
        <div className="adopd-modal-aksi">
          <button type="button" className="btn btn-secondary" onClick={onTutup} disabled={proses}>Batal</button>
          <button type="submit" className="btn btn-primary" disabled={!lengkap || proses}>
            {proses ? <Loader2 size={16} className="kompromin-spin" aria-hidden="true" /> : <FolderUp size={16} aria-hidden="true" />}
            {proses ? 'Mengunggah dan membaca...' : 'Unggah'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function Penampil({ unggahan, onTutup, onHapus }) {
  const hasil = useMuat(() => api.detailLangsung(unggahan.id), [unggahan.id]);
  return (
    <Modal isOpen onClose={onTutup} title={unggahan.judul} className="adopd-modal-lebar adopd-modal-penuh">
      <p className="adopd-teks-redup">
        {unggahan.opdNama} · {[unggahan.periodeLabel, unggahan.tahun].filter(Boolean).join(' ')} · {unggahan.namaFile}
      </p>
      {hasil.galat && <Galat galat={hasil.galat} onUlang={hasil.muatUlang} />}
      {hasil.memuat && !hasil.data && <Memuat teks="Membaca isi file..." />}
      {hasil.data && <GridExcel sheets={hasil.data.sheets} />}
      <div className="adopd-modal-aksi">
        {onHapus && (
          <button type="button" className="btn btn-secondary adopd-btn-bahaya" onClick={onHapus}>
            <Trash2 size={16} aria-hidden="true" /> Hapus
          </button>
        )}
        <button type="button" className="btn btn-secondary" onClick={() => api.unduhLangsung(unggahan.id)}>
          <Download size={16} aria-hidden="true" /> Unduh file asli
        </button>
        <button type="button" className="btn btn-primary" onClick={onTutup}>Tutup</button>
      </div>
    </Modal>
  );
}

export function KonfirmasiHapus({ unggahan, onTutup, onSelesai }) {
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const jalankan = async () => {
    setProses(true);
    try {
      await api.hapusLangsung(unggahan.id);
      onSelesai();
    } catch (e) {
      setGalat(e.message);
      setProses(false);
    }
  };
  return (
    <Modal isOpen onClose={proses ? undefined : onTutup} title="Hapus unggahan?">
      <p><strong>{unggahan.judul}</strong> dan file aslinya akan dihapus permanen.</p>
      {galat && <div className="adopd-alert adopd-alert-galat" role="alert">{galat}</div>}
      <div className="adopd-modal-aksi">
        <button type="button" className="btn btn-secondary" onClick={onTutup} disabled={proses}>Batal</button>
        <button type="button" className="btn btn-primary adopd-btn-hapus" onClick={jalankan} disabled={proses}>
          {proses ? <Loader2 size={16} className="kompromin-spin" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />} Hapus
        </button>
      </div>
    </Modal>
  );
}
