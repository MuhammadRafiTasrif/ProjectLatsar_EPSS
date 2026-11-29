import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react';
import Modal from './Modal';
import { gantiSandi } from '../services/authService';
import { beriPesan } from '../utils/pesan';

const MIN = 8;

function KolomSandi({ id, label, value, onChange, lihat, autoComplete, hint }) {
  return (
    <div className="form-group">
      <label className="form-label" htmlFor={id}>{label}</label>
      <input id={id} type={lihat ? 'text' : 'password'} className="form-input" value={value}
        onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} required
        aria-describedby={hint ? `${id}-hint` : undefined} />
      {hint && <span id={`${id}-hint`} className="form-hint">{hint}</span>}
    </div>
  );
}

export default function GantiSandi({ pengguna, onTutup }) {
  const [lama, setLama] = useState('');
  const [baru, setBaru] = useState('');
  const [ulang, setUlang] = useState('');
  const [lihat, setLihat] = useState(false);
  const [galat, setGalat] = useState('');
  const [proses, setProses] = useState(false);

  const simpan = async (e) => {
    e.preventDefault();
    setGalat('');
    if (baru.length < MIN) return setGalat(`Kata sandi baru minimal ${MIN} karakter.`);
    if (baru !== ulang) return setGalat('Ulangi kata sandi baru dengan isi yang sama.');
    setProses(true);
    try {
      await gantiSandi(pengguna.id, lama, baru);
      beriPesan('Kata sandi berhasil diubah. Pakai sandi baru saat login berikutnya.');
      onTutup();
    } catch (err) {
      setGalat(err.message);
      setProses(false);
    }
  };

  return (
    <Modal isOpen onClose={proses ? undefined : onTutup} title="Ubah Kata Sandi">
      <form onSubmit={simpan}>
        <p className="form-hint" style={{ marginTop: 0, marginBottom: '1rem' }}>
          Akun: <strong>{pengguna.nip}</strong>
        </p>
        <KolomSandi id="gs-lama" label="Kata sandi sekarang" value={lama} onChange={setLama} lihat={lihat} autoComplete="current-password" />
        <KolomSandi id="gs-baru" label="Kata sandi baru" value={baru} onChange={setBaru} lihat={lihat} autoComplete="new-password"
          hint={`Minimal ${MIN} karakter. Jangan dibagikan ke orang lain.`} />
        <KolomSandi id="gs-ulang" label="Ulangi kata sandi baru" value={ulang} onChange={setUlang} lihat={lihat} autoComplete="new-password" />
        <label className="adopd-cek" style={{ marginBottom: '0.75rem' }}>
          <input type="checkbox" checked={lihat} onChange={(e) => setLihat(e.target.checked)} />
          {lihat ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />} Tampilkan kata sandi
        </label>
        {galat && <div className="adopd-alert adopd-alert-galat" role="alert">{galat}</div>}
        <div className="adopd-modal-aksi">
          <button type="button" className="btn btn-secondary" onClick={onTutup} disabled={proses}>Batal</button>
          <button type="submit" className="btn btn-primary" disabled={proses}>
            {proses ? <Loader2 size={16} className="kompromin-spin" aria-hidden="true" /> : <KeyRound size={16} aria-hidden="true" />}
            {proses ? 'Menyimpan...' : 'Simpan Sandi Baru'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
