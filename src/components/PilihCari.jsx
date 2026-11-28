import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';

// Dropdown yang bisa diketik untuk mencari. opsi: [{ value, label, sub? }]
export default function PilihCari({ opsi, value, onChange, placeholder = 'Ketik untuk mencari', labelId, kosong = 'Tidak ditemukan' }) {
  const idDaftar = useId();
  const akar = useRef(null);
  const masukan = useRef(null);
  const daftar = useRef(null);
  const [buka, setBuka] = useState(false);
  const [kata, setKata] = useState('');
  const [sorot, setSorot] = useState(0);

  const terpilih = opsi.find((o) => o.value === value);

  const hasil = useMemo(() => {
    const q = kata.trim().toLowerCase();
    if (!q) return opsi;
    return opsi.filter((o) => `${o.label} ${o.sub || ''}`.toLowerCase().includes(q));
  }, [opsi, kata]);

  useEffect(() => {
    if (!buka) return undefined;
    const luar = (e) => { if (akar.current && !akar.current.contains(e.target)) tutup(); };
    document.addEventListener('mousedown', luar);
    return () => document.removeEventListener('mousedown', luar);
  }, [buka]);

  useEffect(() => {
    if (!buka || !daftar.current) return;
    const el = daftar.current.children[sorot];
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [sorot, buka]);

  const bukaDaftar = () => {
    const i = opsi.findIndex((o) => o.value === value);
    setKata('');
    setSorot(i < 0 ? 0 : i);
    setBuka(true);
  };

  function tutup() {
    setBuka(false);
    setKata('');
  }

  const pilih = (o) => {
    onChange(o.value);
    tutup();
    masukan.current?.focus();
  };

  const tombol = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!buka) { bukaDaftar(); return; }
      setSorot((s) => Math.min(s + 1, hasil.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSorot((s) => Math.max(s - 1, 0));
    } else if (e.key === 'Enter') {
      if (buka) {
        e.preventDefault();
        if (hasil[sorot]) pilih(hasil[sorot]);
      }
    } else if (e.key === 'Escape') {
      if (buka) { e.preventDefault(); e.stopPropagation(); tutup(); }
    } else if (e.key === 'Tab') {
      if (buka) tutup();
    }
  };

  return (
    <div className="pilih-cari" ref={akar}>
      <Search size={16} className="pilih-cari-ikon" aria-hidden="true" />
      <input
        ref={masukan}
        type="text"
        className="form-input pilih-cari-input"
        role="combobox"
        aria-expanded={buka}
        aria-controls={idDaftar}
        aria-autocomplete="list"
        aria-labelledby={labelId}
        aria-activedescendant={buka && hasil[sorot] ? `${idDaftar}-${sorot}` : undefined}
        placeholder={buka ? placeholder : (terpilih ? '' : placeholder)}
        value={buka ? kata : (terpilih ? terpilih.label : '')}
        onChange={(e) => { setKata(e.target.value); setSorot(0); if (!buka) setBuka(true); }}
        onClick={() => { if (!buka) bukaDaftar(); }}
        onKeyDown={tombol}
        autoComplete="off"
      />
      <ChevronDown size={16} className="pilih-cari-panah" aria-hidden="true" />
      {buka && (
        <ul className="pilih-cari-daftar" id={idDaftar} role="listbox" ref={daftar}>
          {hasil.length === 0 && <li className="pilih-cari-kosong" role="presentation">{kosong}</li>}
          {hasil.map((o, i) => (
            <li
              key={o.value}
              id={`${idDaftar}-${i}`}
              role="option"
              aria-selected={o.value === value}
              className={`pilih-cari-opsi ${i === sorot ? 'disorot' : ''} ${o.value === value ? 'terpilih' : ''}`}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setSorot(i)}
              onClick={() => pilih(o)}
            >
              <span>{o.label}</span>
              {o.sub && <span className="pilih-cari-sub">{o.sub}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
