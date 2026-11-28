import React, { useState } from 'react';
import { Building2, FileSpreadsheet } from 'lucide-react';
import { api, aturPengguna } from '../services/aliranOpdApi';
import { Galat, Kosong, Memuat, triwulanSekarang, useMuat } from '../components/aliranOpd/Bersama';
import DaftarAliran from '../components/aliranOpd/DaftarAliran';
import UnggahModal from '../components/aliranOpd/UnggahModal';
import TabelData from '../components/aliranOpd/TabelData';
import StatusPengiriman from '../components/aliranOpd/StatusPengiriman';
import RiwayatUnggahan from '../components/aliranOpd/RiwayatUnggahan';
import KelolaAliran from '../components/aliranOpd/KelolaAliran';
import KelolaPeriode from '../components/aliranOpd/KelolaPeriode';
import LogAudit from '../components/aliranOpd/LogAudit';
import UnggahLangsung from '../components/aliranOpd/UnggahLangsung';

const TAB = [
  { id: 'aliran', label: 'Kirim Data', ket: 'Pilih data yang ingin dikirim, unduh templatenya, lalu unggah file yang sudah diisi.' },
  { id: 'tabel', label: 'Lihat Tabel', ket: 'Lihat isi data yang sudah terkirim dalam bentuk tabel, lalu ekspor ke Excel atau CSV bila perlu.' },
  { id: 'status', label: 'Status Kiriman', ket: 'Lihat data mana yang sudah dikirim, belum dikirim, perlu diperbaiki, atau sudah diverifikasi BPS.' },
  { id: 'riwayat', label: 'Riwayat', ket: 'Semua file yang pernah dikirim, termasuk versi lama yang sudah digantikan.' },
  { id: 'langsung', label: 'Unggah Tanpa Template', ket: 'Kirim file Excel apa adanya bila datanya belum punya template. Isinya ditampilkan sebagai tabel tanpa diperiksa.' },
  { id: 'kelola', label: 'Atur Template', admin: true, ket: 'Buat atau ubah template: kolom, variabel, waktu, dan instansi yang wajib mengisi.' },
  { id: 'periode', label: 'Atur Periode', admin: true, ket: 'Buka atau tutup pengiriman untuk tiap triwulan dan tahun, serta atur batas kirim.' },
  { id: 'audit', label: 'Catatan Aktivitas', admin: true, ket: 'Siapa mengunggah, mengubah, menghapus, atau mengekspor data, dan kapan.' }
];

const PERAN_ADMIN = ['role-admin', 'role-ketua-tim'];
const PERAN_OPERATOR = ['role-produsen-opd', 'role-walidata-opd'];
const KUNCI_OPD_DEMO = 'simponitas_adopd_opd';

// Peran dan OPD diambil dari login utama atau pemilih peran di sidebar, tanpa login tambahan.
export default function AliranDataOpd({ currentUser, currentRole, userList = [], opdList = [] }) {
  const akun = userList.find((u) => u.nip === currentUser?.nip);
  const peran = PERAN_ADMIN.includes(currentRole?.id) ? 'admin' : PERAN_OPERATOR.includes(currentRole?.id) ? 'operator' : null;
  const [opdPilihan, setOpdPilihan] = useState(() => {
    try { return localStorage.getItem(KUNCI_OPD_DEMO) || ''; } catch { return ''; }
  });
  const opdId = peran === 'operator' ? (akun?.opdId || opdPilihan) : null;

  const pilihOpd = (id) => {
    setOpdPilihan(id);
    try { localStorage.setItem(KUNCI_OPD_DEMO, id); } catch { /* cukup di memori */ }
  };

  if (!peran) {
    return (
      <div className="page-wrapper adopd">
        <Kepala />
        <div className="adopd-panel">
          <Kosong ikon={FileSpreadsheet} judul="Fitur ini khusus BPS dan OPD"
            deskripsi={`Peran "${currentRole?.name || '-'}" tidak menggunakan fitur ini. Pilih peran BPS atau OPD di sidebar.`} />
        </div>
      </div>
    );
  }

  if (peran === 'operator' && !opdId) {
    return (
      <div className="page-wrapper adopd">
        <Kepala />
        <div className="adopd-panel adopd-pilih-opd">
          <label className="form-label" htmlFor="adopd-opd-demo">Akun ini belum terhubung ke OPD. Pilih OPD yang diwakili:</label>
          <select id="adopd-opd-demo" className="form-select" value="" onChange={(e) => pilihOpd(e.target.value)}>
            <option value="">Pilih OPD</option>
            {opdList.map((o) => <option key={o.id} value={o.id}>{o.nama}</option>)}
          </select>
        </div>
      </div>
    );
  }

  const pengguna = {
    id: akun?.id || null,
    nama: currentUser?.nama || 'Pengguna',
    peran,
    opdId,
    opdNama: opdList.find((o) => o.id === opdId)?.nama || null
  };
  aturPengguna(pengguna);

  return (
    <div className="page-wrapper adopd">
      <Konten
        key={`${peran}-${opdId}`}
        pengguna={pengguna}
        onGantiOpd={peran === 'operator' && !akun?.opdId ? () => pilihOpd('') : null}
      />
    </div>
  );
}

