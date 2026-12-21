import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, PencilLine, TrendingDown, TrendingUp } from 'lucide-react';
import GrafikTren from '../components/pertumbuhan/GrafikTren';
import BatangSektor from '../components/pertumbuhan/BatangSektor';
import TabelPdrb from '../components/pertumbuhan/TabelPdrb';
import { NarasiPdrb, UnggahPdrb } from '../components/pertumbuhan/AdminPdrb';
import { pdrbApi } from '../services/pdrbApi';
import { formatBertanda, formatPersen, formatRupiahJuta, siapkanPdrb } from '../utils/pdrb/hitungPdrb';

// Nama sektor yang lebih pendek untuk grafik; nama resmi tetap tampil di tooltip dan tabel.
const NAMA_SINGKAT = {
  A: 'Pertanian, Kehutanan, Perikanan',
  B: 'Pertambangan dan Penggalian',
  C: 'Industri Pengolahan',
  D: 'Listrik dan Gas',
  E: 'Air dan Pengelolaan Sampah',
  F: 'Konstruksi',
  G: 'Perdagangan dan Reparasi Kendaraan',
  H: 'Transportasi dan Pergudangan',
  I: 'Hotel dan Rumah Makan',
  J: 'Informasi dan Komunikasi',
  K: 'Jasa Keuangan dan Asuransi',
  L: 'Real Estat',
  'M,N': 'Jasa Perusahaan',
  O: 'Administrasi Pemerintahan',
  P: 'Jasa Pendidikan',
  Q: 'Jasa Kesehatan',
  'R,S,T,U': 'Jasa Lainnya'
};
const namaSektor = (b) => NAMA_SINGKAT[b.kode] || b.nama;
const TW = ['I', 'II', 'III', 'IV'];
const BULAN_AKHIR = ['Maret', 'Juni', 'September', 'Desember'];

const ISTILAH = [
  ['PDRB (Produk Domestik Regional Bruto)', 'Nilai seluruh barang dan jasa yang dihasilkan oleh semua kegiatan ekonomi di Kabupaten Pasaman dalam satu periode. Ini ukuran besar kecilnya ekonomi daerah.'],
  ['Harga berlaku (ADHB)', 'PDRB dihitung dengan harga pada tahun itu. Dipakai untuk melihat besarnya ekonomi dan peran tiap sektor.'],
  ['Harga konstan (ADHK)', 'PDRB dihitung dengan harga tahun dasar 2010, sehingga pengaruh kenaikan harga hilang. Dipakai untuk menghitung pertumbuhan yang sebenarnya.'],
  ['Pertumbuhan dibanding tahun lalu (y-on-y)', 'Perubahan PDRB harga konstan dibanding triwulan yang sama tahun sebelumnya. Ini angka pertumbuhan yang paling sering dikutip.'],
  ['Pertumbuhan dibanding triwulan lalu (q-to-q)', 'Perubahan dibanding triwulan tepat sebelumnya. Sering naik turun karena musim panen, hari raya, atau jadwal belanja pemerintah.'],
  ['Pertumbuhan sejak awal tahun (c-to-c)', 'Gabungan triwulan I sampai triwulan terpilih dibanding periode yang sama tahun lalu. Pada triwulan IV, angka ini sama dengan pertumbuhan setahun penuh.'],
  ['Peran sektor (distribusi)', 'Porsi tiap sektor dari seluruh PDRB harga berlaku. Menunjukkan sektor mana yang paling besar.'],
  ['Sumbangan terhadap pertumbuhan (sumber pertumbuhan)', 'Berapa poin dari angka pertumbuhan PDRB yang berasal dari tiap sektor. Jumlah sumbangan semua sektor sama dengan pertumbuhan PDRB.']
];

function Kosong({ admin, onUnggah }) {
  return (
    <div className="pe-panel pe-kosong-panel">
      <h3>Data pertumbuhan ekonomi belum tersedia</h3>
      <p className="pe-teks-redup">
        {admin
          ? 'Unggah file Database PDRB menurut lapangan usaha untuk menampilkan dashboard ini.'
          : 'Data akan tampil setelah BPS Kabupaten Pasaman mengunggah angka PDRB terbaru.'}
      </p>
      {admin && (
        <button type="button" className="btn btn-primary" onClick={onUnggah}>
          <FileSpreadsheet size={16} aria-hidden="true" /> Unggah Database PDRB
        </button>
      )}
    </div>
  );
}

