import React, { useMemo, useState } from 'react';
import { fmtAngka } from './Bersama';

const hurufKolom = (n) => {
  let s = '';
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  return s;
};
const BARIS_PER_HALAMAN = 200;

// Tampilkan satu sheet hasil unggah langsung apa adanya, termasuk sel gabungan.
function Sheet({ sheet }) {
  const [batas, setBatas] = useState(BARIS_PER_HALAMAN);
  const { induk, anak } = useMemo(() => {
    const i = new Map();
    const a = new Set();
    for (const g of sheet.gabung || []) {
      i.set(`${g.r},${g.c}`, g);
      for (let r = g.r; r < g.r + g.rs; r += 1) for (let c = g.c; c < g.c + g.cs; c += 1) if (r !== g.r || c !== g.c) a.add(`${r},${c}`);
    }
    return { induk: i, anak: a };
  }, [sheet]);
  const barisTampil = sheet.sel.slice(0, batas);

  return (
    <>
      <div className="table-responsive adopd-grid-wadah">
        <table className="adopd-grid">
          <thead>
            <tr>
              <th scope="col" className="adopd-grid-sudut"><span className="adopd-sr">Baris</span></th>
              {Array.from({ length: sheet.kolom }, (_, c) => <th key={c} scope="col">{hurufKolom(c + 1)}</th>)}
            </tr>
          </thead>
          <tbody>
            {barisTampil.map((isi, r) => (
              <tr key={r}>
                <th scope="row">{r + 1}</th>
                {isi.map((v, c) => {
                  if (anak.has(`${r},${c}`)) return null;
                  const g = induk.get(`${r},${c}`);
                  const rs = g ? Math.min(g.rs, batas - r) : 1;
                  return (
                    <td key={c} rowSpan={rs > 1 ? rs : undefined} colSpan={g?.cs > 1 ? g.cs : undefined}
                      className={`${typeof v === 'number' ? 'adopd-angka' : ''} ${g ? 'adopd-grid-gabung' : ''}`}>
                      {typeof v === 'number' ? fmtAngka(v, 4) : v}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="adopd-grid-kaki">
        <span className="adopd-teks-redup">
          Menampilkan {Math.min(batas, sheet.baris).toLocaleString('id-ID')} dari {sheet.baris.toLocaleString('id-ID')} baris, {sheet.kolom} kolom.
          {sheet.terpotong && ' File asli lebih besar; unduh untuk melihat seluruh isi.'}
        </span>
        {batas < sheet.baris && (
          <button type="button" className="btn btn-secondary adopd-btn-kecil" onClick={() => setBatas((b) => b + BARIS_PER_HALAMAN)}>
            Tampilkan {Math.min(BARIS_PER_HALAMAN, sheet.baris - batas)} baris lagi
          </button>
        )}
      </div>
    </>
  );
}

export default function GridExcel({ sheets }) {
  const [aktif, setAktif] = useState(0);
  if (!sheets.length) return null;
  const sheet = sheets[Math.min(aktif, sheets.length - 1)];
  return (
    <div className="adopd-tumpuk">
      {sheets.length > 1 && (
        <div className="adopd-tab-wrap adopd-tab-sheet">
          <div className="segmented-tabs adopd-tabs" role="tablist" aria-label="Sheet">
            {sheets.map((s, i) => (
              <button key={s.nama} type="button" role="tab" aria-selected={i === aktif}
                className={`segmented-tab-btn ${i === aktif ? 'active' : ''}`} onClick={() => setAktif(i)}>
                {s.nama}
              </button>
            ))}
          </div>
        </div>
      )}
      <Sheet key={sheet.nama} sheet={sheet} />
    </div>
  );
}
