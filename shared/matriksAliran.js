// Tata letak tabel matriks (variabel x waktu x rincian) untuk Aliran Data Excel.
// Dipakai server (template Excel dan pembaca unggahan) dan browser (tampilan tabel),
// jadi tidak boleh bergantung pada pustaka apa pun.
//
// Setiap sumbu (baris dan kolom) adalah daftar "daun". Daun membawa `sets`, yaitu
// batasan dimensi { v, w, r } yang diwakilinya. Sel = gabungan batasan daun baris dan
// daun kolom. Sel isian bila semua dimensi tepat satu nilai dan kedua daun bukan
// hitungan; selain itu sel dihitung (jumlah atau rata-rata) dari sel-sel isian.

export const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const NAMA_TRIWULAN = ['Triwulan I', 'Triwulan II', 'Triwulan III', 'Triwulan IV'];

export const BAWAAN_MATRIKS = {
  waktu: 'bulanan',
  orientasi: 'kolom',
  agregasi: 'jumlah',
  judulVariabel: 'Uraian',
  rincian: [],
  jumlahRincian: false,
  subtotalTriwulan: false,
  totalTahun: false,
  totalVariabel: false,
  totalPerKelompok: false,
  nilaiMin: 0,
  variabel: []
};

export function lengkapiMatriks(cfg) {
  return { ...BAWAAN_MATRIKS, ...(cfg || {}), rincian: cfg?.rincian || [], variabel: cfg?.variabel || [] };
}

const labelAgregasi = (cfg) => (cfg.agregasi === 'rata' ? 'Rata-rata' : 'Jumlah');

export function slotWaktu(waktu, tahun) {
  if (waktu === 'bulanan') return NAMA_BULAN.map((label, i) => ({ kode: `B${String(i + 1).padStart(2, '0')}`, label, tw: Math.floor(i / 3) + 1 }));
  if (waktu === 'triwulanan') return NAMA_TRIWULAN.map((label, i) => ({ kode: `TW${i + 1}`, label, tw: i + 1 }));
  return [{ kode: 'THN', label: tahun ? `Tahun ${tahun}` : 'Tahunan', tw: null }];
}

function kelompokkan(variabel) {
  const grup = [];
  for (const v of variabel) {
    const nama = (v.kelompok || '').trim();
    let g = grup.find((x) => x.nama === nama && x === grup[grup.length - 1]);
    if (!g) {
      g = { nama, vs: [] };
      grup.push(g);
    }
    g.vs.push(v);
  }
  return grup;
}

const labelVar = (v, denganSatuan) => (denganSatuan && v.satuan ? `${v.label} (${v.satuan})` : v.label);

// Sumbu variabel. denganR = rincian ikut di sumbu ini (orientasi waktu di baris).
function sumbuV(cfg, denganR) {
  const rs = denganR && cfg.rincian.length ? cfg.rincian : null;
  const semuaR = cfg.rincian.map((r) => r.kode);
  const ag = labelAgregasi(cfg);
  const daun = [];
  let nomor = 0;
  const tambahHitung = (vs, kelompok, label) => {
    const vKode = vs.map((v) => v.kode);
    if (rs) {
      rs.forEach((r) => daun.push({ hitung: true, sets: { v: vKode, r: [r.kode] }, kepala: [kelompok, label, r.label], label }));
      if (cfg.jumlahRincian) daun.push({ hitung: true, sets: { v: vKode, r: semuaR }, kepala: [kelompok, label, 'Jumlah'], label });
    } else {
      daun.push({ hitung: true, sets: { v: vKode }, kepala: [kelompok, label], label });
    }
  };
  for (const g of kelompokkan(cfg.variabel)) {
    const kel = g.nama || null;
    if (!denganR && kel) daun.push({ jenis: 'kelompok', label: kel });
    for (const v of g.vs) {
      nomor += 1;
      if (rs) {
        rs.forEach((r) => daun.push({ sets: { v: [v.kode], r: [r.kode] }, kepala: [kel, labelVar(v, true), r.label], label: v.label }));
        if (cfg.jumlahRincian) daun.push({ hitung: true, sets: { v: [v.kode], r: semuaR }, kepala: [kel, labelVar(v, true), 'Jumlah'], label: v.label });
      } else {
        daun.push({ sets: { v: [v.kode] }, kepala: [kel, labelVar(v, denganR)], label: v.label, satuan: v.satuan || '', nomor });
      }
    }
    if (cfg.totalPerKelompok && kel && g.vs.length > 1) tambahHitung(g.vs, kel, `${ag} ${kel}`);
  }
  if (cfg.totalVariabel) tambahHitung(cfg.variabel, null, ag === 'Jumlah' ? 'Total' : 'Rata-rata');
  return daun;
}

