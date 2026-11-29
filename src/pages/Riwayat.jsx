import React, { useEffect, useMemo, useState } from 'react';
import Modal from '../components/Modal';
import {
  Building2,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  History,
  Image as ImageIcon,
  MapPin,
  NotebookPen,
  Search,
  Trash2,
  Upload,
  User,
  X
} from 'lucide-react';
import { TAHAP, INFO_STATUS, PILIHAN_STATUS as RINGKASAN, labelStatus, tanggalKegiatan, adaNotulen } from '../utils/statusPembinaan';
import { formatDateIndo, compressImageFile, formatBytes } from '../utils/helpers';
import { upsertPembinaanToSupabase, deletePembinaanFromSupabase, upsertGalleryToSupabase, deleteGalleryFromSupabase } from '../services/supabaseService';

const namaBulan = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'Tanpa tanggal' : d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
};

export default function Riwayat({
  pembinaanList = [],
  setPembinaanList,
  galleryList = [],
  setGalleryList,
  opdList = [],
  currentRole,
  currentPermissions
}) {
  const isBpsUser = currentRole?.id === 'role-admin' || currentRole?.id === 'role-ketua-tim' || Boolean(currentPermissions.approvePembinaan);
  const [mode, setMode] = useState('kegiatan');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterOpd, setFilterOpd] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [detailId, setDetailId] = useState(null);
  const [pesan, setPesan] = useState('');

  const [lightboxAlbum, setLightboxAlbum] = useState(null);
  const [isCompleteModalOpen, setIsCompleteModalOpen] = useState(false);
  const [targetItem, setTargetItem] = useState(null);
  const [completionData, setCompletionData] = useState({ notulen: '', catatanBps: '', fotoList: [], notulenDocUrl: '', notulenFileName: '' });
  const [isUploadGalleryModalOpen, setIsUploadGalleryModalOpen] = useState(false);
  const [galleryFormData, setGalleryFormData] = useState({
    pembinaanId: '', judulKegiatan: '', opdId: opdList[0]?.id || '', tanggal: new Date().toISOString().split('T')[0], keterangan: '', photos: []
  });

  useEffect(() => {
    if (!pesan) return undefined;
    const t = setTimeout(() => setPesan(''), 6000);
    return () => clearTimeout(t);
  }, [pesan]);

  // Panah kiri/kanan untuk berpindah foto saat album terbuka.
  useEffect(() => {
    if (!lightboxAlbum || lightboxAlbum.photos.length < 2) return undefined;
    const tombol = (e) => {
      if (e.key === 'ArrowLeft') handlePrevPhoto();
      if (e.key === 'ArrowRight') handleNextPhoto();
    };
    document.addEventListener('keydown', tombol);
    return () => document.removeEventListener('keydown', tombol);
  });

  const kata = searchTerm.trim().toLowerCase();
  const cocokCari = (teks) => teks.some((t) => (t || '').toLowerCase().includes(kata));

  const filteredHistory = useMemo(() => pembinaanList
    .filter((it) => !kata || cocokCari([it.opdNama, it.topik, it.jenis, it.pembinaBPS, it.notulen, it.lokasi]))
    .filter((it) => filterOpd === 'ALL' || it.opdId === filterOpd)
    .filter((it) => filterStatus === 'ALL' || it.status === filterStatus)
    .sort((a, b) => {
      const selisih = new Date(tanggalKegiatan(b)) - new Date(tanggalKegiatan(a));
      return selisih;
    }), [pembinaanList, kata, filterOpd, filterStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  const grupBulan = useMemo(() => {
    const grup = [];
    for (const it of filteredHistory) {
      const nama = namaBulan(tanggalKegiatan(it));
      if (!grup.length || grup[grup.length - 1].nama !== nama) grup.push({ nama, isi: [] });
      grup[grup.length - 1].isi.push(it);
    }
    return grup;
  }, [filteredHistory]);

  const filteredGallery = galleryList
    .filter((p) => !kata || cocokCari([p.judulKegiatan, p.opdNama, p.keterangan]))
    .filter((p) => filterOpd === 'ALL' || p.opdId === filterOpd);

  // Foto dari kegiatan yang sama digabung jadi satu album, supaya tidak muncul kartu berulang.
  const albumGaleri = useMemo(() => {
    const peta = new Map();
    for (const p of filteredGallery) {
      const kunci = p.pembinaanId && p.pembinaanId !== 'pem-custom'
        ? p.pembinaanId
        : `${p.judulKegiatan}|${p.opdId}|${p.tanggal}`;
      if (!peta.has(kunci)) peta.set(kunci, { kunci, info: p, foto: [] });
      peta.get(kunci).foto.push(p);
    }
    return [...peta.values()].sort((a, b) => new Date(b.info.tanggal) - new Date(a.info.tanggal));
  }, [filteredGallery]);

  const bukaAlbumGaleri = (album, idx = 0) => openLightboxAlbum(
    album.foto.map((p) => ({ url: p.fotoUrl, caption: p.judulKegiatan, galeriId: p.id })),
    idx,
    album.info
  );

  const hitungStatus = (status) => (status === 'ALL' ? pembinaanList.length : pembinaanList.filter((p) => p.status === status).length);
  const isFiltered = kata !== '' || filterOpd !== 'ALL' || filterStatus !== 'ALL';
  const handleResetFilters = () => {
    setSearchTerm('');
    setFilterOpd('ALL');
    setFilterStatus('ALL');
  };

  const getPhotosFromItem = (item) => {
    if (item.fotoList && item.fotoList.length > 0) return item.fotoList;
    if (item.dokumentasiUrl) {
      return [{ id: `f-${item.id}`, url: item.dokumentasiUrl, fileName: item.dokumentasiFileName || 'foto_dokumentasi.jpg', caption: item.topik }];
    }
    return [];
  };

  const openLightboxAlbum = (photos, initialIndex = 0, meta = {}) => {
    if (!photos || photos.length === 0) return;
    setLightboxAlbum({
      photos: photos.map((p) => (typeof p === 'string' ? { url: p } : p)),
      currentIndex: initialIndex,
      title: meta.topik || meta.judulKegiatan || 'Dokumentasi kegiatan',
      opdNama: meta.opdNama || '',
      tanggal: meta.tanggalPelaksanaan || meta.tanggal || '',
      keterangan: adaNotulen(meta) ? meta.notulen : meta.keterangan || ''
    });
  };
  const handlePrevPhoto = () => setLightboxAlbum((p) => p && ({ ...p, currentIndex: p.currentIndex > 0 ? p.currentIndex - 1 : p.photos.length - 1 }));
  const handleNextPhoto = () => setLightboxAlbum((p) => p && ({ ...p, currentIndex: p.currentIndex < p.photos.length - 1 ? p.currentIndex + 1 : 0 }));

  const handleOpenUploadGalleryModal = (preselectPemId = '') => {
    const targetPem = pembinaanList.find((p) => p.id === preselectPemId);
    setGalleryFormData(targetPem
      ? {
        pembinaanId: targetPem.id,
        judulKegiatan: targetPem.topik,
        opdId: targetPem.opdId,
        tanggal: tanggalKegiatan(targetPem),
        keterangan: adaNotulen(targetPem) ? targetPem.notulen : `Dokumentasi kegiatan ${targetPem.jenis} bersama ${targetPem.opdNama}`,
        photos: []
      }
      : { pembinaanId: '', judulKegiatan: '', opdId: opdList[0]?.id || '', tanggal: new Date().toISOString().split('T')[0], keterangan: '', photos: [] });
    setIsUploadGalleryModalOpen(true);
  };

  const handleOpenCompleteModal = (item) => {
    setTargetItem(item);
    setCompletionData({
      notulen: adaNotulen(item) ? item.notulen : '',
      catatanBps: item.catatanBps && item.catatanBps !== '-' ? item.catatanBps : '',
      fotoList: getPhotosFromItem(item),
      notulenDocUrl: item.notulenDocUrl || '',
      notulenFileName: item.notulenFileName || ''
    });
    setIsCompleteModalOpen(true);
  };

  const kompresFoto = async (files) => {
    const hasil = [];
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      const res = await compressImageFile(file, 1200, 1200, 0.72);
      hasil.push({
        id: `foto-${Date.now()}-${i}`,
        url: res.compressedUrl || URL.createObjectURL(file),
        fileName: file.name,
        name: file.name,
        caption: file.name,
        ukuranAkhir: res.compressedSize,
        originalSize: res.originalSize,
        compressedSize: res.compressedSize,
        ratio: res.ratio
      });
    }
    return hasil;
  };

  const handleMultiPhotoFileChange = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    const baru = await kompresFoto(files);
    setCompletionData((prev) => ({ ...prev, fotoList: [...prev.fotoList, ...baru] }));
    e.target.value = '';
  };

  const handleNotulenFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setCompletionData((prev) => ({ ...prev, notulenDocUrl: URL.createObjectURL(file), notulenFileName: file.name }));
  };

  const handleSaveCompletion = (e) => {
    e.preventDefault();
    if (!targetItem) return;
    const nowStamp = new Date().toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' });
    const logEntry = {
      tanggalPerubahan: nowStamp,
      diubahOleh: 'Tim Statistik Sektoral BPS',
      tanggalUsulanOPD: targetItem.tanggalUsulan,
      tanggalDitetapkanBPS: targetItem.tanggalPelaksanaan,
      catatanPerubahan: `BPS mencatat hasil pembinaan dan ${completionData.fotoList.length} foto dokumentasi.`
    };
    let completedEntry = null;
    const updatedList = pembinaanList.map((it) => {
      if (it.id !== targetItem.id) return it;
      completedEntry = {
        ...it,
        notulen: completionData.notulen,
        catatanBps: completionData.catatanBps,
        fotoList: completionData.fotoList,
        dokumentasiUrl: completionData.fotoList[0]?.url || it.dokumentasiUrl || '',
        dokumentasiFileName: completionData.fotoList[0]?.fileName || it.dokumentasiFileName || '',
        notulenDocUrl: completionData.notulenDocUrl,
        notulenFileName: completionData.notulenFileName,
        status: 'Selesai',
        riwayatPerubahan: [logEntry, ...(it.riwayatPerubahan || [])]
      };
      return completedEntry;
    });
    if (setPembinaanList) setPembinaanList(updatedList);
    if (completedEntry) upsertPembinaanToSupabase(completedEntry);

    const fotoBaru = completionData.fotoList.filter((pt) => !(targetItem.fotoList || []).some((lama) => lama.url === pt.url));
    if (fotoBaru.length && setGalleryList) {
      const items = fotoBaru.map((pt, i) => ({
        id: `gal-${targetItem.id}-${Date.now()}-${i}`,
        pembinaanId: targetItem.id,
        judulKegiatan: targetItem.topik,
        opdId: targetItem.opdId,
        opdNama: targetItem.opdNama,
        tanggal: tanggalKegiatan(targetItem),
        keterangan: completionData.notulen || 'Dokumentasi kegiatan pembinaan statistik sektoral.',
        fotoUrl: pt.url,
        fotoFileName: pt.fileName || 'foto_kegiatan.jpg'
      }));
      setGalleryList([...items, ...galleryList]);
      items.forEach((it) => upsertGalleryToSupabase(it));
    }
    setIsCompleteModalOpen(false);
    setTargetItem(null);
    setPesan(`Hasil pembinaan "${targetItem.topik}" tersimpan. Status berubah menjadi Selesai.`);
  };

  const handleMultiPhotoUploadGallery = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    const baru = await kompresFoto(files);
    setGalleryFormData((prev) => ({ ...prev, photos: [...prev.photos, ...baru] }));
    e.target.value = '';
  };

  const handleSaveGalleryPhotos = (e) => {
    e.preventDefault();
    if (!galleryFormData.photos.length) return;
    const opdNama = opdList.find((o) => o.id === galleryFormData.opdId)?.nama || 'OPD Pasaman';
    const newEntries = galleryFormData.photos.map((pt, i) => ({
      id: `gal-${Date.now()}-${i}`,
      pembinaanId: galleryFormData.pembinaanId || 'pem-custom',
      judulKegiatan: galleryFormData.judulKegiatan,
      opdId: galleryFormData.opdId,
      opdNama,
      tanggal: galleryFormData.tanggal,
      keterangan: galleryFormData.keterangan,
      fotoUrl: pt.url,
      fotoFileName: pt.name
    }));
    if (setGalleryList) {
      setGalleryList([...newEntries, ...galleryList]);
      newEntries.forEach((it) => upsertGalleryToSupabase(it));
    }
    if (galleryFormData.pembinaanId && setPembinaanList) {
      const fotoBaru = galleryFormData.photos.map((pt, i) => ({ id: `f-${Date.now()}-${i}`, url: pt.url, fileName: pt.name, caption: galleryFormData.judulKegiatan }));
      let simpan = null;
      const updated = pembinaanList.map((pem) => {
        if (pem.id !== galleryFormData.pembinaanId) return pem;
        const semua = [...(pem.fotoList || []), ...fotoBaru];
        simpan = { ...pem, fotoList: semua, dokumentasiUrl: semua[0]?.url || pem.dokumentasiUrl, dokumentasiFileName: semua[0]?.fileName || pem.dokumentasiFileName };
        return simpan;
      });
      setPembinaanList(updated);
      if (simpan) upsertPembinaanToSupabase(simpan);
    }
    setIsUploadGalleryModalOpen(false);
    setPesan(`${newEntries.length} foto ditambahkan ke dokumentasi "${galleryFormData.judulKegiatan}".`);
  };

  const handleDeleteGalleryPhoto = (galeriId) => {
    if (!window.confirm('Hapus foto ini dari dokumentasi?')) return;
    if (setGalleryList) setGalleryList(galleryList.filter((g) => g.id !== galeriId));
    deleteGalleryFromSupabase(galeriId);
    setLightboxAlbum((p) => {
      if (!p) return p;
      const sisa = p.photos.filter((x) => x.galeriId !== galeriId);
      if (!sisa.length) return null;
      return { ...p, photos: sisa, currentIndex: Math.min(p.currentIndex, sisa.length - 1) };
    });
    setPesan('Foto dihapus.');
  };

  const handleDeleteHistoryItem = (item) => {
    if (!window.confirm(`Hapus kegiatan "${item.topik}" (${item.opdNama}) beserta catatan dan fotonya?\n\nData yang dihapus tidak dapat dikembalikan.`)) return;
    if (setPembinaanList) {
      setPembinaanList((prev) => prev.filter((it) => it.id !== item.id));
      deletePembinaanFromSupabase(item.id);
    }
    if (setGalleryList) setGalleryList((prev) => prev.filter((p) => p.pembinaanId !== item.id));
    setPesan(`Kegiatan "${item.topik}" dihapus.`);
  };

  const handleDeleteNotulenOnly = (item) => {
    if (!window.confirm(`Kosongkan hasil pembinaan dan berita acara untuk "${item.topik}"? Status akan kembali menjadi Sedang berjalan.`)) return;
    const nowStamp = new Date().toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' });
    let simpan = null;
    const updated = pembinaanList.map((it) => {
      if (it.id !== item.id) return it;
      simpan = {
        ...it,
        notulen: '',
        notulenDocUrl: '',
        notulenFileName: '',
        catatanBps: '',
        status: 'Dalam Proses',
        riwayatPerubahan: [{ tanggalPerubahan: nowStamp, diubahOleh: 'Admin BPS', catatanPerubahan: 'Hasil pembinaan dan berita acara dikosongkan.' }, ...(it.riwayatPerubahan || [])]
      };
      return simpan;
    });
    if (setPembinaanList) setPembinaanList(updated);
    if (simpan) upsertPembinaanToSupabase(simpan);
    setIsCompleteModalOpen(false);
    setTargetItem(null);
    setPesan('Hasil pembinaan dikosongkan.');
  };

  const foto = lightboxAlbum?.photos[lightboxAlbum.currentIndex];
  const itemDetail = detailId ? pembinaanList.find((p) => p.id === detailId) : null;

  return (
    <div className="rwy">
      <div className="riwayat-header-banner">
        <div className="riwayat-header-title">
          <h2>Riwayat Pembinaan</h2>
          <p>Catatan setiap kegiatan pembinaan statistik bersama OPD: kapan dilaksanakan, apa hasilnya, dan foto dokumentasinya.</p>
        </div>
        {isBpsUser && (
          <div className="riwayat-header-actions">
            <button type="button" onClick={() => handleOpenUploadGalleryModal()} className="btn btn-secondary">
              <Upload size={16} aria-hidden="true" /> Tambah Foto Dokumentasi
            </button>
          </div>
        )}
      </div>

      {pesan && (
        <div className="rwy-pesan" role="status">
          <Check size={16} aria-hidden="true" /> <span>{pesan}</span>
          <button type="button" className="rwy-pesan-tutup" onClick={() => setPesan('')} aria-label="Tutup pesan"><X size={14} aria-hidden="true" /></button>
        </div>
      )}

      <div className="rwy-panel rwy-saring">
        <div className="segmented-tabs" role="tablist" aria-label="Tampilan">
          <button type="button" role="tab" aria-selected={mode === 'kegiatan'} className={`segmented-tab-btn ${mode === 'kegiatan' ? 'active' : ''}`} onClick={() => setMode('kegiatan')}>
            <History size={15} aria-hidden="true" /> Kegiatan ({filteredHistory.length})
          </button>
          <button type="button" role="tab" aria-selected={mode === 'foto'} className={`segmented-tab-btn ${mode === 'foto' ? 'active' : ''}`} onClick={() => setMode('foto')}>
            <ImageIcon size={15} aria-hidden="true" /> Foto ({filteredGallery.length})
          </button>
        </div>
        <div className="rwy-saring-baris">
          <div className="rwy-cari">
            <Search size={18} aria-hidden="true" />
            <input type="search" className="form-input" placeholder="Cari kegiatan atau OPD" aria-label="Cari kegiatan atau OPD"
              value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
            {searchTerm && (
              <button type="button" className="rwy-cari-hapus" onClick={() => setSearchTerm('')} aria-label="Hapus pencarian"><X size={16} aria-hidden="true" /></button>
            )}
          </div>
          <select className="form-select rwy-pilih" aria-label="Saring instansi" value={filterOpd} onChange={(e) => setFilterOpd(e.target.value)}>
            <option value="ALL">Semua instansi</option>
            {opdList.map((o) => <option key={o.id} value={o.id}>{o.nama}</option>)}
          </select>
          {mode === 'kegiatan' && (
            <select className="form-select rwy-pilih" aria-label="Saring status" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              {RINGKASAN.map((r) => <option key={r.status} value={r.status}>{r.label} ({hitungStatus(r.status)})</option>)}
            </select>
          )}
        </div>
        {isFiltered && (
          <p className="rwy-hitungan">
            {mode === 'kegiatan' ? `${filteredHistory.length} dari ${pembinaanList.length} kegiatan` : `${albumGaleri.length} kegiatan · ${filteredGallery.length} foto`}
            <button type="button" className="rwy-tautan" onClick={handleResetFilters}>Tampilkan semua</button>
          </p>
        )}
      </div>

      {mode === 'kegiatan' && filteredHistory.length === 0 && (
        <div className="rwy-panel empty-state">
          <div className="empty-state-icon">{isFiltered ? <Search size={24} aria-hidden="true" /> : <History size={24} aria-hidden="true" />}</div>
          <p className="empty-state-title">{isFiltered ? 'Tidak ada kegiatan yang cocok' : 'Belum ada kegiatan pembinaan'}</p>
          <p className="empty-state-desc">
            {isFiltered ? 'Coba kata kunci lain, atau tampilkan semua kegiatan.' : 'Kegiatan muncul di sini setelah OPD mengajukan permohonan di menu Layanan Pembinaan.'}
          </p>
          {isFiltered && <button type="button" className="btn btn-secondary" onClick={handleResetFilters}>Tampilkan semua kegiatan</button>}
        </div>
      )}

      {mode === 'kegiatan' && grupBulan.map((g) => (
        <section key={g.nama} className="rwy-bulan" aria-labelledby={`bulan-${g.nama}`}>
          <h3 id={`bulan-${g.nama}`} className="rwy-bulan-judul">{g.nama}</h3>
          <ul className="rwy-daftar">
            {g.isi.map((item) => {
              const info = INFO_STATUS[item.status] || INFO_STATUS['Menunggu Persetujuan'];
              const jumlahFoto = getPhotosFromItem(item).length;
              const tgl = new Date(tanggalKegiatan(item));
              const valid = !Number.isNaN(tgl.getTime());
              return (
                <li key={item.id} className="rwy-kartu">
                  <div className="rwy-tanggal" aria-hidden="true">
                    <span className="rwy-tanggal-hari">{valid ? tgl.getDate() : '-'}</span>
                    <span className="rwy-tanggal-bulan">{valid ? tgl.toLocaleDateString('id-ID', { month: 'short' }) : ''}</span>
                  </div>
                  <div className="rwy-isi">
                    <div className="rwy-kepala">
                      <h4 className="rwy-judul">{item.topik}</h4>
                      <span className={`rwy-status ${info.kelas}`}>{labelStatus(item.status)}</span>
                    </div>
                    <p className="rwy-sub">{item.opdNama} · {item.jenis}</p>
                    <p className={`rwy-cuplikan ${adaNotulen(item) ? '' : 'rwy-cuplikan-kosong'}`}>
                      {adaNotulen(item) ? item.notulen : 'Hasil pembinaan belum dicatat.'}
                    </p>
                    <div className="rwy-kaki">
                      <span className="rwy-sub">
                        {[item.lokasi, jumlahFoto ? `${jumlahFoto} foto` : null].filter(Boolean).join(' · ')}
                      </span>
                      <button type="button" className="btn btn-secondary rwy-btn" onClick={() => setDetailId(item.id)}
                        aria-label={`Lihat detail ${item.topik}`}>
                        Lihat detail
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {itemDetail && (() => {
        const item = itemDetail;
        const info = INFO_STATUS[item.status] || INFO_STATUS['Menunggu Persetujuan'];
        const photos = getPhotosFromItem(item);
        const tutupDetail = () => setDetailId(null);
        return (
          <Modal isOpen onClose={tutupDetail} title={item.topik} className="rwy-modal-detail">
            <p className="rwy-sub rwy-detail-sub">
              <Building2 size={14} aria-hidden="true" /> {item.opdNama} · {item.jenis}
              <span className={`rwy-status ${info.kelas}`}>{labelStatus(item.status)}</span>
            </p>

            <ol className="rwy-tahap" aria-label={`Tahap: ${TAHAP[info.tahap - 1]}`}>
              {TAHAP.map((t, i) => (
                <li key={t} className={i + 1 < info.tahap ? 'rwy-tahap-lewat' : i + 1 === info.tahap ? 'rwy-tahap-kini' : ''}>
                  <span className="rwy-tahap-titik" aria-hidden="true">{i + 1 < info.tahap || info.tahap === 4 ? <Check size={11} /> : null}</span>
                  <span className="rwy-tahap-label">{t}</span>
                </li>
              ))}
            </ol>
            <p className="rwy-arti">{info.arti}</p>

            <dl className="rwy-info">
              <div><dt><CalendarDays size={14} aria-hidden="true" /> Tanggal</dt><dd>{formatDateIndo(tanggalKegiatan(item))}{item.waktuPembinaan ? `, ${item.waktuPembinaan}` : ''}</dd></div>
              {item.lokasi && <div><dt><MapPin size={14} aria-hidden="true" /> Tempat</dt><dd>{item.lokasi}</dd></div>}
              {item.pembinaBPS && <div><dt><User size={14} aria-hidden="true" /> Pembina BPS</dt><dd>{item.pembinaBPS}</dd></div>}
              {(item.namaPIC || item.perwakilanOPD) && <div><dt><User size={14} aria-hidden="true" /> Perwakilan OPD</dt><dd>{item.perwakilanOPD || item.namaPIC}</dd></div>}
            </dl>

            <div className="rwy-hasil">
              <p className="rwy-hasil-judul">Hasil pembinaan</p>
              {adaNotulen(item)
                ? <p className="rwy-hasil-teks">{item.notulen}</p>
                : <p className="rwy-hasil-kosong">Belum dicatat.{isBpsUser ? ' Tekan "Catat Hasil" setelah kegiatan selesai.' : ' BPS akan mencatatnya setelah kegiatan selesai.'}</p>}
              {item.catatanBps && item.catatanBps !== '-' && (
                <p className="rwy-catatan"><strong>Tindak lanjut untuk OPD:</strong> {item.catatanBps}</p>
              )}
              {item.notulenDocUrl && item.notulenFileName && (
                <a className="rwy-tautan" href={item.notulenDocUrl} target="_blank" rel="noreferrer">
                  <FileText size={14} aria-hidden="true" /> Berita acara: {item.notulenFileName}
                </a>
              )}
            </div>

            {photos.length > 0 && (
              <div className="rwy-foto">
                {photos.slice(0, 6).map((pt, idx) => (
                  <button key={pt.id || idx} type="button" className="rwy-foto-mini" aria-label={`Lihat foto ${idx + 1} dari ${photos.length}`}
                    onClick={() => { tutupDetail(); openLightboxAlbum(photos, idx, item); }}>
                    <img src={pt.url} alt="" />
                    {idx === 5 && photos.length > 6 && <span className="rwy-foto-lebih">+{photos.length - 5}</span>}
                  </button>
                ))}
              </div>
            )}

            {item.riwayatPerubahan?.length > 0 && (
              <details className="rwy-log">
                <summary>Riwayat perubahan ({item.riwayatPerubahan.length})</summary>
                <ul>
                  {item.riwayatPerubahan.map((l, i) => (
                    <li key={i}><span>{l.tanggalPerubahan}</span> {l.diubahOleh}: {l.catatanPerubahan}</li>
                  ))}
                </ul>
              </details>
            )}

            <div className="rwy-aksi">
              {isBpsUser && (
                <button type="button" className="btn btn-primary rwy-btn" onClick={() => { tutupDetail(); handleOpenCompleteModal(item); }}>
                  <NotebookPen size={15} aria-hidden="true" /> {adaNotulen(item) ? 'Ubah Hasil' : 'Catat Hasil'}
                </button>
              )}
              <button type="button" className="btn btn-secondary rwy-btn" onClick={() => { tutupDetail(); handleOpenUploadGalleryModal(item.id); }}>
                <Upload size={15} aria-hidden="true" /> Tambah Foto
              </button>
              {isBpsUser && (
                <button type="button" className="btn btn-secondary rwy-btn rwy-btn-hapus" onClick={() => { tutupDetail(); handleDeleteHistoryItem(item); }}>
                  <Trash2 size={15} aria-hidden="true" /> Hapus
                </button>
              )}
            </div>
          </Modal>
        );
      })()}

      {mode === 'foto' && filteredGallery.length === 0 && (
        <div className="rwy-panel empty-state">
          <div className="empty-state-icon"><ImageIcon size={24} aria-hidden="true" /></div>
          <p className="empty-state-title">{isFiltered ? 'Tidak ada foto yang cocok' : 'Belum ada foto dokumentasi'}</p>
          <p className="empty-state-desc">Foto ditambahkan lewat tombol "Tambah Foto" pada setiap kegiatan.</p>
        </div>
      )}

      {mode === 'foto' && albumGaleri.length > 0 && (
        <ul className="rwy-galeri">
          {albumGaleri.map((album) => {
            const { info, foto } = album;
            const tampil = foto.slice(0, 3);
            const sisa = foto.length - tampil.length;
            return (
              <li key={album.kunci} className="rwy-galeri-item">
                <button type="button" className={`rwy-kolase rwy-kolase-${tampil.length}`} onClick={() => bukaAlbumGaleri(album)}
                  aria-label={`Buka ${foto.length} foto kegiatan ${info.judulKegiatan}`}>
                  {tampil.map((p, i) => (
                    <span key={p.id} className="rwy-kolase-sel">
                      <img src={p.fotoUrl} alt="" loading="lazy" />
                      {i === tampil.length - 1 && sisa > 0 && <span className="rwy-kolase-lebih">+{sisa}</span>}
                    </span>
                  ))}
                  {foto.length > 1 && <span className="rwy-kolase-jumlah"><ImageIcon size={13} aria-hidden="true" /> {foto.length}</span>}
                </button>
                <div className="rwy-galeri-teks">
                  <h4>{info.judulKegiatan}</h4>
                  <p className="rwy-sub">{info.opdNama} · {formatDateIndo(info.tanggal)}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal isOpen={isUploadGalleryModalOpen} onClose={() => setIsUploadGalleryModalOpen(false)} title="Tambah foto dokumentasi">
        <form onSubmit={handleSaveGalleryPhotos}>
          <div className="form-group">
            <label className="form-label" htmlFor="rwy-g-kegiatan">Kegiatan</label>
            <select id="rwy-g-kegiatan" className="form-select" value={galleryFormData.pembinaanId}
              onChange={(e) => {
                const pem = pembinaanList.find((p) => p.id === e.target.value);
                setGalleryFormData((prev) => (pem
                  ? { ...prev, pembinaanId: pem.id, judulKegiatan: pem.topik, opdId: pem.opdId, tanggal: tanggalKegiatan(pem),
                    keterangan: adaNotulen(pem) ? pem.notulen : `Dokumentasi kegiatan ${pem.jenis} bersama ${pem.opdNama}` }
                  : { ...prev, pembinaanId: '', judulKegiatan: '', keterangan: '' }));
              }}>
              <option value="">Kegiatan lain (isi manual di bawah)</option>
              {pembinaanList.map((pem) => <option key={pem.id} value={pem.id}>{pem.opdNama}: {pem.topik}</option>)}
            </select>
            <span className="form-hint">Memilih kegiatan akan mengisi judul, instansi, dan tanggal secara otomatis, dan fotonya muncul di kartu kegiatan.</span>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="rwy-g-judul">Judul kegiatan</label>
            <input id="rwy-g-judul" type="text" className="form-input" placeholder="Contoh: Rapat pembinaan metadata pertanian"
              value={galleryFormData.judulKegiatan} onChange={(e) => setGalleryFormData({ ...galleryFormData, judulKegiatan: e.target.value })} required />
          </div>
          <div className="rwy-form-dua">
            <div className="form-group">
              <label className="form-label" htmlFor="rwy-g-opd">Instansi</label>
              <select id="rwy-g-opd" className="form-select" value={galleryFormData.opdId} onChange={(e) => setGalleryFormData({ ...galleryFormData, opdId: e.target.value })} required>
                {opdList.map((o) => <option key={o.id} value={o.id}>{o.nama}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="rwy-g-tgl">Tanggal kegiatan</label>
              <input id="rwy-g-tgl" type="date" className="form-input" value={galleryFormData.tanggal}
                onChange={(e) => setGalleryFormData({ ...galleryFormData, tanggal: e.target.value })} required />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="rwy-g-ket">Keterangan foto</label>
            <textarea id="rwy-g-ket" className="form-textarea" rows={2} placeholder="Contoh: Diskusi definisi variabel luas panen bersama Dinas Pertanian"
              value={galleryFormData.keterangan} onChange={(e) => setGalleryFormData({ ...galleryFormData, keterangan: e.target.value })} required />
          </div>
          <PilihFoto id="rwy-g-file" foto={galleryFormData.photos} onPilih={handleMultiPhotoUploadGallery}
            onHapus={(i) => setGalleryFormData((p) => ({ ...p, photos: p.photos.filter((_, j) => j !== i) }))} />
          <div className="rwy-modal-aksi">
            <button type="button" onClick={() => setIsUploadGalleryModalOpen(false)} className="btn btn-secondary">Batal</button>
            <button type="submit" className="btn btn-primary" disabled={!galleryFormData.photos.length}>
              <Upload size={15} aria-hidden="true" /> Simpan {galleryFormData.photos.length || ''} foto
            </button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={isCompleteModalOpen} onClose={() => { setIsCompleteModalOpen(false); setTargetItem(null); }} title="Catat hasil pembinaan">
        {targetItem && (
          <form onSubmit={handleSaveCompletion}>
            <div className="rwy-ringkas-kegiatan">
              <strong>{targetItem.topik}</strong>
              <span>{targetItem.opdNama} · {formatDateIndo(tanggalKegiatan(targetItem))}</span>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="rwy-c-notulen">Hasil dan kesepakatan</label>
              <textarea id="rwy-c-notulen" className="form-textarea" rows={4}
                placeholder="Tulis poin penting: apa yang dibahas, apa yang disepakati, dan rekomendasi BPS."
                value={completionData.notulen} onChange={(e) => setCompletionData({ ...completionData, notulen: e.target.value })} required />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="rwy-c-catatan">Tindak lanjut untuk OPD (opsional)</label>
              <input id="rwy-c-catatan" type="text" className="form-input" placeholder="Contoh: Kirim kamus data revisi paling lambat 30 September"
                value={completionData.catatanBps} onChange={(e) => setCompletionData({ ...completionData, catatanBps: e.target.value })} />
            </div>
            <PilihFoto id="rwy-c-file" foto={completionData.fotoList} onPilih={handleMultiPhotoFileChange}
              onHapus={(i) => setCompletionData((p) => ({ ...p, fotoList: p.fotoList.filter((_, j) => j !== i) }))} />
            <div className="form-group">
              <label className="form-label" htmlFor="rwy-c-ba">Berita acara atau notulen (PDF/Word, opsional)</label>
              <input id="rwy-c-ba" type="file" accept=".pdf,.doc,.docx" className="form-input rwy-input-file" onChange={handleNotulenFileChange} />
              {completionData.notulenFileName && <span className="form-hint">Terpilih: {completionData.notulenFileName}</span>}
            </div>
            <p className="form-hint">Setelah disimpan, status kegiatan berubah menjadi <strong>Selesai</strong>.</p>
            <div className="rwy-modal-aksi rwy-modal-aksi-pisah">
              {adaNotulen(targetItem) ? (
                <button type="button" className="btn btn-secondary rwy-btn-hapus" onClick={() => handleDeleteNotulenOnly(targetItem)}>
                  <Trash2 size={14} aria-hidden="true" /> Kosongkan hasil
                </button>
              ) : <span />}
              <div className="rwy-modal-aksi">
                <button type="button" onClick={() => { setIsCompleteModalOpen(false); setTargetItem(null); }} className="btn btn-secondary">Batal</button>
                <button type="submit" className="btn btn-primary"><NotebookPen size={15} aria-hidden="true" /> Simpan hasil</button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      <Modal isOpen={!!lightboxAlbum} onClose={() => setLightboxAlbum(null)} title={lightboxAlbum?.title || 'Foto dokumentasi'}>
        {lightboxAlbum && foto && (
          <div className="rwy-album">
            <div className="rwy-album-bingkai">
              <img src={foto.url} alt={foto.caption || lightboxAlbum.title} />
              {lightboxAlbum.photos.length > 1 && (
                <>
                  <button type="button" className="rwy-album-nav rwy-album-kiri" onClick={handlePrevPhoto} aria-label="Foto sebelumnya"><ChevronLeft size={20} aria-hidden="true" /></button>
                  <button type="button" className="rwy-album-nav rwy-album-kanan" onClick={handleNextPhoto} aria-label="Foto berikutnya"><ChevronRight size={20} aria-hidden="true" /></button>
                  <span className="rwy-album-hitung">{lightboxAlbum.currentIndex + 1} / {lightboxAlbum.photos.length}</span>
                </>
              )}
            </div>
            {lightboxAlbum.photos.length > 1 && (
              <div className="rwy-album-strip">
                {lightboxAlbum.photos.map((pt, idx) => (
                  <button key={idx} type="button" aria-label={`Foto ${idx + 1}`} aria-current={idx === lightboxAlbum.currentIndex}
                    className={idx === lightboxAlbum.currentIndex ? 'rwy-album-mini-aktif' : ''}
                    onClick={() => setLightboxAlbum((p) => ({ ...p, currentIndex: idx }))}>
                    <img src={pt.url} alt="" />
                  </button>
                ))}
              </div>
            )}
            <p className="rwy-sub">
              {[lightboxAlbum.opdNama, lightboxAlbum.tanggal && formatDateIndo(lightboxAlbum.tanggal)].filter(Boolean).join(' · ')}
            </p>
            {lightboxAlbum.keterangan && <p className="rwy-album-ket">{lightboxAlbum.keterangan}</p>}
            {lightboxAlbum.photos.length > 1 && <p className="form-hint">Gunakan tombol panah kiri dan kanan di keyboard untuk berpindah foto.</p>}
            {isBpsUser && foto.galeriId && (
              <div className="rwy-album-aksi">
                <button type="button" className="btn btn-secondary rwy-btn rwy-btn-hapus" onClick={() => handleDeleteGalleryPhoto(foto.galeriId)}>
                  <Trash2 size={14} aria-hidden="true" /> Hapus foto ini
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

function PilihFoto({ id, foto, onPilih, onHapus }) {
  return (
    <div className="form-group">
      <label className="form-label" htmlFor={id}>Foto dokumentasi (bisa pilih beberapa sekaligus)</label>
      <input id={id} type="file" multiple accept="image/*" className="form-input rwy-input-file" onChange={onPilih} />
      <span className="form-hint">Foto otomatis diperkecil agar cepat dimuat.</span>
      {foto.length > 0 && (
        <ul className="rwy-pilih-foto" aria-label={`${foto.length} foto terpilih`}>
          {foto.map((pt, i) => (
            <li key={pt.id || i}>
              <img src={pt.url} alt={pt.fileName || pt.name || ''} />
              {(pt.compressedSize || pt.ukuranAkhir) && <span>{formatBytes(pt.compressedSize || pt.ukuranAkhir)}</span>}
              <button type="button" onClick={() => onHapus(i)} aria-label={`Hapus foto ${pt.fileName || pt.name || i + 1}`}><X size={12} aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
