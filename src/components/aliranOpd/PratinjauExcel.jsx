import React from 'react';
import { FileSpreadsheet } from 'lucide-react';
import TabelMatriks from './TabelMatriks';

const hurufKolom = (n) => {
  let s = '';
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  return s;
};

const CONTOH_TIPE = {
  teks: 'teks',
  angka: '12,5',
  bulat: '120',
  persen: '75',
  tanggal: '31/03/2026',
  pilihan: 'pilih dari daftar'
};

const BARIS_KOSONG = 4;

// Tampilan template seperti yang akan dibuka OPD di Excel. Ikut berubah setiap kali admin mengubah rancangan.
export default function PratinjauExcel({ nama, bentuk, kolom = [], matriks, tahun }) {
  const namaFile = `Template_${(nama || 'Aliran_Data').trim().replace(/\s+/g, '_').slice(0, 40)}${bentuk === 'matriks' ? `_${tahun}` : ''}.xlsx`;
  const kolomTerisi = kolom.filter((k) => k.label.trim());
  const adaMatriks = bentuk === 'matriks' && matriks?.variabel?.some((v) => v.label.trim());

  return (
    <div className="pxl" aria-label="Pratinjau template Excel">
      <div className="pxl-kepala">
        <FileSpreadsheet size={16} aria-hidden="true" />
        <span className="pxl-nama-file">{namaFile}</span>
      </div>

      <div className="pxl-lembar">
        {bentuk !== 'matriks' && (
          kolomTerisi.length === 0 ? (
            <p className="pxl-kosong">Isi nama kolom di sebelah kiri. Kolomnya langsung muncul di sini.</p>
          ) : (
            <table className="pxl-grid">
              <thead>
                <tr>
                  <th className="pxl-sudut" aria-hidden="true" />
                  {kolomTerisi.map((k, i) => <th key={k._id || i} className="pxl-huruf">{hurufKolom(i + 1)}</th>)}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th className="pxl-nomor">1</th>
                  {kolomTerisi.map((k, i) => (
                    <td key={k._id || i} className={`pxl-judul ${k.wajib ? 'pxl-judul-wajib' : 'pxl-judul-opsional'}`}>
                      {k.label}{k.satuan ? ` (${k.satuan})` : ''}{k.wajib ? ' *' : ''}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th className="pxl-nomor">2</th>
                  {kolomTerisi.map((k, i) => (
                    <td key={k._id || i} className={`pxl-contoh ${['angka', 'bulat', 'persen'].includes(k.tipe) ? 'pxl-kanan' : ''}`}>
                      {k.contoh || CONTOH_TIPE[k.tipe]}
                    </td>
                  ))}
                </tr>
                {Array.from({ length: BARIS_KOSONG }, (_, r) => (
                  <tr key={r}>
                    <th className="pxl-nomor">{r + 3}</th>
                    {kolomTerisi.map((k, i) => <td key={k._id || i} />)}
                  </tr>
                ))}
              </tbody>
            </table>
          )
        )}

        {bentuk === 'matriks' && (
          adaMatriks ? (
            <div className="pxl-matriks">
              <p className="pxl-judul-matriks">{nama || 'Nama aliran data'} Tahun {tahun}</p>
              <TabelMatriks matriks={matriks} tahun={tahun} padat judul="Pratinjau template" />
            </div>
          ) : (
            <p className="pxl-kosong">Isi minimal satu variabel di sebelah kiri. Tabelnya langsung muncul di sini.</p>
          )
        )}
      </div>

      <div className="pxl-tab" aria-hidden="true">
        <span>Petunjuk</span>
        <span className="pxl-tab-aktif">Data</span>
      </div>

      <ul className="pxl-keterangan">
        {bentuk === 'matriks' ? (
          <>
            <li><span className="pxl-tanda pxl-tanda-isi" /> Sel putih diisi OPD</li>
            <li><span className="pxl-tanda pxl-tanda-hitung" /> Sel abu-abu dihitung otomatis</li>
          </>
        ) : (
          <>
            <li><span className="pxl-tanda pxl-tanda-wajib" /> Kolom wajib (*)</li>
            <li><span className="pxl-tanda pxl-tanda-opsional" /> Kolom boleh kosong</li>
            <li>Baris 2 hanya contoh isian di pratinjau ini</li>
          </>
        )}
      </ul>
    </div>
  );
}
