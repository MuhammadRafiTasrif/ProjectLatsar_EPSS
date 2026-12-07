-- Reviu Kompromin: setiap Kompromin yang sudah terbit direviu setiap tahun oleh
-- Walidata (Diskominfo) dan Tim Statistik Sektoral BPS pada 25 indikator.
-- Satu baris = satu indikator pada satu Kompromin di satu tahun reviu.
-- Tiap peninjau mengunggah satu PDF hasil reviu per indikator, lalu OPD
-- mengonfirmasi apakah rekomendasinya sudah ditindaklanjuti.
-- Akses hanya lewat serverless API (api/reviu-kompromin.js) dengan service role key.
-- Tabel reviu_pembinaan yang lama tidak disentuh.
-- Skrip ini aman dijalankan ulang.

CREATE TABLE IF NOT EXISTS reviu_kompromin (
    kompromin_id TEXT NOT NULL REFERENCES kompromin(id) ON DELETE CASCADE,
    tahun INTEGER NOT NULL CHECK (tahun BETWEEN 2020 AND 2100),
    indikator TEXT NOT NULL,
    walidata_path TEXT,
    walidata_nama TEXT,
    walidata_catatan TEXT,
    walidata_oleh TEXT REFERENCES users(id) ON DELETE SET NULL,
    walidata_pada TIMESTAMPTZ,
    bps_path TEXT,
    bps_nama TEXT,
    bps_catatan TEXT,
    bps_oleh TEXT REFERENCES users(id) ON DELETE SET NULL,
    bps_pada TIMESTAMPTZ,
    tl_status TEXT CHECK (tl_status IN ('sudah', 'belum')),
    tl_catatan TEXT,
    tl_oleh TEXT REFERENCES users(id) ON DELETE SET NULL,
    tl_pada TIMESTAMPTZ,
    PRIMARY KEY (kompromin_id, tahun, indikator)
);

ALTER TABLE reviu_kompromin ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE reviu_kompromin FROM anon, authenticated;

-- Bucket privat untuk PDF hasil reviu, maksimal 10 MB per berkas.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('reviu-kompromin', 'reviu-kompromin', false, 10485760, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE
SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;
