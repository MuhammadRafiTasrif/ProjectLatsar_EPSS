-- Reviu Pembinaan: memastikan pembinaan menghasilkan perubahan yang dapat dilihat dan dibuktikan.
-- Satu reviu untuk setiap pembinaan. Rekomendasi disimpan sebagai daftar JSON:
--   [{ id, teks, sebelum, sesudah, status: 'belum'|'berjalan'|'selesai',
--      buktiTautan, buktiPath, buktiNama }]
-- Tabel ini sengaja tidak diberi policy RLS untuk anon/authenticated:
-- akses hanya lewat serverless API (api/reviu.js) yang memakai service role key.
-- Skrip ini aman dijalankan ulang.

CREATE TABLE IF NOT EXISTS reviu_pembinaan (
    pembinaan_id TEXT PRIMARY KEY REFERENCES pembinaan(id) ON DELETE CASCADE,
    tanggal_reviu DATE NOT NULL,
    kesimpulan TEXT,
    rekomendasi JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(rekomendasi) = 'array'),
    diperbarui_oleh TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE reviu_pembinaan ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE reviu_pembinaan FROM anon, authenticated;

-- Bucket privat untuk bukti perubahan (PDF, gambar, Word, Excel), maksimal 5 MB per file.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('reviu-bukti', 'reviu-bukti', false, 5242880, ARRAY[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
])
ON CONFLICT (id) DO UPDATE
SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;
