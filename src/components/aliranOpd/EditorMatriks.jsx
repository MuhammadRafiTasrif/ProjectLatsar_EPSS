import React, { useState } from 'react';
import { ArrowDown, ArrowUp, ClipboardPaste, Plus, X } from 'lucide-react';
import TabelMatriks from './TabelMatriks';

const idBaru = () => Math.random().toString(36).slice(2);

export const matriksAwal = (m) => ({
  waktu: m?.waktu || 'bulanan',
  orientasi: m?.orientasi || 'kolom',
  agregasi: m?.agregasi || 'jumlah',
  judulVariabel: m?.judulVariabel || 'Uraian',
  subtotalTriwulan: m?.subtotalTriwulan ?? true,
  totalTahun: m?.totalTahun ?? false,
  totalVariabel: m?.totalVariabel ?? true,
  totalPerKelompok: m?.totalPerKelompok ?? false,
  jumlahRincian: m?.jumlahRincian ?? false,
  nilaiMin: m?.nilaiMin ?? 0,
  rincian: (m?.rincian || []).map((r) => ({ ...r })),
  variabel: (m?.variabel?.length ? m.variabel : [{ label: '', satuan: '', kelompok: '' }]).map((v) => ({ ...v, _id: idBaru() }))
});

// Bentuk yang dikirim ke server: buang baris kosong dan id lokal.
export const matriksKeServer = (m) => ({
  ...m,
  nilaiMin: m.nilaiMin === '' ? null : m.nilaiMin,
  rincian: m.rincian.filter((r) => r.label.trim()),
  variabel: m.variabel.filter((v) => v.label.trim()).map(({ _id, ...v }) => v)
});

