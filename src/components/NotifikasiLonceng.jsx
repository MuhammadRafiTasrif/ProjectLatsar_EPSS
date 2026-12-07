import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { notifikasiApi } from '../services/notifikasiApi';

const SELANG = 60 * 1000;

function waktuRelatif(iso) {
  const detik = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (detik < 60) return 'baru saja';
  if (detik < 3600) return `${Math.floor(detik / 60)} menit lalu`;
  if (detik < 86400) return `${Math.floor(detik / 3600)} jam lalu`;
  if (detik < 7 * 86400) return `${Math.floor(detik / 86400)} hari lalu`;
  return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

// Lonceng notifikasi di navbar. Daftar diperbarui tiap menit dan setiap kali tab browser aktif lagi.
export default function NotifikasiLonceng({ onBuka }) {
  const [daftar, setDaftar] = useState([]);
  const [buka, setBuka] = useState(false);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');
  const ref = useRef(null);

  const muat = useCallback(() => notifikasiApi.daftar()
    .then((d) => { setDaftar(d); setGalat(''); })
    .catch((e) => setGalat(e.message))
    .finally(() => setMemuat(false)), []);

  useEffect(() => {
    muat();
    const jam = setInterval(() => { if (document.visibilityState === 'visible') muat(); }, SELANG);
    const fokus = () => { if (document.visibilityState === 'visible') muat(); };
    document.addEventListener('visibilitychange', fokus);
    return () => { clearInterval(jam); document.removeEventListener('visibilitychange', fokus); };
  }, [muat]);

  useEffect(() => {
    if (!buka) return undefined;
    const klik = (e) => { if (ref.current && !ref.current.contains(e.target)) setBuka(false); };
    const esc = (e) => { if (e.key === 'Escape') setBuka(false); };
    document.addEventListener('mousedown', klik);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', klik); document.removeEventListener('keydown', esc); };
  }, [buka]);

  const belum = daftar.filter((n) => !n.dibaca);

  const tandai = (ids) => {
    if (!ids.length) return;
    setDaftar((d) => d.map((n) => (ids.includes(n.id) ? { ...n, dibaca: true } : n)));
    notifikasiApi.baca(ids).catch(() => {});
  };

  const pilih = (n) => {
    tandai(n.dibaca ? [] : [n.id]);
    setBuka(false);
    if (n.tab && onBuka) onBuka(n.tab);
  };

  return (
    <div className="nb-menu-wrap" ref={ref}>
      <button type="button" className="btn btn-secondary nb-tombol ntf-tombol"
        onClick={() => { setBuka((b) => !b); if (!buka) muat(); }}
        aria-haspopup="true" aria-expanded={buka}
        aria-label={belum.length ? `Notifikasi, ${belum.length} belum dibaca` : 'Notifikasi'}>
        <Bell size={17} aria-hidden="true" />
        {belum.length > 0 && <span className="ntf-jumlah" aria-hidden="true">{belum.length > 9 ? '9+' : belum.length}</span>}
      </button>
      {buka && (
        <div className="nb-menu ntf-panel" role="dialog" aria-label="Notifikasi">
          <div className="ntf-kepala">
            <strong>Notifikasi</strong>
            {belum.length > 0 && (
              <button type="button" className="ntf-semua" onClick={() => tandai(belum.map((n) => n.id))}>
                <CheckCheck size={14} aria-hidden="true" /> Tandai semua dibaca
              </button>
            )}
          </div>
          {memuat && daftar.length === 0 ? (
            <p className="ntf-kosong">Memuat…</p>
          ) : galat && daftar.length === 0 ? (
            <p className="ntf-kosong ntf-galat">{galat}</p>
          ) : daftar.length === 0 ? (
            <p className="ntf-kosong">Belum ada notifikasi. Pemberitahuan tentang pengajuan, reviu, dan data yang terkait akun Anda akan muncul di sini.</p>
          ) : (
            <ul className="ntf-daftar">
              {daftar.map((n) => (
                <li key={n.id}>
                  <button type="button" className={`ntf-item${n.dibaca ? '' : ' baru'}`} onClick={() => pilih(n)}>
                    <span className="ntf-titik" aria-hidden="true" />
                    <span className="ntf-teks">
                      <span className="ntf-judul">{n.judul}{!n.dibaca && <span className="sr-only"> (belum dibaca)</span>}</span>
                      {n.isi && <span className="ntf-isi">{n.isi}</span>}
                      <span className="ntf-waktu">{waktuRelatif(n.dibuat)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