function Kepala({ children }) {
  return (
    <div className="page-header-banner">
      <div className="page-header-title">
        <h2 className="adopd-judul-halaman">
          <FileSpreadsheet size={22} aria-hidden="true" /> Aliran Data OPD
        </h2>
        <p>Unduh template, isi di Excel, lalu unggah kembali. Isian diperiksa otomatis sebelum disimpan.</p>
      </div>
      {children && <div className="page-header-actions">{children}</div>}
    </div>
  );
}

function Konten({ pengguna, onGantiOpd }) {
  const admin = pengguna.peran === 'admin';
  const [tab, setTab] = useState('aliran');
  const [filter, setFilter] = useState({ jenis: '', tahun: new Date().getFullYear(), triwulan: triwulanSekarang() });
  const [unggah, setUnggah] = useState(null);
  const [aliranTabel, setAliranTabel] = useState('');
  const [versiDaftar, setVersiDaftar] = useState(0);

  const ref = useMuat(() => api.referensi(), []);
  const daftar = useMuat(
    () => api.daftarAliran({ tahun: filter.tahun, triwulan: filter.triwulan }).then((r) => r.aliran),
    [filter.tahun, filter.triwulan, versiDaftar]
  );

  const muatUlangSemua = () => {
    setVersiDaftar((v) => v + 1);
    ref.muatUlang();
  };

  const tabTerlihat = TAB.filter((t) => !t.admin || admin);

  return (
    <>
      <Kepala>
        <span className="adopd-sesi-info">
          <strong>{pengguna.nama}</strong>
          <span>{admin ? 'Admin BPS' : `Operator ${pengguna.opdNama || ''}`}</span>
        </span>
        {onGantiOpd && (
          <button type="button" className="btn btn-secondary" onClick={onGantiOpd}>
            <Building2 size={16} aria-hidden="true" /> Ganti OPD
          </button>
        )}
      </Kepala>

      <div className="adopd-tab-wrap">
        <div className="adopd-tab-baris" role="tablist" aria-label="Bagian Aliran Data">
          {[tabTerlihat.filter((t) => !t.admin), tabTerlihat.filter((t) => t.admin)].map((grup, gi) => grup.length > 0 && (
            <div key={gi} className="adopd-tab-grup">
              {gi === 1 && <span className="adopd-tab-grup-label">Khusus admin</span>}
              <div className="segmented-tabs adopd-tabs">
                {grup.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    id={`adopd-tab-${t.id}`}
                    aria-selected={tab === t.id}
                    aria-controls="adopd-panel-tab"
                    className={`segmented-tab-btn ${tab === t.id ? 'active' : ''}`}
                    onClick={() => setTab(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <p className="adopd-tab-ket">{TAB.find((t) => t.id === tab)?.ket}</p>

      {ref.galat && <Galat galat={ref.galat} onUlang={ref.muatUlang} />}
      {ref.memuat && !ref.data && <Memuat teks="Menyiapkan referensi OPD dan periode..." />}

      {ref.data && (
        <div role="tabpanel" id="adopd-panel-tab" aria-labelledby={`adopd-tab-${tab}`}>
          {tab === 'aliran' && (
            <DaftarAliran
              pengguna={pengguna}
              referensi={ref.data}
              filter={filter}
              setFilter={setFilter}
              daftar={daftar}
              onUnggah={(a) => setUnggah({ aliranId: a.id, tahun: filter.tahun, triwulan: filter.triwulan })}
              onLihatData={(a) => {
                setAliranTabel(a.id);
                setTab('tabel');
              }}
            />
          )}
          {tab === 'tabel' && (
            <TabelData
              pengguna={pengguna}
              referensi={ref.data}
              daftarAliran={daftar.data || []}
              aliranAwal={aliranTabel}
              tahunAwal={filter.tahun}
            />
          )}
          {tab === 'status' && (
            <StatusPengiriman
              pengguna={pengguna}
              referensi={ref.data}
              daftarAliran={daftar.data || []}
              tahunAwal={filter.tahun}
              onLihatData={(aliranId) => {
                setAliranTabel(aliranId);
                setTab('tabel');
              }}
            />
          )}
          {tab === 'riwayat' && <RiwayatUnggahan pengguna={pengguna} referensi={ref.data} daftarAliran={daftar.data || []} />}
          {tab === 'langsung' && <UnggahLangsung pengguna={pengguna} referensi={ref.data} />}
          {tab === 'kelola' && admin && <KelolaAliran referensi={ref.data} onBerubah={muatUlangSemua} />}
          {tab === 'periode' && admin && <KelolaPeriode referensi={ref.data} onBerubah={muatUlangSemua} />}
          {tab === 'audit' && admin && <LogAudit />}
        </div>
      )}

      {unggah && ref.data && (
        <UnggahModal
          pengguna={pengguna}
          referensi={ref.data}
          daftarAliran={(daftar.data || []).filter((a) => a.aktif)}
          awal={unggah}
          onTutup={() => setUnggah(null)}
          onTersimpan={() => setVersiDaftar((v) => v + 1)}
          onLihatData={(aliranId) => {
            setUnggah(null);
            setAliranTabel(aliranId);
            setTab('tabel');
          }}
        />
      )}
    </>
  );
}
