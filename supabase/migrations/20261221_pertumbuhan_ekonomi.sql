-- Menu Pertumbuhan Ekonomi: data PDRB menurut lapangan usaha dan narasi per triwulan.
-- Semua orang (termasuk tamu tanpa login) boleh membaca. Menulis hanya lewat
-- api/pdrb.js dengan service role key, untuk admin BPS.
-- Skrip ini aman dijalankan ulang.

-- Setiap unggahan Excel disimpan; dashboard memakai unggahan terbaru.
-- data = { wilayah, periode: [{tahun, tw}], baris: [{kode, nama, level, induk}], adhb: [[...]], adhk: [[...]] }
CREATE TABLE IF NOT EXISTS pdrb_unggahan (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wilayah TEXT,
    periode_akhir TEXT NOT NULL,
    nama_file TEXT,
    data JSONB NOT NULL,
    diunggah_oleh TEXT REFERENCES users(id) ON DELETE SET NULL,
    diunggah_pada TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pdrb_unggahan_terbaru ON pdrb_unggahan (diunggah_pada DESC);

-- Narasi yang ditulis admin untuk satu triwulan.
-- sektor = { "<kode kategori>": "<catatan>" }
CREATE TABLE IF NOT EXISTS pdrb_narasi (
    tahun INTEGER NOT NULL CHECK (tahun BETWEEN 2000 AND 2100),
    tw INTEGER NOT NULL CHECK (tw BETWEEN 1 AND 4),
    ringkasan TEXT,
    sektor JSONB NOT NULL DEFAULT '{}'::jsonb,
    status_angka TEXT,
    diperbarui_oleh TEXT REFERENCES users(id) ON DELETE SET NULL,
    diperbarui_pada TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (tahun, tw)
);

ALTER TABLE pdrb_unggahan ENABLE ROW LEVEL SECURITY;
ALTER TABLE pdrb_narasi ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE pdrb_unggahan, pdrb_narasi FROM anon, authenticated;
GRANT SELECT ON TABLE pdrb_unggahan, pdrb_narasi TO anon, authenticated;

DROP POLICY IF EXISTS "Baca publik pdrb_unggahan" ON pdrb_unggahan;
CREATE POLICY "Baca publik pdrb_unggahan" ON pdrb_unggahan FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Baca publik pdrb_narasi" ON pdrb_narasi;
CREATE POLICY "Baca publik pdrb_narasi" ON pdrb_narasi FOR SELECT TO anon, authenticated USING (true);