// Sumbu waktu. denganR = rincian ikut di sumbu ini (orientasi waktu di kolom).
function sumbuW(cfg, tahun, denganR) {
  const slot = slotWaktu(cfg.waktu, tahun);
  const rs = denganR && cfg.rincian.length ? cfg.rincian : null;
  const semuaR = cfg.rincian.map((r) => r.kode);
  const ag = labelAgregasi(cfg);
  const bulanan = cfg.waktu === 'bulanan';
  const daun = [];
  const tambah = (ws, hitung, kepalaAwal, label) => {
    if (rs) {
      rs.forEach((r) => daun.push({ hitung, sets: { w: ws, r: [r.kode] }, kepala: [...kepalaAwal, r.label], label }));
      if (cfg.jumlahRincian) daun.push({ hitung: true, sets: { w: ws, r: semuaR }, kepala: [...kepalaAwal, 'Jumlah'], label });
    } else {
      daun.push({ hitung, sets: { w: ws }, kepala: kepalaAwal, label });
    }
  };
  const grup = bulanan ? [1, 2, 3, 4].map((tw) => slot.filter((s) => s.tw === tw)) : slot.map((s) => [s]);
  grup.forEach((isi, i) => {
    const twLabel = bulanan ? NAMA_TRIWULAN[i] : null;
    for (const s of isi) tambah([s.kode], false, bulanan ? [twLabel, s.label] : [s.label], s.label);
    if (bulanan && cfg.subtotalTriwulan) tambah(isi.map((s) => s.kode), true, [twLabel, ag], `${ag} ${twLabel}`);
  });
  if (cfg.totalTahun && slot.length > 1) {
    tambah(slot.map((s) => s.kode), true, bulanan ? ['Setahun', ag] : [`${ag} Setahun`], `${ag} Setahun`);
  }
  return daun;
}

// Ubah daftar `kepala` tiap daun kolom menjadi sel header bertingkat dengan rowspan/colspan.
// null pada suatu tingkat berarti sel di atasnya memanjang ke bawah.
function susunKepala(kolom) {
  let kedalaman = Math.max(1, ...kolom.map((k) => k.kepala.length));
  const kosongSemua = (i) => kolom.every((k) => k.kepala[i] === null || k.kepala[i] === undefined || k.kepala[i] === '');
  const tingkat = [];
  for (let i = 0; i < kedalaman; i += 1) if (!kosongSemua(i)) tingkat.push(i);
  kedalaman = Math.max(1, tingkat.length);
  const segmen = kolom.map((k) => {
    const lv = tingkat.map((i) => (k.kepala[i] === '' || k.kepala[i] === undefined ? null : k.kepala[i]));
    const hasil = [];
    lv.forEach((t, i) => {
      if (t !== null) hasil.push({ mulai: i, akhir: i, teks: t });
      else if (hasil.length) hasil[hasil.length - 1].akhir = i;
    });
    if (!hasil.length) hasil.push({ mulai: 0, akhir: kedalaman - 1, teks: '' });
    hasil[0].mulai = 0;
    return hasil;
  });
  const sel = [];
  for (let baris = 0; baris < kedalaman; baris += 1) {
    let j = 0;
    while (j < kolom.length) {
      const s = segmen[j].find((x) => x.mulai === baris);
      if (!s) { j += 1; continue; }
      const awalan = (idx) => JSON.stringify(segmen[idx].filter((x) => x.mulai <= baris));
      let lebar = 1;
      while (j + lebar < kolom.length && awalan(j + lebar) === awalan(j)) lebar += 1;
      sel.push({ baris, kolom: j, rowspan: s.akhir - s.mulai + 1, colspan: lebar, teks: s.teks });
      j += lebar;
    }
  }
  return { kedalaman, sel };
}

