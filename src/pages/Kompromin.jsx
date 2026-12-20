import React, { useState, useRef, useId } from 'react';
import Modal from '../components/Modal';
import PilihCari from '../components/PilihCari';
import TabelTerbitKompromin from '../components/TabelTerbitKompromin';
import { beriPesan } from '../utils/pesan';
import {
  FileText,
  Download,
  Upload,
  Filter,
  CheckCircle2,
  Clock,
  Inbox,
  Plus,
  Edit,
  Trash2,
  Eye,
  Image as ImageIcon,
  BookOpen,
  Search,
  Loader2,
  RotateCcw,
  LayoutGrid,
  Table2
} from 'lucide-react';
import { compressImageFile, formatBytes } from '../utils/helpers';
import { extractPdfFirstPageCover, isPdfFile } from '../utils/pdfCover';
import { upsertKomprominToSupabase, deleteKomprominFromSupabase } from '../services/supabaseService';

const DEFAULT_FALLBACK_COVER = 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=600&auto=format&fit=crop&q=80';

export default function Kompromin({
  komprominList = [],
  setKomprominList,
  opdList = [],
  currentRole,
  currentPermissions
}) {
  const isBpsUser = currentRole?.id === 'role-admin' || currentRole?.id === 'role-ketua-tim' || Boolean(currentPermissions.verifyKompromin);

  const [searchTerm, setSearchTerm] = useState('');
  const [filterOpd, setFilterOpd] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  // Tampilan halaman: katalog buku atau tabel penerbitan per tahun.
  const [tampilan, setTampilan] = useState('katalog');

  // Modals state
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [detailItem, setDetailItem] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isExtractingCover, setIsExtractingCover] = useState(false);
  const [coverStatus, setCoverStatus] = useState({ type: 'idle', message: '' });
  const [pdfAutoCover, setPdfAutoCover] = useState(null);
  const [hasCustomCover, setHasCustomCover] = useState(false);

  const pdfExtractRequestRef = useRef(0);
  const coverInputRef = useRef(null);
  const formId = useId();

  const [formData, setFormData] = useState({
    judul: '',
    opdId: opdList[0]?.id || '',
    tahun: new Date().getFullYear(),
    statusVerifikasi: 'Terverifikasi',
    ringkasan: '',
    coverUrl: '',
    coverFileName: '',
    fileUrl: '',
    fileName: '',
    dibinaBps: false
  });

  const resetForm = () => {
    pdfExtractRequestRef.current += 1;
    setFormData({
      judul: '',
      opdId: opdList[0]?.id || '',
      tahun: new Date().getFullYear(),
      statusVerifikasi: 'Terverifikasi',
      ringkasan: '',
      coverUrl: '',
      coverFileName: '',
      fileUrl: '',
      fileName: '',
      dibinaBps: false
    });
    setEditingItem(null);
    setIsExtractingCover(false);
    setCoverStatus({ type: 'idle', message: '' });
    setPdfAutoCover(null);
    setHasCustomCover(false);
    if (coverInputRef.current) {
      coverInputRef.current.value = '';
    }
  };

  const handleOpenCreateModal = () => {
    resetForm();
    setIsFormModalOpen(true);
  };

  const handleOpenEditModal = (item) => {
    pdfExtractRequestRef.current += 1;
    setEditingItem(item);
    setFormData({
      judul: item.judul || '',
      opdId: item.opdId || opdList[0]?.id || '',
      tahun: item.tahun || 2026,
      statusVerifikasi: item.statusVerifikasi || 'Terverifikasi',
      ringkasan: item.ringkasan || '',
      coverUrl: item.coverUrl || DEFAULT_FALLBACK_COVER,
      coverFileName: item.coverFileName || '',
      fileUrl: item.fileUrl || '/docs/kompromin_publikasi.pdf',
      fileName: item.fileName || 'kompromin_publikasi.pdf',
      dibinaBps: Boolean(item.dibinaBps)
    });
    setIsExtractingCover(false);
    setCoverStatus({ type: 'idle', message: '' });
    setPdfAutoCover(null);
    setHasCustomCover(false);
    setIsFormModalOpen(true);
  };

  // Handler for uploading custom cover image file with automatic compression
  const handleCoverFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    try {
      const res = await compressImageFile(file, 800, 800, 0.72);
      const displayUrl = res.compressedUrl || URL.createObjectURL(file);
      const displayName = res.isCompressed
        ? `${file.name} (Terkompres ${res.ratio}% - ${formatBytes(res.compressedSize)})`
        : file.name;

      setHasCustomCover(true);
      setFormData(prev => ({
        ...prev,
        coverUrl: displayUrl,
        coverFileName: displayName
      }));
      setCoverStatus({ type: 'idle', message: '' });
    } catch (err) {
      console.error('Error compressing cover image:', err);
      setCoverStatus({
        type: 'error',
        message: 'Gambar sampul gagal dibaca. Pilih file JPG atau PNG lain.'
      });
    }
  };

  // Handler for uploading document file (PDF/Doc) and extracting page 1 as default cover
  const handleDocumentFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const objectUrl = URL.createObjectURL(file);
    setFormData(prev => ({
      ...prev,
      fileUrl: objectUrl,
      fileName: file.name
    }));

    if (!isPdfFile(file)) {
      pdfExtractRequestRef.current += 1;
      setIsExtractingCover(false);
      setPdfAutoCover(null);
      setCoverStatus({
        type: 'info',
        message: 'Sampul otomatis hanya untuk PDF. Anda bisa memakai gambar sampul sendiri.'
      });
      return;
    }

    const requestId = pdfExtractRequestRef.current + 1;
    pdfExtractRequestRef.current = requestId;
    setIsExtractingCover(true);
    setCoverStatus({
      type: 'loading',
      message: 'Membuat sampul dari halaman 1...'
    });

    try {
      const res = await extractPdfFirstPageCover(file);
      if (pdfExtractRequestRef.current !== requestId) return;

      const autoLabel = `Halaman 1 PDF (${file.name}, ${formatBytes(res.compressedSize)})`;
      setPdfAutoCover({ url: res.coverUrl, label: autoLabel });

      if (!hasCustomCover) {
        setFormData(prev => ({
          ...prev,
          coverUrl: res.coverUrl,
          coverFileName: autoLabel
        }));
        setCoverStatus({
          type: 'success',
          message: `Sampul default otomatis diambil dari halaman awal PDF (${res.pageCount} halaman).`
        });
      } else {
        setCoverStatus({ type: 'idle', message: '' });
      }
    } catch (err) {
      if (pdfExtractRequestRef.current !== requestId) return;
      console.error('Error extracting PDF first page cover:', err);
      setPdfAutoCover(null);
      setCoverStatus({
        type: 'error',
        message: err?.message || 'Halaman 1 PDF gagal dibaca. Anda bisa memakai gambar sampul sendiri.'
      });
    } finally {
      if (pdfExtractRequestRef.current === requestId) {
        setIsExtractingCover(false);
      }
    }
  };

  const handleUsePdfFirstPageCover = () => {
    if (!pdfAutoCover) return;
    setHasCustomCover(false);
    if (coverInputRef.current) {
      coverInputRef.current.value = '';
    }
    setFormData(prev => ({
      ...prev,
      coverUrl: pdfAutoCover.url,
      coverFileName: pdfAutoCover.label
    }));
    setCoverStatus({
      type: 'success',
      message: 'Sampul publikasi dikembalikan ke halaman awal dokumen PDF.'
    });
  };

  const handleSavePublication = async (e) => {
    e.preventDefault();
    if (isSaving || isExtractingCover) return;

    const opdObj = opdList.find(o => o.id === formData.opdId);
    const opdNama = opdObj ? opdObj.nama : 'Dinas Pemkab Pasaman';
    const resolvedCoverUrl = formData.coverUrl || DEFAULT_FALLBACK_COVER;
    const resolvedCoverFileName = formData.coverFileName || (formData.coverUrl ? 'Halaman 1 PDF' : 'Gambar Default');
    const resolvedFileUrl = formData.fileUrl || '/docs/kompromin_publikasi.pdf';
    const resolvedFileName = formData.fileName || 'kompromin_publikasi.pdf';

    setIsSaving(true);
    try {
      if (editingItem) {
        const updatedEntry = {
          ...editingItem,
          judul: formData.judul,
          namaKompromin: formData.judul,
          opdId: formData.opdId,
          opdNama: opdNama,
          tahun: Number(formData.tahun) || new Date().getFullYear(),
          statusVerifikasi: formData.statusVerifikasi,
          perencanaanData: editingItem.perencanaanData || 'Selesai',
          pengumpulanData: editingItem.pengumpulanData || (formData.statusVerifikasi === 'Terverifikasi' ? 'Selesai' : 'Proses'),
          pemeriksaanData: editingItem.pemeriksaanData || (formData.statusVerifikasi === 'Terverifikasi' ? 'Selesai' : 'Belum'),
          publikasiData: editingItem.publikasiData || (formData.statusVerifikasi === 'Terverifikasi' ? 'Telah Terverifikasi' : 'Belum'),
          ringkasan: formData.ringkasan,
          catatan: formData.ringkasan,
          coverUrl: resolvedCoverUrl,
          coverFileName: resolvedCoverFileName,
          fileUrl: resolvedFileUrl,
          fileName: resolvedFileName,
          dibinaBps: formData.dibinaBps
        };

        const res = await upsertKomprominToSupabase(updatedEntry);

        const updated = komprominList.map(it => it.id === editingItem.id ? updatedEntry : it);
        if (setKomprominList) setKomprominList(updated);

        if (res?.success) {
          beriPesan('Publikasi Kompromin berhasil diperbarui.');
        } else {
          beriPesan(`Perubahan tersimpan di perangkat ini, tetapi gagal dikirim ke server (${res?.error || "koneksi bermasalah"}).`, 'galat');
        }
      } else {
        const isVer = formData.statusVerifikasi === 'Terverifikasi';
        const newEntry = {
          id: `komp-${Date.now()}`,
          judul: formData.judul,
          namaKompromin: formData.judul,
          opdId: formData.opdId,
          opdNama: opdNama,
          tahun: Number(formData.tahun) || new Date().getFullYear(),
          statusVerifikasi: formData.statusVerifikasi,
          perencanaanData: 'Selesai',
          pengumpulanData: isVer ? 'Selesai' : 'Proses',
          pemeriksaanData: isVer ? 'Selesai' : 'Belum',
          publikasiData: isVer ? 'Telah Terverifikasi' : 'Belum',
          tanggalTerbit: new Date().toISOString().split('T')[0],
          jumlahTabel: 16,
          ringkasan: formData.ringkasan,
          catatan: formData.ringkasan,
          coverUrl: resolvedCoverUrl,
          coverFileName: resolvedCoverFileName,
          fileUrl: resolvedFileUrl,
          fileName: resolvedFileName,
          dibinaBps: formData.dibinaBps
        };

        const res = await upsertKomprominToSupabase(newEntry);

        if (setKomprominList) setKomprominList([newEntry, ...komprominList]);

        if (res?.success) {
          beriPesan('Publikasi Kompromin resmi berhasil diunggah.');
        } else {
          beriPesan(`Publikasi tersimpan di perangkat ini, tetapi gagal dikirim ke server (${res?.error || "koneksi bermasalah"}).`, 'galat');
        }
      }

      setIsFormModalOpen(false);
      resetForm();
    } catch (err) {
      console.error('Error saat menyimpan publikasi:', err);
      beriPesan('Terjadi kesalahan saat menyimpan publikasi: ' + err.message, 'galat');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeletePublication = async (id) => {
    if (window.confirm('Apakah Anda yakin ingin menghapus publikasi Kompromin ini?')) {
      if (setKomprominList) setKomprominList(komprominList.filter(item => item.id !== id));
      const res = await deleteKomprominFromSupabase(id);
      if (res && !res.success) {
        console.warn('Gagal menghapus dari Supabase:', res.error);
      }
    }
  };

  const filtered = komprominList.filter(item => {
    const displayTitle = item.judul || item.namaKompromin || '';
    const matchSearch = displayTitle.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        (item.opdNama && item.opdNama.toLowerCase().includes(searchTerm.toLowerCase())) ||
                        (item.ringkasan && item.ringkasan.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchOpd = filterOpd === 'ALL' || item.opdId === filterOpd;
    const currentStatus = item.statusVerifikasi || (item.publikasiData === 'Telah Terverifikasi' ? 'Terverifikasi' : 'Dalam Review');
    const matchStatus = filterStatus === 'ALL' || currentStatus === filterStatus;
    return matchSearch && matchOpd && matchStatus;
  });

  const getStatusBadge = (status) => {
    if (status === 'Terverifikasi' || status === 'Telah Terverifikasi') {
      return { cls: 'badge-success', icon: <CheckCircle2 size={11} />, label: 'Terverifikasi' };
    }
    if (status === 'Dalam Review' || status === 'Proses') {
      return { cls: 'badge-warning', icon: <Clock size={11} />, label: 'Dalam Review' };
    }
    return { cls: 'badge-info', icon: <FileText size={11} />, label: status || 'Draft OPD' };
  };

  const isItemVerified = (item) => {
    if (!item) return false;
    const st = (item.statusVerifikasi || (item.publikasiData === 'Telah Terverifikasi' ? 'Terverifikasi' : 'Dalam Review')).toLowerCase();
    return st.includes('terverifikasi');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Header Banner */}
      <div className="riwayat-header-banner">
        <div className="riwayat-header-title">
          <h2>Publikasi Kompromin</h2>
          <p>
            Katalog terpusat & publikasi Kompilasi Produk Administrasi (Kompromin) resmi OPD Kabupaten Pasaman.
          </p>
        </div>

        <div className="riwayat-header-actions">
          {isBpsUser && (
            <button onClick={handleOpenCreateModal} className="btn btn-primary" style={{ padding: '8px 16px', fontSize: '0.84rem' }}>
              <Plus size={15} />
              <span>Terbitkan Publikasi Baru</span>
            </button>
          )}
        </div>
      </div>

      <div className="segmented-tabs kmp-tampilan" role="tablist" aria-label="Tampilan Publikasi Kompromin">
        <button type="button" role="tab" aria-selected={tampilan === 'katalog'}
          className={`segmented-tab-btn ${tampilan === 'katalog' ? 'active' : ''}`} onClick={() => setTampilan('katalog')}>
          <LayoutGrid size={15} aria-hidden="true" /> Katalog Publikasi
        </button>
        <button type="button" role="tab" aria-selected={tampilan === 'tabel'}
          className={`segmented-tab-btn ${tampilan === 'tabel' ? 'active' : ''}`} onClick={() => setTampilan('tabel')}>
          <Table2 size={15} aria-hidden="true" /> Tabel Penerbitan per Tahun
        </button>
      </div>

      {tampilan === 'tabel' ? (
        <TabelTerbitKompromin komprominList={komprominList} opdList={opdList} />
      ) : (<>
      {/* Control Bar: Search & Filters */}
      <div className="riwayat-controls-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)' }}>
          <Filter size={15} />
          <span style={{ fontSize: '0.83rem', fontWeight: 700, color: 'var(--text-main)' }}>Filter Katalog ({filtered.length}):</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', minWidth: 0, maxWidth: '100%' }}>
          {/* Search Input */}
          <div style={{ position: 'relative', width: '210px' }}>
            <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              className="form-input"
              placeholder="Cari judul atau OPD..."
              style={{ paddingLeft: '32px', paddingRight: '8px', fontSize: '0.8rem', height: '36px' }}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <select className="form-select" style={{ width: 'auto', maxWidth: '100%', padding: '6px 12px', fontSize: '0.8rem', height: '36px' }} value={filterOpd} onChange={(e) => setFilterOpd(e.target.value)}>
            <option value="ALL">Semua Instansi</option>
            {opdList.map(opd => (
              <option key={opd.id} value={opd.id}>{opd.kode} - {opd.nama}</option>
            ))}
          </select>

          <select className="form-select" style={{ width: 'auto', padding: '6px 12px', fontSize: '0.8rem', height: '36px' }} value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
            <option value="ALL">Semua Status</option>
            <option value="Terverifikasi">Terverifikasi</option>
            <option value="Dalam Review">Dalam Review</option>
          </select>
        </div>
      </div>

      {/* Publication Cards Grid */}
      {filtered.length === 0 ? (
        <div className="glass-card empty-state">
          <div className="empty-state-icon"><Inbox size={24} /></div>
          <span className="empty-state-title">Tidak ada publikasi</span>
          <span className="empty-state-desc">
            {searchTerm
              ? `Tidak ada hasil untuk "${searchTerm}". Coba kata kunci lain.`
              : 'Tidak ada dokumen Kompromin yang sesuai filter.'}
          </span>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: '1.25rem' }}>
          {filtered.map(item => {
            const statusVal = item.statusVerifikasi || (item.publikasiData === 'Telah Terverifikasi' ? 'Terverifikasi' : 'Dalam Review');
            const badge = getStatusBadge(statusVal);
            const displayTitle = item.judul || item.namaKompromin || 'Kompilasi Data OPD';

            return (
              <div key={item.id} className="kompromin-card">
                {/* Book Cover Container */}
                <div className="kompromin-cover-box">
                  {/* Badges Overlay */}
                  <div style={{ position: 'absolute', top: '10px', left: '10px', zIndex: 10 }}>
                    <span className={`badge ${badge.cls}`} style={{ fontSize: '0.7rem' }}>
                      {badge.icon}
                      {badge.label}
                    </span>
                  </div>

                  <div style={{ position: 'absolute', top: '10px', right: '10px', zIndex: 10 }}>
                    <span className="badge badge-primary" style={{ fontSize: '0.72rem', fontWeight: 700 }}>{item.tahun || 2026}</span>
                  </div>

                  {/* 3D Book Mockup Component */}
                  <div className="book-mockup-wrapper">
                    <div className="book-mockup-card" onClick={() => setDetailItem(item)}>
                      <div className="book-spine-effect"></div>
                      <div className="book-pages-stack"></div>
                      <img
                        src={item.coverUrl || DEFAULT_FALLBACK_COVER}
                        alt={displayTitle}
                        className="book-mockup-img"
                      />
                      <div className="book-badge-overlay">
                        BPS Pasaman {item.tahun || 2026}
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 style={{ fontSize: '1.02rem', fontWeight: 700, color: 'var(--text-main)', lineHeight: '1.35' }}>
                    {displayTitle}
                  </h3>
                  <span style={{ fontSize: '0.82rem', color: 'var(--primary-hover)', fontWeight: 700, display: 'block', marginTop: '3px' }}>
                    {item.opdNama}
                  </span>
                  {isBpsUser && item.dibinaBps && (
                    <span className="kmp-binaan">Dibina BPS · masuk reviu</span>
                  )}
                </div>

                <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: '1.45', flex: 1, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {item.ringkasan || 'Dokumen publikasi Kompilasi Produk Administrasi data sektoral.'}
                </p>

                {/* Card Action Footer */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', paddingTop: '8px', borderTop: '1px dashed var(--border-color)' }}>
                  {isItemVerified(item) ? (
                    <a
                      href={item.fileUrl || '#'}
                      download={item.fileName || 'dokumen_kompromin.pdf'}
                      className="btn btn-primary"
                      style={{ padding: '6px 14px', fontSize: '0.78rem', textDecoration: 'none' }}
                      onClick={(e) => {
                        if (!item.fileUrl || item.fileUrl.startsWith('/docs')) {
                          e.preventDefault();
                          beriPesan(`Berkas "${item.fileName || item.judul || item.namaKompromin}" belum tersedia untuk diunduh.`, 'info');
                        }
                      }}
                    >
                      <Download size={14} />
                      <span>Unduh PDF</span>
                    </a>
                  ) : (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      <Clock size={13} color="#f59e0b" />
                      <span>Dalam Review BPS</span>
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      onClick={() => setDetailItem(item)}
                      className="btn btn-secondary"
                      style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                      title="Pratinjau Publikasi"
                    >
                      <Eye size={13} />
                      <span>Detail</span>
                    </button>

                    {isBpsUser && (
                      <>
                        <button
                          onClick={() => handleOpenEditModal(item)}
                          className="btn btn-secondary"
                          style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                          title="Edit Publikasi"
                        >
                          <Edit size={13} />
                        </button>
                        <button
                          onClick={() => handleDeletePublication(item.id)}
                          className="btn btn-secondary"
                          style={{ padding: '6px 10px', fontSize: '0.78rem', color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.3)' }}
                          title="Hapus Publikasi"
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      </>)}

      {/* Modal Form Upload Publikasi */}
      <Modal
        isOpen={isFormModalOpen}
        onClose={() => { setIsFormModalOpen(false); resetForm(); }}
        title={editingItem ? 'Ubah Publikasi' : 'Terbitkan Publikasi'}
      >
        <form onSubmit={handleSavePublication} method="post" className="kmp-form">
          <div className="kmp-berkas">
            <div className="kmp-sampul">
              {isExtractingCover ? (
                <div className="kmp-sampul-kosong" aria-live="polite">
                  <Loader2 size={20} className="kompromin-spin" aria-hidden="true" />
                </div>
              ) : formData.coverUrl ? (
                <img src={formData.coverUrl} alt="Sampul publikasi" />
              ) : (
                <div className="kmp-sampul-kosong">
                  <BookOpen size={22} aria-hidden="true" />
                  <span>Sampul</span>
                </div>
              )}
            </div>

            <div className="kmp-berkas-isi">
              <label className="form-label" htmlFor={`${formId}-dokumen`}>File publikasi</label>
              <input
                id={`${formId}-dokumen`}
                name="dokumenPublikasi"
                type="file"
                accept=".pdf,.doc,.docx,.xlsx"
                className="form-input kmp-input-file"
                aria-describedby={`${formId}-dokumen-hint`}
                onChange={handleDocumentFileChange}
                required={!editingItem && !formData.fileUrl}
              />
              <span id={`${formId}-dokumen-hint`} className="form-hint">
                {editingItem && formData.fileName ? `File sekarang: ${formData.fileName}. ` : ''}
                PDF, Word, atau Excel. Halaman 1 PDF otomatis jadi sampul.
              </span>

              {['loading', 'error', 'info'].includes(coverStatus.type) && coverStatus.message && (
                <p className={`kmp-catatan is-${coverStatus.type}`} role={coverStatus.type === 'error' ? 'alert' : 'status'}>
                  {coverStatus.message}
                </p>
              )}

              <div className="kmp-sampul-aksi">
                <input
                  ref={coverInputRef}
                  id={`${formId}-cover`}
                  type="file"
                  accept="image/*"
                  className="kmp-sr"
                  onChange={handleCoverFileChange}
                />
                <label htmlFor={`${formId}-cover`} className="kmp-tautan" tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); coverInputRef.current?.click(); } }}>
                  <ImageIcon size={14} aria-hidden="true" /> {hasCustomCover ? 'Ganti gambar sampul' : 'Pakai gambar sampul sendiri'}
                </label>
                {pdfAutoCover && hasCustomCover && (
                  <button type="button" onClick={handleUsePdfFirstPageCover} className="kmp-tautan">
                    <RotateCcw size={14} aria-hidden="true" /> Kembali ke halaman 1 PDF
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor={`${formId}-judul`}>Judul</label>
            <input
              id={`${formId}-judul`}
              name="judul"
              type="text"
              className="form-input"
              placeholder="Contoh: Kompromin Dinas Kesehatan 2026"
              value={formData.judul}
              onChange={(e) => setFormData({ ...formData, judul: e.target.value })}
              required
            />
          </div>

          <div className="kompromin-form-grid">
            <div className="form-group">
              <label className="form-label" id={`${formId}-opd`}>Instansi</label>
              <PilihCari
                labelId={`${formId}-opd`}
                opsi={opdList.map((opd) => ({ value: opd.id, label: opd.nama, sub: opd.kode }))}
                value={formData.opdId}
                onChange={(id) => setFormData({ ...formData, opdId: id })}
                placeholder="Ketik nama instansi"
                kosong="Instansi tidak ditemukan"
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor={`${formId}-tahun`}>Tahun</label>
              <input
                id={`${formId}-tahun`}
                name="tahun"
                type="number"
                className="form-input"
                value={formData.tahun}
                onChange={(e) => setFormData({ ...formData, tahun: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor={`${formId}-status`}>Status</label>
            <select
              id={`${formId}-status`}
              name="statusVerifikasi"
              className="form-select"
              value={formData.statusVerifikasi}
              onChange={(e) => setFormData({ ...formData, statusVerifikasi: e.target.value })}
              required
            >
              <option value="Terverifikasi">Terbitkan sekarang</option>
              <option value="Dalam Review">Tinjau BPS dulu</option>
            </select>
          </div>

          <label className="kmp-centang">
            <input
              type="checkbox"
              name="dibinaBps"
              checked={formData.dibinaBps}
              onChange={(e) => setFormData({ ...formData, dibinaBps: e.target.checked })}
              aria-describedby={`${formId}-dibina-hint`}
            />
            <span>
              <span className="kmp-centang-label">Penyusunannya dibina BPS</span>
              <span id={`${formId}-dibina-hint`} className="form-hint">
                Hanya Kompromin binaan BPS yang direviu setiap tahun. Tanda ini tidak terlihat oleh pengunjung umum.
              </span>
            </span>
          </label>

          <div className="form-group">
            <label className="form-label" htmlFor={`${formId}-ringkasan`}>
              Ringkasan <span className="kmp-opsional">(boleh dikosongkan)</span>
            </label>
            <textarea
              id={`${formId}-ringkasan`}
              name="ringkasan"
              className="form-input"
              rows={2}
              placeholder="Isi singkat publikasi ini"
              value={formData.ringkasan}
              onChange={(e) => setFormData({ ...formData, ringkasan: e.target.value })}
            />
          </div>

          <div className="kmp-aksi">
            <button
              type="button"
              onClick={() => { setIsFormModalOpen(false); resetForm(); }}
              className="btn btn-secondary"
              disabled={isSaving}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={isSaving || isExtractingCover || !formData.opdId}>
              {isSaving || isExtractingCover
                ? <Loader2 size={15} className="kompromin-spin" aria-hidden="true" />
                : <Upload size={15} aria-hidden="true" />}
              <span>{isExtractingCover ? 'Membuat sampul...' : isSaving ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Terbitkan'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Detail Viewer dengan 3D Book Presentation (No Nomor SK) */}
      <Modal isOpen={!!detailItem} onClose={() => setDetailItem(null)} title={`Pratinjau Buku Kompromin - ${detailItem?.tahun}`}>
        {detailItem && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'center' }}>
            <div className="book-mockup-wrapper">
              <div className="book-mockup-card" style={{ width: '150px', height: '210px' }}>
                <div className="book-spine-effect"></div>
                <div className="book-pages-stack"></div>
                <img
                  src={detailItem.coverUrl || DEFAULT_FALLBACK_COVER}
                  alt={detailItem.judul}
                  className="book-mockup-img"
                />
                <div className="book-badge-overlay">
                  {detailItem.tahun}
                </div>
              </div>
            </div>

            <div style={{ width: '100%' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)', textAlign: 'center' }}>
                {detailItem.judul || detailItem.namaKompromin}
              </h3>
              <p style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--primary-hover)', marginTop: '3px', textAlign: 'center' }}>
                {detailItem.opdNama}
              </p>
            </div>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: '1.5', width: '100%' }}>
              {detailItem.ringkasan || 'Dokumen publikasi Kompilasi Produk Administrasi data sektoral.'}
            </p>
            
            <div style={{ width: '100%', background: 'var(--bg-surface)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', fontSize: '0.82rem', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                Status Verifikasi: <strong style={{ color: isItemVerified(detailItem) ? 'var(--accent-green)' : '#f59e0b' }}>
                  {detailItem.statusVerifikasi || (detailItem.publikasiData === 'Telah Terverifikasi' ? 'Terverifikasi' : 'Dalam Review')}
                </strong>
              </div>
              {!isItemVerified(detailItem) && (
                <span className="badge badge-warning" style={{ fontSize: '0.72rem' }}>
                  <Clock size={11} />
                  Belum Dapat Diunduh
                </span>
              )}
            </div>

            {isItemVerified(detailItem) ? (
              <div style={{ width: '100%', display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
                <a
                  href={detailItem.fileUrl || '#'}
                  download={detailItem.fileName || 'dokumen_kompromin.pdf'}
                  className="btn btn-primary"
                  style={{ padding: '8px 16px', fontSize: '0.84rem', textDecoration: 'none' }}
                  onClick={(e) => {
                    if (!detailItem.fileUrl || detailItem.fileUrl.startsWith('/docs')) {
                      e.preventDefault();
                      beriPesan(`Berkas "${detailItem.fileName || detailItem.judul || detailItem.namaKompromin}" belum tersedia untuk diunduh.`, 'info');
                    }
                  }}
                >
                  <Download size={15} />
                  <span>Unduh Berkas PDF</span>
                </a>
              </div>
            ) : (
              <div style={{ width: '100%', padding: '10px 14px', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.25)', borderRadius: 'var(--radius-sm)', fontSize: '0.78rem', color: 'var(--text-secondary)', textAlign: 'center', marginTop: '6px' }}>
                Berkas Kompromin ini masih dalam tahap review oleh Tim BPS dan belum dapat diunduh.
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