// Baris "# Nama kelompok" mengatur kelompok untuk baris di bawahnya;
// baris lain berformat "Variabel ; Satuan" (satuan boleh dikosongkan).
function uraiTempelan(teks, kelompokAwal = '') {
  let kelompok = kelompokAwal;
  const hasil = [];
  for (const baris of teks.split(/\r?\n/)) {
    const t = baris.trim();
    if (!t) continue;
    if (t.startsWith('#')) { kelompok = t.replace(/^#+/, '').trim(); continue; }
    const [label, satuan = ''] = t.split(/\s*[;\t]\s*/);
    if (label) hasil.push({ _id: idBaru(), label: label.slice(0, 150), satuan: satuan.slice(0, 40), kelompok });
  }
  return hasil;
}

export default function EditorMatriks({ nilai, ubah }) {
  const [tempel, setTempel] = useState(null);
  const m = nilai;
  const set = (patch) => ubah({ ...m, ...patch });
  const ubahVar = (i, patch) => set({ variabel: m.variabel.map((v, j) => (j === i ? { ...v, ...patch } : v)) });
  const geser = (i, arah) => {
    const j = i + arah;
    if (j < 0 || j >= m.variabel.length) return;
    const salin = [...m.variabel];
    [salin[i], salin[j]] = [salin[j], salin[i]];
    set({ variabel: salin });
  };
  // Rincian dipetakan per posisi agar kode lama tetap dipakai saat label diganti.
  const ubahRincian = (teks) => set({
    rincian: teks.split('\n').map((label, i) => ({ ...(m.rincian[i] || {}), label }))
  });
  const tahun = new Date().getFullYear();
  const adaKelompok = m.variabel.some((v) => v.kelompok?.trim());
  const rincianTerisi = m.rincian.filter((r) => r.label.trim()).length;

  return (
    <>
      <fieldset className="adopd-fieldset">
        <legend>Waktu dan susunan tabel</legend>
        <div className="adopd-form-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="mx-waktu">Satuan waktu</label>
            <select id="mx-waktu" className="form-select" value={m.waktu} onChange={(e) => set({ waktu: e.target.value })}>
              <option value="bulanan">Bulanan (Januari s.d. Desember)</option>
              <option value="triwulanan">Triwulanan (TW I s.d. TW IV)</option>
              <option value="tahunan">Tahunan (satu nilai per tahun)</option>
            </select>
            <span className="form-hint">OPD mengunggah satu file per tahun dan memperbaruinya setiap kali ada data baru.</span>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="mx-orientasi">Letak waktu</label>
            <select id="mx-orientasi" className="form-select" value={m.orientasi} onChange={(e) => set({ orientasi: e.target.value })}>
              <option value="kolom">Di kolom (variabel ke bawah)</option>
              <option value="baris">Di baris (variabel ke samping)</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="mx-agregasi">Baris/kolom total dihitung sebagai</label>
            <select id="mx-agregasi" className="form-select" value={m.agregasi} onChange={(e) => set({ agregasi: e.target.value })}>
              <option value="jumlah">Jumlah (produksi, kunjungan, peserta)</option>
              <option value="rata">Rata-rata (harga, persentase)</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="mx-min">Nilai minimal isian</label>
            <input id="mx-min" className="form-input" type="number" step="any" value={m.nilaiMin ?? ''}
              placeholder="Kosongkan bila boleh negatif" onChange={(e) => set({ nilaiMin: e.target.value === '' ? '' : Number(e.target.value) })} />
          </div>
        </div>
        <div className="adopd-cek-baris">
          {m.waktu === 'bulanan' && (
            <label className="adopd-cek">
              <input type="checkbox" checked={m.subtotalTriwulan} onChange={(e) => set({ subtotalTriwulan: e.target.checked })} /> Total per triwulan
            </label>
          )}
          {m.waktu !== 'tahunan' && (
            <label className="adopd-cek">
              <input type="checkbox" checked={m.totalTahun} onChange={(e) => set({ totalTahun: e.target.checked })} /> Total setahun
            </label>
          )}
          <label className="adopd-cek">
            <input type="checkbox" checked={m.totalVariabel} onChange={(e) => set({ totalVariabel: e.target.checked })} /> Total semua variabel
          </label>
          {adaKelompok && (
            <label className="adopd-cek">
              <input type="checkbox" checked={m.totalPerKelompok} onChange={(e) => set({ totalPerKelompok: e.target.checked })} /> Total per kelompok
            </label>
          )}
          {rincianTerisi > 1 && (
            <label className="adopd-cek">
              <input type="checkbox" checked={m.jumlahRincian} onChange={(e) => set({ jumlahRincian: e.target.checked })} /> Kolom jumlah rincian
            </label>
          )}
        </div>
        <div className="adopd-form-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="mx-rincian">Rincian per variabel (opsional, satu per baris)</label>
            <textarea id="mx-rincian" className="form-textarea" rows={3} value={m.rincian.map((r) => r.label).join('\n')}
              placeholder={'Laki-laki\nPerempuan'} onChange={(e) => ubahRincian(e.target.value)} />
            <span className="form-hint">Contoh: Laki-laki/Perempuan, ASN/Non ASN, BPJS/Umum. Kosongkan bila tidak ada.</span>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="mx-judulvar">Judul kolom variabel</label>
            <input id="mx-judulvar" className="form-input" maxLength={60} value={m.judulVariabel}
              onChange={(e) => set({ judulVariabel: e.target.value })} />
          </div>
        </div>
      </fieldset>

      <fieldset className="adopd-fieldset">
        <legend>Variabel ({m.variabel.filter((v) => v.label.trim()).length})</legend>
        <div className="table-responsive">
          <table className="custom-table adopd-tabel-rapat adopd-tabel-variabel">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Kelompok (opsional)</th>
                <th scope="col">Variabel</th>
                <th scope="col">Satuan</th>
                <th scope="col"><span className="adopd-sr">Aksi</span></th>
              </tr>
            </thead>
            <tbody>
              {m.variabel.map((v, i) => (
                <tr key={v._id}>
                  <td className="adopd-angka adopd-teks-redup">{i + 1}</td>
                  <td>
                    <input className="form-input adopd-select-kecil" aria-label={`Kelompok variabel ${i + 1}`} value={v.kelompok || ''}
                      list="mx-saran-kelompok" maxLength={120} onChange={(e) => ubahVar(i, { kelompok: e.target.value })} />
                  </td>
                  <td>
                    <input className="form-input adopd-select-kecil" aria-label={`Nama variabel ${i + 1}`} value={v.label}
                      maxLength={150} onChange={(e) => ubahVar(i, { label: e.target.value })} />
                  </td>
                  <td>
                    <input className="form-input adopd-select-kecil adopd-input-satuan" aria-label={`Satuan variabel ${i + 1}`} value={v.satuan || ''}
                      maxLength={40} placeholder="Ton, Orang, Rp" onChange={(e) => ubahVar(i, { satuan: e.target.value })} />
                  </td>
                  <td>
                    <div className="adopd-aksi-baris adopd-aksi-rapat">
                      <button type="button" className="btn btn-secondary adopd-btn-ikon" onClick={() => geser(i, -1)} disabled={i === 0} aria-label={`Naikkan variabel ${i + 1}`}>
                        <ArrowUp size={14} aria-hidden="true" />
                      </button>
                      <button type="button" className="btn btn-secondary adopd-btn-ikon" onClick={() => geser(i, 1)} disabled={i === m.variabel.length - 1} aria-label={`Turunkan variabel ${i + 1}`}>
                        <ArrowDown size={14} aria-hidden="true" />
                      </button>
                      <button type="button" className="btn btn-secondary adopd-btn-ikon adopd-btn-bahaya" disabled={m.variabel.length === 1}
                        onClick={() => set({ variabel: m.variabel.filter((_, j) => j !== i) })} aria-label={`Hapus variabel ${i + 1}`}>
                        <X size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <datalist id="mx-saran-kelompok">
          {[...new Set(m.variabel.map((v) => v.kelompok).filter(Boolean))].map((k) => <option key={k} value={k} />)}
        </datalist>
        <div className="adopd-aksi-baris adopd-mt">
          <button type="button" className="btn btn-secondary" disabled={m.variabel.length >= 200}
            onClick={() => set({ variabel: [...m.variabel, { _id: idBaru(), label: '', satuan: m.variabel.at(-1)?.satuan || '', kelompok: m.variabel.at(-1)?.kelompok || '' }] })}>
            <Plus size={16} aria-hidden="true" /> Tambah variabel
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setTempel(tempel === null ? '' : null)} aria-expanded={tempel !== null}>
            <ClipboardPaste size={16} aria-hidden="true" /> Tempel daftar
          </button>
        </div>
        {tempel !== null && (
          <div className="adopd-tempel">
            <label className="form-label" htmlFor="mx-tempel">Satu variabel per baris</label>
            <textarea id="mx-tempel" className="form-textarea" rows={6} value={tempel} onChange={(e) => setTempel(e.target.value)}
              placeholder={'# Perikanan Budidaya\nIkan Mas ; Ton\nNila ; Ton\n# Perikanan Tangkap\nTawes ; Ton'} />
            <span className="form-hint">Baris diawali # menjadi nama kelompok. Pisahkan nama dan satuan dengan titik koma, atau tempel dua kolom langsung dari Excel.</span>
            <div className="adopd-aksi-baris adopd-mt">
              <button type="button" className="btn btn-secondary adopd-btn-kecil" onClick={() => setTempel(null)}>Batal</button>
              <button type="button" className="btn btn-primary adopd-btn-kecil" disabled={!tempel.trim()}
                onClick={() => {
                  const baru = uraiTempelan(tempel);
                  const lama = m.variabel.filter((v) => v.label.trim());
                  set({ variabel: [...lama, ...baru].slice(0, 200) });
                  setTempel(null);
                }}>
                Tambahkan {uraiTempelan(tempel).length} variabel
              </button>
            </div>
          </div>
        )}
      </fieldset>

      <fieldset className="adopd-fieldset">
        <legend>Pratinjau tabel {tahun}</legend>
        <p className="adopd-teks-redup">Template Excel yang diunduh OPD memakai susunan ini. Sel abu-abu dihitung otomatis.</p>
        {m.variabel.some((v) => v.label.trim())
          ? <TabelMatriks matriks={matriksKeServer(m)} tahun={tahun} padat judul="Pratinjau struktur tabel" />
          : <p className="adopd-teks-redup">Isi minimal satu variabel untuk melihat pratinjau.</p>}
      </fieldset>
    </>
  );
}
