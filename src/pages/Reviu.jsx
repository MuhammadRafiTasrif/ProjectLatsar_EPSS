import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, FileText, Search, Trash2, Upload } from 'lucide-react';
import Modal from '../components/Modal';
import SiklusCoaching from '../components/SiklusCoaching';
import { beriPesan } from '../utils/pesan';
import { formatDateIndo } from '../utils/helpers';
import { reviuKomprominApi } from '../services/reviuKomprominApi';
import { kompresPdf, ukuranMb } from '../utils/kompresPdf';
import { DOMAIN_REVIU, PIHAK_REVIU, SEMUA_INDIKATOR, tahunAwalReviu } from '../data/indikatorReviu';

const JUMLAH = SEMUA_INDIKATOR.length;
// Peran yang boleh mengisi kolom tiap peninjau; sama dengan aturan di api/reviu-kompromin.js.
// Admin BPS boleh mengisi keduanya.
const PENGISI = {
  walidata: ['role-walidata-opd', 'role-admin'],
  bps: ['role-ketua-tim', 'role-admin']
};
const MAKS_ASLI = 50 * 1024 * 1024;
const MAKS_UNGGAH = 10 * 1024 * 1024;
const PERAN_OPD = ['role-produsen-opd', 'role-walidata-opd'];
const NOMOR = Object.fromEntries(SEMUA_INDIKATOR.map((i, n) => [i.kode, n + 1]));
const terbit = (k) => k.statusVerifikasi === 'Terverifikasi' || k.publikasiData === 'Telah Terverifikasi';
// Hanya Kompromin binaan BPS yang direviu; aturan yang sama dijaga di api/reviu-kompromin.js.
const wajibReviu = (k) => terbit(k) && k.dibinaBps;
const kunci = (komprominId, tahun, indikator) => `${komprominId}|${tahun}|${indikator}`;

const SARING = [
  { id: 'semua', label: 'Semua' },
  { id: 'belum', label: 'Belum direviu' },
  { id: 'tindak', label: 'Menunggu OPD' },
  { id: 'lengkap', label: 'Reviu lengkap' }
];

const STATUS_TL = {
  tunggu: { kelas: 'rvu-tunggu', label: 'Menunggu konfirmasi OPD' },
  sudah: { kelas: 'rvu-terima', label: 'Sudah ditindaklanjuti' },
  belum: { kelas: 'rvu-ulang', label: 'Belum ditindaklanjuti' }
};

// Rekap satu Kompromin pada satu tahun reviu.
function hitung(peta, komprominId, tahun, daftarIndikator = SEMUA_INDIKATOR) {
  const c = { walidata: 0, bps: 0, direviu: 0, sudah: 0, belum: 0, tunggu: 0 };
  daftarIndikator.forEach(({ kode }) => {
    const r = peta.get(kunci(komprominId, tahun, kode));
    if (!r) return;
    if (r.walidata) c.walidata += 1;
    if (r.bps) c.bps += 1;
    if (!r.walidata && !r.bps) return;
    c.direviu += 1;
    c[r.tindakLanjut?.status || 'tunggu'] += 1;
  });
  return c;
}

function Batang({ persen, label }) {
  return (
    <div className="rvu-batang" role="img" aria-label={label}>
      <span style={{ width: `${persen}%` }} />
    </div>
  );
}

