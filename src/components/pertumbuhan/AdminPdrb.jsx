import React, { useState } from 'react';
import { FileSpreadsheet, Loader2, Save } from 'lucide-react';
import Modal from '../Modal';
import { gridDariWorksheet } from '../../utils/tebakTemplateExcel';
import { bacaDatabasePdrb } from '../../utils/pdrb/bacaExcelPdrb';
import { formatBertanda, formatRupiahJuta, siapkanPdrb } from '../../utils/pdrb/hitungPdrb';
import { pdrbApi } from '../../services/pdrbApi';
import { beriPesan } from '../../utils/pesan';

const UKURAN_MAKS = 20 * 1024 * 1024;

export function UnggahPdrb({ onTutup, onTersimpan }) {
  const [membaca, setMembaca] = useState(false);
  const [menyimpan, setMenyimpan] = useState(false);
  const [galat, setGalat] = useState('');
  const [hasil, setHasil] = useState(null);

  const baca = async (file) => {
    setGalat('');
    setHasil(null);
    if (!/\.xlsx$/i.test(file.name)) { setGalat('Pilih file .xlsx.'); return; }
    if (file.size > UKURAN_MAKS) { setGalat('File terlalu besar. Maksimal 20 MB.'); return; }
    setMembaca(true);
    try {
      const { default: ExcelJS } = await import('exceljs');
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await file.arrayBuffer());
      // Database PDRB biasanya satu sheet; bila lebih, pakai sheet pertama yang terbaca.
      let terbaca = null;
      let pesan = '';
      for (const ws of wb.worksheets) {
        try {
          terbaca = bacaDatabasePdrb(gridDariWorksheet(ws, 2000));
          break;
        } catch (e) {
          pesan = e.message;
        }
      }
      if (!terbaca) throw new Error(pesan || 'File tidak berisi Database PDRB.');
      setHasil({ ...terbaca, namaFile: file.name, h: siapkanPdrb(terbaca.data) });
    } catch (e) {
      console.error('[unggah-pdrb]', e);
      setGalat(e.message || 'File gagal dibaca.');
    } finally {
      setMembaca(false);
    }
  };

  const simpan = async () => {
    setMenyimpan(true);
    try {
      await pdrbApi.simpanData(hasil.data, hasil.namaFile);
      beriPesan(`Data PDRB sampai ${hasil.h.labelPeriode(hasil.h.terakhir)} tersimpan dan sudah tampil.`);
      onTersimpan();
    } catch (e) {
      setGalat(e.message);
      setMenyimpan(false);
    }
  };

  const h = hasil?.h;
  const j = h?.terakhir;
  return (
    <Modal isOpen onClose={menyimpan ? undefined : onTutup} title="Perbarui data PDRB">
      <div className="pe-form">
        <p className="pe-teks-redup">
          Pilih file Database PDRB menurut lapangan usaha (berisi Tabel 1 harga berlaku dan Tabel 2 harga konstan).
          Laju pertumbuhan, peran sektor, dan sumber pertumbuhan dihitung otomatis dari kedua tabel itu.
        </p>
        <label className={`btn btn-secondary pe-pilih-file${membaca ? ' sibuk' : ''}`}>
          {membaca ? <Loader2 size={15} className="kompromin-spin" aria-hidden="true" /> : <FileSpreadsheet size={15} aria-hidden="true" />}
          {membaca ? 'Membaca file…' : hasil ? 'Pilih file lain' : 'Pilih file Excel'}
          <input type="file" accept=".xlsx" disabled={membaca || menyimpan}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) baca(f); }} />
        </label>

        {galat && <div className="adopd-alert adopd-alert-galat" role="alert">{galat}</div>}

        {h && (
          <div className="pe-pratinjau" role="status">
            <p><strong>{hasil.namaFile}</strong> terbaca.</p>
            <dl>
              <dt>Wilayah</dt><dd>{hasil.data.wilayah || '–'}</dd>
              <dt>Rentang data</dt><dd>{h.labelPeriode(0)} s.d. {h.labelPeriode(j)} ({hasil.data.periode.length} triwulan)</dd>
              <dt>Lapangan usaha</dt><dd>{hasil.data.baris.filter((b) => b.level === 1).length} kategori, {hasil.data.baris.length} baris</dd>
              <dt>PDRB {h.labelPeriode(j)}</dt><dd>{formatRupiahJuta(h.adhb(h.iPdrb, j))}</dd>
              <dt>Pertumbuhan y-on-y</dt><dd>{formatBertanda(h.yoy(h.iPdrb, j))}</dd>
            </dl>
            {hasil.catatan.map((c) => <p key={c} className="pe-peringatan">{c}</p>)}
          </div>
        )}

        <div className="pe-form-aksi">
          <button type="button" className="btn btn-secondary" onClick={onTutup} disabled={menyimpan}>Batal</button>
          <button type="button" className="btn btn-primary" onClick={simpan} disabled={!h || menyimpan}>
            {menyimpan ? <Loader2 size={15} className="kompromin-spin" aria-hidden="true" /> : <Save size={15} aria-hidden="true" />}
            {menyimpan ? 'Menyimpan…' : 'Simpan dan tampilkan'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

const STATUS_ANGKA = ['', 'Angka sangat sementara', 'Angka sementara', 'Angka tetap'];

export function NarasiPdrb({ h, j, narasi, namaSektor, onTutup, onTersimpan }) {
  const kategori = h.baris.filter((b) => b.level === 1);
  const [ringkasan, setRingkasan] = useState(narasi?.ringkasan || '');
  const [status, setStatus] = useState(narasi?.status_angka || '');
  const [sektor, setSektor] = useState(() => ({ ...(narasi?.sektor || {}) }));
  const [menyimpan, setMenyimpan] = useState(false);
  const [galat, setGalat] = useState('');

  const simpan = async (e) => {
    e.preventDefault();
    setMenyimpan(true);
    setGalat('');
    try {
      const baru = await pdrbApi.simpanNarasi({ ...h.periode[j], ringkasan, statusAngka: status, sektor });
      beriPesan(`Narasi ${h.labelPeriode(j)} tersimpan.`);
      onTersimpan(baru);
    } catch (err) {
      setGalat(err.message);
      setMenyimpan(false);
    }
  };

  return (
    <Modal isOpen onClose={menyimpan ? undefined : onTutup} title={`Narasi ${h.labelPeriode(j)}`} className="pe-modal-lebar">
      <form className="pe-form" onSubmit={simpan}>
        <div className="form-group">
          <label className="form-label" htmlFor="pe-status">Status angka</label>
          <select id="pe-status" className="form-select" value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUS_ANGKA.map((s) => <option key={s} value={s}>{s || 'Tidak ditampilkan'}</option>)}
          </select>
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="pe-ringkasan">Ringkasan untuk pembaca umum</label>
          <textarea id="pe-ringkasan" className="form-textarea" rows={4} maxLength={3000} value={ringkasan}
            placeholder="Contoh: Pertumbuhan terutama didorong panen padi dan meningkatnya perdagangan menjelang akhir tahun."
            onChange={(e) => setRingkasan(e.target.value)} />
          <span className="form-hint">Tampil di bawah angka pertumbuhan. Tulis dengan bahasa sehari-hari, 2 sampai 4 kalimat.</span>
        </div>
        <fieldset className="pe-fieldset">
          <legend>Catatan per sektor <span className="pe-teks-redup">(isi seperlunya)</span></legend>
          <p className="pe-teks-redup">Sektor yang diberi catatan tampil sebagai kartu penjelasan. Sektor yang dikosongkan tidak ditampilkan.</p>
          {kategori.map((b) => (
            <div key={b.kode} className="form-group">
              <label className="form-label" htmlFor={`pe-sektor-${b.kode}`}>{b.kode}. {namaSektor(b)}</label>
              <textarea id={`pe-sektor-${b.kode}`} className="form-textarea" rows={2} maxLength={1500}
                value={sektor[b.kode] || ''} onChange={(e) => setSektor((s) => ({ ...s, [b.kode]: e.target.value }))} />
            </div>
          ))}
        </fieldset>
        {galat && <div className="adopd-alert adopd-alert-galat" role="alert">{galat}</div>}
        <div className="pe-form-aksi">
          <button type="button" className="btn btn-secondary" onClick={onTutup} disabled={menyimpan}>Batal</button>
          <button type="submit" className="btn btn-primary" disabled={menyimpan}>
            {menyimpan ? <Loader2 size={15} className="kompromin-spin" aria-hidden="true" /> : <Save size={15} aria-hidden="true" />}
            {menyimpan ? 'Menyimpan…' : 'Simpan narasi'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
