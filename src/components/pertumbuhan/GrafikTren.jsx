import React, { useEffect, useRef, useState } from 'react';
import { formatBertanda } from '../../utils/pdrb/hitungPdrb';

const TINGGI_PLOT = 240;
const PITA_SUMBU = 34;
const KIRI = 44;
const KANAN = 12;
const ATAS = 22;

// Langkah sumbu yang bulat (1, 2, 2,5, 5 x 10^n) dengan kira-kira lima garis.
function langkahBulat(rentang) {
  const kasar = rentang / 5;
  const pangkat = 10 ** Math.floor(Math.log10(kasar));
  const pilihan = [1, 2, 2.5, 5, 10].map((k) => k * pangkat);
  return pilihan.find((p) => p >= kasar) || pilihan[pilihan.length - 1];
}

// Kolom dengan ujung data membulat 4px dan pangkal persegi di garis nol.
function jalurKolom(x, lebar, y0, y1) {
  const r = Math.min(4, lebar / 2, Math.abs(y1 - y0));
  if (y1 < y0) {
    return `M${x},${y0} V${y1 + r} Q${x},${y1} ${x + r},${y1} H${x + lebar - r} Q${x + lebar},${y1} ${x + lebar},${y1 + r} V${y0} Z`;
  }
  return `M${x},${y0} V${y1 - r} Q${x},${y1} ${x + r},${y1} H${x + lebar - r} Q${x + lebar},${y1} ${x + lebar},${y1 - r} V${y0} Z`;
}

/**
 * Kolom pertumbuhan dari waktu ke waktu. Biru = tumbuh, merah = turun.
 * titik: [{ kunci, label, sumbu, nilai }]; `sumbu` diisi hanya pada titik yang diberi label di sumbu bawah.
 */
export default function GrafikTren({ titik, dipilih, onPilih, judul }) {
  const wadah = useRef(null);
  const [lebar, setLebar] = useState(640);
  const [sorot, setSorot] = useState(null);

  useEffect(() => {
    const el = wadah.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setLebar(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const nilai = titik.map((t) => t.nilai).filter((v) => v != null);
  const minV = Math.min(0, ...nilai);
  const maxV = Math.max(0, ...nilai);
  const langkah = langkahBulat(maxV - minV || 1);
  const bawah = Math.floor(minV / langkah) * langkah;
  const atas = Math.ceil(maxV / langkah) * langkah;
  const garis = [];
  for (let v = bawah; v <= atas + langkah / 2; v += langkah) garis.push(Number(v.toFixed(6)));

  const lebarPlot = lebar - KIRI - KANAN;
  const pita = lebarPlot / titik.length;
  const lebarKolom = Math.max(3, Math.min(24, pita * 0.62));
  const y = (v) => ATAS + ((atas - v) / (atas - bawah)) * TINGGI_PLOT;
  const y0 = y(0);
  const xTengah = (i) => KIRI + pita * i + pita / 2;

  // Label langsung hanya untuk titik terpilih dan titik terendah (bila turun).
  const iMin = nilai.length ? titik.findIndex((t) => t.nilai === Math.min(...nilai)) : -1;
  const diberiLabel = new Set([dipilih, titik[iMin]?.nilai < 0 ? iMin : -1].filter((i) => i >= 0));
  const tinggiTotal = ATAS + TINGGI_PLOT + PITA_SUMBU;
  const t = sorot != null ? titik[sorot] : null;

  return (
    <div className="pe-grafik" ref={wadah}>
      <svg width={lebar} height={tinggiTotal} role="img" aria-label={judul} className="pe-svg">
        {garis.map((v) => (
          <g key={v}>
            <line x1={KIRI} x2={lebar - KANAN} y1={y(v)} y2={y(v)} className={v === 0 ? 'pe-sumbu-nol' : 'pe-garis-bantu'} />
            <text x={KIRI - 8} y={y(v)} dy="0.32em" textAnchor="end" className="pe-teks-sumbu">
              {`${String(v).replace('.', ',').replace('-', '−')}%`}
            </text>
          </g>
        ))}
        {titik.map((tt, i) => {
          if (tt.nilai == null) return null;
          const x = xTengah(i) - lebarKolom / 2;
          const turun = tt.nilai < 0;
          return (
            <path key={tt.kunci} d={jalurKolom(x, lebarKolom, y0, y(tt.nilai))}
              className={`pe-kolom ${turun ? 'turun' : 'naik'}${i === dipilih ? ' dipilih' : ''}${dipilih != null && i !== dipilih ? ' redup' : ''}${i === sorot ? ' disorot' : ''}`} />
          );
        })}
        {[...diberiLabel].map((i) => {
          const tt = titik[i];
          if (tt?.nilai == null) return null;
          const turun = tt.nilai < 0;
          return (
            <text key={`l${tt.kunci}`} x={xTengah(i)} y={turun ? y(tt.nilai) + 14 : y(tt.nilai) - 6} textAnchor="middle"
              className={`pe-label-nilai${i === dipilih ? ' utama' : ''}`}>
              {formatBertanda(tt.nilai, 2)}
            </text>
          );
        })}
        {titik.map((tt, i) => (tt.sumbu ? (
          <text key={`s${tt.kunci}`} x={xTengah(i)} y={ATAS + TINGGI_PLOT + 20} textAnchor="middle" className="pe-teks-sumbu">{tt.sumbu}</text>
        ) : null))}
        {/* Area sentuh selebar pita, lebih besar dari kolomnya. */}
        {titik.map((tt, i) => (
          <rect key={`h${tt.kunci}`} x={KIRI + pita * i} y={ATAS} width={pita} height={TINGGI_PLOT} fill="transparent"
            style={{ cursor: onPilih ? 'pointer' : 'default' }}
            onMouseEnter={() => setSorot(i)} onMouseLeave={() => setSorot(null)}
            onClick={onPilih && tt.nilai != null ? () => onPilih(i) : undefined} />
        ))}
      </svg>
      {t && t.nilai != null && (
        <div className="pe-tooltip" role="presentation"
          style={{ left: Math.min(Math.max(xTengah(sorot), 70), lebar - 70), top: Math.max(4, y(Math.max(t.nilai, 0)) - 64) }}>
          <strong>{formatBertanda(t.nilai, 2)}</strong>
          <span>{t.label}</span>
        </div>
      )}
    </div>
  );
}
