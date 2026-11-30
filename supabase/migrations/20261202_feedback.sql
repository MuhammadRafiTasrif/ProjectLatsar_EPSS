-- Feedback layanan dari OPD. Dibaca semua orang (termasuk tamu) lewat /api/feedback,
-- ditulis oleh akun OPD, ditanggapi admin BPS. Akses tabel hanya lewat API (service role).
-- Skrip ini aman dijalankan ulang.

CREATE TABLE IF NOT EXISTS feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL,
    opd_id TEXT NOT NULL,
    kategori TEXT NOT NULL CHECK (kategori IN ('pembinaan', 'aplikasi', 'data', 'lainnya')),
    rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    pesan TEXT NOT NULL CHECK (char_length(pesan) BETWEEN 10 AND 2000),
    balasan TEXT NOT NULL DEFAULT '',
    dibalas_oleh TEXT,
    dibalas_pada TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS feedback_created_at_idx ON feedback (created_at DESC);
CREATE INDEX IF NOT EXISTS feedback_user_idx ON feedback (user_id, created_at DESC);

ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON feedback FROM anon, authenticated;
