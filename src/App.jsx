import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import Sidebar from './components/Sidebar';
import HomeInfo from './pages/HomeInfo';
import Dashboard from './pages/Dashboard';
import MasterOpd from './pages/MasterOpd';
import Permohonan from './pages/Permohonan';
import Riwayat from './pages/Riwayat';
import Reviu from './pages/Reviu';
import Feedback from './pages/Feedback';
import Kompromin from './pages/Kompromin';
import AliranDataOpd from './pages/AliranDataOpd';
import PertumbuhanEkonomi from './pages/PertumbuhanEkonomi';
import KnowledgeBase from './pages/KnowledgeBase';
import RoleManagement from './pages/RoleManagement';
import Login from './pages/Login';
import Pesan from './components/Pesan';
import Sapaan from './components/Sapaan';
import GantiSandi from './components/GantiSandi';
import { adaSesiAuth, keluar } from './services/authService';
import { aturModeLihat, PERAN_PRATINJAU, PESAN_LIHAT } from './utils/modeLihat';
import { beriPesan } from './utils/pesan';

const PERAN_OPERATOR_OPD = ['role-produsen-opd', 'role-walidata-opd'];
const PERAN_BPS = ['role-admin', 'role-ketua-tim'];
const bacaSesi = (kunci) => { try { return sessionStorage.getItem(kunci); } catch { return null; } };
const tulisSesi = (kunci, nilai) => { try { sessionStorage.setItem(kunci, nilai); } catch { /* abaikan */ } };

import {
  INITIAL_OPD_LIST,
  INITIAL_PEMBINAAN_LIST,
  INITIAL_KOMPROMIN_LIST,
  INITIAL_GALLERY_LIST,
  INITIAL_KNOWLEDGE_BASE,
  INITIAL_ROLE_MANAGEMENT,
  INITIAL_USER_LIST
} from './data/mockData';

import { isSupabaseConfigured } from './lib/supabaseClient';
import {
  fetchOpdFromSupabase,
  fetchPembinaanFromSupabase,
  fetchKomprominFromSupabase,
  fetchKnowledgeBaseFromSupabase,
  fetchRolesFromSupabase,
  fetchUsersFromSupabase,
  fetchGalleryFromSupabase
} from './services/supabaseService';

