import React, { useState } from 'react';
import { Download, FileSpreadsheet, Loader2, Search, Table2, Upload, X } from 'lucide-react';
import { api } from '../../services/aliranOpdApi';
import { BadgeStatus, Galat, Kosong, Memuat, NAMA_TW, fmtTanggal, fmtWaktu } from './Bersama';

const KUNCI_PANDUAN = 'simponitas_adopd_panduan_tutup';

const bacaPanduanTutup = () => {
  try { return localStorage.getItem(KUNCI_PANDUAN) === '1'; } catch { return false; }
};

function Panduan({ onTutup }) {
  return (
    <section className="adopd-panel adopd-panduan" aria-labelledby="adopd-panduan-judul">
      <div className="adopd-panduan-kepala">
        <h3 id="adopd-panduan-judul">Cara mengirim data</h3>
        <button type="button" className="adopd-tautan" onClick={onTutup}>Sembunyikan panduan</button>
      </div>
      <ol className="adopd-panduan-langkah">
        <li>
          <span className="adopd-panduan-nomor" aria-hidden="true">1</span>
          <div>
            <strong>Unduh template</strong>
            <p>Cari data yang ingin dikirim di daftar bawah, lalu tekan <em>Unduh Template</em>. File Excel akan tersimpan di komputer Anda.</p>
          </div>
        </li>
        <li>
          <span className="adopd-panduan-nomor" aria-hidden="true">2</span>
          <div>
            <strong>Isi di Excel</strong>
            <p>Buka file, isi angka atau data pada sheet <em>Data</em>, lalu simpan. Jangan mengubah judul kolom atau nama sheet.</p>
          </div>
        </li>
        <li>
          <span className="adopd-panduan-nomor" aria-hidden="true">3</span>
          <div>
            <strong>Unggah dan periksa</strong>
            <p>Tekan <em>Unggah File</em> pada data yang sama. Sistem langsung menunjukkan baris yang salah, atau pratinjau bila sudah benar.</p>
          </div>
        </li>
      </ol>
      <p className="adopd-teks-redup">Data Anda tidak punya template? Pakai tab <em>Unggah Tanpa Template</em>.</p>
    </section>
  );
}

const keteranganJadwal = (a) => {
  if (a.bentuk === 'matriks') return 'Satu file per tahun, perbarui dan unggah ulang setiap ada data baru';
  return a.periode === 'tahunan' ? 'Dikirim setahun sekali' : 'Dikirim setiap triwulan';
};

