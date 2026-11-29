import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, Inbox, Loader2, RotateCcw } from 'lucide-react';

export const NAMA_TW = ['TW I', 'TW II', 'TW III', 'TW IV'];

// Pilihan tahun: 5 tahun ke belakang sampai 1 tahun ke depan dari tahun berjalan,
// ditambah tahun lain yang sudah punya data. Urut dari yang terbaru.
export const TAHUN_MUNDUR = 5;
export const TAHUN_MAJU = 1;
export function daftarTahun(tahunAda = []) {
  const kini = new Date().getFullYear();
  const rentang = Array.from({ length: TAHUN_MUNDUR + TAHUN_MAJU + 1 }, (_, i) => kini + TAHUN_MAJU - i);
  return [...new Set([...rentang, ...tahunAda])].sort((a, b) => b - a);
}

export const fmtAngka = (n, maks = 2) =>
  typeof n === 'number' ? n.toLocaleString('id-ID', { maximumFractionDigits: maks }) : n ?? '';

export const fmtTanggal = (iso) => {
  if (!iso) return '-';
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const fmtWaktu = (iso) =>
  iso
    ? new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '-';

export const fmtUkuran = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export function fmtNilai(kolom, v) {
  if (v === null || v === undefined || v === '') return '';
  if (kolom.tipe === 'tanggal') return fmtTanggal(v);
  if (['angka', 'bulat', 'persen'].includes(kolom.tipe)) return fmtAngka(v, 4);
  return String(v);
}

export const triwulanSekarang = () => Math.floor(new Date().getMonth() / 3) + 1;

/** Memuat data async dengan status memuat/galat dan pembatalan hasil usang. */
export function useMuat(fn, deps) {
  const [state, setState] = useState({ data: null, memuat: true, galat: null });
  const urutan = useRef(0);
  const muat = useCallback(() => {
    const ke = ++urutan.current;
    setState((s) => ({ ...s, memuat: true, galat: null }));
    Promise.resolve()
      .then(fn)
      .then((data) => { if (ke === urutan.current) setState({ data, memuat: false, galat: null }); })
      .catch((e) => { if (ke === urutan.current) setState((s) => ({ ...s, memuat: false, galat: e })); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { muat(); }, [muat]);
  return { ...state, muatUlang: muat };
}

export function Memuat({ teks = 'Memuat data...' }) {
  return (
    <div className="adopd-state" role="status" aria-live="polite">
      <Loader2 size={22} className="kompromin-spin" aria-hidden="true" />
      <span>{teks}</span>
    </div>
  );
}

export function Kosong({ ikon: Ikon = Inbox, judul, deskripsi, children }) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon"><Ikon size={24} aria-hidden="true" /></div>
      <p className="empty-state-title">{judul}</p>
      {deskripsi && <p className="empty-state-desc">{deskripsi}</p>}
      {children}
    </div>
  );
}

export function Galat({ galat, onUlang }) {
  return (
    <div className="adopd-alert adopd-alert-galat" role="alert">
      <AlertTriangle size={18} aria-hidden="true" />
      <div style={{ flex: 1 }}>
        <strong>Data gagal dimuat.</strong> {galat?.message || String(galat)}
      </div>
      {onUlang && (
        <button type="button" className="btn btn-secondary adopd-btn-kecil" onClick={onUlang}>
          <RotateCcw size={14} aria-hidden="true" /> Muat ulang
        </button>
      )}
    </div>
  );
}

const KELAS_STATUS = {
  'Belum Mengirim': 'adopd-status-belum',
  'Sudah Mengirim': 'adopd-status-kirim',
  'Perlu Perbaikan': 'adopd-status-perbaikan',
  Terverifikasi: 'adopd-status-verif'
};

export function BadgeStatus({ status, kecil }) {
  return <span className={`adopd-status ${KELAS_STATUS[status] || ''} ${kecil ? 'adopd-status-kecil' : ''}`}>{status}</span>;
}

export function Paginasi({ hal, per, total, onHal, onPer, pilihanPer = [10, 25, 50, 100] }) {
  const halMaks = Math.max(1, Math.ceil(total / per));
  const dari = total ? (hal - 1) * per + 1 : 0;
  const sampai = Math.min(hal * per, total);
  return (
    <div className="adopd-paginasi">
      <span className="adopd-teks-redup">
        {dari}-{sampai} dari {total.toLocaleString('id-ID')} baris
      </span>
      <div className="adopd-paginasi-aksi">
        {onPer && (
          <label className="adopd-teks-redup adopd-per-hal">
            Per halaman
            <select className="form-select adopd-select-kecil" value={per} onChange={(e) => onPer(Number(e.target.value))}>
              {pilihanPer.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
        )}
        <button type="button" className="btn btn-secondary adopd-btn-ikon" onClick={() => onHal(hal - 1)} disabled={hal <= 1} aria-label="Halaman sebelumnya">
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <span className="adopd-halaman">{hal} / {halMaks}</span>
        <button type="button" className="btn btn-secondary adopd-btn-ikon" onClick={() => onHal(hal + 1)} disabled={hal >= halMaks} aria-label="Halaman berikutnya">
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
