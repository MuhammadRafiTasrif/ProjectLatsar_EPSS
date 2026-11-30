import React from 'react';
import { BarChart3, ClipboardList, FileStack, RotateCcw, Search, ShieldCheck, Users, Wrench } from 'lucide-react';

// Alur pembinaan berkelanjutan, diadaptasi dari situs PSS BPS Kabupaten Pasaman.
// Tahap 4 sampai 7 (Reviu sampai Verifikasi) dikerjakan di halaman Reviu Pembinaan.
const LANGKAH = [
  { nama: 'Coaching', ikon: Users },
  { nama: 'Pembuatan Kompromin', ikon: FileStack },
  { nama: 'Monitoring', ikon: BarChart3 },
  { nama: 'Reviu', ikon: Search, reviu: true },
  { nama: 'Rekomendasi', ikon: ClipboardList, reviu: true },
  { nama: 'Tindak Lanjut OPD', ikon: Wrench, reviu: true },
  { nama: 'Verifikasi', ikon: ShieldCheck, reviu: true },
  { nama: 'Coaching Kembali', ikon: RotateCcw }
];

export default function SiklusCoaching() {
  return (
    <section className="skc" aria-labelledby="skc-judul">
      <div className="skc-kepala">
        <h3 id="skc-judul">Siklus Close Loop Coaching</h3>
        <p className="skc-moto">Pembinaan yang berkelanjutan untuk data yang lebih berkualitas</p>
      </div>
      <ol className="skc-alur">
        {LANGKAH.map(({ nama, ikon: Ikon, reviu }, i) => (
          <li key={nama} className={`skc-langkah${reviu ? ' skc-reviu' : ''}`}>
            <span className="skc-ikon" aria-hidden="true"><Ikon size={20} strokeWidth={2.2} /></span>
            <span className="skc-nama"><span className="skc-no">{i + 1}.</span> {nama}</span>
          </li>
        ))}
      </ol>
      <div className="skc-pita" aria-hidden="true"><span>Dicatat di halaman ini</span></div>
      <p className="skc-ket">Tahap 4 sampai 7 dicatat di halaman ini.</p>
    </section>
  );
}
