import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Download, Search } from 'lucide-react';
import { formatBertanda, formatMiliar, formatPersen } from '../../utils/pdrb/hitungPdrb';

const KOLOM = [
  { id: 'adhb', judul: 'Nilai (miliar Rp)', ket: 'Harga berlaku' },
  { id: 'share', judul: 'Peran (%)', ket: 'Porsi dari PDRB' },
  { id: 'yoy', judul: 'Dibanding tahun lalu', ket: 'y-on-y' },
  { id: 'qoq', judul: 'Dibanding triwulan lalu', ket: 'q-to-q' },
  { id: 'ctoc', judul: 'Sejak awal tahun', ket: 'c-to-c' },
  { id: 'sumber', judul: 'Sumbangan (poin)', ket: 'Sumber pertumbuhan y-on-y' }
];

function nilaiSel(h, i, j, id) {
  if (id === 'adhb') return h.adhb(i, j);
  if (id === 'share') return h.share(i, j);
  if (id === 'sumber') return h.sumberYoy(i, j);
  return h[id](i, j);
}

function tampilSel(v, id) {
  if (id === 'adhb') return formatMiliar(v);
  if (id === 'share') return formatPersen(v).replace('%', '');
  if (id === 'sumber') return formatBertanda(v, 2, '');
  return formatBertanda(v, 2);
}

// Angka CSV gaya Indonesia (koma desimal, titik koma pemisah) agar langsung terbaca Excel.
const angkaCsv = (v) => (v == null ? '' : v.toFixed(4).replace('.', ','));
const selCsv = (s) => `"${String(s).replace(/"/g, '""')}"`;

export default function TabelPdrb({ h, j, wilayah }) {
  const [cari, setCari] = useState('');
  const [buka, setBuka] = useState(() => new Set());
  const kata = cari.trim().toLowerCase();

  const baris = useMemo(() => h.baris.map((b, i) => ({ ...b, i })), [h]);
  const kategoriCocok = useMemo(() => {
    if (!kata) return null;
    const cocok = new Set();
    baris.forEach((b) => {
      if (`${b.kode} ${b.nama}`.toLowerCase().includes(kata)) cocok.add(b.kode.split('.')[0]);
    });
    return cocok;
  }, [baris, kata]);

  const terlihat = baris.filter((b) => {
    if (b.level === 0) return !kata;
    const kat = b.kode.split('.')[0];
    if (kata) return kategoriCocok.has(kat) && (b.level === 1 || `${b.kode} ${b.nama}`.toLowerCase().includes(kata));
    return b.level === 1 || buka.has(kat);
  });

  const alihkan = (kat) => setBuka((s) => {
    const baru = new Set(s);
    if (baru.has(kat)) baru.delete(kat); else baru.add(kat);
    return baru;
  });
  const punyaAnak = (kode) => baris.some((b) => b.induk === kode);

  const unduh = () => {
    const kepala = ['Kode', 'Lapangan usaha', 'ADHB (juta Rp)', 'ADHK (juta Rp)', 'Distribusi (%)', 'Laju y-on-y (%)', 'Laju q-to-q (%)', 'Laju c-to-c (%)', 'Sumber pertumbuhan y-on-y (poin)', 'Indeks implisit'];
    const isi = baris.map((b) => [
      selCsv(b.kode), selCsv(b.nama), angkaCsv(h.adhb(b.i, j)), angkaCsv(h.adhk(b.i, j)), angkaCsv(h.share(b.i, j)),
      angkaCsv(h.yoy(b.i, j)), angkaCsv(h.qoq(b.i, j)), angkaCsv(h.ctoc(b.i, j)), angkaCsv(h.sumberYoy(b.i, j)), angkaCsv(h.implisit(b.i, j))
    ].join(';'));
    const csv = `\uFEFF${[kepala.map(selCsv).join(';'), ...isi].join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `PDRB ${wilayah || ''} ${h.labelPeriode(j)}.csv`.replace(/\s+/g, ' ').trim();
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="pe-tabel">
      <div className="pe-tabel-alat">
        <label className="pe-cari">
          <Search size={15} aria-hidden="true" />
          <input type="search" className="form-input" value={cari} onChange={(e) => setCari(e.target.value)}
            placeholder="Cari lapangan usaha, mis. perikanan" aria-label="Cari lapangan usaha" />
        </label>
        <button type="button" className="btn btn-secondary pe-btn-kecil" onClick={unduh}>
          <Download size={15} aria-hidden="true" /> Unduh CSV ({h.baris.length} baris)
        </button>
      </div>
      <div className="table-responsive">
        <table className="custom-table pe-tabel-isi">
          <caption className="pe-sr">PDRB {wilayah} menurut lapangan usaha, {h.labelPeriode(j)}</caption>
          <thead>
            <tr>
              <th scope="col">Lapangan usaha</th>
              {KOLOM.map((k) => (
                <th key={k.id} scope="col" className="pe-angka">
                  {k.judul}<span className="pe-th-ket">{k.ket}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {terlihat.map((b) => {
              const kat = b.kode.split('.')[0];
              const anak = b.level === 1 && punyaAnak(b.kode);
              const terbuka = buka.has(kat) || Boolean(kata);
              return (
                <tr key={b.kode} className={`pe-level-${b.level}`}>
                  <th scope="row">
                    {anak ? (
                      <button type="button" className="pe-buka" onClick={() => alihkan(kat)} aria-expanded={terbuka}
                        aria-label={`${terbuka ? 'Tutup' : 'Buka'} rincian ${b.nama}`}>
                        {terbuka ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
                      </button>
                    ) : <span className="pe-buka-kosong" aria-hidden="true" />}
                    <span className="pe-kode">{b.level === 0 ? '' : b.kode}</span>
                    <span>{b.nama}</span>
                  </th>
                  {KOLOM.map((k) => {
                    const v = nilaiSel(h, b.i, j, k.id);
                    const tanda = ['yoy', 'qoq', 'ctoc', 'sumber'].includes(k.id) && v != null && v < 0;
                    return <td key={k.id} className={`pe-angka${tanda ? ' pe-negatif' : ''}`}>{tampilSel(v, k.id)}</td>;
                  })}
                </tr>
              );
            })}
            {terlihat.length === 0 && (
              <tr><td colSpan={KOLOM.length + 1} className="pe-kosong">Tidak ada lapangan usaha yang cocok dengan "{cari}".</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
