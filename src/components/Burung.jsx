import React from 'react';

// Burung kecil yang terus berkeliling di tepi atas kartu beranda: berjalan, mematuk, terbang, lalu datang lagi.
// Sapaan "Selamat datang!" hanya muncul pada putaran pertama. Hanya hiasan: tidak bisa diklik.
export default function Burung() {
  return (
    <div className="burung" aria-hidden="true">
      <span className="burung-gelembung">Selamat datang!</span>
      <svg className="burung-svg" viewBox="0 0 64 48" width="54" height="41">
        <g className="burung-badan">
          <path className="burung-ekor" d="M10 24 L1 19 L3 27 Z" />
          <ellipse cx="24" cy="26" rx="15" ry="11" className="burung-tubuh" />
          <ellipse cx="25" cy="30" rx="9" ry="6" className="burung-perut" />
          <g className="burung-sayap">
            <path d="M14 23 Q22 14 32 22 Q24 30 14 23 Z" />
          </g>
          <g className="burung-kepala">
            <circle cx="38" cy="17" r="8" className="burung-tubuh" />
            <circle cx="40.5" cy="15.5" r="1.8" className="burung-mata" />
            <circle cx="41" cy="15" r="0.6" fill="#fff" />
            <path d="M45 16 L52 18.5 L45 20.5 Z" className="burung-paruh" />
          </g>
        </g>
        <g className="burung-kaki">
          <path className="burung-kaki-a" d="M21 36 L19 46 M19 46 L16 47 M19 46 L22 47" />
          <path className="burung-kaki-b" d="M28 36 L29 46 M29 46 L26 47 M29 46 L32 47" />
        </g>
      </svg>
    </div>
  );
}
