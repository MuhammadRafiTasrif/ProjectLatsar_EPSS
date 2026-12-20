import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Loader2, Pencil, Plus, Save, Settings2, Trash2, X } from 'lucide-react';
import Modal from '../Modal';
import { api } from '../../services/aliranOpdApi';
import { Galat, Kosong, Memuat, useMuat } from './Bersama';
import EditorMatriks, { matriksAwal, matriksKeServer } from './EditorMatriks';
import PratinjauExcel from './PratinjauExcel';
import AmbilDariExcel from './AmbilDariExcel';

const TIPE = [
  { id: 'teks', label: 'Teks' },
  { id: 'angka', label: 'Angka desimal' },
  { id: 'bulat', label: 'Bilangan bulat' },
  { id: 'persen', label: 'Persen (0-100)' },
  { id: 'tanggal', label: 'Tanggal' },
  { id: 'pilihan', label: 'Pilihan dari daftar' }
];

const kodeDariLabel = (s) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^(\d)/, 'k_$1').slice(0, 40);

const kolomBaru = () => ({
  _id: Math.random().toString(36).slice(2),
  kode: '', label: '', tipe: 'teks', wajib: false, nilaiMin: '', nilaiMaks: '', pola: '', opsiTeks: '',
  satuan: '', contoh: '', keterangan: '', kunciUnik: false, dijumlah: false, _kodeManual: false
});

