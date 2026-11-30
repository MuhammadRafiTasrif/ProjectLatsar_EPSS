import React, { useEffect, useMemo, useState } from 'react';
import { MessageSquareText, Search, Send, Star, Trash2, X, CornerDownRight, Pencil } from 'lucide-react';
import { beriPesan } from '../utils/pesan';
import { formatDateIndo } from '../utils/helpers';
import { feedbackApi } from '../services/feedbackApi';

const PERAN_OPD = ['role-produsen-opd', 'role-walidata-opd'];
const KATEGORI = [
  { id: 'pembinaan', label: 'Layanan pembinaan' },
  { id: 'aplikasi', label: 'Aplikasi SIMPONITAS' },
  { id: 'data', label: 'Data & Kompromin' },
  { id: 'lainnya', label: 'Lainnya' }
];
const labelKategori = (id) => KATEGORI.find((k) => k.id === id)?.label || 'Lainnya';
const ARTI_BINTANG = ['', 'Sangat kurang', 'Kurang', 'Cukup', 'Baik', 'Sangat baik'];
const MAKS_PESAN = 2000;

function waktuRelatif(iso) {
  const detik = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (detik < 60) return 'baru saja';
  if (detik < 3600) return `${Math.floor(detik / 60)} menit lalu`;
  if (detik < 86400) return `${Math.floor(detik / 3600)} jam lalu`;
  if (detik < 7 * 86400) return `${Math.floor(detik / 86400)} hari lalu`;
  return formatDateIndo(iso);
}

// Singkatan nama OPD untuk avatar, tanpa kata umum seperti "Dinas" atau "dan".
function inisial(nama) {
  const umum = new Set(['dinas', 'badan', 'kantor', 'dan', 'serta', 'kabupaten', 'kab.', 'pasaman', 'sekretariat']);
  const kata = String(nama).split(/\s+/).filter((k) => k && !umum.has(k.toLowerCase()));
  return (kata.slice(0, 2).map((k) => k[0]).join('') || String(nama).slice(0, 2)).toUpperCase();
}

function Bintang({ nilai, ukuran = 16 }) {
  return (
    <span className="fdb-bintang" role="img" aria-label={`${nilai} dari 5 bintang`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={ukuran} aria-hidden="true" className={n <= Math.round(nilai) ? 'isi' : ''} />
      ))}
    </span>
  );
}

function PilihBintang({ nilai, onPilih }) {
  const [sorot, setSorot] = useState(0);
  const tampil = sorot || nilai;
  return (
    <fieldset className="fdb-pilih-bintang">
      <legend className="form-label">Penilaian Anda</legend>
      <div className="fdb-pilih-baris" onMouseLeave={() => setSorot(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={`fdb-pilih-satu${n <= tampil ? ' isi' : ''}`} onMouseEnter={() => setSorot(n)}>
            <input type="radio" name="fdb-rating" value={n} checked={nilai === n} onChange={() => onPilih(n)} />
            <Star size={30} aria-hidden="true" />
            <span className="sr-only">{n} bintang, {ARTI_BINTANG[n]}</span>
          </label>
        ))}
        <span className="fdb-arti" aria-hidden="true">{tampil ? ARTI_BINTANG[tampil] : 'Pilih bintang'}</span>
      </div>
    </fieldset>
  );
}

