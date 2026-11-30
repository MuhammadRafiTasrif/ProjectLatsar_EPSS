import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, ClipboardCheck, ExternalLink, FileText, Link2, Paperclip, Pencil, Plus, Search, Trash2, Upload, X
} from 'lucide-react';
import Modal from '../components/Modal';
import { beriPesan } from '../utils/pesan';
import { formatDateIndo } from '../utils/helpers';
import { tanggalKegiatan } from '../utils/statusPembinaan';
import { reviuApi } from '../services/reviuApi';

const STATUS = [
  { id: 'belum', label: 'Belum ditindaklanjuti' },
  { id: 'berjalan', label: 'Sedang berjalan' },
  { id: 'selesai', label: 'Selesai' }
];
const labelStatus = (s) => STATUS.find((x) => x.id === s)?.label || STATUS[0].label;
const PERAN_OPD = ['role-produsen-opd'];
const TIPE_BUKTI = '.pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx';
const hariIni = () => new Date().toISOString().slice(0, 10);

let nomorBaru = 0;
const rekomendasiKosong = () => ({
  id: `baru-${Date.now()}-${nomorBaru++}`, teks: '', sebelum: '', sesudah: '', status: 'belum',
  buktiTautan: '', buktiPath: '', buktiNama: ''
});

function hitung(rek = []) {
  const selesai = rek.filter((r) => r.status === 'selesai').length;
  return { total: rek.length, selesai, persen: rek.length ? Math.round((selesai / rek.length) * 100) : 0 };
}

