import React, { useState } from 'react';
import { Building2, ChevronDown, ChevronRight, FileSpreadsheet, FolderUp, Paperclip, Search, X } from 'lucide-react';
import { api } from '../../services/aliranOpdApi';
import { BadgeStatus, Galat, Kosong, Memuat, NAMA_TW, fmtWaktu, useMuat } from './Bersama';
import { FormUnggah, KonfirmasiHapus, Penampil } from './UnggahLangsung';

export const keteranganJadwal = (a) => {
  if (a.bentuk === 'matriks') return 'Satu file per tahun';
  return a.periode === 'tahunan' ? 'Dikirim setahun sekali' : 'Dikirim setiap triwulan';
};

const cocok = (kata, ...teks) => !kata || teks.some((t) => t && String(t).toLowerCase().includes(kata));

// Daftar data dikelompokkan per instansi. Isinya data bertemplate dan file yang diunggah tanpa template.
export default function DaftarAliran({ pengguna, referensi, filter, setFilter, daftar, onBuka }) {
  const admin = pengguna.peran === 'admin';
  const [cari, setCari] = useState('');
  const [instansi, setInstansi] = useState('');
  const [terbuka, setTerbuka] = useState(() => new Set(admin ? [] : [pengguna.opdId]));
  const [versiLangsung, setVersiLangsung] = useState(0);
  const [form, setForm] = useState(false);
  const [lihat, setLihat] = useState(null);
  const [hapus, setHapus] = useState(null);
  const [pesan, setPesan] = useState('');

  const langsung = useMuat(() => api.daftarLangsung({ semua: '1' }), [versiLangsung]);
  const semuaAliran = daftar.data || [];
  const semuaLangsung = langsung.data?.daftar || [];
  const kata = cari.trim().toLowerCase();
  const tahunPilihan = [...new Set([...referensi.tahun, new Date().getFullYear()])].sort((a, b) => b - a);
  const adaTriwulanan = semuaAliran.some((a) => a.periode === 'triwulanan');

  // Susun kelompok per instansi, urut sesuai Daftar OPD.
  const kelompok = referensi.opd
    .filter((o) => (admin ? !instansi || o.id === instansi : o.id === pengguna.opdId))
    .map((o) => {
      const namaCocok = cocok(kata, o.nama);
      const aliran = semuaAliran.filter((a) => a.opdIds.includes(o.id) && (namaCocok || cocok(kata, a.nama, a.deskripsi)));
      const berkas = semuaLangsung.filter((u) => u.opdId === o.id && (namaCocok || cocok(kata, u.judul, u.namaFile, u.keterangan)));
      return { opd: o, aliran, berkas };
    })
    .filter((k) => k.aliran.length + k.berkas.length > 0);

  const jumlahTotal = kelompok.reduce((n, k) => n + k.aliran.length + k.berkas.length, 0);
  const sedangCari = Boolean(kata);
  const isTerbuka = (id) => sedangCari || kelompok.length === 1 || terbuka.has(id);
  const semuaTerbuka = kelompok.every((k) => isTerbuka(k.opd.id));

  const alihkan = (id) => setTerbuka((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  const alihkanSemua = () => setTerbuka(semuaTerbuka ? new Set() : new Set(kelompok.map((k) => k.opd.id)));
  const resetFilter = () => { setCari(''); setInstansi(''); };

  const memuatAwal = (daftar.memuat && !daftar.data) || (langsung.memuat && !langsung.data);

  return (
    <div className="adopd-tumpuk">
      <div className="adopd-panel adopd-saring">
        <div className="adopd-saring-satu">
          <div className="adopd-cari adopd-cari-besar">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              className="form-input"
              placeholder={admin ? 'Cari nama data atau instansi' : 'Cari nama data'}
              aria-label="Cari data"
              value={cari}
              onChange={(e) => setCari(e.target.value)}
            />
            {cari && (
              <button type="button" className="adopd-cari-hapus" onClick={() => setCari('')} aria-label="Hapus pencarian">
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </div>
          <select className="form-select" aria-label="Tahun" value={filter.tahun}
            onChange={(e) => setFilter((f) => ({ ...f, tahun: Number(e.target.value) }))}>
            {tahunPilihan.map((t) => <option key={t} value={t}>Tahun {t}</option>)}
          </select>
          {adaTriwulanan && (
            <select className="form-select" aria-label="Triwulan" value={filter.triwulan}
              onChange={(e) => setFilter((f) => ({ ...f, triwulan: Number(e.target.value) }))}>
              {NAMA_TW.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
            </select>
          )}
          {admin && (
            <select className="form-select" aria-label="Instansi" value={instansi} onChange={(e) => setInstansi(e.target.value)}>
              <option value="">Semua instansi</option>
              {referensi.opd.filter((o) => semuaAliran.some((a) => a.opdIds.includes(o.id)) || semuaLangsung.some((u) => u.opdId === o.id))
                .map((o) => <option key={o.id} value={o.id}>{o.nama}</option>)}
            </select>
          )}
        </div>
      </div>

      <div className="adopd-hitungan adopd-hitungan-aksi">
        <span aria-live="polite">
          {memuatAwal ? 'Memuat...' : `${jumlahTotal} data${admin ? ` dari ${kelompok.length} instansi` : ''}`}
          {(sedangCari || instansi) && (
            <> · <button type="button" className="adopd-tautan" onClick={resetFilter}>Tampilkan semua</button></>
          )}
        </span>
        <span className="adopd-hitungan-tombol">
          {admin && kelompok.length > 1 && !sedangCari && (
            <button type="button" className="adopd-tautan" onClick={alihkanSemua}>{semuaTerbuka ? 'Tutup semua' : 'Buka semua'}</button>
          )}
          <button type="button" className="btn btn-secondary" onClick={() => { setPesan(''); setForm(true); }}>
            <FolderUp size={16} aria-hidden="true" /> Unggah File Tanpa Template
          </button>
        </span>
      </div>

      {pesan && <div className="adopd-alert adopd-alert-sukses" role="status">{pesan}</div>}
      {daftar.galat && <Galat galat={daftar.galat} onUlang={daftar.muatUlang} />}
      {langsung.galat && <Galat galat={langsung.galat} onUlang={langsung.muatUlang} />}
      {memuatAwal && <Memuat teks="Memuat daftar data..." />}

      {!memuatAwal && kelompok.length === 0 && (
        <div className="adopd-panel">
          <Kosong
            ikon={sedangCari ? Search : FileSpreadsheet}
            judul={sedangCari ? `Tidak ada data yang cocok dengan "${cari.trim()}"` : 'Belum ada data'}
            deskripsi={sedangCari
              ? 'Periksa ejaan, atau hapus pencarian untuk melihat semua data.'
              : admin ? 'Buat template di tab Atur Template, atau unggah file tanpa template.' : 'Instansi Anda belum ditugaskan mengirim data. Anda tetap bisa mengunggah file tanpa template.'}
          >
            {(sedangCari || instansi) && <button type="button" className="btn btn-secondary" onClick={resetFilter}>Tampilkan semua data</button>}
          </Kosong>
        </div>
      )}

      {kelompok.map(({ opd, aliran, berkas }) => {
        const buka = isTerbuka(opd.id);
        const perluPerbaikan = !admin && aliran.filter((a) => a.statusOpd?.status === 'Perlu Perbaikan').length;
        const idIsi = `adopd-grup-${opd.id}`;
        return (
          <section key={opd.id} className={`adopd-grup ${buka ? 'adopd-grup-buka' : ''}`}>
            <h3 className="adopd-grup-judul">
              <button type="button" className="adopd-grup-tombol" aria-expanded={buka} aria-controls={idIsi}
                onClick={() => alihkan(opd.id)} disabled={sedangCari || kelompok.length === 1}>
                <Building2 size={18} aria-hidden="true" />
                <span className="adopd-grup-nama">{opd.nama}</span>
                <span className="adopd-grup-hitung">
                  {aliran.length > 0 && `${aliran.length} data`}
                  {aliran.length > 0 && berkas.length > 0 && ' · '}
                  {berkas.length > 0 && `${berkas.length} tanpa template`}
                </span>
                {perluPerbaikan > 0 && <span className="adopd-grup-tanda">{perluPerbaikan} perlu perbaikan</span>}
                {!(sedangCari || kelompok.length === 1) && (
                  <ChevronDown size={18} className="adopd-grup-panah" aria-hidden="true" />
                )}
              </button>
            </h3>

            {buka && (
              <ul id={idIsi} className="adopd-kartu-daftar">
                {aliran.map((a) => {
                  const st = a.statusOpd;
                  const perbaikan = !admin && st?.status === 'Perlu Perbaikan';
                  return (
                    <li key={a.id}>
                      <button type="button" className={`adopd-kartu ${perbaikan ? 'adopd-kartu-perbaikan' : ''}`} onClick={() => onBuka(a.id, opd.id)}>
                        <span className="adopd-kartu-ikon" aria-hidden="true"><FileSpreadsheet size={20} /></span>
                        <span className="adopd-kartu-isi">
                          <span className="adopd-kartu-nama">{a.nama}</span>
                          <span className="adopd-kartu-sub">{keteranganJadwal(a)}</span>
                          {!admin && st && (
                            <span className="adopd-kartu-status">
                              <BadgeStatus status={st.status} kecil />
                              {st.versi && <span className="adopd-kartu-sub">Terakhir dikirim {fmtWaktu(st.diunggahPada)}</span>}
                            </span>
                          )}
                        </span>
                        <ChevronRight size={18} className="adopd-kartu-panah" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
                {berkas.map((u) => (
                  <li key={u.id}>
                    <button type="button" className="adopd-kartu adopd-kartu-berkas" onClick={() => setLihat(u)}>
                      <span className="adopd-kartu-ikon" aria-hidden="true"><Paperclip size={20} /></span>
                      <span className="adopd-kartu-isi">
                        <span className="adopd-kartu-nama">{u.judul}</span>
                        <span className="adopd-kartu-sub">{[u.periodeLabel, u.tahun].filter(Boolean).join(' ') || 'Tanpa periode'}</span>
                        <span className="adopd-kartu-status">
                          <span className="adopd-label-berkas">Tanpa template</span>
                          <span className="adopd-kartu-sub">Diunggah {fmtWaktu(u.diunggahPada)}</span>
                        </span>
                      </span>
                      <ChevronRight size={18} className="adopd-kartu-panah" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}

      {form && (
        <FormUnggah
          pengguna={pengguna}
          referensi={referensi}
          tahunPilihan={tahunPilihan}
          onTutup={() => setForm(false)}
          onSelesai={(judul) => { setForm(false); setPesan(`"${judul}" tersimpan.`); setVersiLangsung((v) => v + 1); }}
        />
      )}
      {lihat && (
        <Penampil unggahan={lihat} onTutup={() => setLihat(null)} onHapus={() => { setHapus(lihat); setLihat(null); }} />
      )}
      {hapus && (
        <KonfirmasiHapus unggahan={hapus} onTutup={() => setHapus(null)}
          onSelesai={() => { setPesan(`"${hapus.judul}" dihapus.`); setHapus(null); setVersiLangsung((v) => v + 1); }} />
      )}
    </div>
  );
}
