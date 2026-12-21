import React, { useRef, useState } from 'react';

/**
 * Batang mendatar per sektor, diurutkan dari terbesar.
 * baris: [{ kode, nama, namaLengkap, nilai, label, keterangan }]
 * duaArah: batang ke kanan untuk nilai positif (biru) dan ke kiri untuk negatif (merah).
 */
export default function BatangSektor({ baris, duaArah = false, judul, batas = 0 }) {
  const wadah = useRef(null);
  const [semua, setSemua] = useState(false);
  const [sorot, setSorot] = useState(null);

  const urut = [...baris].filter((b) => b.nilai != null).sort((a, b) => b.nilai - a.nilai);
  const tampil = batas && !semua ? urut.slice(0, batas) : urut;
  const maks = Math.max(0, ...urut.map((b) => b.nilai));
  const min = duaArah ? Math.min(0, ...urut.map((b) => b.nilai)) : 0;
  const rentang = maks - min || 1;
  const posisiNol = (-min / rentang) * 100;

  const tunjuk = (b, e) => {
    const kotak = wadah.current.getBoundingClientRect();
    const r = e.currentTarget.getBoundingClientRect();
    setSorot({ b, top: r.top - kotak.top });
  };

  return (
    <div className="pe-batang" ref={wadah} onMouseLeave={() => setSorot(null)}>
      <ul aria-label={judul}>
        {tampil.map((b) => {
          const lebar = (Math.abs(b.nilai) / rentang) * 100;
          const turun = b.nilai < 0;
          const kiri = turun ? posisiNol - lebar : posisiNol;
          return (
            <li key={b.kode} tabIndex={0} className="pe-batang-baris"
              aria-label={`${b.namaLengkap || b.nama}: ${b.label}${b.keterangan ? `. ${b.keterangan}` : ''}`}
              onMouseEnter={(e) => tunjuk(b, e)} onFocus={(e) => tunjuk(b, e)} onBlur={() => setSorot(null)}>
              <span className="pe-batang-nama">{b.nama}</span>
              <span className="pe-batang-jalur">
                {duaArah && <span className="pe-batang-nol" style={{ left: `${posisiNol}%` }} />}
                <span className={`pe-batang-isi ${turun ? 'turun' : 'naik'}`} style={{ left: `${kiri}%`, width: `max(${lebar}%, 2px)` }} />
                <span className={`pe-batang-nilai${turun ? ' kiri' : ''}`}
                  style={turun ? { right: `calc(${100 - kiri}% + 6px)` } : { left: `calc(${kiri + lebar}% + 6px)` }}>
                  {b.label}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      {batas > 0 && urut.length > batas && (
        <button type="button" className="pe-tautan" onClick={() => setSemua(!semua)} aria-expanded={semua}>
          {semua ? `Tampilkan ${batas} teratas saja` : `Tampilkan semua ${urut.length} sektor`}
        </button>
      )}
      {sorot && (
        <div className="pe-tooltip pe-tooltip-batang" role="presentation" style={{ top: sorot.top - 8 }}>
          <strong>{sorot.b.label}</strong>
          <span>{sorot.b.namaLengkap || sorot.b.nama}</span>
          {sorot.b.keterangan && <span>{sorot.b.keterangan}</span>}
        </div>
      )}
    </div>
  );
}