export default function KelolaAliran({ referensi, onBerubah }) {
  const hasil = useMuat(() => api.daftarAliran({ semua: 1 }).then((r) => r.aliran), []);
  const [edit, setEdit] = useState(null);
  const [hapus, setHapus] = useState(null);
  const [pesan, setPesan] = useState('');

  const selesai = (teks) => {
    setEdit(null);
    setHapus(null);
    setPesan(teks);
    hasil.muatUlang();
    onBerubah();
  };

  return (
    <div className="adopd-tumpuk">
      <div className="adopd-panel adopd-panel-tabel">
        <div className="adopd-panel-kepala">
          <div>
            <h3>Daftar Template</h3>
            <p className="adopd-teks-redup">Setiap template menentukan kolom yang diisi instansi dan seberapa sering datanya dikirim.</p>
          </div>
          <button type="button" className="btn btn-primary adopd-btn-kecil" onClick={() => { setPesan(''); setEdit({ baru: true }); }}>
            <Plus size={14} aria-hidden="true" /> Tambah Template
          </button>
        </div>
        {pesan && <div className="adopd-alert adopd-alert-sukses" role="status">{pesan}</div>}
        {hasil.galat && <Galat galat={hasil.galat} onUlang={hasil.muatUlang} />}
        {hasil.memuat && !hasil.data && <Memuat />}
        {hasil.data && hasil.data.length === 0 && (
          <Kosong ikon={Settings2} judul="Belum ada template" deskripsi="Buat template pertama: tentukan kolomnya, lalu pilih instansi yang mengisi." />
        )}
        {hasil.data && hasil.data.length > 0 && (
          <div className="table-responsive">
            <table className="custom-table adopd-tabel-rapat">
              <thead>
                <tr>
                  <th scope="col">Kode</th>
                  <th scope="col">Nama</th>
                  <th scope="col">Dikirim</th>
                  <th scope="col">Bentuk</th>
                  <th scope="col" className="adopd-angka">Instansi</th>
                  <th scope="col">Template</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="adopd-sr">Aksi</span></th>
                </tr>
              </thead>
              <tbody>
                {hasil.data.map((a) => (
                  <tr key={a.id}>
                    <td><span className="adopd-kode">{a.kode}</span></td>
                    <td>{a.nama}</td>
                    <td>{a.bentuk === 'matriks' || a.periode === 'tahunan' ? 'Setahun sekali' : 'Setiap triwulan'}</td>
                    <td>{a.bentuk === 'matriks' ? `Matriks, ${a.matriks?.variabel?.length || 0} variabel` : `Daftar, ${a.kolom.length} kolom`}</td>
                    <td className="adopd-angka">{a.opdIds.length}</td>
                    <td>v{a.versiTemplate}</td>
                    <td>{a.aktif ? 'Aktif' : <span className="adopd-teks-redup">Nonaktif</span>}</td>
                    <td>
                      <div className="adopd-aksi-baris">
                        <button type="button" className="btn btn-secondary adopd-btn-ikon" onClick={() => { setPesan(''); setEdit({ aliran: a }); }} aria-label={`Ubah ${a.nama}`}>
                          <Pencil size={15} aria-hidden="true" />
                        </button>
                        <button type="button" className="btn btn-secondary adopd-btn-ikon adopd-btn-bahaya" onClick={() => setHapus(a)} aria-label={`Hapus ${a.nama}`}>
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {edit && (
        <EditorAliran
          aliran={edit.aliran}
          referensi={referensi}
          onTutup={() => setEdit(null)}
          onTersimpan={(r) => selesai(
            r.versiNaik
              ? `${r.aliran.nama} disimpan. Struktur kolom berubah sehingga template naik ke versi ${r.aliran.versiTemplate}; OPD perlu mengunduh template baru.`
              : `${r.aliran.nama} disimpan.`
          )}
        />
      )}
      {hapus && <KonfirmasiHapus aliran={hapus} onTutup={() => setHapus(null)} onSelesai={selesai} />}
    </div>
  );
}

function KonfirmasiHapus({ aliran, onTutup, onSelesai }) {
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const jalankan = async () => {
    setProses(true);
    setGalat('');
    try {
      const r = await api.hapusAliran(aliran.id);
      onSelesai(r.dinonaktifkan
        ? `${aliran.nama} sudah memiliki data unggahan, jadi dinonaktifkan (data tetap tersimpan).`
        : `${aliran.nama} dihapus.`);
    } catch (e) {
      setGalat(e.message);
      setProses(false);
    }
  };
  return (
    <Modal isOpen onClose={proses ? undefined : onTutup} title="Hapus template?">
      <p>
        <strong>{aliran.nama}</strong> akan dihapus. Jika sudah ada data yang dikirim, template ini hanya dinonaktifkan agar
        data dan riwayatnya tidak hilang.
      </p>
      {galat && <div className="adopd-alert adopd-alert-galat" role="alert">{galat}</div>}
      <div className="adopd-modal-aksi">
        <button type="button" className="btn btn-secondary" onClick={onTutup} disabled={proses}>Batal</button>
        <button type="button" className="btn btn-primary adopd-btn-hapus" onClick={jalankan} disabled={proses}>
          {proses ? <Loader2 size={16} className="kompromin-spin" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />} Hapus
        </button>
      </div>
    </Modal>
  );
}

function EditorAliran({ aliran, referensi, onTutup, onTersimpan }) {
  const [form, setForm] = useState(() => ({
    kode: aliran?.kode || '',
    nama: aliran?.nama || '',
    deskripsi: aliran?.deskripsi || '',
    periode: aliran?.periode || 'triwulanan',
    aktif: aliran ? aliran.aktif : true,
    opdIds: aliran?.opdIds || [],
    bentuk: aliran?.bentuk || 'daftar'
  }));
  const [matriks, setMatriks] = useState(() => matriksAwal(aliran?.matriks));
  const bentukMatriks = form.bentuk === 'matriks';
  const [kolom, setKolom] = useState(() => (aliran?.kolom?.length
    ? aliran.kolom.map((k) => ({
      ...kolomBaru(), ...k,
      nilaiMin: k.nilaiMin ?? '', nilaiMaks: k.nilaiMaks ?? '', opsiTeks: (k.opsi || []).join('\n'), _kodeManual: true
    }))
    : [kolomBaru()]));
  const [cariOpd, setCariOpd] = useState('');
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState(null);

  const ubahKolom = (i, patch) => setKolom((ks) => ks.map((k, j) => {
    if (j !== i) return k;
    const baru = { ...k, ...patch };
    if ('label' in patch && !k._kodeManual) baru.kode = kodeDariLabel(patch.label);
    return baru;
  }));
  const geser = (i, arah) => setKolom((ks) => {
    const j = i + arah;
    if (j < 0 || j >= ks.length) return ks;
    const salin = [...ks];
    [salin[i], salin[j]] = [salin[j], salin[i]];
    return salin;
  });

  const opdTampil = referensi.opd.filter((o) => o.nama.toLowerCase().includes(cariOpd.toLowerCase()));
  const toggleOpd = (id) => setForm((f) => ({
    ...f, opdIds: f.opdIds.includes(id) ? f.opdIds.filter((x) => x !== id) : [...f.opdIds, id]
  }));

  const simpan = async (e) => {
    e.preventDefault();
    setGalat(null);
    setProses(true);
    try {
      const r = await api.simpanAliran({
        id: aliran?.id,
        ...form,
        periode: bentukMatriks ? 'tahunan' : form.periode,
        matriks: bentukMatriks ? matriksKeServer(matriks) : null,
        kolom: bentukMatriks ? [] : kolom.map((k) => ({
          kode: k.kode, label: k.label, tipe: k.tipe, wajib: k.wajib, nilaiMin: k.nilaiMin, nilaiMaks: k.nilaiMaks,
          pola: k.pola, opsi: k.opsiTeks.split('\n'), satuan: k.satuan, contoh: k.contoh, keterangan: k.keterangan,
          kunciUnik: k.kunciUnik, dijumlah: k.dijumlah
        }))
      });
      onTersimpan(r);
    } catch (err) {
      setGalat({ pesan: err.message, detail: Array.isArray(err.detail) ? err.detail : null });
      setProses(false);
    }
  };

  const numerik = (t) => ['angka', 'bulat', 'persen'].includes(t);

  // Hasil tebakan dari file Excel menggantikan rancangan; instansi dan status yang sudah dipilih tetap.
  const terapkanExcel = (h) => {
    setForm((f) => ({ ...f, kode: h.kode, nama: h.nama, bentuk: h.bentuk, periode: h.periode }));
    if (h.bentuk === 'matriks') {
      setMatriks(matriksAwal(h.matriks));
    } else {
      setKolom(h.kolom.map((k) => ({
        ...kolomBaru(), kode: k.kode, label: k.label, tipe: k.tipe, opsiTeks: k.opsi.join('\n'),
        contoh: k.contoh, dijumlah: k.dijumlah, _kodeManual: true
      })));
    }
    setGalat(null);
  };

  return (
    <Modal isOpen onClose={proses ? undefined : onTutup} title={aliran ? `Ubah ${aliran.nama}` : 'Tambah Template'} className="adopd-modal-lebar adopd-modal-penuh">
      <form onSubmit={simpan} noValidate>
        <div className="adopd-rancang">
        <div className="adopd-rancang-isi">
        {!aliran && <AmbilDariExcel onTerapkan={terapkanExcel} />}
        <fieldset className="adopd-fieldset">
          <legend>Identitas</legend>
          <div className="adopd-form-grid">
            <div className="form-group">
              <label className="form-label" htmlFor="ed-kode">Kode</label>
              <input id="ed-kode" className="form-input" value={form.kode} maxLength={40} placeholder="Contoh: PANGAN-TW"
                onChange={(e) => setForm((f) => ({ ...f, kode: e.target.value.toUpperCase() }))} />
              <span className="form-hint">Huruf kapital, angka, - atau _. Tertulis di template.</span>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="ed-nama">Nama data</label>
              <input id="ed-nama" className="form-input" value={form.nama} maxLength={150}
                onChange={(e) => setForm((f) => ({ ...f, nama: e.target.value }))} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="ed-bentuk">Bentuk tabel</label>
              <select id="ed-bentuk" className="form-select" value={form.bentuk} disabled={Boolean(aliran?.jumlahUpload)}
                onChange={(e) => setForm((f) => ({ ...f, bentuk: e.target.value }))}>
                <option value="daftar">Daftar (satu baris satu catatan)</option>
                <option value="matriks">Matriks (variabel x waktu)</option>
              </select>
              <span className="form-hint">
                {bentukMatriks ? 'Seperti tabel rekap: variabel di baris, bulan atau triwulan di kolom.' : 'Seperti daftar sekolah atau laporan usaha: kolom tetap, baris bebas.'}
              </span>
            </div>
            {bentukMatriks ? (
              <div className="form-group">
                <span className="form-label">Dikirim</span>
                <span className="adopd-nilai-tetap">Setahun sekali (satu file per tahun)</span>
              </div>
            ) : (
              <div className="form-group">
                <label className="form-label" htmlFor="ed-periode">Dikirim</label>
                <select id="ed-periode" className="form-select" value={form.periode} onChange={(e) => setForm((f) => ({ ...f, periode: e.target.value }))}>
                  <option value="triwulanan">Setiap triwulan (4 kali setahun)</option>
                  <option value="tahunan">Setahun sekali</option>
                </select>
              </div>
            )}
            <div className="form-group">
              <span className="form-label">Status</span>
              <label className="adopd-cek">
                <input type="checkbox" checked={form.aktif} onChange={(e) => setForm((f) => ({ ...f, aktif: e.target.checked }))} />
                Aktif dan tampil untuk instansi
              </label>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="ed-desk">Deskripsi</label>
            <textarea id="ed-desk" className="form-textarea" rows={2} value={form.deskripsi}
              onChange={(e) => setForm((f) => ({ ...f, deskripsi: e.target.value }))} />
          </div>
        </fieldset>

        <fieldset className="adopd-fieldset">
          <legend>Instansi yang mengisi ({form.opdIds.length} dipilih)</legend>
          <input className="form-input adopd-select-kecil" type="search" placeholder="Cari nama instansi" aria-label="Cari nama instansi"
            value={cariOpd} onChange={(e) => setCariOpd(e.target.value)} />
          <div className="adopd-opd-daftar">
            {opdTampil.map((o) => (
              <label key={o.id} className="adopd-cek">
                <input type="checkbox" checked={form.opdIds.includes(o.id)} onChange={() => toggleOpd(o.id)} />
                {o.nama}
              </label>
            ))}
            {opdTampil.length === 0 && <span className="adopd-teks-redup">Tidak ada instansi yang cocok.</span>}
          </div>
        </fieldset>

        {bentukMatriks && <EditorMatriks nilai={matriks} ubah={setMatriks} />}

        {!bentukMatriks && <fieldset className="adopd-fieldset">
          <legend>Kolom ({kolom.length})</legend>
          {aliran && (
            <p className="adopd-teks-redup">
              Mengubah kode, label, tipe, aturan, atau urutan kolom menaikkan versi template. Template lama akan ditolak saat diunggah.
            </p>
          )}
          <ol className="adopd-kolom-daftar">
            {kolom.map((k, i) => (
              <li key={k._id} className="adopd-kolom-item">
                <div className="adopd-kolom-kepala">
                  <span className="adopd-kolom-nomor">Kolom {i + 1}</span>
                  <div className="adopd-aksi-baris">
                    <button type="button" className="btn btn-secondary adopd-btn-ikon" onClick={() => geser(i, -1)} disabled={i === 0} aria-label={`Naikkan kolom ${i + 1}`}>
                      <ArrowUp size={14} aria-hidden="true" />
                    </button>
                    <button type="button" className="btn btn-secondary adopd-btn-ikon" onClick={() => geser(i, 1)} disabled={i === kolom.length - 1} aria-label={`Turunkan kolom ${i + 1}`}>
                      <ArrowDown size={14} aria-hidden="true" />
                    </button>
                    <button type="button" className="btn btn-secondary adopd-btn-ikon adopd-btn-bahaya" onClick={() => setKolom((ks) => ks.filter((_, j) => j !== i))}
                      disabled={kolom.length === 1} aria-label={`Hapus kolom ${i + 1}`}>
                      <X size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div className="adopd-form-grid adopd-form-grid-rapat">
                  <div className="form-group">
                    <label className="form-label" htmlFor={`k-label-${k._id}`}>Label</label>
                    <input id={`k-label-${k._id}`} className="form-input" value={k.label} maxLength={80} onChange={(e) => ubahKolom(i, { label: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor={`k-kode-${k._id}`}>Kode</label>
                    <input id={`k-kode-${k._id}`} className="form-input" value={k.kode} maxLength={40}
                      onChange={(e) => ubahKolom(i, { kode: e.target.value.toLowerCase(), _kodeManual: true })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor={`k-tipe-${k._id}`}>Tipe data</label>
                    <select id={`k-tipe-${k._id}`} className="form-select" value={k.tipe}
                      onChange={(e) => ubahKolom(i, { tipe: e.target.value, dijumlah: ['angka', 'bulat'].includes(e.target.value) && k.dijumlah })}>
                      {TIPE.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor={`k-satuan-${k._id}`}>Satuan</label>
                    <input id={`k-satuan-${k._id}`} className="form-input" value={k.satuan} maxLength={20} placeholder="ha, ton, unit"
                      onChange={(e) => ubahKolom(i, { satuan: e.target.value })} />
                  </div>
                  {(numerik(k.tipe) || k.tipe === 'teks') && (
                    <>
                      <div className="form-group">
                        <label className="form-label" htmlFor={`k-min-${k._id}`}>{k.tipe === 'teks' ? 'Panjang minimal' : 'Nilai minimal'}</label>
                        <input id={`k-min-${k._id}`} className="form-input" type="number" step="any" value={k.nilaiMin}
                          onChange={(e) => ubahKolom(i, { nilaiMin: e.target.value })} />
                      </div>
                      <div className="form-group">
                        <label className="form-label" htmlFor={`k-maks-${k._id}`}>{k.tipe === 'teks' ? 'Panjang maksimal' : 'Nilai maksimal'}</label>
                        <input id={`k-maks-${k._id}`} className="form-input" type="number" step="any" value={k.nilaiMaks}
                          onChange={(e) => ubahKolom(i, { nilaiMaks: e.target.value })} />
                      </div>
                    </>
                  )}
                  {k.tipe === 'teks' && (
                    <div className="form-group">
                      <label className="form-label" htmlFor={`k-pola-${k._id}`}>Pola regex (opsional)</label>
                      <input id={`k-pola-${k._id}`} className="form-input" value={k.pola} maxLength={200} placeholder="^\d{16}$"
                        onChange={(e) => ubahKolom(i, { pola: e.target.value })} />
                    </div>
                  )}
                  <div className="form-group">
                    <label className="form-label" htmlFor={`k-contoh-${k._id}`}>Contoh isian</label>
                    <input id={`k-contoh-${k._id}`} className="form-input" value={k.contoh} maxLength={100}
                      onChange={(e) => ubahKolom(i, { contoh: e.target.value })} />
                  </div>
                </div>
                {k.tipe === 'pilihan' && (
                  <div className="form-group">
                    <label className="form-label" htmlFor={`k-opsi-${k._id}`}>Daftar pilihan (satu per baris)</label>
                    <textarea id={`k-opsi-${k._id}`} className="form-textarea" rows={4} value={k.opsiTeks}
                      onChange={(e) => ubahKolom(i, { opsiTeks: e.target.value })} />
                  </div>
                )}
                <div className="form-group">
                  <label className="form-label" htmlFor={`k-ket-${k._id}`}>Keterangan untuk pengisi</label>
                  <input id={`k-ket-${k._id}`} className="form-input" value={k.keterangan} maxLength={300}
                    onChange={(e) => ubahKolom(i, { keterangan: e.target.value })} />
                </div>
                <div className="adopd-cek-baris">
                  <label className="adopd-cek">
                    <input type="checkbox" checked={k.wajib} onChange={(e) => ubahKolom(i, { wajib: e.target.checked })} /> Wajib diisi
                  </label>
                  <label className="adopd-cek">
                    <input type="checkbox" checked={k.kunciUnik} onChange={(e) => ubahKolom(i, { kunciUnik: e.target.checked })} /> Kunci unik (cek duplikasi)
                  </label>
                  {['angka', 'bulat'].includes(k.tipe) && (
                    <label className="adopd-cek">
                      <input type="checkbox" checked={k.dijumlah} onChange={(e) => ubahKolom(i, { dijumlah: e.target.checked })} /> Tampilkan total
                    </label>
                  )}
                </div>
              </li>
            ))}
          </ol>
          <button type="button" className="btn btn-secondary" onClick={() => setKolom((ks) => [...ks, kolomBaru()])} disabled={kolom.length >= 60}>
            <Plus size={16} aria-hidden="true" /> Tambah Kolom
          </button>
        </fieldset>}
        </div>

        <aside className="adopd-rancang-pratinjau" aria-labelledby="adopd-pratinjau-judul">
          <h4 id="adopd-pratinjau-judul">Pratinjau Excel</h4>
          <p className="adopd-teks-redup">Begini tampilan template yang diunduh OPD. Ikut berubah saat Anda mengubah rancangan.</p>
          <PratinjauExcel
            nama={form.nama}
            bentuk={form.bentuk}
            kolom={kolom}
            matriks={bentukMatriks ? matriksKeServer(matriks) : null}
            tahun={new Date().getFullYear()}
          />
        </aside>
        </div>

        {galat && (
          <div className="adopd-alert adopd-alert-galat" role="alert">
            <div>
              <strong>{galat.pesan}</strong>
              {galat.detail && <ul className="adopd-daftar-galat">{galat.detail.map((g) => <li key={g}>{g}</li>)}</ul>}
            </div>
          </div>
        )}
        <div className="adopd-modal-aksi">
          <button type="button" className="btn btn-secondary" onClick={onTutup} disabled={proses}>Batal</button>
          <button type="submit" className="btn btn-primary" disabled={proses}>
            {proses ? <Loader2 size={16} className="kompromin-spin" aria-hidden="true" /> : <Save size={16} aria-hidden="true" />}
            {proses ? 'Menyimpan...' : 'Simpan Template'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
