import React, { useState } from 'react';
import { Download, FileSpreadsheet, Loader2 } from 'lucide-react';
import { gridDariWorksheet, tebakTemplate } from '../../utils/tebakTemplateExcel';

const UKURAN_MAKS = 15 * 1024 * 1024;

// Mengisi form Tambah Template dari file Excel yang sudah dipakai OPD.
// Setiap sheet ditebak sekali saat file dibaca; memilih sheet lain langsung mengisi ulang form.
export default function AmbilDariExcel({ onTerapkan }) {
  const [membaca, setMembaca] = useState(false);
  const [galat, setGalat] = useState('');
  const [berkas, setBerkas] = useState(null);
  const [pilih, setPilih] = useState(0);

  const terapkan = (daftar, i) => {
    setPilih(i);
    onTerapkan(daftar[i].hasil);
  };

  const baca = async (file) => {
    setGalat('');
    if (!/\.xlsx$/i.test(file.name)) {
      setGalat('Pilih file .xlsx. File .xls lama dibuka dulu di Excel lalu disimpan ulang sebagai .xlsx.');
      return;
    }
    if (file.size > UKURAN_MAKS) {
      setGalat('File terlalu besar. Maksimal 15 MB.');
      return;
    }
    setMembaca(true);
    try {
      const { default: ExcelJS } = await import('exceljs');
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await file.arrayBuffer());
      const daftar = wb.worksheets.map((ws) => ({
        nama: ws.name,
        hasil: tebakTemplate(gridDariWorksheet(ws), { namaSheet: ws.name, namaFile: file.name })
      }));
      const pertama = daftar.findIndex((d) => d.hasil);
      if (pertama < 0) {
        setBerkas(null);
        setGalat('Tidak ada sheet yang bisa dibaca sebagai tabel. Isi form secara manual.');
        return;
      }
      setBerkas({ nama: file.name, daftar });
      terapkan(daftar, pertama);
    } catch (e) {
      console.error('[ambil-dari-excel]', e);
      setBerkas(null);
      setGalat('File gagal dibaca. Pastikan file tidak rusak dan tidak dikunci kata sandi.');
    } finally {
      setMembaca(false);
    }
  };

  const aktif = berkas?.daftar[pilih];

  return (
    <section className="adopd-ambil-excel" aria-labelledby="adopd-ambil-judul">
      <div className="adopd-ambil-kepala">
        <div>
          <h4 id="adopd-ambil-judul">Ambil dari Excel</h4>
          <p className="adopd-teks-redup">
            Pilih file Excel yang sudah dipakai OPD. Kolom atau variabelnya langsung diisikan ke form ini, lalu Anda periksa sebelum menyimpan.
          </p>
          <a className="adopd-ambil-contoh" href="/contoh/Contoh-Template-Aliran-Data.xlsx" download>
            <Download size={13} aria-hidden="true" /> Unduh contoh Excel (8 bentuk tabel)
          </a>
        </div>
        <label className={`btn btn-secondary adopd-btn-kecil adopd-ambil-tombol${membaca ? ' sibuk' : ''}`}>
          {membaca ? <Loader2 size={14} className="kompromin-spin" aria-hidden="true" /> : <FileSpreadsheet size={14} aria-hidden="true" />}
          {membaca ? 'Membaca file…' : berkas ? 'Ganti file' : 'Pilih file Excel'}
          <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={membaca}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) baca(f); }} />
        </label>
      </div>

      {galat && <div className="adopd-alert adopd-alert-galat" role="alert">{galat}</div>}

      {berkas && (
        <>
          {berkas.daftar.length > 1 && (
            <div className="form-group adopd-ambil-sheet">
              <label className="form-label" htmlFor="adopd-ambil-sheet">Sheet</label>
              <select id="adopd-ambil-sheet" className="form-select adopd-select-kecil" value={pilih}
                onChange={(e) => terapkan(berkas.daftar, Number(e.target.value))}>
                {berkas.daftar.map((d, i) => (
                  <option key={d.nama} value={i} disabled={!d.hasil}>
                    {d.nama}{d.hasil ? '' : ' (tidak terbaca)'}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="adopd-alert adopd-alert-info" role="status">
            <div>
              <p>
                <strong>{berkas.nama}</strong>, sheet <strong>{aktif.nama}</strong>: {aktif.hasil.ringkasan}.
                Periksa nama, kode, dan isi tabelnya sebelum menyimpan.
              </p>
              {aktif.hasil.catatan.length > 0 && (
                <ul className="adopd-daftar-galat">
                  {aktif.hasil.catatan.map((c) => <li key={c}>{c}</li>)}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
