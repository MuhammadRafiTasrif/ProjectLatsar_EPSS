import React, { useState, useRef, useEffect } from 'react';
import { Sun, Moon, Shield, Menu, LogOut, Check, ChevronDown, Sparkles, KeyRound } from 'lucide-react';
import NotifikasiLonceng from './NotifikasiLonceng';

const THEMES = [
  { id: 'light', name: 'Mode Oranye (Default)', shortName: 'Oranye', icon: Sun, color: '#f79039' },
  { id: 'ocean', name: 'Light Mode (Clean)', shortName: 'Light Clean', icon: Sparkles, color: '#0284C7' },
  { id: 'dark', name: 'Dark Mode (Midnight)', shortName: 'Midnight', icon: Moon, color: '#0D9488' }
];

// Menutup menu saat klik di luar atau menekan Esc.
function useTutupLuar(buka, setBuka) {
  const ref = useRef(null);
  useEffect(() => {
    if (!buka) return undefined;
    const klik = (e) => { if (ref.current && !ref.current.contains(e.target)) setBuka(false); };
    const esc = (e) => { if (e.key === 'Escape') setBuka(false); };
    document.addEventListener('mousedown', klik);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', klik); document.removeEventListener('keydown', esc); };
  }, [buka, setBuka]);
  return ref;
}

const inisial = (nama = '') => nama.replace(/^Operator\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map((k) => k[0]).join('').toUpperCase() || 'SP';

export default function Navbar({ theme = 'light', setTheme, currentRole, setRole, roles, onMenuToggle, currentUser, onLogout, onGantiSandi, akunBps, onBukaTab }) {
  const [menuTema, setMenuTema] = useState(false);
  const [menuProfil, setMenuProfil] = useState(false);
  const refTema = useTutupLuar(menuTema, setMenuTema);
  const refProfil = useTutupLuar(menuProfil, setMenuProfil);

  const tema = THEMES.find((t) => t.id === theme) || THEMES[0];
  const IkonTema = tema.icon;
  const nama = currentUser?.nama || 'Pengguna';

  const keluar = () => {
    setMenuProfil(false);
    if (window.confirm('Keluar dari SIMPONITAS?') && onLogout) onLogout();
  };

  return (
    <header className="navbar nb">
      <div className="nb-kiri">
        <button className="btn-hamburger" onClick={onMenuToggle} aria-label="Buka navigasi">
          <Menu size={20} />
        </button>
        <div className="nb-merek">
          <span className="nb-merek-judul">SIMPONITAS <span className="brand-tag">BPS 1309</span></span>
          <span className="nb-merek-sub">BPS Kabupaten Pasaman</span>
        </div>
      </div>

      <div className="nb-kanan">
        {akunBps && (
          <div className="nb-peran">
            <Shield size={14} color="var(--primary)" aria-hidden="true" />
            <label htmlFor="role-select">Lihat sebagai:</label>
            <select
              id="role-select"
              value={currentRole?.id || roles[0]?.id}
              onChange={(e) => {
                const dipilih = roles.find((r) => r.id === e.target.value);
                if (dipilih) setRole(dipilih);
              }}
            >
              {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>
        )}

        {currentUser?.id && <NotifikasiLonceng key={currentUser.id} onBuka={onBukaTab} />}

        <div className="nb-menu-wrap" ref={refTema}>
          <button type="button" className="btn btn-secondary nb-tombol" onClick={() => setMenuTema((b) => !b)}
            aria-haspopup="true" aria-expanded={menuTema} aria-label={`Tema: ${tema.shortName}`}>
            <IkonTema size={16} color={tema.color} aria-hidden="true" />
            <span className="nb-sembunyi-hp">{tema.shortName}</span>
            <ChevronDown size={13} className={`nb-panah ${menuTema ? 'nb-panah-buka' : ''}`} aria-hidden="true" />
          </button>
          {menuTema && (
            <div className="nb-menu" role="menu">
              <div className="nb-menu-judul">Pilihan Tema</div>
              {THEMES.map((t) => {
                const Ikon = t.icon;
                const aktif = theme === t.id;
                return (
                  <button key={t.id} type="button" role="menuitemradio" aria-checked={aktif}
                    className={`nb-menu-item ${aktif ? 'nb-menu-item-aktif' : ''}`}
                    onClick={() => { if (setTheme) setTheme(t.id); setMenuTema(false); }}>
                    <Ikon size={15} color={t.color} aria-hidden="true" />
                    <span>{t.name}</span>
                    {aktif && <Check size={14} color="var(--primary)" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="nb-menu-wrap" ref={refProfil}>
          <button type="button" className="nb-profil" onClick={() => setMenuProfil((b) => !b)}
            aria-haspopup="true" aria-expanded={menuProfil} aria-label={`Akun: ${nama}`}>
            <span className="nb-avatar" aria-hidden="true">{inisial(nama)}</span>
            <span className="nb-profil-teks">
              <span className="nb-profil-nama" title={nama}>{nama}</span>
              <span className="nb-profil-peran">{currentRole?.name || ''}</span>
            </span>
            <ChevronDown size={14} className={`nb-panah ${menuProfil ? 'nb-panah-buka' : ''}`} aria-hidden="true" />
          </button>
          {menuProfil && (
            <div className="nb-menu nb-menu-profil" role="menu">
              <div className="nb-menu-kepala">
                <strong>{nama}</strong>
                {currentUser?.nip && <span>{currentUser.nip}</span>}
                {currentRole?.name && <span className="nb-menu-peran">{currentRole.name}</span>}
              </div>
              {onGantiSandi && (
                <button type="button" role="menuitem" className="nb-menu-item" onClick={() => { setMenuProfil(false); onGantiSandi(); }}>
                  <KeyRound size={15} aria-hidden="true" /> <span>Ubah Kata Sandi</span>
                </button>
              )}
              <button type="button" role="menuitem" className="nb-menu-item nb-menu-keluar" onClick={keluar}>
                <LogOut size={15} aria-hidden="true" /> <span>Keluar</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