export default function DaftarAliran({ pengguna, referensi, filter, setFilter, daftar, onUnggah, onLihatData }) {
  const admin = pengguna.peran === 'admin';
  const [mengunduh, setMengunduh] = useState(null);
  const [galatUnduh, setGalatUnduh] = useState('');
  const [cari, setCari] = useState('');
  const [instansi, setInstansi] = useState('');
  const [panduanTutup, setPanduanTutup] = useState(bacaPanduanTutup);

  const namaOpd = new Map(referensi.opd.map((o) => [o.id, o.nama]));
  const semua = daftar.data || [];
  const kataCari = cari.trim().toLowerCase();
  const terlihat = semua
    .filter((a) => !filter.jenis || a.periode === filter.jenis)
    .filter((a) => !instansi || a.opdIds.includes(instansi))
    .filter((a) => !kataCari || [a.nama, a.kode, a.deskripsi, ...a.opdIds.map((id) => namaOpd.get(id))]
      .some((t) => t && t.toLowerCase().includes(kataCari)));
  const instansiTerpakai = referensi.opd.filter((o) => semua.some((a) => a.opdIds.includes(o.id)));
  const tahunPilihan = [...new Set([...referensi.tahun, new Date().getFullYear()])].sort((a, b) => b - a);
  const adaFilter = Boolean(kataCari || filter.jenis || instansi);

  const tutupPanduan = () => {
    setPanduanTutup(true);
    try { localStorage.setItem(KUNCI_PANDUAN, '1'); } catch { /* cukup untuk sesi ini */ }
  };
  const resetFilter = () => {
    setCari('');
    setInstansi('');
    setFilter((f) => ({ ...f, jenis: '' }));
  };

  const unduh = async (a) => {
    setGalatUnduh('');
    setMengunduh(a.id);
    try {
      await api.unduhTemplate(a.id, a.bentuk === 'matriks' ? filter.tahun : undefined);
    } catch (e) {
      setGalatUnduh(`Template ${a.nama} gagal diunduh: ${e.message}`);
    } finally {
      setMengunduh(null);
    }
  };

  return (
    <div className="adopd-tumpuk">
      {panduanTutup ? (
        <button type="button" className="adopd-tautan adopd-tampilkan-panduan" onClick={() => setPanduanTutup(false)}>
          Lihat lagi cara mengirim data
        </button>
      ) : (
        <Panduan onTutup={tutupPanduan} />
      )}

      <div className="adopd-panel adopd-saring">
        <div className="adopd-cari adopd-cari-besar">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            className="form-input"
            placeholder={admin ? 'Cari nama data, kode, atau instansi' : 'Cari nama data atau kode'}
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
        <div className="adopd-saring-pilihan">
          <div className="adopd-saring-item">
            <label htmlFor="adopd-f-tahun">Tahun laporan</label>
            <select id="adopd-f-tahun" className="form-select" value={filter.tahun}
              onChange={(e) => setFilter((f) => ({ ...f, tahun: Number(e.target.value) }))}>
              {tahunPilihan.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div className="adopd-saring-item">
            <label htmlFor="adopd-f-tw">Triwulan</label>
            <select id="adopd-f-tw" className="form-select" value={filter.triwulan}
              onChange={(e) => setFilter((f) => ({ ...f, triwulan: Number(e.target.value) }))}>
              {NAMA_TW.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
            </select>
          </div>
          <div className="adopd-saring-item">
            <label htmlFor="adopd-f-jenis">Jadwal kirim</label>
            <select id="adopd-f-jenis" className="form-select" value={filter.jenis}
              onChange={(e) => setFilter((f) => ({ ...f, jenis: e.target.value }))}>
              <option value="">Semua</option>
              <option value="triwulanan">Setiap triwulan</option>
              <option value="tahunan">Setahun sekali</option>
            </select>
          </div>
          {admin && instansiTerpakai.length > 1 && (
            <div className="adopd-saring-item adopd-saring-lebar">
              <label htmlFor="adopd-f-instansi">Instansi</label>
              <select id="adopd-f-instansi" className="form-select" value={instansi} onChange={(e) => setInstansi(e.target.value)}>
                <option value="">Semua instansi</option>
                {instansiTerpakai.map((o) => <option key={o.id} value={o.id}>{o.nama}</option>)}
              </select>
            </div>
          )}
        </div>
        <p className="adopd-teks-redup adopd-saring-catatan">
          Triwulan hanya berlaku untuk data yang dikirim setiap triwulan. Data tahunan memakai tahun laporan saja.
        </p>
      </div>

      {daftar.data && semua.length > 0 && (
        <div className="adopd-hitungan" aria-live="polite">
          <span>
            {adaFilter ? `${terlihat.length} dari ${semua.length} data` : `${semua.length} data`}
            {admin ? '' : ` untuk ${pengguna.opdNama}`}
          </span>
          {adaFilter && <button type="button" className="adopd-tautan" onClick={resetFilter}>Tampilkan semua</button>}
        </div>
      )}

      {galatUnduh && <div className="adopd-alert adopd-alert-galat" role="alert">{galatUnduh}</div>}
      {daftar.galat && <Galat galat={daftar.galat} onUlang={daftar.muatUlang} />}
      {daftar.memuat && !daftar.data && <Memuat teks="Memuat daftar data..." />}
      {daftar.data && terlihat.length === 0 && (
        <div className="adopd-panel">
          <Kosong
            ikon={adaFilter ? Search : FileSpreadsheet}
            judul={!semua.length ? 'Belum ada data yang perlu dikirim' : kataCari ? `Tidak ada data yang cocok dengan "${cari.trim()}"` : 'Tidak ada data untuk pilihan ini'}
            deskripsi={!semua.length
              ? (admin ? 'Buat template baru di tab Atur Template.' : 'Instansi Anda belum ditugaskan mengirim data. Hubungi admin BPS bila ini keliru.')
              : 'Periksa ejaan, atau hapus pencarian dan pilihan untuk melihat semua data.'}
          >
            {adaFilter && <button type="button" className="btn btn-secondary" onClick={resetFilter}>Tampilkan semua data</button>}
          </Kosong>
        </div>
      )}

      {terlihat.length > 0 && (
        <ul className="adopd-aliran-daftar" aria-busy={daftar.memuat}>
          {terlihat.map((a) => {
            const p = a.periodeTerpilih;
            const bisaUnggah = p && p.status === 'buka';
            const namaPeriodeDipilih = a.periode === 'tahunan' ? `tahun ${filter.tahun}` : `${NAMA_TW[filter.triwulan - 1]} ${filter.tahun}`;
            const alasan = !p
              ? `Pengiriman untuk ${namaPeriodeDipilih} belum dibuka oleh BPS.`
              : p.status !== 'buka' ? `Pengiriman untuk ${p.nama} sudah ditutup. Hubungi BPS bila masih perlu mengirim.` : '';
            const instansiAliran = a.opdIds.map((id) => namaOpd.get(id)).filter(Boolean);
            return (
              <li key={a.id} className="adopd-aliran-item">
                <div className="adopd-aliran-utama">
                  <h3 className="adopd-aliran-nama">{a.nama}</h3>
                  {a.deskripsi && <p className="adopd-aliran-desk">{a.deskripsi}</p>}
                  <p className="adopd-meta">
                    {keteranganJadwal(a)}
                    {p?.tenggat && p.status === 'buka' && <> · <strong>Batas kirim {fmtTanggal(p.tenggat)}</strong></>}
                  </p>
                  <p className="adopd-meta">
                    {admin && instansiAliran.length > 0 && <>{instansiAliran.join(', ')} · </>}
                    Kode {a.kode}
                  </p>
                </div>

                <div className="adopd-aliran-status">
                  {!admin && a.statusOpd && (
                    <>
                      <span className="adopd-teks-redup">Status {p ? p.nama : namaPeriodeDipilih}</span>
                      <BadgeStatus status={a.statusOpd.status} />
                      {a.statusOpd.versi && (
                        <span className="adopd-teks-redup">Terakhir dikirim {fmtWaktu(a.statusOpd.diunggahPada)}</span>
                      )}
                    </>
                  )}
                  {admin && a.rekap && p && (
                    <div className="adopd-rekap">
                      <span className="adopd-teks-redup">{p.nama}</span>
                      <span><strong>{a.rekap.terkirim}</strong> dari {a.rekap.jumlahOpd} instansi sudah mengirim</span>
                      <span className="adopd-bar" aria-hidden="true">
                        <span style={{ width: `${a.rekap.jumlahOpd ? (a.rekap.terkirim / a.rekap.jumlahOpd) * 100 : 0}%` }} />
                      </span>
                      {(a.rekap.terverifikasi > 0 || a.rekap.perluPerbaikan > 0) && (
                        <span className="adopd-teks-redup">
                          {a.rekap.terverifikasi} terverifikasi, {a.rekap.perluPerbaikan} perlu perbaikan
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {!admin && a.statusOpd?.status === 'Perlu Perbaikan' && a.statusOpd.catatan && (
                  <div className="adopd-alert adopd-alert-peringatan adopd-aliran-catatan">
                    <div><strong>BPS meminta perbaikan:</strong> {a.statusOpd.catatan} Perbaiki file lalu unggah ulang.</div>
                  </div>
                )}

                <div className="adopd-aliran-aksi">
                  <button type="button" className="btn btn-secondary" onClick={() => unduh(a)} disabled={mengunduh === a.id}>
                    {mengunduh === a.id ? <Loader2 size={16} className="kompromin-spin" aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
                    1. Unduh Template
                  </button>
                  <button type="button" className="btn btn-primary" onClick={() => onUnggah(a)} disabled={!bisaUnggah}
                    aria-describedby={!bisaUnggah ? `alasan-${a.id}` : undefined}>
                    <Upload size={16} aria-hidden="true" /> 2. Unggah File
                  </button>
                  <button type="button" className="adopd-tautan adopd-tautan-aksi" onClick={() => onLihatData(a)}>
                    <Table2 size={15} aria-hidden="true" /> Lihat tabel yang sudah terkirim
                  </button>
                </div>
                {!bisaUnggah && <p id={`alasan-${a.id}`} className="adopd-teks-redup adopd-aliran-alasan">{alasan}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
