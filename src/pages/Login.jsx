import React, { useState } from 'react';
import { Lock, User, Eye, EyeOff, LogIn, Building2, CheckCircle2, AlertCircle, Globe, Loader2 } from 'lucide-react';
import { masuk } from '../services/authService';

export default function Login({ onLogin, roles = [] }) {
  const [identityInput, setIdentityInput] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleGuestLogin = () => {
    const guestRole = roles.find(r => r.id === 'role-publik') || {
      id: 'role-publik',
      name: 'Pengguna Publik / Tamu',
      badge: 'Public Guest',
      permissions: {
        viewDashboard: true,
        submitPembinaan: false,
        approvePembinaan: false,
        verifyKompromin: false,
        manageDataSektoral: false,
        accessKnowledgeBase: true,
        manageRoles: false
      }
    };

    const guestUser = {
      nip: 'GUEST-PASAMAN',
      nama: 'Masyarakat Umum (Tamu)',
      instansi: 'Masyarakat & Publik Kabupaten Pasaman',
      role: guestRole
    };

    onLogin(guestUser, guestRole);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!identityInput.trim()) {
      setErrorMsg('Masukkan username atau NIP.');
      return;
    }
    if (!password) {
      setErrorMsg('Masukkan kata sandi.');
      return;
    }
    setIsLoading(true);
    try {
      const pengguna = await masuk(identityInput, password);
      const targetRole = roles.find((r) => r.id === pengguna.roleId) || roles.find((r) => r.id === 'role-publik') || roles[0];
      onLogin({ ...pengguna, role: targetRole }, targetRole);
    } catch (err) {
      setErrorMsg(err.message);
      setIsLoading(false);
    }
  };

  return (
    <div className="login-page-container">
      <div className="login-card-wrapper glass-card">
        {/* Header Branding Section */}
        <div className="login-header">
          <div className="login-logo-container">
            <img
              src="/logo-simponitas.png"
              alt="Logo Resmi SIMPONITAS - BPS Kabupaten Pasaman"
              className="login-brand-logo"
              width="64"
              height="64"
            />
          </div>
          <h1 className="login-title">SIMPONITAS</h1>
          <p className="login-subtitle">
            Sistem Informasi Manajemen Pembinaan Statistik Sektoral Pasaman
          </p>
          <div className="login-bps-badge">
            <Building2 size={13} />
            <span>BPS Kabupaten Pasaman (Kode Wilayah 1309)</span>
          </div>
        </div>

        {/* Error Alert Box */}
        {errorMsg && (
          <div className="login-error-box" role="alert">
            <AlertCircle size={16} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="login-form">
          <div className="form-group">
            <label className="form-label" htmlFor="identityInput">
              Username atau NIP
            </label>
            <div className="input-with-icon">
              <User size={18} className="input-icon" />
              <input
                id="identityInput"
                type="text"
                className="form-input"
                placeholder="Contoh: dinkes"
                value={identityInput}
                onChange={(e) => setIdentityInput(e.target.value)}
                autoComplete="username"
                required
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="passwordInput">
              Kata Sandi
            </label>
            <div className="input-with-icon">
              <Lock size={18} className="input-icon" />
              <input
                id="passwordInput"
                type={showPassword ? 'text' : 'password'}
                className="form-input"
                placeholder="Masukkan kata sandi akun"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setShowPassword(!showPassword)}
                title={showPassword ? 'Sembunyikan Kata Sandi' : 'Tampilkan Kata Sandi'}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary login-submit-btn"
            disabled={isLoading}
          >
            {isLoading ? (
              <><Loader2 size={18} className="kompromin-spin" aria-hidden="true" /><span>Memeriksa akun...</span></>
            ) : (
              <>
                <LogIn size={18} />
                <span>Masuk ke SIMPONITAS</span>
              </>
            )}
          </button>
        </form>

        {/* Guest Login Option (Masyarakat Umum / Tamu) */}
        <div style={{ textAlign: 'center', margin: '2px 0' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '6px 0', color: 'var(--text-muted)', fontSize: '0.75rem' }}>
            <div style={{ flex: 1, height: '1px', background: 'var(--border-color)' }}></div>
            <span>atau</span>
            <div style={{ flex: 1, height: '1px', background: 'var(--border-color)' }}></div>
          </div>

          <button
            type="button"
            onClick={handleGuestLogin}
            className="btn btn-secondary"
            style={{
              width: '100%',
              padding: '11px',
              fontSize: '0.88rem',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              background: 'var(--bg-surface)',
              border: '1.5px dashed var(--primary)',
              color: 'var(--primary-hover)',
              borderRadius: 'var(--radius-md)'
            }}
          >
            <Globe size={18} />
            <span>Masuk Sebagai Tamu (Masyarakat Umum)</span>
          </button>
        </div>

        {/* Footer Security Note */}
        <div className="login-footer-note">
          <CheckCircle2 size={13} color="var(--accent-green)" />
          <span>Terintegrasi dengan Rekomendasi & Wali Data Sektoral BPS Pasaman</span>
        </div>
      </div>
    </div>
  );
}