/**
 * Susun tata letak lengkap.
 * Hasil: baris (daun sumbu baris, termasuk baris kelompok), kolom (daun sumbu kolom),
 * labelKolom (judul kolom label di kiri), kepala (sel header bertingkat).
 */
export function susunMatriks(cfgMentah, tahun) {
  const cfg = lengkapiMatriks(cfgMentah);
  const kolomOr = cfg.orientasi !== 'baris';
  const baris = kolomOr ? sumbuV(cfg, false) : sumbuW(cfg, tahun, false);
  const kolom = kolomOr ? sumbuW(cfg, tahun, true) : sumbuV(cfg, true);
  const adaSatuan = kolomOr && cfg.variabel.some((v) => v.satuan);
  const judulWaktu = { bulanan: 'Bulan', triwulanan: 'Triwulan', tahunan: 'Tahun' }[cfg.waktu] || 'Waktu';
  const labelKolom = kolomOr ? ['No', cfg.judulVariabel || 'Uraian', ...(adaSatuan ? ['Satuan'] : [])] : [judulWaktu];
  return { cfg, kolomOr, baris, kolom, labelKolom, kepala: susunKepala(kolom) };
}

export function jenisSel(b, k) {
  if (b.jenis === 'kelompok') return { jenis: 'kosong' };
  const sets = { ...b.sets, ...k.sets };
  if (!b.hitung && !k.hitung) return { jenis: 'isi', v: sets.v[0], w: sets.w[0], r: sets.r ? sets.r[0] : null };
  return { jenis: 'hitung', sets };
}

export const kunciSel = (v, w, r) => `${v}|${w}|${r ?? ''}`;

// Hitung nilai sel hitungan dari peta nilai isian. Mengembalikan null bila tidak ada isian.
export function hitungSel(sets, peta, agregasi) {
  const vs = sets.v || [];
  const ws = sets.w || [];
  const rs = sets.r && sets.r.length ? sets.r : [null];
  let jumlah = 0;
  let n = 0;
  for (const v of vs) for (const w of ws) for (const r of rs) {
    const x = peta.get(kunciSel(v, w, r));
    if (typeof x === 'number') { jumlah += x; n += 1; }
  }
  if (!n) return null;
  return agregasi === 'rata' ? jumlah / n : Math.round(jumlah * 1e6) / 1e6;
}

// Daun isian (bukan hitungan, bukan baris kelompok) yang tercakup batasan `sets`.
export function daunDalam(daun, sets) {
  const cocok = (d) => Object.entries(d.sets || {}).every(([dim, nilai]) => !sets[dim] || nilai.every((x) => sets[dim].includes(x)));
  return daun.map((d, i) => ({ d, i })).filter(({ d }) => d.jenis !== 'kelompok' && !d.hitung && cocok(d)).map(({ i }) => i);
}

// Semua sel isian dalam urutan baris lalu kolom: { bi, ki, v, w, r }.
export function selIsian(tata) {
  const hasil = [];
  tata.baris.forEach((b, bi) => tata.kolom.forEach((k, ki) => {
    const s = jenisSel(b, k);
    if (s.jenis === 'isi') hasil.push({ bi, ki, v: s.v, w: s.w, r: s.r });
  }));
  return hasil;
}

export function labelSelIsian(tata, bi, ki) {
  const b = tata.baris[bi];
  const k = tata.kolom[ki];
  const kepalaK = k.kepala.filter(Boolean).join(' / ');
  return { baris: b.label, kolom: kepalaK };
}