function Batang({ persen, label }) {
  return (
    <div className="rvu-batang" role="img" aria-label={label}>
      <span style={{ width: `${persen}%` }} />
    </div>
  );
}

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
    const semuaRek = selesai.flatMap((p) => reviu[p.id]?.rekomendasi || []);
    const perOpd = new Map();
    selesai.forEach((p) => {
      const rek = reviu[p.id]?.rekomendasi;
      if (!rek?.length) return;
      const o = perOpd.get(p.opdId) || { id: p.opdId, nama: p.opdNama, rek: [] };
      o.rek.push(...rek);
      perOpd.set(p.opdId, o);
    });
    return {
      direviu: selesai.filter((p) => reviu[p.id]).length,
      rek: hitung(semuaRek),
      opd: [...perOpd.values()].map((o) => ({ ...o, ...hitung(o.rek) })).sort((a, b) => b.persen - a.persen || a.nama.localeCompare(b.nama))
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

  const buka = (p) => {
    setBukaId(p.id);
    const r = reviu[p.id];
    // Admin langsung masuk formulir bila reviu belum ada.
    setForm(!r && bolehIsi ? { tanggalReviu: hariIni(), kesimpulan: '', rekomendasi: [rekomendasiKosong()] } : null);
  };
  const tutup = () => { if (menyimpan || mengunggah) return; setBukaId(null); setForm(null); };
  const mulaiUbah = () => setForm({
    tanggalReviu: dataItem.tanggalReviu, kesimpulan: dataItem.kesimpulan,
    rekomendasi: dataItem.rekomendasi.length ? dataItem.rekomendasi.map((r) => ({ ...r })) : [rekomendasiKosong()]
  });

  const ubahRek = (id, perubahan) => setForm((f) => ({ ...f, rekomendasi: f.rekomendasi.map((r) => (r.id === id ? { ...r, ...perubahan } : r)) }));
  const tambahRek = () => setForm((f) => ({ ...f, rekomendasi: [...f.rekomendasi, rekomendasiKosong()] }));
  const hapusRek = (id) => setForm((f) => ({ ...f, rekomendasi: f.rekomendasi.filter((r) => r.id !== id) }));

  const unggah = async (rek, file) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { beriPesan('Ukuran berkas maksimal 5 MB.', 'galat'); return; }
    setMengunggah(rek.id);
    try {
      const path = await reviuApi.unggahBukti(item.id, file);
      ubahRek(rek.id, { buktiPath: path, buktiNama: file.name });
    } catch (e) {
      beriPesan(e.message, 'galat');
    } finally {
      setMengunggah(null);
    }
  };

  const simpan = async (e) => {
    e.preventDefault();
    const kosong = form.rekomendasi.findIndex((r) => !r.teks.trim());
    if (kosong >= 0) { beriPesan(`Rekomendasi nomor ${kosong + 1} belum diisi.`, 'galat'); return; }
    setMenyimpan(true);
    try {
      const hasil = await reviuApi.simpan({
        pembinaanId: item.id,
        tanggalReviu: form.tanggalReviu,
        kesimpulan: form.kesimpulan,
        rekomendasi: form.rekomendasi.map((r) => (String(r.id).startsWith('baru-') ? { ...r, id: '' } : r))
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

  return (
    <div className="rwy rvu">
      <div className="riwayat-header-banner">
        <div className="riwayat-header-title">
          <h2>Reviu Pembinaan</h2>
          <p>Memastikan pembinaan menghasilkan perubahan yang dapat dilihat dan dibuktikan.</p>
        </div>
      </div>

      {galat && <div className="rwy-panel rvu-galat" role="alert">{galat}</div>}

      <section className="rvu-ringkas" aria-label="Ringkasan reviu">
        <div className="rwy-panel rvu-angka">
          <span className="rvu-angka-label">Pembinaan selesai</span>
          <strong>{selesai.length}</strong>
          <span className="rvu-angka-sub">kegiatan yang bisa direviu</span>
        </div>
        <div className="rwy-panel rvu-angka">
          <span className="rvu-angka-label">Sudah direviu</span>
          <strong>{memuat ? '…' : ringkas.direviu}<small> / {selesai.length}</small></strong>
          <Batang persen={selesai.length ? (ringkas.direviu / selesai.length) * 100 : 0} label={`${ringkas.direviu} dari ${selesai.length} sudah direviu`} />
        </div>
        <div className="rwy-panel rvu-angka rvu-angka-utama">
          <span className="rvu-angka-label">Rekomendasi ditindaklanjuti</span>
          <strong>{memuat ? '…' : `${ringkas.rek.persen}%`}</strong>
          <span className="rvu-angka-sub">{ringkas.rek.selesai} dari {ringkas.rek.total} rekomendasi selesai</span>
        </div>
      </section>

      {ringkas.opd.length > 0 && !tampilanOpd && (
        <section className="rwy-panel rvu-opd" aria-labelledby="rvu-opd-judul">
          <h3 id="rvu-opd-judul">Tindak lanjut per OPD</h3>
          <ul>
            {ringkas.opd.map((o) => (
              <li key={o.id}>
                <button type="button" className={`rvu-opd-baris${filterOpd === o.id ? ' aktif' : ''}`}
                  onClick={() => setFilterOpd(filterOpd === o.id ? 'ALL' : o.id)} aria-pressed={filterOpd === o.id}>
                  <span className="rvu-opd-nama">{o.nama}</span>
                  <Batang persen={o.persen} label={`${o.persen}% rekomendasi selesai`} />
                  <span className="rvu-opd-nilai">{o.selesai}/{o.total}</span>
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
            const h = hitung(r?.rekomendasi);
            return (
              <li key={p.id}>
                <button type="button" className="rvu-kartu" onClick={() => buka(p)}>
                  <span className="rvu-kartu-isi">
                    <span className="rwy-judul">{p.topik}</span>
                    <span className="rwy-sub">{p.opdNama} · dibina {formatDateIndo(tanggalKegiatan(p))}</span>
                  </span>
                  {r ? (
                    <span className="rvu-kartu-status">
                      <span className="rvu-kartu-angka">{h.selesai}/{h.total} selesai</span>
                      <Batang persen={h.persen} label={`${h.persen}% rekomendasi selesai`} />
                      <span className="rwy-sub">Direviu {formatDateIndo(r.tanggalReviu)}</span>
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
        <Modal isOpen onClose={tutup} title={form ? 'Isi Reviu Pembinaan' : 'Reviu Pembinaan'} className="rvu-modal">
          <div className="rvu-konteks">
            <p className="rwy-judul">{item.topik}</p>
            <p className="rwy-sub">{item.opdNama} · dibina {formatDateIndo(tanggalKegiatan(item))}</p>
            {item.catatanBps && <p className="rvu-konteks-catatan"><strong>Catatan BPS saat pembinaan:</strong> {item.catatanBps}</p>}
          </div>

          {form ? (
            <form onSubmit={simpan} className="rvu-form">
              <div className="form-group rvu-tanggal">
                <label className="form-label" htmlFor="rvu-tgl">Tanggal reviu</label>
                <input id="rvu-tgl" type="date" className="form-input" required value={form.tanggalReviu}
                  onChange={(e) => setForm({ ...form, tanggalReviu: e.target.value })} />
              </div>

              <ol className="rvu-rek-daftar">
                {form.rekomendasi.map((r, i) => (
                  <li key={r.id} className={`rvu-rek-isi rvu-${r.status}`}>
                    <div className="rvu-rek-kepala">
                      <span className="rvu-nomor">{i + 1}</span>
                      <label className="form-label" htmlFor={`rek-${r.id}`}>Rekomendasi</label>
                      {form.rekomendasi.length > 1 && (
                        <button type="button" className="rvu-ikon" onClick={() => hapusRek(r.id)} aria-label={`Hapus rekomendasi ${i + 1}`}>
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <textarea id={`rek-${r.id}`} className="form-input" rows={2} required placeholder="Contoh: Susun metadata kegiatan statistik"
                      value={r.teks} onChange={(e) => ubahRek(r.id, { teks: e.target.value })} />
                    <div className="rvu-dua">
                      <div>
                        <label className="form-label" htmlFor={`seb-${r.id}`}>Kondisi sebelum</label>
                        <textarea id={`seb-${r.id}`} className="form-input" rows={2} value={r.sebelum}
                          onChange={(e) => ubahRek(r.id, { sebelum: e.target.value })} />
                      </div>
                      <div>
                        <label className="form-label" htmlFor={`ses-${r.id}`}>Kondisi sesudah</label>
                        <textarea id={`ses-${r.id}`} className="form-input" rows={2} value={r.sesudah}
                          onChange={(e) => ubahRek(r.id, { sesudah: e.target.value })} />
                      </div>
                    </div>
                    <fieldset className="rvu-status-pilih">
                      <legend className="form-label">Status tindak lanjut</legend>
                      {STATUS.map((s) => (
                        <label key={s.id} className={`rvu-chip rvu-${s.id}${r.status === s.id ? ' terpilih' : ''}`}>
                          <input type="radio" name={`status-${r.id}`} value={s.id} checked={r.status === s.id}
                            onChange={() => ubahRek(r.id, { status: s.id })} />
                          {s.label}
                        </label>
                      ))}
                    </fieldset>
                    <div className="rvu-bukti">
                      <span className="form-label">Bukti perubahan</span>
                      {r.buktiPath ? (
                        <div className="rvu-berkas">
                          <Paperclip size={14} aria-hidden="true" />
                          <span>{r.buktiNama || 'Berkas bukti'}</span>
                          <button type="button" className="rvu-ikon" onClick={() => ubahRek(r.id, { buktiPath: '', buktiNama: '' })} aria-label="Lepas berkas bukti">
                            <X size={14} aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <label className={`btn btn-secondary rvu-unggah${mengunggah === r.id ? ' sibuk' : ''}`}>
                          <Upload size={14} aria-hidden="true" />
                          {mengunggah === r.id ? 'Mengunggah…' : 'Unggah berkas'}
                          <input type="file" accept={TIPE_BUKTI} disabled={Boolean(mengunggah)}
                            onChange={(e) => { unggah(r, e.target.files?.[0]); e.target.value = ''; }} />
                        </label>
                      )}
                      <div className="rvu-tautan-isi">
                        <Link2 size={14} aria-hidden="true" />
                        <input type="url" className="form-input" placeholder="atau tempel tautan, mis. https://pasamankab.go.id/…"
                          aria-label={`Tautan bukti rekomendasi ${i + 1}`} value={r.buktiTautan}
                          onChange={(e) => ubahRek(r.id, { buktiTautan: e.target.value })} />
                      </div>
                      <p className="rvu-petunjuk">PDF, gambar, Word, atau Excel, maksimal 5 MB.</p>
                    </div>
                  </li>
                ))}
              </ol>
              <button type="button" className="btn btn-secondary rvu-tambah" onClick={tambahRek}>
                <Plus size={15} aria-hidden="true" /> Tambah rekomendasi
              </button>

              <div className="form-group">
                <label className="form-label" htmlFor="rvu-kesimpulan">Kesimpulan reviu <span className="rvu-opsional">(opsional)</span></label>
                <textarea id="rvu-kesimpulan" className="form-input" rows={3} value={form.kesimpulan}
                  onChange={(e) => setForm({ ...form, kesimpulan: e.target.value })} />
              </div>

              <div className="modal-actions rvu-aksi">
                <button type="button" className="btn btn-secondary" onClick={() => (dataItem ? setForm(null) : tutup())} disabled={menyimpan}>Batal</button>
                <button type="submit" className="btn btn-primary" disabled={menyimpan || Boolean(mengunggah)}>
                  {menyimpan ? 'Menyimpan…' : 'Simpan reviu'}
                </button>
              </div>
            </form>
          ) : dataItem ? (
            <div className="rvu-lihat">
              <div className="rvu-lihat-kepala">
                <span className="rwy-sub">Direviu {formatDateIndo(dataItem.tanggalReviu)}</span>
                {(() => {
                  const h = hitung(dataItem.rekomendasi);
                  return <span className="rvu-kartu-angka">{h.selesai} dari {h.total} rekomendasi selesai</span>;
                })()}
              </div>
              <ol className="rvu-rek-daftar">
                {dataItem.rekomendasi.map((r, i) => (
                  <li key={r.id} className={`rvu-rek-lihat rvu-${r.status}`}>
                    <div className="rvu-rek-kepala">
                      <span className="rvu-nomor">{i + 1}</span>
                      <p className="rvu-rek-teks">{r.teks}</p>
                      <span className={`rvu-chip rvu-${r.status} terpilih`}>{labelStatus(r.status)}</span>
                    </div>
                    {(r.sebelum || r.sesudah) && (
                      <div className="rvu-banding">
                        <div><span>Sebelum</span><p>{r.sebelum || '-'}</p></div>
                        <ArrowRight size={16} className="rvu-banding-panah" aria-hidden="true" />
                        <div><span>Sesudah</span><p>{r.sesudah || '-'}</p></div>
                      </div>
                    )}
                    {(r.buktiPath || r.buktiTautan) && (
                      <div className="rvu-bukti-lihat">
                        {r.buktiPath && (
                          <button type="button" className="rwy-tautan" onClick={() => bukaBukti(r)}>
                            <FileText size={14} aria-hidden="true" /> {r.buktiNama || 'Unduh bukti'}
                          </button>
                        )}
                        {r.buktiTautan && (
                          <a className="rwy-tautan" href={r.buktiTautan} target="_blank" rel="noreferrer noopener">
                            <ExternalLink size={14} aria-hidden="true" /> Buka tautan bukti
                          </a>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ol>
              {dataItem.kesimpulan && (
                <div className="rvu-kesimpulan"><span>Kesimpulan</span><p>{dataItem.kesimpulan}</p></div>
              )}
              {bolehIsi && (
                <div className="modal-actions rvu-aksi">
                  <button type="button" className="btn btn-secondary rvu-hapus" onClick={hapus} disabled={menyimpan}>
                    <Trash2 size={15} aria-hidden="true" /> Hapus reviu
                  </button>
                  <button type="button" className="btn btn-primary" onClick={mulaiUbah}>
                    <Pencil size={15} aria-hidden="true" /> Ubah reviu
                  </button>
                </div>
              )}
            </div>
          ) : (
            <p className="rvu-kosong">Pembinaan ini belum direviu. Admin BPS akan mengisinya setelah memeriksa tindak lanjut di OPD.</p>
          )}
        </Modal>
      )}
    </div>
  );
}
