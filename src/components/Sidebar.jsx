import React, { useState } from 'react';
import {
  Home,
  LayoutDashboard,
  FilePlus,
  History,
  FileText,
  FileSpreadsheet,
  GitMerge,
  BookOpen,
  ShieldCheck,
  Building,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  LogOut,
  ClipboardCheck,
  MessageSquareText,
  TrendingUp
} from 'lucide-react';

export default function Sidebar({
  activeTab,
  setActiveTab,
  currentPermissions = {},
  isOpen,
  onClose,
  isCollapsed,
  onToggleCollapse,
  currentRole,
  setRole,
  roles,
  onLogout,
  akunBps = false
}) {
  // Ditentukan dari akun yang login (BPS), bukan dari izin peran yang sedang dilihat,
  // supaya akun OPD tidak bisa berpindah peran atau membuka Manajemen Role.
  const isAdmin = akunBps;

  const menuItems = [
    { id: 'home', label: 'Beranda SIMPONITAS', icon: Home },
    { id: 'dashboard', label: 'Dashboard Utama', icon: LayoutDashboard },
    { id: 'masterOpd', label: 'Daftar Instansi', icon: Building, induk: 'dashboard' },
    { id: 'permohonan', label: 'Layanan Pembinaan', icon: FilePlus, perm: 'submitPembinaan' },
    { id: 'riwayat', label: 'Riwayat Pembinaan', icon: History, requireInternal: true, induk: 'permohonan' },
    { id: 'kompromin', label: 'Publikasi Kompromin', icon: FileText },
    { id: 'reviu', label: 'Reviu Kompromin', icon: ClipboardCheck, induk: 'kompromin' },
    { id: 'aliranExcel', label: 'Aliran Data OPD', icon: FileSpreadsheet },
    { id: 'pertumbuhanEkonomi', label: 'Pertumbuhan Ekonomi', icon: TrendingUp },
    { id: 'knowledgeBase', label: 'Knowledgebase', icon: BookOpen },
    { id: 'feedback', label: 'Feedback OPD', icon: MessageSquareText },
    { id: 'roleManagement', label: 'Manajemen Role & Pengguna', icon: ShieldCheck, perm: 'manageRoles', isSpecial: true }
  ];

  // Filter menu items so sidebar ONLY displays features permitted for the active role
  const visibleMenuItems = menuItems.filter(item => {
    if (item.id === 'roleManagement') {
      return isAdmin;
    }
    if (item.isSpecial) {
      return Boolean(currentPermissions[item.perm]);
    }
    if (currentRole?.id === 'role-publik') {
      // Guest role hides internal submission & history modules
      if (item.id === 'permohonan' || item.id === 'riwayat' || item.id === 'reviu' || item.id === 'aliranExcel') return false;
    }
    return true;
  });

  const handleNavClick = (item) => {
    setActiveTab(item.id);
    if (onClose) onClose();
  };

  // Submenu terbuka otomatis bila halaman aktif ada di dalamnya; selain itu bisa dibuka dan ditutup sendiri.
  const [terbuka, setTerbuka] = useState({});
  const anakDari = (id) => visibleMenuItems.filter((m) => m.induk === id);
  const indukAktif = visibleMenuItems.find((m) => m.id === activeTab)?.induk;
  const isTerbuka = (id) => terbuka[id] ?? (activeTab === id || indukAktif === id);
  const alihkan = (id) => setTerbuka((t) => ({ ...t, [id]: !isTerbuka(id) }));

  const renderTombol = (item, { anak = false } = {}) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    return (
      <button
        className={`nav-item ${anak ? 'nav-item-anak' : ''} ${isActive ? 'active' : ''}`}
        onClick={() => handleNavClick(item)}
        aria-current={isActive ? 'page' : undefined}
        style={{ textAlign: 'left', justifyContent: isCollapsed ? 'center' : 'flex-start' }}
        title={item.label}
      >
        <span className="icon" style={{ flexShrink: 0 }}>
          <Icon size={anak ? 16 : 18} color={isActive ? '#ffffff' : (item.isSpecial ? '#f79039' : 'currentColor')} />
        </span>
        <span className="nav-item-label" style={{ flex: 1, textAlign: 'left' }}>{item.label}</span>
        {item.isSpecial && (
          <span className="badge badge-primary" style={{ fontSize: '0.65rem', padding: '2px 6px', flexShrink: 0 }}>
            Control
          </span>
        )}
      </button>
    );
  };

  return (
    <>
      <div
        className={`sidebar-overlay ${isOpen ? 'visible' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className={`sidebar ${isOpen ? 'sidebar-open' : ''} ${isCollapsed ? 'collapsed' : ''}`}>
        <div className="sidebar-brand-header">
          {!isCollapsed ? (
            <div className="sidebar-brand-block">
              <img
                src="/logo-simponitas.png"
                alt="Logo SIMPONITAS BPS Kabupaten Pasaman"
                className="sidebar-brand-logo"
                width="36"
                height="36"
              />
              <div className="sidebar-brand-info">
                <span className="sidebar-brand-title">SIMPONITAS</span>
                <span className="sidebar-brand-subtitle">BPS KAB. PASAMAN</span>
              </div>
            </div>
          ) : (
            <div className="sidebar-brand-block-collapsed" title="SIMPONITAS - BPS Kabupaten Pasaman">
              <img
                src="/logo-simponitas.png"
                alt="Logo SIMPONITAS"
                className="sidebar-brand-logo"
                width="30"
                height="30"
              />
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            {/* Collapse toggle button on desktop */}
            {onToggleCollapse && (
              <button
                onClick={onToggleCollapse}
                className="btn-collapse-desktop"
                aria-label={isCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
                title={isCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
              >
                {isCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
              </button>
            )}

            {/* Mobile close button */}
            {onClose && (
              <button
                onClick={onClose}
                className="sidebar-close-btn"
                aria-label="Tutup navigasi"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {roles && currentRole && setRole && !isCollapsed && (
          <div className="sidebar-role-switch" style={{ padding: '0 8px 10px 8px', borderBottom: '1px solid var(--border-color)', marginBottom: '8px', textAlign: 'left' }}>
            <label htmlFor="sidebar-role-select" style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px', textAlign: 'left' }}>
              Peran Pengguna:
            </label>
            {isAdmin ? (
              <select
                id="sidebar-role-select"
                value={currentRole.id}
                onChange={(e) => {
                  const selected = roles.find(r => r.id === e.target.value);
                  if (selected) setRole(selected);
                }}
                className="form-select"
                style={{ width: '100%', padding: '6px 10px', fontSize: '0.8rem', fontWeight: 700, textAlign: 'left' }}
              >
                {roles.map(r => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            ) : (
              <div style={{ background: 'var(--bg-surface)', padding: '6px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', fontSize: '0.78rem', fontWeight: 800, color: 'var(--primary)', textAlign: 'left' }}>
                {currentRole.name}
              </div>
            )}
          </div>
        )}

        <ul className="nav-menu">
          {visibleMenuItems.filter((item) => !item.induk || isCollapsed).map((item) => {
            const anak = isCollapsed ? [] : anakDari(item.id);
            if (!anak.length) {
              return <li key={item.id} style={{ width: '100%', textAlign: 'left' }}>{renderTombol(item, { anak: Boolean(item.induk) })}</li>;
            }
            const buka = isTerbuka(item.id);
            const idSub = `nav-sub-${item.id}`;
            return (
              <li key={item.id} className="nav-grup" style={{ width: '100%', textAlign: 'left' }}>
                <div className="nav-grup-baris">
                  {renderTombol(item)}
                  <button
                    type="button"
                    className={`nav-grup-panah ${activeTab === item.id ? 'active' : ''}`}
                    onClick={() => alihkan(item.id)}
                    aria-expanded={buka}
                    aria-controls={idSub}
                    aria-label={`${buka ? 'Tutup' : 'Buka'} submenu ${item.label}`}
                  >
                    <ChevronDown size={16} className={buka ? 'nav-grup-panah-buka' : ''} aria-hidden="true" />
                  </button>
                </div>
                {buka && (
                  <ul id={idSub} className="nav-sub">
                    {anak.map((c) => <li key={c.id}>{renderTombol(c, { anak: true })}</li>)}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>

        <div className="sidebar-footer" style={{ marginTop: 'auto', paddingTop: '0.8rem', borderTop: '1px solid var(--border-color)', padding: isCollapsed ? '0.8rem 0 0 0' : '0.8rem 8px 0 8px', textAlign: 'left' }}>
          {onLogout && (
            <button
              onClick={() => {
                if (window.confirm('Apakah Anda yakin ingin keluar (logout) dari SIMPONITAS?')) {
                  onLogout();
                }
              }}
              className="btn btn-secondary"
              style={{
                width: '100%',
                padding: isCollapsed ? '8px' : '8px 12px',
                fontSize: '0.78rem',
                color: '#ef4444',
                justifyContent: 'center',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-color)'
              }}
              title="Keluar Akun"
              aria-label="Keluar Akun"
            >
              <LogOut size={15} />
              {!isCollapsed && <span>Keluar Akun</span>}
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