export default function App() {
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem('simponitas_theme');
    if (saved === 'dark' || saved === 'ocean' || saved === 'light') return saved;
    return 'light';
  });

  const [activeTab, setActiveTab] = useState('home');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  // Status login disimpan per tab (sessionStorage): membuka web di tab atau jendela baru selalu dimulai dari halaman login.
  const [isAuthenticated, setIsAuthenticated] = useState(() => bacaSesi('simponitas_auth') === 'true');

  const [currentUser, setCurrentUser] = useState(() => {
    try { return JSON.parse(bacaSesi('simponitas_user')) || null; } catch { return null; }
  });
  const [sapa, setSapa] = useState(false);
  const [gantiSandiBuka, setGantiSandiBuka] = useState(false);

  const handleToggleSidebar = () => {
    if (window.innerWidth <= 1024) {
      setIsSidebarOpen(prev => !prev);
    } else {
      setIsSidebarCollapsed(prev => !prev);
    }
  };

  const handleNav = (tabId) => {
    setActiveTab(tabId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setIsSidebarOpen(false);
  };

  const [opdList, setOpdList] = useState(() => {
    const saved = localStorage.getItem('simponitas_opd');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === INITIAL_OPD_LIST.length && parsed[0]?.nama === INITIAL_OPD_LIST[0]?.nama) {
          return parsed;
        }
      } catch (e) {}
    }
    return INITIAL_OPD_LIST;
  });

  const [pembinaanList, setPembinaanList] = useState(() => {
    const saved = localStorage.getItem('simponitas_pembinaan');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const hasOldOpd1 = parsed.some(p => p.opdId === 'opd-1' && p.opdNama?.toLowerCase().includes('kesehatan'));
        if (!hasOldOpd1) return parsed;
      } catch (e) {}
    }
    return INITIAL_PEMBINAAN_LIST;
  });

  const [komprominList, setKomprominList] = useState(() => {
    const saved = localStorage.getItem('simponitas_kompromin');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const hasOldOpd1 = parsed.some(k => k.opdId === 'opd-1' && k.opdNama?.toLowerCase().includes('kesehatan'));
        if (!hasOldOpd1) return parsed;
      } catch (e) {}
    }
    return INITIAL_KOMPROMIN_LIST;
  });

  const [galleryList, setGalleryList] = useState(() => {
    const saved = localStorage.getItem('simponitas_gallery');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const hasOldOpd1 = parsed.some(g => g.opdId === 'opd-1' && (g.opdNama || '').toLowerCase().includes('kesehatan'));
        if (!hasOldOpd1) return parsed;
      } catch (e) {}
    }
    return INITIAL_GALLERY_LIST;
  });

  const [knowledgeBaseList, setKnowledgeBaseList] = useState(() => {
    const saved = localStorage.getItem('simponitas_knowledge_base');
    return saved ? JSON.parse(saved) : INITIAL_KNOWLEDGE_BASE;
  });

  const [userList, setUserList] = useState(() => {
    const saved = localStorage.getItem('simponitas_users');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const hasOldUsr5 = parsed.some(u => u.id === 'usr-5' && u.opdId === 'opd-1');
        if (!hasOldUsr5) {
          return parsed.map(u => {
            if (u.roleId === 'role-pembina') {
              return { ...u, roleId: 'role-ketua-tim', roleNama: 'Tim Statistik Sektoral BPS' };
            }
            if (u.roleId === 'role-ketua-tim') {
              return { ...u, roleNama: 'Tim Statistik Sektoral BPS' };
            }
            return u;
          });
        }
      } catch (e) {}
    }
    return INITIAL_USER_LIST;
  });

  const [roleData, setRoleData] = useState(() => {
    const saved = localStorage.getItem('simponitas_roles');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const cleanedRoles = parsed.roles
          .filter(r => r.id !== 'role-pembina')
          .map(r => {
            if (r.id === 'role-ketua-tim') {
              return {
                ...r,
                name: 'Tim Statistik Sektoral BPS',
                badge: 'Tim Sektoral BPS',
                description: 'Pengawasan progres pembinaan, persetujuan berita acara, dan analisis data sektoral.'
              };
            }
            if (r.id === 'role-admin') {
              return {
                ...r,
                permissions: { ...r.permissions, manageRoles: true, viewDashboard: true }
              };
            }
            if (r.id === 'role-produsen-opd' || r.id === 'role-walidata-opd') {
              return {
                ...r,
                permissions: { ...r.permissions, manageDataSektoral: true }
              };
            }
            return r;
          });
        return { ...parsed, roles: cleanedRoles };
      } catch (e) {
        return INITIAL_ROLE_MANAGEMENT;
      }
    }
    return INITIAL_ROLE_MANAGEMENT;
  });

  const [currentRole, setCurrentRole] = useState(() => {
    const savedRole = localStorage.getItem('simponitas_current_role');
    if (savedRole) {
      try {
        const parsed = JSON.parse(savedRole);
        const targetId = parsed.id === 'role-pembina' ? 'role-ketua-tim' : parsed.id;
        const match = roleData.roles.find(r => r.id === targetId);
        if (match) return match;
      } catch (e) {}
    }
    const savedUser = localStorage.getItem('simponitas_user');
    if (savedUser) {
      try {
        const u = JSON.parse(savedUser);
        let roleId = u.roleId || u.role?.id;
        if (roleId === 'role-pembina') roleId = 'role-ketua-tim';
        if (roleId) {
          const match = roleData.roles.find(r => r.id === roleId);
          if (match) return match;
        }
      } catch (e) {}
    }
    return roleData.roles[0];
  });

  useEffect(() => {
    document.documentElement.classList.remove('dark', 'theme-ocean');
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else if (theme === 'ocean') {
      document.documentElement.classList.add('theme-ocean');
    }
    localStorage.setItem('simponitas_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('simponitas_opd', JSON.stringify(opdList));
  }, [opdList]);

  useEffect(() => {
    localStorage.setItem('simponitas_pembinaan', JSON.stringify(pembinaanList));
  }, [pembinaanList]);

  useEffect(() => {
    localStorage.setItem('simponitas_kompromin', JSON.stringify(komprominList));
  }, [komprominList]);

  useEffect(() => {
    localStorage.setItem('simponitas_gallery', JSON.stringify(galleryList));
  }, [galleryList]);

  useEffect(() => {
    localStorage.setItem('simponitas_knowledge_base', JSON.stringify(knowledgeBaseList));
  }, [knowledgeBaseList]);

  useEffect(() => {
    // Sandi tidak pernah disimpan di browser.
    localStorage.setItem('simponitas_users', JSON.stringify(userList.map(({ password, ...u }) => u)));
  }, [userList]);

  useEffect(() => {
    localStorage.setItem('simponitas_roles', JSON.stringify(roleData));
    const updated = roleData.roles.find(r => r.id === currentRole.id);
    if (updated) setCurrentRole(updated);
  }, [roleData]);

  // Initial Sync from Supabase Cloud Database (Project ID: kbczdbqxsqksznjdhuup)
  useEffect(() => {
    if (isSupabaseConfigured) {
      console.info('🔄 Mengambil data awal dari Supabase Cloud Database...');
      fetchOpdFromSupabase().then(data => { if (data && data.length) setOpdList(data); });
      fetchPembinaanFromSupabase().then(data => { if (data && data.length) setPembinaanList(data); });
      fetchKomprominFromSupabase().then(data => {
        if (data !== null) {
          setKomprominList(data);
        }
      });
      fetchKnowledgeBaseFromSupabase().then(data => { if (data && data.length) setKnowledgeBaseList(data); });
      fetchRolesFromSupabase().then(data => { if (data && data.roles?.length) setRoleData(data); });
      fetchUsersFromSupabase().then(data => { if (data && data.length) setUserList(data); });
      fetchGalleryFromSupabase().then(data => { if (data && data.length) setGalleryList(data); });
    }
  }, []);

  const toggleTheme = () => setIsDark(!isDark);

  const handleSetRole = (role) => {
    setCurrentRole(role);
    localStorage.setItem('simponitas_current_role', JSON.stringify(role));
  };

  const handleLogin = (userData, targetRole) => {
    setCurrentUser(userData);
    // Akun pratinjau melihat tampilan admin; semua penyimpanan diblokir oleh modeLihat.
    const peranAdmin = roleData.roles.find(r => r.id === 'role-admin');
    const effectiveRole = (userData?.roleId === PERAN_PRATINJAU && peranAdmin) || targetRole ||
      roleData.roles.find(r => r.id === userData?.roleId || r.id === userData?.role?.id) ||
      roleData.roles[0];
    setCurrentRole(effectiveRole);
    localStorage.setItem('simponitas_current_role', JSON.stringify(effectiveRole));
    setIsAuthenticated(true);
    setActiveTab('home');
    tulisSesi('simponitas_user', JSON.stringify(userData));
    tulisSesi('simponitas_auth', 'true');
    // Sapaan untuk setiap akun yang login (bukan tamu), termasuk akun baru dari Manajemen Pengguna.
    if (userData?.id) setSapa(true);
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setCurrentUser(null);
    setSapa(false);
    try { sessionStorage.removeItem('simponitas_user'); } catch { /* abaikan */ }
    localStorage.removeItem('simponitas_current_role');
    keluar();
  };

  // Tab yang dimuat ulang tetap login selama sesi Supabase-nya masih ada; tamu tidak punya sesi.
  useEffect(() => {
    if (!isAuthenticated || !currentUser?.id) return;
    adaSesiAuth().then((ada) => { if (!ada) handleLogout(); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Sisa versi lama: status login dan data pengguna dulu tersimpan permanen di localStorage.
  useEffect(() => {
    localStorage.removeItem('simponitas_auth');
    localStorage.removeItem('simponitas_user');
  }, []);

  const pratinjau = isAuthenticated && currentUser?.roleId === PERAN_PRATINJAU;
  // Dipasang saat render, sebelum efek halaman berjalan, supaya tidak ada simpanan yang lolos.
  aturModeLihat(pratinjau);

  // Form dan dialog konfirmasi (hapus, ubah status) ditahan sebelum sampai ke halaman.
  useEffect(() => {
    if (!pratinjau) return undefined;
    const tahanKirim = (e) => {
      e.preventDefault();
      e.stopPropagation();
      beriPesan(PESAN_LIHAT, 'galat');
    };
    const asliConfirm = window.confirm;
    const asliPrompt = window.prompt;
    window.confirm = () => { beriPesan(PESAN_LIHAT, 'galat'); return false; };
    window.prompt = () => { beriPesan(PESAN_LIHAT, 'galat'); return null; };
    document.addEventListener('submit', tahanKirim, true);
    return () => {
      document.removeEventListener('submit', tahanKirim, true);
      window.confirm = asliConfirm;
      window.prompt = asliPrompt;
    };
  }, [pratinjau]);

  const currentPermissions = currentRole?.permissions || {};

  if (!isAuthenticated) {
    return (
      <Login
        onLogin={handleLogin}
        roles={roleData.roles}
        userList={userList}
        opdList={opdList}
      />
    );
  }

  // Ganti peran dan Manajemen Role hanya untuk akun BPS yang login, bukan berdasarkan izin peran yang sedang dipilih.
  const akunBps = PERAN_BPS.includes(currentUser?.roleId || currentUser?.role?.id) || pratinjau;
  const peranTerpilih = roleData.roles.filter((r) => r.id !== PERAN_PRATINJAU);

  return (
    <div className={`app-container ${isSidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <Sidebar
        activeTab={activeTab}
        setActiveTab={handleNav}
        currentPermissions={currentPermissions}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        currentRole={currentRole}
        setRole={handleSetRole}
        roles={roleData.roles}
        onLogout={handleLogout}
        akunBps={akunBps}
      />

      <div className="main-content">
        <Navbar
          theme={theme}
          setTheme={setTheme}
          currentRole={currentRole}
          setRole={handleSetRole}
          roles={peranTerpilih}
          onMenuToggle={handleToggleSidebar}
          currentUser={currentUser}
          onLogout={handleLogout}
          onGantiSandi={currentUser?.id && !pratinjau ? () => setGantiSandiBuka(true) : null}
          akunBps={akunBps}
          onBukaTab={handleNav}
        />

        <main className="page-wrapper">
          {pratinjau && (
            <p className="mode-lihat-pita" role="status">
              <strong>Mode pratinjau.</strong> Anda melihat tampilan admin. Semua tombol simpan, ubah, dan hapus tidak akan mengubah data.
            </p>
          )}
          {activeTab === 'home' && (
            <HomeInfo onNavigate={handleNav} />
          )}

          {activeTab === 'dashboard' && (
            <Dashboard
              opdList={opdList}
              setOpdList={setOpdList}
              pembinaanList={pembinaanList}
              komprominList={komprominList}
              setKomprominList={setKomprominList}
              currentRole={currentRole}
              currentPermissions={currentPermissions}
              onNavigate={handleNav}
            />
          )}

          {activeTab === 'masterOpd' && (
            <MasterOpd
              opdList={opdList}
              setOpdList={setOpdList}
              currentRole={currentRole}
              currentPermissions={currentPermissions}
            />
          )}

          {activeTab === 'permohonan' && (
            <Permohonan
              pembinaanList={pembinaanList}
              setPembinaanList={setPembinaanList}
              opdList={opdList}
              currentRole={currentRole}
              currentPermissions={currentPermissions}
              currentUser={currentUser}
            />
          )}

          {activeTab === 'riwayat' && (
            <Riwayat
              pembinaanList={pembinaanList}
              setPembinaanList={setPembinaanList}
              galleryList={galleryList}
              setGalleryList={setGalleryList}
              opdList={opdList}
              currentRole={currentRole}
              currentPermissions={currentPermissions}
            />
          )}

          {activeTab === 'reviu' && (
            <Reviu
              komprominList={komprominList}
              currentRole={currentRole}
              currentUser={currentUser}
            />
          )}

          {activeTab === 'feedback' && (
            <Feedback currentUser={currentUser} currentRole={currentRole} opdList={opdList} />
          )}

          {activeTab === 'kompromin' && (
            <Kompromin
              komprominList={komprominList}
              setKomprominList={setKomprominList}
              opdList={opdList}
              currentRole={currentRole}
              currentPermissions={currentPermissions}
            />
          )}

          {activeTab === 'aliranExcel' && (
            <AliranDataOpd currentUser={currentUser} currentRole={currentRole} userList={userList} opdList={opdList} />
          )}

          {activeTab === 'pertumbuhanEkonomi' && (
            <PertumbuhanEkonomi akunBps={akunBps && currentRole?.id !== 'role-publik'} />
          )}

          {activeTab === 'knowledgeBase' && (
            <KnowledgeBase
              knowledgeBase={knowledgeBaseList}
              setKnowledgeBase={setKnowledgeBaseList}
              currentRole={currentRole}
              currentPermissions={currentPermissions}
            />
          )}

          {activeTab === 'roleManagement' && akunBps && (
            <RoleManagement
              roleData={roleData}
              setRoleData={setRoleData}
              userList={userList}
              setUserList={setUserList}
              opdList={opdList}
              currentRole={currentRole}
            />
          )}
        </main>
        <Pesan />
        {gantiSandiBuka && currentUser?.id && <GantiSandi pengguna={currentUser} onTutup={() => setGantiSandiBuka(false)} />}
        {sapa && (
          <Sapaan
            nama={currentUser?.nama}
            instansi={opdList.find((o) => o.id === currentUser?.opdId)?.nama || currentUser?.instansi}
            admin={!PERAN_OPERATOR_OPD.includes(currentUser?.roleId)}
            onSelesai={() => setSapa(false)}
          />
        )}
      </div>
    </div>
  );
}
