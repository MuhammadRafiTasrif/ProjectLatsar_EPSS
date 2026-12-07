import React, { useEffect, useRef } from 'react';
import { ArrowRight } from 'lucide-react';

// Sambutan sekali setelah akun login (operator OPD, admin, dan akun BPS lain). Tutup otomatis, atau lewat tombol / Esc.
export default function Sapaan({ nama, instansi, admin = false, onSelesai }) {
  const tombolRef = useRef(null);
  const namaTampil = (nama || '').trim() || (admin ? 'Admin' : 'Operator OPD');
  const tampilInstansi = !admin && instansi && !namaTampil.toLowerCase().includes(instansi.toLowerCase());
  const huruf = Array.from('Halo!');

  const selesaiRef = useRef(onSelesai);
  selesaiRef.current = onSelesai;

  useEffect(() => {
    tombolRef.current?.focus();
    const tutup = (e) => { if (e.key === 'Escape') selesaiRef.current(); };
    document.addEventListener('keydown', tutup);
    const t = setTimeout(() => selesaiRef.current(), 7000);
    return () => { document.removeEventListener('keydown', tutup); clearTimeout(t); };
  }, []);

  return (
    <div className="sapa" role="dialog" aria-modal="true" aria-labelledby="sapa-judul">
      <div className="sapa-latar" aria-hidden="true">
        <span className="sapa-gumpal sapa-gumpal-1" />
        <span className="sapa-gumpal sapa-gumpal-2" />
        <span className="sapa-gumpal sapa-gumpal-3" />
        {Array.from({ length: 14 }, (_, i) => <span key={i} className="sapa-titik" style={{ '--i': i }} />)}
      </div>

      <div className="sapa-isi">
        <span className="sapa-tangan" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="72" height="72">
            <path d="M22 34V16a4 4 0 0 1 8 0v14m0-18a4 4 0 0 1 8 0v18m0-14a4 4 0 0 1 8 0v18m0-8a4 4 0 0 1 8 0v12c0 11-8 20-19 20h-2c-7 0-12-3-16-9l-8-12a4 4 0 0 1 6-5l7 6"
              fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <h2 id="sapa-judul" className="sapa-judul" aria-label="Halo!">
          {huruf.map((h, i) => <span key={i} style={{ '--i': i }} aria-hidden="true">{h}</span>)}
        </h2>
        <p className="sapa-nama">{namaTampil}</p>
        <p className="sapa-instansi">
          {admin
            ? 'Selamat datang kembali di SIMPONITAS. Pantau pembinaan, data, dan reviu seluruh OPD dari sini.'
            : `${tampilInstansi ? `${instansi}. ` : ''}Selamat datang di SIMPONITAS. Dari sini instansi Anda mengirim data ke BPS Kabupaten Pasaman.`}
        </p>
        <button ref={tombolRef} type="button" className="btn btn-primary sapa-tombol" onClick={onSelesai}>
          Mulai <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
