import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export default function Pesan() {
  const [daftar, setDaftar] = useState([]);

  useEffect(() => {
    const tutup = (id) => setDaftar((d) => d.filter((p) => p.id !== id));
    const terima = (e) => {
      const id = `${Date.now()}-${Math.random()}`;
      setDaftar((d) => [...d.slice(-2), { id, ...e.detail }]);
      setTimeout(() => tutup(id), e.detail.jenis === 'galat' ? 7000 : 4000);
    };
    window.addEventListener('simponitas:pesan', terima);
    return () => window.removeEventListener('simponitas:pesan', terima);
  }, []);

  return (
    <div className="pesan-tumpuk" role="status" aria-live="polite">
      {daftar.map((p) => (
        <div key={p.id} className={`pesan-item pesan-${p.jenis}`}>
          {p.jenis === 'galat' ? <AlertCircle size={18} aria-hidden="true" /> : p.jenis === 'info' ? <Info size={18} aria-hidden="true" /> : <CheckCircle2 size={18} aria-hidden="true" />}
          <span>{p.teks}</span>
          <button type="button" onClick={() => setDaftar((d) => d.filter((x) => x.id !== p.id))} aria-label="Tutup pemberitahuan">
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
