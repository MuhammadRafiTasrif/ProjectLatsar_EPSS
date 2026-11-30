import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, Check, ClipboardCheck, ExternalLink, FileText, Link2, Paperclip, Pencil, Plus, Search, Trash2, Upload, X
} from 'lucide-react';
import Modal from '../components/Modal';
import SiklusCoaching from '../components/SiklusCoaching';
import { beriPesan } from '../utils/pesan';
import { formatDateIndo } from '../utils/helpers';
import { tanggalKegiatan } from '../utils/statusPembinaan';
import { reviuApi } from '../services/reviuApi';

const PERAN_OPD = ['role-produsen-opd'];
const TIPE_BUKTI = '.pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx';
const hariIni = () => new Date().toISOString().slice(0, 10);
const idBaru = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(36).slice(2)}`);

// Indikator awal diambil dari empat tahapan penyusunan Kompromin. Admin bebas mengubah atau menambah.
const INDIKATOR_AWAL = [
  'Perencanaan data: tujuan, jenis data, sumber, dan metode pengumpulan sudah ditetapkan',
  'Pengumpulan data dilakukan sesuai metode dan instrumen yang direncanakan',
  'Data sudah diperiksa (duplikasi, salah input, outlier) lalu dianalisis',
  'Data disebarluaskan beserta metadata (metodologi, definisi variabel, periode)'
];

const indikatorKosong = (nama = '') => ({ id: idBaru(), nama, terpenuhi: '', catatan: '', buktiTautan: '', buktiPath: '', buktiNama: '' });
const rekomendasiKosong = (indikatorId = '', teks = '') => ({
  id: idBaru(), teks, indikatorId, tindakLanjut: '', tanggalTindakLanjut: '', buktiTautan: '', buktiPath: '', buktiNama: '',
  verifikasi: 'menunggu', catatanVerifikasi: '', tanggalVerifikasi: ''
});

// Posisi setiap rekomendasi dalam siklus: menunggu OPD, menunggu verifikasi, perlu perbaikan, atau terverifikasi.
function posisi(r) {
  if (!r.tindakLanjut) return { kunci: 'opd', label: 'Menunggu tindak lanjut OPD' };
  if (r.verifikasi === 'diterima') return { kunci: 'terima', label: 'Terverifikasi' };
  if (r.verifikasi === 'perbaikan') return { kunci: 'ulang', label: 'Perlu perbaikan lagi' };
  return { kunci: 'tunggu', label: 'Menunggu verifikasi' };
}

// Indikator dihitung terpenuhi bila sejak awal terpenuhi, atau perbaikan terkaitnya sudah diterima.
function terpenuhiAkhir(ind, rek) {
  return ind.terpenuhi === 'ya' || rek.some((r) => r.indikatorId === ind.id && r.tindakLanjut && r.verifikasi === 'diterima');
}

function hitung(data) {
  const ind = data?.indikator || [];
  const rek = data?.rekomendasi || [];
  const indOk = ind.filter((i) => terpenuhiAkhir(i, rek)).length;
  return {
    ind: ind.length,
    indAwal: ind.filter((i) => i.terpenuhi === 'ya').length,
    indOk,
    rek: rek.length,
    rekTL: rek.filter((r) => r.tindakLanjut).length,
    rekOk: rek.filter((r) => posisi(r).kunci === 'terima').length,
    persen: ind.length ? Math.round((indOk / ind.length) * 100) : 0
  };
}

function Batang({ persen, label }) {
  return (
    <div className="rvu-batang" role="img" aria-label={label}>
      <span style={{ width: `${persen}%` }} />
    </div>
  );
}

function BuktiLihat({ r, buka, label }) {
  if (!r.buktiPath && !r.buktiTautan) return <p className="rvu-tanpa">Belum ada {label.toLowerCase()}.</p>;
  return (
    <div className="rvu-bukti-lihat">
      <span className="rvu-bukti-label">{label}</span>
      {r.buktiPath && (
        <button type="button" className="rwy-tautan" onClick={() => buka(r)}>
          <FileText size={14} aria-hidden="true" /> {r.buktiNama || 'Unduh berkas'}
        </button>
      )}
      {r.buktiTautan && (
        <a className="rwy-tautan" href={r.buktiTautan} target="_blank" rel="noreferrer noopener">
          <ExternalLink size={14} aria-hidden="true" /> Buka tautan
        </a>
      )}
    </div>
  );
}

function BuktiIsi({ r, label, ubah, unggah, mengunggah }) {
  return (
    <div className="rvu-bukti">
      <span className="form-label">{label}</span>
      {r.buktiPath ? (
        <div className="rvu-berkas">
          <Paperclip size={14} aria-hidden="true" />
          <span>{r.buktiNama || 'Berkas'}</span>
          <button type="button" className="rvu-ikon" onClick={() => ubah({ buktiPath: '', buktiNama: '' })} aria-label={`Lepas berkas ${label.toLowerCase()}`}>
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <label className={`btn btn-secondary rvu-unggah${mengunggah === r.id ? ' sibuk' : ''}`}>
          <Upload size={14} aria-hidden="true" />
          {mengunggah === r.id ? 'Mengunggah…' : 'Unggah berkas'}
          <input type="file" accept={TIPE_BUKTI} disabled={Boolean(mengunggah)}
            onChange={(e) => { unggah(r.id, e.target.files?.[0], ubah); e.target.value = ''; }} />
        </label>
      )}
      <div className="rvu-tautan-isi">
        <Link2 size={14} aria-hidden="true" />
        <input type="url" className="form-input" placeholder="atau tempel tautan Google Drive / situs"
          aria-label={`Tautan ${label.toLowerCase()}`} value={r.buktiTautan} onChange={(e) => ubah({ buktiTautan: e.target.value })} />
      </div>
    </div>
  );
}

function Pilihan({ nama, nilai, opsi, ubah, legenda }) {
  return (
    <fieldset className="rvu-status-pilih">
      <legend className="form-label">{legenda}</legend>
      {opsi.map(([id, label, kelas]) => (
        <label key={id} className={`rvu-chip ${kelas}${nilai === id ? ' terpilih' : ''}`}>
          <input type="radio" name={nama} value={id} checked={nilai === id} onChange={() => ubah(id)} />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

const TAB = [
  { id: 'indikator', judul: 'Checklist Indikator' },
  { id: 'tindak', judul: 'Tindak Lanjut OPD' },
  { id: 'verifikasi', judul: 'Verifikasi Perbaikan' }
];

const labelIndikator = (ind, rek) => {
  if (ind.terpenuhi === 'ya') return 'Terpenuhi';
  if (ind.terpenuhi === 'tidak') return terpenuhiAkhir(ind, rek) ? 'Terpenuhi setelah perbaikan' : 'Belum terpenuhi';
  return 'Belum diperiksa';
};
const kelasIndikator = (ind, rek) => (terpenuhiAkhir(ind, rek) ? 'rvu-terima' : ind.terpenuhi === 'tidak' ? 'rvu-ulang' : 'rvu-opd');

export default function Reviu({ pembinaanList = [], opdList = [], currentRole, currentUser }) {
  const bolehIsi = currentUser?.roleId === 'role-admin';
  const tampilanOpd = PERAN_OPD.includes(currentRole?.id) && currentUser?.opdId;

  const [reviu, setReviu] = useState({});
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');
  const [cari, setCari] = useState('');
  const [saring, setSaring] = useState('semua');
  const [filterOpd, setFilterOpd] = useState('ALL');
  const [bukaId, setBukaId] = useState(null);
  const [tab, setTab] = useState('indikator');
  const [form, setForm] = useState(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const [mengunggah, setMengunggah] = useState(null);

  useEffect(() => {
    let batal = false;
    reviuApi.daftar()
      .then((daftar) => { if (!batal) setReviu(Object.fromEntries(daftar.map((r) => [r.pembinaanId, r]))); })
      .catch((e) => { if (!batal) setGalat(e.message); })
      .finally(() => { if (!batal) setMemuat(false); });
    return () => { batal = true; };
  }, []);

  const selesai = useMemo(() => pembinaanList
    .filter((p) => p.status === 'Selesai')
    .filter((p) => !tampilanOpd || p.opdId === currentUser.opdId)
    .sort((a, b) => String(tanggalKegiatan(b)).localeCompare(String(tanggalKegiatan(a)))), [pembinaanList, tampilanOpd, currentUser]);

  const ringkas = useMemo(() => {
    const total = { ind: 0, indOk: 0, rek: 0, rekOk: 0 };
    const perOpd = new Map();
    selesai.forEach((p) => {
      const r = reviu[p.id];
      if (!r) return;
      const c = hitung(r);
      Object.keys(total).forEach((k) => { total[k] += c[k]; });
      const o = perOpd.get(p.opdId) || { id: p.opdId, nama: p.opdNama, ind: 0, indOk: 0 };
      o.ind += c.ind;
      o.indOk += c.indOk;
      perOpd.set(p.opdId, o);
    });
    return {
      direviu: selesai.filter((p) => reviu[p.id]).length,
      ...total,
      opd: [...perOpd.values()].filter((o) => o.ind)
        .map((o) => ({ ...o, persen: Math.round((o.indOk / o.ind) * 100) }))
        .sort((a, b) => b.persen - a.persen || a.nama.localeCompare(b.nama))
    };
  }, [selesai, reviu]);

  const kata = cari.trim().toLowerCase();
  const tampil = selesai.filter((p) => {
    if (filterOpd !== 'ALL' && p.opdId !== filterOpd) return false;
    if (saring === 'belum' && reviu[p.id]) return false;
    if (saring === 'sudah' && !reviu[p.id]) return false;
    return !kata || `${p.topik} ${p.opdNama}`.toLowerCase().includes(kata);
  });

  const item = bukaId ? pembinaanList.find((p) => p.id === bukaId) : null;
  const dataItem = item ? reviu[item.id] : null;
  const isi = form || dataItem;

  const buka = (p) => {
    setBukaId(p.id);
    setTab('indikator');
    // Admin langsung masuk formulir bila reviu belum ada, dengan indikator awal siap diperiksa.
    setForm(!reviu[p.id] && bolehIsi
      ? { tanggalReviu: hariIni(), kesimpulan: '', indikator: INDIKATOR_AWAL.map((n) => indikatorKosong(n)), rekomendasi: [] }
      : null);
  };
  const tutup = () => { if (menyimpan || mengunggah) return; setBukaId(null); setForm(null); };
  const mulaiUbah = () => setForm({
    tanggalReviu: dataItem.tanggalReviu,
    kesimpulan: dataItem.kesimpulan,
    indikator: (dataItem.indikator || []).map((r) => ({ ...indikatorKosong(), ...r })),
    rekomendasi: (dataItem.rekomendasi || []).map((r) => ({ ...rekomendasiKosong(), ...r }))
  });

  const ubahButir = (jenis, id, perubahan) => setForm((f) => ({ ...f, [jenis]: f[jenis].map((r) => (r.id === id ? { ...r, ...perubahan } : r)) }));
  const tambahButir = (jenis, baru) => setForm((f) => ({ ...f, [jenis]: [...f[jenis], baru] }));
  const hapusButir = (jenis, id) => setForm((f) => ({
    ...f,
    [jenis]: f[jenis].filter((r) => r.id !== id),
    // Rekomendasi milik indikator yang dihapus tetap disimpan, hanya kaitannya dilepas.
    ...(jenis === 'indikator' ? { rekomendasi: f.rekomendasi.map((r) => (r.indikatorId === id ? { ...r, indikatorId: '' } : r)) } : {})
  }));

  const buatRekomendasi = (ind) => {
    tambahButir('rekomendasi', rekomendasiKosong(ind.id, `Penuhi indikator: ${ind.nama}`));
    setTab('tindak');
  };

  const unggah = async (idButir, file, ubah) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { beriPesan('Ukuran berkas maksimal 5 MB.', 'galat'); return; }
    setMengunggah(idButir);
    try {
      const path = await reviuApi.unggahBukti(item.id, file);
      ubah({ buktiPath: path, buktiNama: file.name });
    } catch (e) {
      beriPesan(e.message, 'galat');
    } finally {
      setMengunggah(null);
    }
  };

  const simpan = async () => {
    const indKosong = form.indikator.findIndex((r) => !r.nama.trim());
    if (indKosong >= 0) { setTab('indikator'); beriPesan(`Indikator nomor ${indKosong + 1} belum diisi.`, 'galat'); return; }
    const rekKosong = form.rekomendasi.findIndex((r) => !r.teks.trim());
    if (rekKosong >= 0) { setTab('tindak'); beriPesan(`Rekomendasi nomor ${rekKosong + 1} belum diisi.`, 'galat'); return; }
    if (!form.indikator.length && !form.rekomendasi.length) { beriPesan('Isi minimal satu indikator atau rekomendasi.', 'galat'); return; }
    setMenyimpan(true);
    try {
      const hasil = await reviuApi.simpan({
        pembinaanId: item.id, tanggalReviu: form.tanggalReviu, kesimpulan: form.kesimpulan,
        indikator: form.indikator, rekomendasi: form.rekomendasi
      });
      setReviu((lama) => ({ ...lama, [item.id]: hasil }));
      setForm(null);
      beriPesan('Reviu tersimpan.');
    } catch (err) {
      beriPesan(err.message, 'galat');
    } finally {
      setMenyimpan(false);
    }
  };

  const hapus = async () => {
    if (!window.confirm('Hapus reviu ini beserta semua berkas buktinya?')) return;
    setMenyimpan(true);
    try {
      await reviuApi.hapus(item.id);
      setReviu((lama) => { const b = { ...lama }; delete b[item.id]; return b; });
      setMenyimpan(false);
      setBukaId(null);
      setForm(null);
      beriPesan('Reviu dihapus.');
    } catch (err) {
      setMenyimpan(false);
      beriPesan(err.message, 'galat');
    }
  };

  const bukaBukti = (r) => reviuApi.bukaBukti(item.id, r.buktiPath).catch((e) => beriPesan(e.message, 'galat'));
  const namaIndikator = (id) => isi?.indikator?.find((x) => x.id === id)?.nama;
  const h = isi ? hitung(isi) : null;
  const angkaTab = h ? { indikator: `${h.indAwal}/${h.ind} terpenuhi saat reviu`, tindak: `${h.rekTL}/${h.rek} ditindaklanjuti`, verifikasi: `${h.rekOk}/${h.rek} diterima` } : {};

  return (
    <div className="rwy rvu">
      <div className="riwayat-header-banner">
        <div className="riwayat-header-title">
          <h2>Reviu Pembinaan</h2>
          <p>Memastikan pembinaan menghasilkan perubahan yang dapat dilihat dan dibuktikan.</p>
        </div>
      </div>

      <SiklusCoaching />

      {galat && <div className="rwy-panel rvu-galat" role="alert">{galat}</div>}

      <section className="rvu-ringkas" aria-label="Ringkasan reviu">
        <div className="rwy-panel rvu-angka">
          <span className="rvu-angka-label">Sudah direviu</span>
          <strong>{memuat ? '…' : ringkas.direviu}<small> / {selesai.length}</small></strong>
          <Batang persen={selesai.length ? (ringkas.direviu / selesai.length) * 100 : 0} label={`${ringkas.direviu} dari ${selesai.length} pembinaan selesai sudah direviu`} />
          <span className="rvu-angka-sub">dari pembinaan yang sudah selesai</span>
        </div>
        <div className="rwy-panel rvu-angka rvu-angka-utama">
          <span className="rvu-angka-label">Indikator terpenuhi</span>
          <strong>{memuat ? '…' : `${ringkas.ind ? Math.round((ringkas.indOk / ringkas.ind) * 100) : 0}%`}</strong>
          <span className="rvu-angka-sub">{ringkas.indOk} dari {ringkas.ind} indikator, termasuk setelah perbaikan</span>
        </div>
        <div className="rwy-panel rvu-angka">
          <span className="rvu-angka-label">Perbaikan terverifikasi</span>
          <strong>{memuat ? '…' : ringkas.rekOk}<small> / {ringkas.rek}</small></strong>
          <span className="rvu-angka-sub">rekomendasi yang perbaikannya diterima BPS</span>
        </div>
      </section>

      {ringkas.opd.length > 0 && !tampilanOpd && (
        <section className="rwy-panel rvu-opd" aria-labelledby="rvu-opd-judul">
          <h3 id="rvu-opd-judul">Pemenuhan indikator per OPD</h3>
          <ul>
            {ringkas.opd.map((o) => (
              <li key={o.id}>
                <button type="button" className={`rvu-opd-baris${filterOpd === o.id ? ' aktif' : ''}`}
                  onClick={() => setFilterOpd(filterOpd === o.id ? 'ALL' : o.id)} aria-pressed={filterOpd === o.id}>
                  <span className="rvu-opd-nama">{o.nama}</span>
                  <Batang persen={o.persen} label={`${o.persen}% indikator terpenuhi`} />
                  <span className="rvu-opd-nilai">{o.indOk}/{o.ind}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="rwy-panel rwy-saring">
        <div className="segmented-tabs" role="tablist" aria-label="Saring reviu">
          {[['semua', 'Semua'], ['belum', 'Belum direviu'], ['sudah', 'Sudah direviu']].map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={saring === id}
              className={`segmented-tab-btn ${saring === id ? 'active' : ''}`} onClick={() => setSaring(id)}>{label}</button>
          ))}
        </div>
        <div className="rwy-saring-baris pmh-saring">
          <div className="rwy-cari">
            <Search size={18} aria-hidden="true" />
            <input type="search" className="form-input" placeholder="Cari kegiatan atau OPD" aria-label="Cari kegiatan atau OPD"
              value={cari} onChange={(e) => setCari(e.target.value)} />
            {cari && <button type="button" className="rwy-cari-hapus" onClick={() => setCari('')} aria-label="Hapus pencarian"><X size={16} aria-hidden="true" /></button>}
          </div>
          {!tampilanOpd && (
            <select className="form-select rwy-pilih" aria-label="Saring instansi" value={filterOpd} onChange={(e) => setFilterOpd(e.target.value)}>
              <option value="ALL">Semua instansi</option>
              {opdList.map((o) => <option key={o.id} value={o.id}>{o.nama}</option>)}
            </select>
          )}
        </div>
      </div>

      {tampil.length === 0 ? (
        <div className="rwy-panel empty-state">
          <div className="empty-state-icon"><ClipboardCheck size={24} aria-hidden="true" /></div>
          <p className="empty-state-title">{selesai.length ? 'Tidak ada kegiatan yang cocok' : 'Belum ada pembinaan yang selesai'}</p>
          <p className="empty-state-desc">
            {selesai.length ? 'Ubah kata kunci atau saringan di atas.' : 'Pembinaan bisa direviu setelah hasilnya dicatat di Riwayat Pembinaan.'}
          </p>
        </div>
      ) : (
        <ul className="rwy-panel rvu-daftar">
          {tampil.map((p) => {
            const r = reviu[p.id];
            const c = hitung(r);
            return (
              <li key={p.id}>
                <button type="button" className="rvu-kartu" onClick={() => buka(p)}>
                  <span className="rvu-kartu-isi">
                    <span className="rwy-judul">{p.topik}</span>
                    <span className="rwy-sub">{p.opdNama} · dibina {formatDateIndo(tanggalKegiatan(p))}</span>
                  </span>
                  {r ? (
                    <span className="rvu-kartu-status">
                      <span className="rvu-kartu-angka">Indikator {c.indOk}/{c.ind} terpenuhi</span>
                      <Batang persen={c.persen} label={`${c.persen}% indikator terpenuhi`} />
                      <span className="rwy-sub">{c.rek ? `Perbaikan ${c.rekOk}/${c.rek} terverifikasi` : `Direviu ${formatDateIndo(r.tanggalReviu)}`}</span>
                    </span>
                  ) : (
                    <span className="rvu-kartu-status">
                      <span className="rvu-lencana">{memuat ? 'Memuat…' : 'Belum direviu'}</span>
                    </span>
                  )}
                  <ArrowRight size={16} className="rvu-kartu-panah" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {item && (
        <Modal isOpen onClose={tutup} title={form ? 'Isi Reviu Pembinaan' : 'Detail Reviu Pembinaan'} className="rvu-modal">
          <div className="rvu-konteks">
            <p className="rwy-judul">{item.topik}</p>
            <p className="rwy-sub">{item.opdNama} · dibina {formatDateIndo(tanggalKegiatan(item))}</p>
          </div>

          {!isi ? (
            <p className="rvu-kosong">Pembinaan ini belum direviu. Admin BPS akan mengisinya setelah memeriksa pemenuhan indikator di OPD.</p>
          ) : (
            <>
              <div className="rvu-meta">
                {form ? (
                  <label className="rvu-meta-tgl">
                    <span className="form-label">Tanggal reviu</span>
                    <input type="date" className="form-input" required value={form.tanggalReviu}
                      onChange={(e) => setForm({ ...form, tanggalReviu: e.target.value })} />
                  </label>
                ) : (
                  <span className="rwy-sub">Direviu {formatDateIndo(isi.tanggalReviu)}</span>
                )}
                <span className="rvu-kartu-angka">Indikator terpenuhi {h.indOk}/{h.ind}</span>
              </div>

              <ol className="rvu-tahap" role="tablist" aria-label="Bagian reviu">
                {TAB.map((t, i) => (
                  <li key={t.id}>
                    <button type="button" role="tab" aria-selected={tab === t.id}
                      className={`rvu-tahap-btn${tab === t.id ? ' aktif' : ''}`} onClick={() => setTab(t.id)}>
                      <span className="rvu-tahap-no" aria-hidden="true">{i + 1}</span>
                      <span className="rvu-tahap-teks">
                        <span className="rvu-tahap-judul">{t.judul}</span>
                        <span className="rvu-tahap-angka">{angkaTab[t.id]}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>

              <div className="rvu-isi-tab" role="tabpanel">
                {tab === 'indikator' && (
                  <>
                    <p className="rvu-panduan">Periksa setiap indikator. Lampirkan <strong>Bukti Dukung</strong> untuk indikator yang sudah terpenuhi.</p>
                    {isi.indikator.length === 0 && <p className="rvu-tanpa">Belum ada indikator.</p>}
                    <ol className="rvu-rek-daftar">
                      {isi.indikator.map((ind, i) => {
                        const kelas = kelasIndikator(ind, isi.rekomendasi);
                        const adaRek = isi.rekomendasi.some((r) => r.indikatorId === ind.id);
                        const ubah = (p) => ubahButir('indikator', ind.id, p);
                        return (
                          <li key={ind.id} className={`rvu-rek-isi ${kelas}`}>
                            <div className="rvu-rek-kepala">
                              <span className="rvu-nomor" aria-hidden="true">
                                {terpenuhiAkhir(ind, isi.rekomendasi) ? <Check size={13} strokeWidth={3} /> : ind.terpenuhi === 'tidak' ? <X size={13} strokeWidth={3} /> : i + 1}
                              </span>
                              {form ? (
                                <textarea className="form-input rvu-nama" rows={2} aria-label={`Indikator ${i + 1}`} value={ind.nama} required
                                  placeholder="Tulis indikator" onChange={(e) => ubah({ nama: e.target.value })} />
                              ) : (
                                <p className="rvu-rek-teks">{ind.nama}</p>
                              )}
                              {form ? (
                                <button type="button" className="rvu-ikon" onClick={() => hapusButir('indikator', ind.id)} aria-label={`Hapus indikator ${i + 1}`}>
                                  <Trash2 size={15} aria-hidden="true" />
                                </button>
                              ) : (
                                <span className={`rvu-chip ${kelas} terpilih`}>{labelIndikator(ind, isi.rekomendasi)}</span>
                              )}
                            </div>
                            {form ? (
                              <>
                                <Pilihan nama={`ind-${ind.id}`} legenda="Hasil pemeriksaan" nilai={ind.terpenuhi} ubah={(v) => ubah({ terpenuhi: v })}
                                  opsi={[['ya', 'Terpenuhi', 'rvu-terima'], ['tidak', 'Belum terpenuhi', 'rvu-ulang']]} />
                                <div>
                                  <label className="form-label" htmlFor={`cat-${ind.id}`}>Catatan</label>
                                  <textarea id={`cat-${ind.id}`} className="form-input" rows={2} value={ind.catatan}
                                    onChange={(e) => ubah({ catatan: e.target.value })} />
                                </div>
                                <BuktiIsi r={ind} label="Bukti Dukung" ubah={ubah} unggah={unggah} mengunggah={mengunggah} />
                                {ind.terpenuhi === 'tidak' && !adaRek && (
                                  <button type="button" className="btn btn-secondary rvu-buat-rek" onClick={() => buatRekomendasi(ind)}>
                                    <Plus size={14} aria-hidden="true" /> Buat rekomendasi untuk indikator ini
                                  </button>
                                )}
                              </>
                            ) : (
                              <>
                                {ind.catatan && <p className="rvu-catatan">{ind.catatan}</p>}
                                <BuktiLihat r={ind} buka={bukaBukti} label="Bukti Dukung" />
                              </>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                    {form && (
                      <button type="button" className="btn btn-secondary rvu-tambah" onClick={() => tambahButir('indikator', indikatorKosong())}>
                        <Plus size={15} aria-hidden="true" /> Tambah indikator
                      </button>
                    )}
                  </>
                )}

                {tab === 'tindak' && (
                  <>
                    <p className="rvu-panduan">Rekomendasi BPS untuk indikator yang belum terpenuhi, dan apa yang sudah dikerjakan OPD. Lampirkan <strong>Bukti Perbaikan</strong> dari OPD.</p>
                    {isi.rekomendasi.length === 0 && (
                      <p className="rvu-tanpa">Belum ada rekomendasi.{form ? ' Tandai indikator "Belum terpenuhi" di bagian 1 lalu buat rekomendasinya, atau tambah di bawah.' : ''}</p>
                    )}
                    <ol className="rvu-rek-daftar">
                      {isi.rekomendasi.map((r, i) => {
                        const pos = posisi(r);
                        const ubah = (p) => ubahButir('rekomendasi', r.id, p);
                        return (
                          <li key={r.id} className={`rvu-rek-isi rvu-${pos.kunci}`}>
                            <div className="rvu-rek-kepala">
                              <span className="rvu-nomor">{i + 1}</span>
                              {form ? <span className="form-label rvu-rek-label">Rekomendasi</span> : <p className="rvu-rek-teks">{r.teks}</p>}
                              {form ? (
                                <button type="button" className="rvu-ikon" onClick={() => hapusButir('rekomendasi', r.id)} aria-label={`Hapus rekomendasi ${i + 1}`}>
                                  <Trash2 size={15} aria-hidden="true" />
                                </button>
                              ) : (
                                <span className={`rvu-chip rvu-${pos.kunci} terpilih`}>{pos.label}</span>
                              )}
                            </div>
                            {form ? (
                              <>
                                <textarea className="form-input" rows={2} required aria-label={`Rekomendasi ${i + 1}`} value={r.teks}
                                  placeholder="Contoh: Susun metadata kegiatan statistik" onChange={(e) => ubah({ teks: e.target.value })} />
                                <div>
                                  <label className="form-label" htmlFor={`ind-${r.id}`}>Indikator terkait</label>
                                  <select id={`ind-${r.id}`} className="form-select" value={r.indikatorId} onChange={(e) => ubah({ indikatorId: e.target.value })}>
                                    <option value="">Tidak terkait indikator tertentu</option>
                                    {form.indikator.map((x, j) => <option key={x.id} value={x.id}>{j + 1}. {x.nama || '(belum diisi)'}</option>)}
                                  </select>
                                </div>
                                <div className="rvu-dua rvu-dua-lebar">
                                  <div>
                                    <label className="form-label" htmlFor={`tl-${r.id}`}>Tindak lanjut OPD</label>
                                    <textarea id={`tl-${r.id}`} className="form-input" rows={3} value={r.tindakLanjut}
                                      placeholder="Kosongkan bila OPD belum menindaklanjuti" onChange={(e) => ubah({ tindakLanjut: e.target.value })} />
                                  </div>
                                  <div>
                                    <label className="form-label" htmlFor={`tgl-${r.id}`}>Tanggal tindak lanjut</label>
                                    <input id={`tgl-${r.id}`} type="date" className="form-input" value={r.tanggalTindakLanjut}
                                      onChange={(e) => ubah({ tanggalTindakLanjut: e.target.value })} />
                                  </div>
                                </div>
                                <BuktiIsi r={r} label="Bukti Perbaikan" ubah={ubah} unggah={unggah} mengunggah={mengunggah} />
                              </>
                            ) : (
                              <>
                                {namaIndikator(r.indikatorId) && <p className="rvu-terkait">Indikator: {namaIndikator(r.indikatorId)}</p>}
                                <div className="rvu-blok">
                                  <span>Tindak lanjut OPD{r.tanggalTindakLanjut ? ` · ${formatDateIndo(r.tanggalTindakLanjut)}` : ''}</span>
                                  <p>{r.tindakLanjut || 'OPD belum menindaklanjuti rekomendasi ini.'}</p>
                                </div>
                                <BuktiLihat r={r} buka={bukaBukti} label="Bukti Perbaikan" />
                              </>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                    {form && (
                      <button type="button" className="btn btn-secondary rvu-tambah" onClick={() => tambahButir('rekomendasi', rekomendasiKosong())}>
                        <Plus size={15} aria-hidden="true" /> Tambah rekomendasi
                      </button>
                    )}
                  </>
                )}

                {tab === 'verifikasi' && (
                  <>
                    <p className="rvu-panduan">BPS memeriksa Bukti Perbaikan dari OPD. Perbaikan yang diterima membuat indikatornya dihitung terpenuhi.</p>
                    {isi.rekomendasi.length === 0 && <p className="rvu-tanpa">Belum ada perbaikan yang perlu diverifikasi.</p>}
                    <ol className="rvu-rek-daftar">
                      {isi.rekomendasi.map((r, i) => {
                        const pos = posisi(r);
                        const ubah = (p) => ubahButir('rekomendasi', r.id, p);
                        return (
                          <li key={r.id} className={`rvu-rek-isi rvu-${pos.kunci}`}>
                            <div className="rvu-rek-kepala">
                              <span className="rvu-nomor">{i + 1}</span>
                              <p className="rvu-rek-teks">{r.teks || '(rekomendasi belum diisi)'}</p>
                              <span className={`rvu-chip rvu-${pos.kunci} terpilih`}>{pos.label}</span>
                            </div>
                            {!r.tindakLanjut ? (
                              <p className="rvu-tanpa">Belum bisa diverifikasi karena OPD belum menindaklanjuti.{form ? ' Isi tindak lanjutnya di bagian 2.' : ''}</p>
                            ) : (
                              <>
                                <div className="rvu-blok">
                                  <span>Tindak lanjut OPD</span>
                                  <p>{r.tindakLanjut}</p>
                                </div>
                                <BuktiLihat r={r} buka={bukaBukti} label="Bukti Perbaikan" />
                                {form ? (
                                  <>
                                    <Pilihan nama={`ver-${r.id}`} legenda="Hasil verifikasi" nilai={r.verifikasi}
                                      ubah={(v) => ubah({ verifikasi: v, tanggalVerifikasi: v === 'menunggu' ? '' : (r.tanggalVerifikasi || hariIni()) })}
                                      opsi={[['menunggu', 'Belum diperiksa', 'rvu-tunggu'], ['diterima', 'Diterima', 'rvu-terima'], ['perbaikan', 'Perlu perbaikan lagi', 'rvu-ulang']]} />
                                    {r.verifikasi !== 'menunggu' && (
                                      <div className="rvu-dua rvu-dua-lebar">
                                        <div>
                                          <label className="form-label" htmlFor={`cv-${r.id}`}>Catatan verifikasi</label>
                                          <textarea id={`cv-${r.id}`} className="form-input" rows={2} value={r.catatanVerifikasi}
                                            onChange={(e) => ubah({ catatanVerifikasi: e.target.value })} />
                                        </div>
                                        <div>
                                          <label className="form-label" htmlFor={`tv-${r.id}`}>Tanggal verifikasi</label>
                                          <input id={`tv-${r.id}`} type="date" className="form-input" value={r.tanggalVerifikasi}
                                            onChange={(e) => ubah({ tanggalVerifikasi: e.target.value })} />
                                        </div>
                                      </div>
                                    )}
                                  </>
                                ) : r.verifikasi !== 'menunggu' && (
                                  <div className={`rvu-blok rvu-blok-ver rvu-${pos.kunci}`}>
                                    <span>Hasil verifikasi{r.tanggalVerifikasi ? ` · ${formatDateIndo(r.tanggalVerifikasi)}` : ''}</span>
                                    <p>{r.catatanVerifikasi || pos.label}</p>
                                  </div>
                                )}
                              </>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                    {form ? (
                      <div className="form-group">
                        <label className="form-label" htmlFor="rvu-kesimpulan">Kesimpulan reviu <span className="rvu-opsional">(opsional)</span></label>
                        <textarea id="rvu-kesimpulan" className="form-input" rows={3} value={form.kesimpulan}
                          onChange={(e) => setForm({ ...form, kesimpulan: e.target.value })} />
                      </div>
                    ) : isi.kesimpulan && (
                      <div className="rvu-kesimpulan"><span>Kesimpulan</span><p>{isi.kesimpulan}</p></div>
                    )}
                  </>
                )}
              </div>

              {form ? (
                <div className="rvu-aksi">
                  <button type="button" className="btn btn-secondary" onClick={() => (dataItem ? setForm(null) : tutup())} disabled={menyimpan}>Batal</button>
                  <button type="button" className="btn btn-primary" onClick={simpan} disabled={menyimpan || Boolean(mengunggah)}>
                    {menyimpan ? 'Menyimpan…' : 'Simpan reviu'}
                  </button>
                </div>
              ) : bolehIsi && (
                <div className="rvu-aksi">
                  <button type="button" className="btn btn-secondary rvu-hapus" onClick={hapus} disabled={menyimpan}>
                    <Trash2 size={15} aria-hidden="true" /> Hapus reviu
                  </button>
                  <button type="button" className="btn btn-primary" onClick={mulaiUbah}>
                    <Pencil size={15} aria-hidden="true" /> Ubah reviu
                  </button>
                </div>
              )}
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