function KolomPihak({ pihak, data, bolehIsi, sibuk, labelSibuk, onKirim, onHapus, onBuka }) {
  const [catatan, setCatatan] = useState(data?.catatan || '');
  useEffect(() => { setCatatan(data?.catatan || ''); }, [data?.catatan]);
  const berubah = catatan.trim() !== (data?.catatan || '');

  return (
    <div className={`rvk-pihak${data ? ' ada' : ''}`}>
      <span className="rvk-pihak-nama">{pihak.lengkap}</span>
      {data?.berkas && (
        <button type="button" className="rvk-berkas" onClick={onBuka}>
          <FileText size={15} aria-hidden="true" />
          <span>{data.nama}</span>
        </button>
      )}
      {!bolehIsi && data?.catatan && <p className="rvu-catatan">{data.catatan}</p>}
      {data?.pada && <span className="rvk-waktu">Diperbarui {formatDateIndo(data.pada)}</span>}
      {!data && <span className="rvk-belum">Belum ada hasil reviu</span>}
      {bolehIsi && (
        <>
          <textarea className="form-input rvk-catatan" rows={2} maxLength={3000} value={catatan}
            aria-label={`Catatan reviu ${pihak.label}`} placeholder="Catatan atau rekomendasi untuk OPD"
            onChange={(e) => setCatatan(e.target.value)} disabled={sibuk} />
          <div className="rvk-pihak-aksi">
            <label className={`btn btn-secondary rvu-unggah${sibuk ? ' sibuk' : ''}`}>
              <Upload size={14} aria-hidden="true" />
              {sibuk ? labelSibuk || 'Menyimpan…' : data?.berkas ? 'Ganti PDF' : 'Unggah PDF'}
              <input
                type="file"
                accept="application/pdf,.pdf"
                disabled={sibuk}
                aria-label={`${data?.berkas ? 'Ganti' : 'Unggah'} PDF reviu ${pihak.label}`}
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onKirim(f, catatan); }}
              />
            </label>
            <button type="button" className="btn btn-primary rvk-simpan-catatan" disabled={sibuk || !berubah || (!catatan.trim() && !data?.berkas)}
              onClick={() => onKirim(null, catatan)}>
              Simpan catatan
            </button>
            {data && (
              <button type="button" className="rvu-ikon" onClick={onHapus} disabled={sibuk} aria-label={`Hapus reviu ${pihak.label}`}>
                <Trash2 size={15} aria-hidden="true" />
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function TindakLanjut({ r, bolehIsi, sibuk, onSimpan, namaOpd }) {
  const tl = r?.tindakLanjut;
  const [draf, setDraf] = useState({ status: tl?.status || '', catatan: tl?.catatan || '' });
  useEffect(() => { setDraf({ status: tl?.status || '', catatan: tl?.catatan || '' }); }, [tl?.status, tl?.catatan]);

  if (!r?.walidata && !r?.bps) {
    return <p className="rvk-tl rvk-tl-kosong">Konfirmasi tindak lanjut OPD dibuka setelah ada hasil reviu.</p>;
  }
  const s = STATUS_TL[tl?.status || 'tunggu'];
  const berubah = draf.status !== (tl?.status || '') || draf.catatan !== (tl?.catatan || '');
  return (
    <div className="rvk-tl">
      <div className="rvk-tl-kepala">
        <span className="rvk-tl-judul">Tindak lanjut OPD</span>
        <span className={`rvu-chip terpilih ${s.kelas}`}>{s.label}</span>
      </div>
      {!bolehIsi && tl?.catatan && <p className="rvu-catatan">{tl.catatan}</p>}
      {!bolehIsi && !tl && <p className="rvk-tl-kosong">Konfirmasi diisi oleh akun {namaOpd}.</p>}
      {bolehIsi && (
        <form className="rvk-tl-form" onSubmit={(e) => { e.preventDefault(); onSimpan(draf); }}>
          <fieldset className="rvu-status-pilih">
            <legend className="form-label">Apakah rekomendasi reviu sudah ditindaklanjuti?</legend>
            {[['sudah', 'Sudah', 'rvu-terima'], ['belum', 'Belum', 'rvu-ulang']].map(([id, label, kelas]) => (
              <label key={id} className={`rvu-chip ${kelas}${draf.status === id ? ' terpilih' : ''}`}>
                <input type="radio" name={`tl-${r.indikator}`} value={id} checked={draf.status === id}
                  onChange={() => setDraf({ ...draf, status: id })} />
                {label}
              </label>
            ))}
          </fieldset>
          <textarea className="form-input" rows={2} maxLength={2000} value={draf.catatan}
            aria-label="Keterangan tindak lanjut"
            placeholder={draf.status === 'belum' ? 'Kendala dan rencana penyelesaiannya' : 'Apa yang sudah dikerjakan'}
            onChange={(e) => setDraf({ ...draf, catatan: e.target.value })} />
          <button type="submit" className="btn btn-primary rvk-tl-simpan" disabled={!draf.status || !berubah || sibuk}>
            {sibuk ? 'Menyimpan…' : 'Simpan konfirmasi'}
          </button>
        </form>
      )}
    </div>
  );
}

export default function Reviu({ komprominList = [], currentRole, currentUser }) {
  const tahunIni = new Date().getFullYear();
  const peran = currentRole?.id;
  // Akun OPD hanya melihat Kompromin instansinya sendiri, juga di server (api/reviu-kompromin.js).
  const hanyaMilikSendiri = peran === 'role-produsen-opd' || currentUser?.roleId === 'role-produsen-opd';

  const [peta, setPeta] = useState(new Map());
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');
  const [tahun, setTahun] = useState(tahunIni);
  const [cari, setCari] = useState('');
  const [saring, setSaring] = useState('semua');
  const [bukaId, setBukaId] = useState(null);
  const [domain, setDomain] = useState(DOMAIN_REVIU[0].id);
  const [sibuk, setSibuk] = useState('');
  const [labelSibuk, setLabelSibuk] = useState('');

  useEffect(() => {
    let batal = false;
    reviuKomprominApi.daftar()
      .then((daftar) => { if (!batal) setPeta(new Map(daftar.map((r) => [kunci(r.komprominId, r.tahun, r.indikator), r]))); })
      .catch((e) => { if (!batal) setGalat(e.message); })
      .finally(() => { if (!batal) setMemuat(false); });
    return () => { batal = true; };
  }, []);

  const semua = useMemo(() => komprominList
    .filter(wajibReviu)
    .filter((k) => !hanyaMilikSendiri || (currentUser?.opdId && k.opdId === currentUser.opdId)), [komprominList, hanyaMilikSendiri, currentUser]);

  const pilihanTahun = useMemo(() => {
    const awal = Math.min(tahunIni, ...semua.map((k) => tahunAwalReviu(k.tahun, tahunIni)));
    return Array.from({ length: tahunIni - awal + 1 }, (_, i) => tahunIni - i);
  }, [semua, tahunIni]);

  // Kompromin yang wajib direviu pada tahun terpilih, beserta tahun sebelumnya yang terlewat.
  const wajib = useMemo(() => semua
    .filter((k) => tahunAwalReviu(k.tahun, tahunIni) <= tahun)
    .map((k) => {
      const c = hitung(peta, k.id, tahun);
      const terlewat = [];
      for (let t = tahunAwalReviu(k.tahun, tahunIni); t < tahun; t += 1) {
        if (!hitung(peta, k.id, t).direviu) terlewat.push(t);
      }
      return { k, c, terlewat };
    })
    .sort((a, b) => a.c.direviu - b.c.direviu || a.k.opdNama.localeCompare(b.k.opdNama)), [semua, peta, tahun, tahunIni]);

  const ringkas = useMemo(() => wajib.reduce((t, { c }) => ({
    direviu: t.direviu + (c.direviu ? 1 : 0),
    lengkap: t.lengkap + (c.walidata === JUMLAH && c.bps === JUMLAH ? 1 : 0),
    indikator: t.indikator + c.direviu,
    sudah: t.sudah + c.sudah
  }), { direviu: 0, lengkap: 0, indikator: 0, sudah: 0 }), [wajib]);

  const kata = cari.trim().toLowerCase();
  const tampil = wajib.filter(({ k, c }) => {
    if (saring === 'belum' && c.direviu) return false;
    if (saring === 'tindak' && !c.tunggu) return false;
    if (saring === 'lengkap' && !(c.walidata === JUMLAH && c.bps === JUMLAH)) return false;
    return !kata || `${k.judul} ${k.opdNama}`.toLowerCase().includes(kata);
  });

  const item = bukaId ? semua.find((k) => k.id === bukaId) : null;
  const pemilik = item && PERAN_OPD.includes(peran) && currentUser?.opdId === item.opdId;
  const tutup = () => { if (!sibuk) setBukaId(null); };
  const buka = (k) => { setBukaId(k.id); setDomain(DOMAIN_REVIU[0].id); };

  const pasang = (s, r) => setPeta((lama) => {
    const baru = new Map(lama);
    const kk = kunci(s.komprominId, s.tahun, s.indikator);
    if (r) baru.set(kk, r); else baru.delete(kk);
    return baru;
  });

  const jalankan = async (tanda, kerja, pesan) => {
    setSibuk(tanda);
    try {
      beriPesan((await kerja()) || pesan);
    } catch (e) {
      beriPesan(e.message, 'galat');
    } finally {
      setSibuk('');
      setLabelSibuk('');
    }
  };

  const sasaran = (kode) => ({ komprominId: item.id, tahun, indikator: kode });
  const kirim = (kode, pihak, file, catatan) => {
    if (file && file.type !== 'application/pdf') { beriPesan('Hasil reviu harus berupa PDF.', 'galat'); return; }
    if (file && file.size > MAKS_ASLI) { beriPesan('PDF terlalu besar. Maksimal 50 MB sebelum dikompres.', 'galat'); return; }
    jalankan(`${kode}|${pihak}`, async () => {
      let kecil = null;
      if (file) {
        setLabelSibuk('Mengompres…');
        kecil = await kompresPdf(file);
        if (kecil.akhir > MAKS_UNGGAH) throw new Error(`Setelah dikompres PDF masih ${ukuranMb(kecil.akhir)}. Maksimal 10 MB, coba pisahkan halamannya.`);
        setLabelSibuk('Mengunggah…');
      }
      pasang(sasaran(kode), await reviuKomprominApi.kirimReviu(sasaran(kode), pihak, kecil?.file || null, catatan));
      if (!kecil) return 'Catatan reviu tersimpan.';
      return kecil.akhir < kecil.awal
        ? `PDF reviu tersimpan, dikompres dari ${ukuranMb(kecil.awal)} menjadi ${ukuranMb(kecil.akhir)}.`
        : 'PDF reviu tersimpan.';
    }, '');
  };
  const hapus = (kode, pihak) => {
    if (!window.confirm('Hapus PDF dan catatan reviu ini? Jika tidak ada reviu lain di indikator ini, konfirmasi tindak lanjut OPD ikut terhapus.')) return;
    jalankan(`${kode}|${pihak}`, async () => pasang(sasaran(kode), await reviuKomprominApi.hapusReviu(sasaran(kode), pihak)), 'Reviu dihapus.');
  };
  const simpanTl = (kode, draf) => jalankan(`${kode}|tl`, async () => pasang(sasaran(kode), await reviuKomprominApi.tindakLanjut(sasaran(kode), draf.status, draf.catatan)), 'Konfirmasi tindak lanjut tersimpan.');
  const bukaBerkas = (kode, pihak) => reviuKomprominApi.buka(sasaran(kode), pihak).catch((e) => beriPesan(e.message, 'galat'));

  const domainAktif = DOMAIN_REVIU.find((d) => d.id === domain);
  const cItem = item ? hitung(peta, item.id, tahun) : null;

  return (
    <div className="rwy rvu">
      <div className="riwayat-header-banner">
        <div className="riwayat-header-title">
          <h2>Reviu Kompromin</h2>
          <p>Setiap Kompromin binaan BPS yang sudah terbit direviu setiap tahun oleh Walidata dan Tim Statistik Sektoral BPS, lalu ditindaklanjuti OPD.</p>
        </div>
      </div>

      <SiklusCoaching />

      {galat && <div className="rwy-panel rvu-galat" role="alert">{galat}</div>}

      <div className="rvk-alat">
        <label className="rvk-tahun">
          <span className="form-label">Tahun reviu</span>
          <select className="form-input" value={tahun} onChange={(e) => setTahun(Number(e.target.value))}>
            {pilihanTahun.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <label className="rvk-cari">
          <span className="form-label">Cari</span>
          <span className="rvk-cari-isi">
            <Search size={15} aria-hidden="true" />
            <input className="form-input" type="search" value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Judul Kompromin atau instansi" />
          </span>
        </label>
      </div>

      <section className="rvu-ringkas" aria-label={`Ringkasan reviu ${tahun}`}>
        <div className="rwy-panel rvu-angka">
          <span className="rvu-angka-label">Sudah direviu</span>
          <strong>{memuat ? '…' : ringkas.direviu}<small> / {wajib.length}</small></strong>
          <Batang persen={wajib.length ? (ringkas.direviu / wajib.length) * 100 : 0} label={`${ringkas.direviu} dari ${wajib.length} Kompromin sudah direviu tahun ${tahun}`} />
          <span className="rvu-angka-sub">Kompromin yang wajib direviu tahun {tahun}</span>
        </div>
        <div className="rwy-panel rvu-angka">
          <span className="rvu-angka-label">Reviu lengkap</span>
          <strong>{memuat ? '…' : ringkas.lengkap}<small> / {wajib.length}</small></strong>
          <span className="rvu-angka-sub">Walidata dan BPS sudah mengunggah reviu untuk ke-{JUMLAH} indikator</span>
        </div>
        <div className="rwy-panel rvu-angka rvu-angka-utama">
          <span className="rvu-angka-label">Sudah ditindaklanjuti</span>
          <strong>{memuat ? '…' : ringkas.sudah}<small> / {ringkas.indikator}</small></strong>
          <span className="rvu-angka-sub">indikator yang tindak lanjutnya sudah dikonfirmasi OPD</span>
        </div>
      </section>

      <div className="rwy-panel">
        <div className="segmented-tabs rvk-saring" role="tablist" aria-label="Saring Kompromin">
          {SARING.map(({ id, label }) => (
            <button key={id} type="button" role="tab" aria-selected={saring === id}
              className={`segmented-tab-btn ${saring === id ? 'active' : ''}`} onClick={() => setSaring(id)}>{label}</button>
          ))}
        </div>

        {semua.length === 0 ? (
          <p className="rvu-kosong">Belum ada Kompromin binaan BPS yang terbit. Kompromin masuk ke sini setelah terbit dan ditandai dibina BPS.</p>
        ) : tampil.length === 0 ? (
          <p className="rvu-kosong">Tidak ada Kompromin yang cocok dengan saringan ini.</p>
        ) : (
          <ul className="rvu-daftar">
            {tampil.map(({ k, c, terlewat }) => (
              <li key={k.id}>
                <button type="button" className="rvu-kartu rvk-kartu" onClick={() => buka(k)}>
                  <span className="rvu-kartu-isi">
                    <span className="rvk-judul">{k.judul}</span>
                    <span className="rvk-sub">{k.opdNama} · tahun data {k.tahun}</span>
                    {terlewat.length > 0 && (
                      <span className="rvk-terlewat">
                        <AlertTriangle size={13} aria-hidden="true" /> Reviu {terlewat.join(', ')} terlewat
                      </span>
                    )}
                  </span>
                  <span className="rvu-kartu-status">
                    {memuat ? (
                      <span className="rvu-lencana">Memuat…</span>
                    ) : c.direviu === 0 ? (
                      <span className="rvu-lencana">Belum direviu</span>
                    ) : (
                      <>
                        <span className="rvk-angka-pihak">
                          <span>Walidata <b>{c.walidata}/{JUMLAH}</b></span>
                          <span>BPS <b>{c.bps}/{JUMLAH}</b></span>
                        </span>
                        <Batang persen={(c.sudah / c.direviu) * 100} label={`${c.sudah} dari ${c.direviu} indikator sudah ditindaklanjuti`} />
                        <span className="rvk-angka-tl">Ditindaklanjuti {c.sudah}/{c.direviu}</span>
                      </>
                    )}
                  </span>
                  <ArrowRight size={16} className="rvu-kartu-panah" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {item && (
        <Modal isOpen onClose={tutup} title={`Reviu ${item.judul}`} className="rvu-modal rvk-modal">
          <div className="rvu-konteks">
            <p className="rvk-sub">{item.opdNama} · tahun data {item.tahun} · <b>reviu {tahun}</b></p>
            <p className="rvk-sub">
              Walidata {cItem.walidata}/{JUMLAH} · BPS {cItem.bps}/{JUMLAH} · ditindaklanjuti {cItem.sudah}/{cItem.direviu}
            </p>
          </div>

          <ol className="rvu-tahap rvk-domain" role="tablist" aria-label="Aspek reviu">
            {DOMAIN_REVIU.map((d) => {
              const c = hitung(peta, item.id, tahun, d.indikator);
              return (
                <li key={d.id}>
                  <button type="button" role="tab" aria-selected={domain === d.id}
                    className={`rvu-tahap-btn${domain === d.id ? ' aktif' : ''}`} onClick={() => setDomain(d.id)}>
                    <span className="rvu-tahap-teks">
                      <span className="rvu-tahap-judul">{d.nama}</span>
                      <span className="rvu-tahap-angka">{c.direviu}/{d.indikator.length} direviu</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>

          <ol className="rvk-indikator" role="tabpanel" aria-label={domainAktif.nama}>
            {domainAktif.indikator.map((ind) => {
              const r = peta.get(kunci(item.id, tahun, ind.kode));
              return (
                <li key={ind.kode} className="rvk-ind">
                  <div className="rvk-ind-kepala">
                    <span className="rvu-nomor" aria-hidden="true">{NOMOR[ind.kode]}</span>
                    <p>{ind.nama}</p>
                  </div>
                  <div className="rvk-pihak-baris">
                    {PIHAK_REVIU.map((ph) => (
                      <KolomPihak key={ph.id} pihak={ph} data={r?.[ph.id]}
                        bolehIsi={PENGISI[ph.id].includes(peran)}
                        sibuk={sibuk === `${ind.kode}|${ph.id}`}
                        labelSibuk={labelSibuk}
                        onKirim={(f, c) => kirim(ind.kode, ph.id, f, c)}
                        onHapus={() => hapus(ind.kode, ph.id)}
                        onBuka={() => bukaBerkas(ind.kode, ph.id)} />
                    ))}
                  </div>
                  <TindakLanjut r={r} bolehIsi={pemilik} namaOpd={item.opdNama} sibuk={sibuk === `${ind.kode}|tl`}
                    onSimpan={(draf) => simpanTl(ind.kode, draf)} />
                </li>
              );
            })}
          </ol>
        </Modal>
      )}
    </div>
  );
}
