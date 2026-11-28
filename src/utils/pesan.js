// Notifikasi singkat di pojok layar, pengganti alert() bawaan browser.
// jenis: 'sukses' (bawaan) atau 'galat'.
export function beriPesan(teks, jenis = 'sukses') {
  window.dispatchEvent(new CustomEvent('simponitas:pesan', { detail: { teks: String(teks), jenis } }));
}