function FormFeedback({ namaOpd, onTerkirim }) {
  const [rating, setRating] = useState(0);
  const [kategori, setKategori] = useState('pembinaan');
  const [pesan, setPesan] = useState('');
  const [mengirim, setMengirim] = useState(false);

  const kirim = async (e) => {
    e.preventDefault();
    if (!rating) { beriPesan('Pilih penilaian bintang dulu.', 'galat'); return; }
    if (pesan.trim().length < 10) { beriPesan('Tulis feedback minimal 10 karakter.', 'galat'); return; }
    setMengirim(true);
    try {
      const baru = await feedbackApi.kirim({ rating, kategori, pesan });
      onTerkirim(baru);
      setRating(0);
      setPesan('');
      beriPesan('Terima kasih, feedback Anda sudah terkirim.');
    } catch (err) {
      beriPesan(err.message, 'galat');
    } finally {
      setMengirim(false);
    }
  };

  return (
    <form className="rwy-panel fdb-form" onSubmit={kirim}>
      <div className="fdb-form-kepala">
        <h3>Tulis feedback</h3>
        <p>Dikirim atas nama <strong>{namaOpd}</strong> dan tampil untuk semua pengunjung.</p>
      </div>
      <PilihBintang nilai={rating} onPilih={setRating} />
      <fieldset className="fdb-topik">
        <legend className="form-label">Topik</legend>
        <div className="fdb-chip-baris">
          {KATEGORI.map((k) => (
            <label key={k.id} className={`fdb-chip${kategori === k.id ? ' aktif' : ''}`}>
              <input type="radio" name="fdb-kategori" value={k.id} checked={kategori === k.id} onChange={() => setKategori(k.id)} />
              {k.label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="fdb-pesan">
        <span className="form-label">Pesan</span>
        <textarea className="form-input" rows={4} maxLength={MAKS_PESAN} value={pesan} onChange={(e) => setPesan(e.target.value)}
          placeholder="Apa yang sudah membantu, apa yang perlu diperbaiki?" />
        <span className="fdb-hitung">{pesan.length}/{MAKS_PESAN}</span>
      </label>
      <button type="submit" className="btn btn-primary fdb-kirim" disabled={mengirim}>
        <Send size={16} aria-hidden="true" /> {mengirim ? 'Mengirim…' : 'Kirim feedback'}
      </button>
    </form>
  );
}

function KartuFeedback({ f, admin, onUbah, onHapus }) {
  const [menanggapi, setMenanggapi] = useState(false);
  const [balasan, setBalasan] = useState(f.balasan);
  const [sibuk, setSibuk] = useState(false);

  const simpanBalasan = async () => {
    setSibuk(true);
    try {
      onUbah(await feedbackApi.balas(f.id, balasan));
      setMenanggapi(false);
      beriPesan(balasan.trim() ? 'Tanggapan tersimpan.' : 'Tanggapan dihapus.');
    } catch (e) {
      beriPesan(e.message, 'galat');
    } finally {
      setSibuk(false);
    }
  };

  const hapus = async () => {
    if (!window.confirm('Hapus feedback ini?')) return;
    setSibuk(true);
    try {
      await feedbackApi.hapus(f.id);
      onHapus(f.id);
      beriPesan('Feedback dihapus.');
    } catch (e) {
      setSibuk(false);
      beriPesan(e.message, 'galat');
    }
  };

  return (
    <li className="fdb-kartu">
      <span className="fdb-avatar" aria-hidden="true">{inisial(f.opdNama)}</span>
      <div className="fdb-kartu-isi">
        <div className="fdb-kartu-kepala">
          <span className="fdb-opd">{f.opdNama}</span>
          {f.milikSaya && <span className="fdb-anda">Anda</span>}
          <time className="fdb-waktu" dateTime={f.dibuatPada} title={formatDateIndo(f.dibuatPada)}>{waktuRelatif(f.dibuatPada)}</time>
        </div>
        <div className="fdb-kartu-meta">
          <Bintang nilai={f.rating} ukuran={15} />
          <span className="fdb-tag">{labelKategori(f.kategori)}</span>
        </div>
        <p className="fdb-teks">{f.pesan}</p>

        {f.balasan && !menanggapi && (
          <div className="fdb-balasan">
            <span className="fdb-balasan-kepala"><CornerDownRight size={14} aria-hidden="true" /> Tanggapan BPS Kabupaten Pasaman
              {f.dibalasPada && <time dateTime={f.dibalasPada}> · {waktuRelatif(f.dibalasPada)}</time>}</span>
            <p>{f.balasan}</p>
          </div>
        )}

        {menanggapi && (
          <div className="fdb-tanggap">
            <textarea className="form-input" rows={3} maxLength={MAKS_PESAN} value={balasan} autoFocus
              aria-label="Tanggapan BPS" placeholder="Tulis tanggapan untuk OPD ini" onChange={(e) => setBalasan(e.target.value)} />
            <div className="fdb-aksi">
              <button type="button" className="btn btn-primary" onClick={simpanBalasan} disabled={sibuk}>{sibuk ? 'Menyimpan…' : 'Simpan tanggapan'}</button>
              <button type="button" className="btn btn-secondary" onClick={() => { setMenanggapi(false); setBalasan(f.balasan); }} disabled={sibuk}>Batal</button>
            </div>
          </div>
        )}

        {(admin || f.milikSaya) && !menanggapi && (
          <div className="fdb-aksi">
            {admin && (
              <button type="button" className="fdb-tombol-teks" onClick={() => { setBalasan(f.balasan); setMenanggapi(true); }}>
                <Pencil size={14} aria-hidden="true" /> {f.balasan ? 'Ubah tanggapan' : 'Tanggapi'}
              </button>
            )}
            <button type="button" className="fdb-tombol-teks fdb-hapus" onClick={hapus} disabled={sibuk}>
              <Trash2 size={14} aria-hidden="true" /> Hapus
            </button>
          </div>
        )}
      </div>
    </li>
  );
}

export default function Feedback({ currentUser, currentRole, opdList = [] }) {
  const [daftar, setDaftar] = useState([]);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');
  const [kategori, setKategori] = useState('semua');
  const [bintang, setBintang] = useState(0);
  const [urut, setUrut] = useState('baru');
  const [cari, setCari] = useState('');

  const roleId = currentUser?.roleId || currentRole?.id;
  const admin = roleId === 'role-admin';
  const namaOpd = opdList.find((o) => o.id === currentUser?.opdId)?.nama;
  const bolehKirim = PERAN_OPD.includes(roleId) && Boolean(currentUser?.opdId);

  useEffect(() => {
    let batal = false;
    feedbackApi.daftar()
      .then((d) => { if (!batal) setDaftar(d); })
      .catch((e) => { if (!batal) setGalat(e.message); })
      .finally(() => { if (!batal) setMemuat(false); });
    return () => { batal = true; };
  }, []);

  const ringkas = useMemo(() => {
    const sebaran = [0, 0, 0, 0, 0, 0];
    daftar.forEach((f) => { sebaran[f.rating] += 1; });
    const total = daftar.length;
    const rata = total ? daftar.reduce((s, f) => s + f.rating, 0) / total : 0;
    return {
      total,
      rata,
      sebaran,
      opd: new Set(daftar.map((f) => f.opdId)).size,
      ditanggapi: daftar.filter((f) => f.balasan).length
    };
  }, [daftar]);

  const tampil = useMemo(() => {
    const kunci = cari.trim().toLowerCase();
    const hasil = daftar.filter((f) =>
      (kategori === 'semua' || f.kategori === kategori) &&
      (!bintang || f.rating === bintang) &&
      (!kunci || f.pesan.toLowerCase().includes(kunci) || f.opdNama.toLowerCase().includes(kunci)));
    if (urut === 'tinggi') return [...hasil].sort((a, b) => b.rating - a.rating || b.dibuatPada.localeCompare(a.dibuatPada));
    if (urut === 'rendah') return [...hasil].sort((a, b) => a.rating - b.rating || b.dibuatPada.localeCompare(a.dibuatPada));
    return hasil;
  }, [daftar, kategori, bintang, urut, cari]);

  const ubah = (baru) => setDaftar((d) => d.map((f) => (f.id === baru.id ? baru : f)));
  const hapus = (id) => setDaftar((d) => d.filter((f) => f.id !== id));
  const adaSaringan = kategori !== 'semua' || bintang || cari;

  return (
    <div className="rwy fdb">
      <div className="riwayat-header-banner">
        <div className="riwayat-header-title">
          <h2>Feedback OPD</h2>
          <p>Penilaian dan masukan OPD untuk layanan pembinaan statistik sektoral BPS Kabupaten Pasaman.</p>
        </div>
      </div>

      {galat && <div className="rwy-panel rvu-galat" role="alert">{galat}</div>}

      <div className={`fdb-atas${bolehKirim ? '' : ' fdb-atas-tunggal'}`}>
        <section className="rwy-panel fdb-ringkas" aria-label="Ringkasan penilaian">
          <div className="fdb-skor">
            <strong>{memuat ? '…' : ringkas.rata.toFixed(1).replace('.', ',')}</strong>
            <Bintang nilai={ringkas.rata} ukuran={18} />
            <span>{ringkas.total} feedback dari {ringkas.opd} OPD</span>
          </div>
          <ul className="fdb-sebaran">
            {[5, 4, 3, 2, 1].map((n) => {
              const jml = ringkas.sebaran[n];
              const persen = ringkas.total ? (jml / ringkas.total) * 100 : 0;
              return (
                <li key={n}>
                  <button type="button" className={`fdb-sebaran-baris${bintang === n ? ' aktif' : ''}`} aria-pressed={bintang === n}
                    onClick={() => setBintang(bintang === n ? 0 : n)} title={`Tampilkan feedback ${n} bintang`}>
                    <span className="fdb-sebaran-n">{n} <Star size={12} aria-hidden="true" /></span>
                    <span className="fdb-sebaran-batang"><span style={{ width: `${persen}%` }} /></span>
                    <span className="fdb-sebaran-jml">{jml}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="fdb-ditanggapi">{ringkas.ditanggapi} dari {ringkas.total} sudah ditanggapi BPS</p>
        </section>

        {bolehKirim && <FormFeedback namaOpd={namaOpd || 'OPD Anda'} onTerkirim={(f) => setDaftar((d) => [f, ...d])} />}
      </div>

      {!bolehKirim && !admin && (
        <p className="fdb-catatan">Feedback ditulis oleh akun OPD. Semua orang dapat membacanya di halaman ini.</p>
      )}

      <div className="rwy-panel rwy-saring">
        <div className="segmented-tabs fdb-tab" role="tablist" aria-label="Saring topik">
          {[{ id: 'semua', label: 'Semua' }, ...KATEGORI].map((k) => (
            <button key={k.id} type="button" role="tab" aria-selected={kategori === k.id}
              className={`segmented-tab-btn ${kategori === k.id ? 'active' : ''}`} onClick={() => setKategori(k.id)}>{k.label}</button>
          ))}
        </div>
        <div className="rwy-saring-baris pmh-saring">
          <div className="rwy-cari">
            <Search size={18} aria-hidden="true" />
            <input type="search" className="form-input" placeholder="Cari isi feedback atau OPD" aria-label="Cari isi feedback atau OPD"
              value={cari} onChange={(e) => setCari(e.target.value)} />
            {cari && <button type="button" className="rwy-cari-hapus" onClick={() => setCari('')} aria-label="Hapus pencarian"><X size={16} aria-hidden="true" /></button>}
          </div>
          <select className="form-select rwy-pilih" aria-label="Urutkan" value={urut} onChange={(e) => setUrut(e.target.value)}>
            <option value="baru">Terbaru</option>
            <option value="tinggi">Penilaian tertinggi</option>
            <option value="rendah">Penilaian terendah</option>
          </select>
        </div>
        {bintang > 0 && (
          <p className="fdb-saring-aktif">
            Hanya {bintang} bintang
            <button type="button" className="fdb-tombol-teks" onClick={() => setBintang(0)}>Tampilkan semua</button>
          </p>
        )}
      </div>

      {memuat ? (
        <div className="rwy-panel fdb-muat" aria-busy="true">Memuat feedback…</div>
      ) : tampil.length === 0 ? (
        <div className="rwy-panel empty-state">
          <div className="empty-state-icon"><MessageSquareText size={24} aria-hidden="true" /></div>
          <p className="empty-state-title">{adaSaringan ? 'Tidak ada feedback yang cocok' : 'Belum ada feedback'}</p>
          <p className="empty-state-desc">
            {adaSaringan ? 'Ubah kata kunci atau saringan di atas.' : bolehKirim ? 'Jadilah OPD pertama yang memberi penilaian.' : 'Feedback dari OPD akan tampil di sini.'}
          </p>
        </div>
      ) : (
        <ul className="rwy-panel fdb-daftar">
          {tampil.map((f) => <KartuFeedback key={f.id} f={f} admin={admin} onUbah={ubah} onHapus={hapus} />)}
        </ul>
      )}
    </div>
  );
}
