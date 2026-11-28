import React, { useMemo } from 'react';
import { hitungSel, jenisSel, kunciSel, susunMatriks } from '../../../shared/matriksAliran';
import { fmtAngka } from './Bersama';

/**
 * Tabel matriks seperti di Excel: header bertingkat, baris kelompok, dan sel total
 * yang dihitung dari isian. `sel` = [{ v, w, r, n }]. Tanpa `sel` tabel tampil kosong
 * (dipakai sebagai pratinjau struktur di editor admin).
 */
export default function TabelMatriks({ matriks, tahun, sel = [], judul, padat = false }) {
  const tata = useMemo(() => susunMatriks(matriks, tahun), [matriks, tahun]);
  const peta = useMemo(() => new Map(sel.map((s) => [kunciSel(s.v, s.w, s.r), s.n])), [sel]);
  const jumlahLabel = tata.labelKolom.length;
  const lebar = jumlahLabel + tata.kolom.length;

  return (
    <div className={`table-responsive adopd-matriks-wadah ${padat ? 'adopd-matriks-padat' : ''}`}>
      <table className="adopd-matriks">
        {judul && <caption className="adopd-sr">{judul}</caption>}
        <thead>
          {Array.from({ length: tata.kepala.kedalaman }, (_, baris) => (
            <tr key={baris}>
              {baris === 0 && tata.labelKolom.map((t, i) => (
                <th key={`l${i}`} scope="col" rowSpan={tata.kepala.kedalaman} className={i === 1 && tata.kolomOr ? 'adopd-matriks-uraian' : ''}>{t}</th>
              ))}
              {tata.kepala.sel.filter((s) => s.baris === baris).map((s) => {
                const hitung = tata.kolom.slice(s.kolom, s.kolom + s.colspan).every((k) => k.hitung);
                return (
                  <th key={s.kolom} scope="col" rowSpan={s.rowspan} colSpan={s.colspan} className={hitung ? 'adopd-matriks-hitung' : ''}>
                    {s.teks}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {tata.baris.map((b, bi) => {
            if (b.jenis === 'kelompok') {
              return (
                <tr key={bi} className="adopd-matriks-kelompok">
                  <th scope="rowgroup" colSpan={lebar}>{b.label}</th>
                </tr>
              );
            }
            return (
              <tr key={bi} className={b.hitung ? 'adopd-matriks-baris-hitung' : ''}>
                {tata.kolomOr ? (
                  <>
                    <td className="adopd-angka adopd-teks-redup">{b.hitung ? '' : b.nomor}</td>
                    <th scope="row" className="adopd-matriks-uraian">{b.label}</th>
                    {jumlahLabel > 2 && <td className="adopd-teks-redup">{b.satuan}</td>}
                  </>
                ) : (
                  <th scope="row">{b.label}</th>
                )}
                {tata.kolom.map((k, ki) => {
                  const s = jenisSel(b, k);
                  const n = s.jenis === 'isi' ? peta.get(kunciSel(s.v, s.w, s.r)) : hitungSel(s.sets, peta, tata.cfg.agregasi);
                  return (
                    <td key={ki} className={`adopd-angka ${s.jenis === 'hitung' ? 'adopd-matriks-hitung' : ''}`}>
                      {typeof n === 'number' ? fmtAngka(n, 2) : ''}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
