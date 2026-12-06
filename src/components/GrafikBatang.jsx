import React, { useId, useState } from 'react';
import { Table2, BarChart3 } from 'lucide-react';

// Batas atas sumbu dibulatkan supaya garis bantu jatuh di angka bulat.
function batasAtas(maks) {
  if (maks <= 4) return 4;
  const langkah = Math.pow(10, Math.floor(Math.log10(maks)));
  for (const k of [1, 2, 2.5, 5, 10]) {
    if (k * langkah * 4 >= maks) return k * langkah * 4;
  }
  return Math.ceil(maks);
}

// Grafik batang satu seri. data: [{ label, labelPanjang, nilai }]
export default function GrafikBatang({ judul, keterangan, data, satuan, kosong }) {
  const id = useId();
  const [sorot, setSorot] = useState(null);
  const [tabel, setTabel] = useState(false);
  const atas = batasAtas(Math.max(0, ...data.map((d) => d.nilai)));
  const garis = [0, 1, 2, 3, 4].map((i) => (atas / 4) * i);
  const total = data.reduce((s, d) => s + d.nilai, 0);

  return (
    <section className="gbt" aria-labelledby={`${id}-judul`}>
      <div className="gbt-kepala">
        <div>
          <h3 id={`${id}-judul`}>{judul}</h3>
          {keterangan && <p>{keterangan}</p>}
        </div>
        <button type="button" className="gbt-alih" onClick={() => setTabel(!tabel)} aria-pressed={tabel}>
          {tabel ? <BarChart3 size={14} aria-hidden="true" /> : <Table2 size={14} aria-hidden="true" />}
          {tabel ? 'Grafik' : 'Tabel'}
        </button>
      </div>

      {tabel ? (
        <table className="gbt-tabel">
          <thead><tr><th scope="col">Periode</th><th scope="col">{satuan}</th></tr></thead>
          <tbody>
            {data.map((d) => <tr key={d.label}><td>{d.labelPanjang || d.label}</td><td>{d.nilai}</td></tr>)}
          </tbody>
        </table>
      ) : total === 0 ? (
        <p className="gbt-kosong">{kosong}</p>
      ) : (
        <div className="gbt-plot">
          <div className="gbt-sumbu" aria-hidden="true">
            {[...garis].reverse().map((g) => <span key={g}>{Number.isInteger(g) ? g : g.toFixed(1)}</span>)}
          </div>
          <div className="gbt-area">
            {garis.map((g) => <span key={g} className="gbt-garis" style={{ bottom: `${(g / atas) * 100}%` }} aria-hidden="true" />)}
            <ul className="gbt-batang-daftar" role="list">
              {data.map((d, i) => (
                <li key={d.label} className={`gbt-kolom${sorot === i ? ' aktif' : ''}`}
                  tabIndex={0}
                  aria-label={`${d.labelPanjang || d.label}: ${d.nilai} ${satuan}`}
                  onMouseEnter={() => setSorot(i)} onMouseLeave={() => setSorot(null)}
                  onFocus={() => setSorot(i)} onBlur={() => setSorot(null)}>
                  {d.nilai > 0 && <span className="gbt-batang" style={{ height: `${(d.nilai / atas) * 100}%` }} />}
                  {sorot === i && (
                    <span className="gbt-tip" role="tooltip" style={{ bottom: `${Math.min((d.nilai / atas) * 100, 72)}%` }}>
                      <strong>{d.nilai} {satuan}</strong>
                      <span>{d.labelPanjang || d.label}</span>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
          <div className="gbt-label" aria-hidden="true">
            {data.map((d) => <span key={d.label}>{d.label}</span>)}
          </div>
        </div>
      )}
    </section>
  );
}