function Petak({ label, laju, nilai, ket, tanda }) {
  return (
    <div className="pe-petak">
      <span className="pe-petak-label">{label}{laju && <> <span className="pe-laju">({laju})</span></>}</span>
      <span className={`pe-petak-nilai${tanda < 0 ? ' pe-negatif' : ''}`}>{nilai}</span>
      <span className="pe-petak-ket">{ket}</span>
    </div>
  );
}

export default function PertumbuhanEkonomi({ akunBps }) {
  const [muat, setMuat] = useState({ status: 'memuat' });
  const [pilihJ, setPilihJ] = useState(null);
  const [modeTren, setModeTren] = useState('triwulan');
  const [modeSektor, setModeSektor] = useState('sumber');
  const [dialog, setDialog] = useState(null);

  const ambil = useCallback(() => {
    pdrbApi.muat()
      .then((r) => setMuat({ status: 'siap', ...r }))
      .catch((e) => setMuat({ status: 'galat', pesan: e.message }));
  }, []);
  useEffect(() => { ambil(); }, [ambil]);

  const h = useMemo(() => (muat.unggahan ? siapkanPdrb(muat.unggahan.data) : null), [muat.unggahan]);
  const j = h ? (pilihJ ?? h.terakhir) : null;
  const wilayah = muat.unggahan?.data.wilayah ? `Kabupaten ${muat.unggahan.data.wilayah}` : 'Kabupaten Pasaman';

  const narasi = useMemo(() => {
    if (!h) return null;
    const p = h.periode[j];
    return (muat.narasi || []).find((n) => n.tahun === p.tahun && n.tw === p.tw) || null;
  }, [h, j, muat.narasi]);

  const kepala = (
    <div className="riwayat-header-banner pe-kepala">
      <div className="riwayat-header-title">
        <h2>Pertumbuhan Ekonomi</h2>
        <p>{wilayah} · Produk Domestik Regional Bruto (PDRB) menurut lapangan usaha</p>
      </div>
      {h && (
        <div className="pe-kepala-aksi">
          <label className="pe-pilih-periode">
            <span>Triwulan</span>
            <select className="form-select" value={j} onChange={(e) => setPilihJ(Number(e.target.value))}>
              {h.periode.map((p, i) => (i >= 4 ? <option key={`${p.tahun}-${p.tw}`} value={i}>{h.labelPeriode(i)}</option> : null)).reverse()}
            </select>
          </label>
          {akunBps && (
            <>
              <button type="button" className="btn btn-secondary pe-btn-kecil" onClick={() => setDialog('narasi')}>
                <PencilLine size={15} aria-hidden="true" /> Tulis narasi
              </button>
              <button type="button" className="btn btn-secondary pe-btn-kecil" onClick={() => setDialog('unggah')}>
                <FileSpreadsheet size={15} aria-hidden="true" /> Perbarui data
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );

  const dialogUnggah = dialog === 'unggah' && (
    <UnggahPdrb onTutup={() => setDialog(null)} onTersimpan={() => { setDialog(null); setPilihJ(null); ambil(); }} />
  );

  if (muat.status === 'memuat') {
    return <div className="pe">{kepala}<p className="pe-teks-redup pe-memuat" role="status">Memuat data pertumbuhan ekonomi…</p></div>;
  }
  if (muat.status === 'galat') {
    return <div className="pe">{kepala}<div className="adopd-alert adopd-alert-galat" role="alert">{muat.pesan}</div></div>;
  }
  if (!h) {
    return <div className="pe">{kepala}<Kosong admin={akunBps} onUnggah={() => setDialog('unggah')} />{dialogUnggah}</div>;
  }

  const P = h.iPdrb;
  const p = h.periode[j];
  const yoy = h.yoy(P, j);
  const qoq = h.qoq(P, j);
  const ctoc = h.ctoc(P, j);
  const label = h.labelPeriode(j);
  const labelLalu = `Triwulan ${TW[p.tw - 1]}-${p.tahun - 1}`;
  const labelSebelum = j > 0 ? h.labelPeriode(j - 1) : '';
  const rentangBulan = p.tw === 1 ? `Januari–Maret` : `Januari–${BULAN_AKHIR[p.tw - 1]}`;
  const kategori = h.baris.map((b, i) => ({ ...b, i })).filter((b) => b.level === 1);
  const naik = yoy >= 0;

  // Kalimat utama untuk pembaca umum.
  const kalimat = yoy == null
    ? `Belum ada data tahun sebelumnya untuk ${label}.`
    : `Ekonomi ${wilayah.replace('Kabupaten ', '')} ${naik ? 'tumbuh' : 'turun'} ${formatPersen(Math.abs(yoy))} dibanding ${labelLalu}.`;

  // Tren: y-on-y per triwulan (mulai triwulan ke-5) atau pertumbuhan per tahun penuh.
  const titikTriwulan = h.periode.map((pp, i) => ({
    kunci: `${pp.tahun}-${pp.tw}`,
    label: `${h.labelPeriode(i)} dibanding Triwulan ${TW[pp.tw - 1]}-${pp.tahun - 1}`,
    sumbu: pp.tw === 1 ? String(pp.tahun) : '',
    nilai: h.yoy(P, i),
    i
  })).filter((t) => t.i >= 4);
  const tahunan = h.tahunLengkap().filter((t) => h.tumbuhTahunan(P, t) != null);
  const titikTahun = tahunan.map((t) => ({ kunci: String(t), label: `Tahun ${t} dibanding ${t - 1}`, sumbu: String(t), nilai: h.tumbuhTahunan(P, t) }));
  const trenTriwulan = modeTren === 'triwulan';
  const titik = trenTriwulan ? titikTriwulan : titikTahun;
  const terpilihTren = trenTriwulan ? titikTriwulan.findIndex((t) => t.i === j) : titikTahun.findIndex((t) => Number(t.kunci) === p.tahun - (p.tw === 4 ? 0 : 1));
  const minTren = titikTriwulan.reduce((m, t) => (t.nilai != null && (m == null || t.nilai < m.nilai) ? t : m), null);

  // Struktur ekonomi.
  const struktur = kategori.map((b) => ({
    kode: b.kode, nama: namaSektor(b), namaLengkap: b.nama, nilai: h.share(b.i, j),
    label: formatPersen(h.share(b.i, j)), keterangan: `Nilai ${formatRupiahJuta(h.adhb(b.i, j))}`
  }));
  const terbesar = [...struktur].sort((a, b) => b.nilai - a.nilai);

  // Pertumbuhan per sektor.
  const MODE_SEKTOR = {
    sumber: { label: 'Sumbangan ke pertumbuhan', fungsi: h.sumberYoy, akhiran: ' poin' },
    yoy: { label: 'Dibanding tahun lalu (y-on-y)', fungsi: h.yoy, akhiran: '%' },
    ctoc: { label: 'Sejak awal tahun (c-to-c)', fungsi: h.ctoc, akhiran: '%' },
    qoq: { label: 'Dibanding triwulan lalu (q-to-q)', fungsi: h.qoq, akhiran: '%' }
  };
  const ms = MODE_SEKTOR[modeSektor];
  const sektor = kategori.map((b) => ({
    kode: b.kode, nama: namaSektor(b), namaLengkap: b.nama, nilai: ms.fungsi(b.i, j),
    label: formatBertanda(ms.fungsi(b.i, j), 2, ms.akhiran),
    keterangan: modeSektor === 'sumber'
      ? `Sektor ini tumbuh ${formatBertanda(h.yoy(b.i, j))} dan berperan ${formatPersen(h.share(b.i, j))} dari ekonomi.`
      : `Berperan ${formatPersen(h.share(b.i, j))} dari ekonomi.`
  }));
  const sumber = kategori.map((b) => ({ b, v: h.sumberYoy(b.i, j) })).filter((x) => x.v != null).sort((a, b2) => b2.v - a.v);
  const pendorong = sumber.filter((x) => x.v > 0).slice(0, 2);
  const penahan = sumber.filter((x) => x.v < 0).sort((a, b2) => a.v - b2.v)[0];

  const catatanSektor = narasi ? kategori.filter((b) => narasi.sektor?.[b.kode]) : [];

  return (
    <div className="pe">
      {kepala}

      <section className="pe-panel pe-utama" aria-labelledby="pe-judul-utama">
        <div className="pe-utama-kiri">
          <h3 id="pe-judul-utama" className="pe-label">Pertumbuhan ekonomi {label} (y-on-y)</h3>
          <p className={`pe-hero${yoy < 0 ? ' pe-negatif' : ''}`}>
            {yoy == null ? '–' : (
              <>
                {naik ? <TrendingUp size={36} aria-hidden="true" /> : <TrendingDown size={36} aria-hidden="true" />}
                {formatBertanda(yoy)}
              </>
            )}
          </p>
          <p className="pe-kalimat">{kalimat}</p>
          {narasi?.status_angka && <span className="pe-status-angka">{narasi.status_angka}</span>}
          {narasi?.ringkasan && <p className="pe-ringkasan">{narasi.ringkasan}</p>}
        </div>
        <div className="pe-petak-daftar">
          <Petak label="Nilai ekonomi" nilai={formatRupiahJuta(h.adhb(P, j))}
            ket={`Nilai semua barang dan jasa yang dihasilkan selama ${label}, dengan harga saat itu.`} />
          <Petak label={p.tw === 4 ? `Sepanjang tahun ${p.tahun}` : 'Sejak awal tahun'} laju="c-to-c" nilai={formatBertanda(ctoc)} tanda={ctoc}
            ket={p.tw === 4 ? `Pertumbuhan setahun penuh ${p.tahun} dibanding ${p.tahun - 1}.` : `${rentangBulan} ${p.tahun} dibanding ${rentangBulan} ${p.tahun - 1}.`} />
          <Petak label="Dibanding triwulan lalu" laju="q-to-q" nilai={formatBertanda(qoq)} tanda={qoq}
            ket={`${label} dibanding ${labelSebelum}. Biasa naik turun karena musim panen dan hari raya.`} />
        </div>
      </section>

      <section className="pe-panel" aria-labelledby="pe-judul-tren">
        <div className="pe-panel-kepala">
          <div>
            <h3 id="pe-judul-tren">Bagaimana pertumbuhannya dari waktu ke waktu?</h3>
            <p className="pe-teks-redup">
              {trenTriwulan
                ? 'Setiap batang adalah pertumbuhan satu triwulan dibanding triwulan yang sama tahun sebelumnya. Klik batang untuk melihat triwulan itu.'
                : 'Pertumbuhan setahun penuh dibanding tahun sebelumnya.'}
              {trenTriwulan && minTren?.nilai < 0 && ` Penurunan terdalam terjadi pada ${h.labelPeriode(minTren.i)} (${formatBertanda(minTren.nilai)}).`}
            </p>
          </div>
          <div className="segmented-tabs pe-tab" role="tablist" aria-label="Satuan waktu grafik">
            {[['triwulan', 'Per triwulan (y-on-y)'], ['tahun', 'Per tahun']].map(([id, teks]) => (
              <button key={id} type="button" role="tab" aria-selected={modeTren === id}
                className={`segmented-tab-btn ${modeTren === id ? 'active' : ''}`} onClick={() => setModeTren(id)}>{teks}</button>
            ))}
          </div>
        </div>
        <div className="pe-legenda" aria-hidden="true">
          <span><i className="pe-kunci naik" /> Tumbuh</span>
          <span><i className="pe-kunci turun" /> Turun</span>
        </div>
        <GrafikTren titik={titik} dipilih={terpilihTren >= 0 ? terpilihTren : null}
          judul={`Grafik pertumbuhan ekonomi ${trenTriwulan ? 'per triwulan' : 'per tahun'}`}
          onPilih={trenTriwulan ? (k) => setPilihJ(titikTriwulan[k].i) : undefined} />
        <details className="pe-lihat-angka">
          <summary>Lihat angkanya</summary>
          <div className="table-responsive">
            <table className="custom-table pe-tabel-kecil">
              <thead><tr><th scope="col">{trenTriwulan ? 'Triwulan' : 'Tahun'}</th><th scope="col" className="pe-angka">Pertumbuhan</th></tr></thead>
              <tbody>
                {[...titik].reverse().map((t) => (
                  <tr key={t.kunci}><th scope="row">{trenTriwulan ? h.labelPeriode(t.i) : t.kunci}</th><td className="pe-angka">{formatBertanda(t.nilai)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <div className="pe-dua">
        <section className="pe-panel" aria-labelledby="pe-judul-struktur">
          <h3 id="pe-judul-struktur">Sektor apa yang paling besar?</h3>
          <p className="pe-teks-redup">
            <strong>{terbesar[0].nama}</strong> menjadi bagian terbesar, yaitu {terbesar[0].label} dari seluruh ekonomi.
            Disusul {terbesar[1].nama} ({terbesar[1].label}) dan {terbesar[2].nama} ({terbesar[2].label}).
          </p>
          <BatangSektor baris={struktur} batas={8} judul={`Peran tiap sektor terhadap ekonomi, ${label}`} />
        </section>

        <section className="pe-panel" aria-labelledby="pe-judul-sektor">
          <div className="pe-panel-kepala">
            <h3 id="pe-judul-sektor">Sektor apa yang mendorong pertumbuhan?</h3>
          </div>
          <div className="segmented-tabs pe-tab pe-tab-penuh" role="tablist" aria-label="Ukuran pertumbuhan sektor">
            {Object.entries(MODE_SEKTOR).map(([id, m]) => (
              <button key={id} type="button" role="tab" aria-selected={modeSektor === id}
                className={`segmented-tab-btn ${modeSektor === id ? 'active' : ''}`} onClick={() => setModeSektor(id)}>{m.label}</button>
            ))}
          </div>
          <p className="pe-teks-redup">
            {modeSektor === 'sumber' ? (
              <>
                Dari pertumbuhan {formatBertanda(yoy)}, sumbangan terbesar datang dari{' '}
                {pendorong.map((x, k) => (
                  <React.Fragment key={x.b.kode}>
                    {k > 0 && ' dan '}<strong>{namaSektor(x.b)}</strong> ({formatBertanda(x.v, 2, ' poin')})
                  </React.Fragment>
                ))}.
                {penahan && <> Sektor yang paling menahan adalah {namaSektor(penahan.b)} ({formatBertanda(penahan.v, 2, ' poin')}).</>}
              </>
            ) : modeSektor === 'qoq'
              ? `Perubahan tiap sektor dibanding ${labelSebelum}.`
              : modeSektor === 'yoy'
                ? `Perubahan tiap sektor dibanding ${labelLalu}. Sektor kecil bisa tumbuh dengan persentase besar walau sumbangannya kecil.`
                : `${rentangBulan} ${p.tahun} dibanding periode yang sama tahun ${p.tahun - 1}.`}
          </p>
          <BatangSektor key={modeSektor} baris={sektor} duaArah batas={8} judul={`${ms.label} per sektor, ${label}`} />
        </section>
      </div>

      {catatanSektor.length > 0 && (
        <section className="pe-panel" aria-labelledby="pe-judul-cerita">
          <h3 id="pe-judul-cerita">Apa yang terjadi di lapangan?</h3>
          <div className="pe-cerita">
            {catatanSektor.map((b) => (
              <article key={b.kode} className="pe-cerita-kartu">
                <h4>{namaSektor(b)}</h4>
                <p className="pe-cerita-angka">
                  Tumbuh {formatBertanda(h.yoy(b.i, j))} · Peran {formatPersen(h.share(b.i, j))}
                </p>
                <p>{narasi.sektor[b.kode]}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="pe-panel" aria-labelledby="pe-judul-tabel">
        <h3 id="pe-judul-tabel">Tabel lengkap {label}</h3>
        <p className="pe-teks-redup">Klik nama kategori untuk melihat rinciannya. Angka negatif ditandai merah.</p>
        <TabelPdrb h={h} j={j} wilayah={muat.unggahan.data.wilayah} />
      </section>

      <section className="pe-panel" aria-labelledby="pe-judul-istilah">
        <h3 id="pe-judul-istilah">Penjelasan istilah</h3>
        <dl className="pe-istilah">
          {ISTILAH.map(([dt, dd]) => (
            <div key={dt}><dt>{dt}</dt><dd>{dd}</dd></div>
          ))}
        </dl>
        <p className="pe-sumber">
          Sumber: BPS Kabupaten Pasaman, {muat.unggahan.nama_file || 'Database PDRB'}. Diperbarui {new Date(muat.unggahan.diunggah_pada).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}.
        </p>
      </section>

      {dialogUnggah}
      {dialog === 'narasi' && (
        <NarasiPdrb h={h} j={j} narasi={narasi} namaSektor={namaSektor} onTutup={() => setDialog(null)}
          onTersimpan={(baru) => {
            setDialog(null);
            setMuat((m) => ({ ...m, narasi: [...(m.narasi || []).filter((n) => !(n.tahun === baru.tahun && n.tw === baru.tw)), baru] }));
          }} />
      )}
    </div>
  );
}
