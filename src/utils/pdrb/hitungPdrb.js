// Hitungan PDRB dari deret ADHB dan ADHK per triwulan (keluaran bacaDatabasePdrb).
// Rumusnya mengikuti tabel resmi di Database PDRB BPS:
//   share      = ADHB sektor / ADHB PDRB x 100
//   q-to-q     = ADHK t / ADHK t-1 - 1
//   y-on-y     = ADHK t / ADHK triwulan yang sama tahun lalu - 1
//   c-to-c     = jumlah ADHK Tw I s.d. t / jumlah periode yang sama tahun lalu - 1
//   implisit   = ADHB / ADHK x 100
//   sumber pertumbuhan y-on-y = (ADHK sektor t - ADHK sektor t-4) / ADHK PDRB t-4 x 100
// Semua laju dalam persen. Nilai null berarti tidak bisa dihitung (data belum ada atau nol).

const bagi = (a, b) => (a == null || b == null || b === 0 ? null : a / b);
const persen = (a, b) => {
  const r = bagi(a, b);
  return r == null ? null : (r - 1) * 100;
};

export function siapkanPdrb(data) {
  const { periode, baris, adhb, adhk } = data;
  const indeksKode = new Map(baris.map((b, i) => [b.kode, i]));
  const iPdrb = indeksKode.get('PDRB');
  const cariPeriode = (tahun, tw) => periode.findIndex((p) => p.tahun === tahun && p.tw === tw);

  // Indeks triwulan pertama tahun yang sama dengan j.
  const awalTahun = (j) => j - (periode[j].tw - 1);
  const jumlah = (m, i, dari, sampai) => {
    if (dari < 0) return null;
    let t = 0;
    for (let k = dari; k <= sampai; k += 1) {
      if (m[i][k] == null) return null;
      t += m[i][k];
    }
    return t;
  };

  const h = {
    data,
    periode,
    baris,
    iPdrb,
    indeksKode,
    cariPeriode,
    terakhir: periode.length - 1,
    labelPeriode: (j) => `Triwulan ${['I', 'II', 'III', 'IV'][periode[j].tw - 1]}-${periode[j].tahun}`,
    labelPendek: (j) => `Tw ${['I', 'II', 'III', 'IV'][periode[j].tw - 1]} ${periode[j].tahun}`,
    adhb: (i, j) => adhb[i]?.[j] ?? null,
    adhk: (i, j) => adhk[i]?.[j] ?? null,
    share: (i, j) => {
      const r = bagi(adhb[i][j], adhb[iPdrb][j]);
      return r == null ? null : r * 100;
    },
    qoq: (i, j) => (j < 1 ? null : persen(adhk[i][j], adhk[i][j - 1])),
    yoy: (i, j) => (j < 4 ? null : persen(adhk[i][j], adhk[i][j - 4])),
    ctoc: (i, j) => {
      const a = awalTahun(j);
      return persen(jumlah(adhk, i, a, j), jumlah(adhk, i, a - 4, j - 4));
    },
    implisit: (i, j) => {
      const r = bagi(adhb[i][j], adhk[i][j]);
      return r == null ? null : r * 100;
    },
    // Kenaikan harga (indeks implisit) dibanding triwulan yang sama tahun lalu.
    inflasiYoy: (i, j) => {
      if (j < 4) return null;
      return persen(bagi(adhb[i][j], adhk[i][j]), bagi(adhb[i][j - 4], adhk[i][j - 4]));
    },
    sumberYoy: (i, j) => {
      if (j < 4 || adhk[i][j] == null || adhk[i][j - 4] == null) return null;
      const r = bagi(adhk[i][j] - adhk[i][j - 4], adhk[iPdrb][j - 4]);
      return r == null ? null : r * 100;
    },
    sumberQoq: (i, j) => {
      if (j < 1 || adhk[i][j] == null || adhk[i][j - 1] == null) return null;
      const r = bagi(adhk[i][j] - adhk[i][j - 1], adhk[iPdrb][j - 1]);
      return r == null ? null : r * 100;
    },
    sumberCtoc: (i, j) => {
      const a = awalTahun(j);
      const ini = jumlah(adhk, i, a, j);
      const lalu = jumlah(adhk, i, a - 4, j - 4);
      if (ini == null || lalu == null) return null;
      const r = bagi(ini - lalu, jumlah(adhk, iPdrb, a - 4, j - 4));
      return r == null ? null : r * 100;
    },

    // Tahunan: hanya untuk tahun yang keempat triwulannya sudah ada.
    tahunLengkap: () => [...new Set(periode.map((p) => p.tahun))].filter((t) => cariPeriode(t, 4) >= 0 && cariPeriode(t, 1) >= 0),
    nilaiTahunan: (m, i, tahun) => {
      const a = cariPeriode(tahun, 1);
      const b = cariPeriode(tahun, 4);
      return a < 0 || b < 0 ? null : jumlah(m === 'adhb' ? adhb : adhk, i, a, b);
    },
    tumbuhTahunan: (i, tahun) => persen(h.nilaiTahunan('adhk', i, tahun), h.nilaiTahunan('adhk', i, tahun - 1))
  };
  return h;
}

// Format angka gaya Indonesia.
const fmt = (desimal) => new Intl.NumberFormat('id-ID', { minimumFractionDigits: desimal, maximumFractionDigits: desimal });
const F1 = fmt(1);
const F2 = fmt(2);

export const formatPersen = (v, desimal = 2) => (v == null ? '–' : `${(desimal === 1 ? F1 : F2).format(v)}%`);
export const formatBertanda = (v, desimal = 2, akhiran = '%') => {
  if (v == null) return '–';
  const s = (desimal === 1 ? F1 : F2).format(Math.abs(v));
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${s}${akhiran}`;
};

// Nilai dalam juta rupiah menjadi "Rp 3,46 triliun" / "Rp 845,2 miliar".
export function formatRupiahJuta(juta) {
  if (juta == null) return '–';
  if (Math.abs(juta) >= 1e6) return `Rp ${F2.format(juta / 1e6)} triliun`;
  if (Math.abs(juta) >= 1e3) return `Rp ${F1.format(juta / 1e3)} miliar`;
  return `Rp ${F1.format(juta)} juta`;
}

export const formatMiliar = (juta) => (juta == null ? '–' : fmt(1).format(juta / 1e3));
