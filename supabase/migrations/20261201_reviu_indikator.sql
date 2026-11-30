-- Reviu Pembinaan tahap 2: checklist pemenuhan indikator.
-- indikator: [{ id, nama, terpenuhi: 'ya'|'tidak'|'', catatan, buktiTautan, buktiPath, buktiNama }]
--   bukti di sini = Bukti Dukung.
-- rekomendasi (kolom lama) sekarang memuat tindak lanjut OPD dan verifikasi:
--   [{ id, teks, indikatorId, tindakLanjut, tanggalTindakLanjut, buktiTautan, buktiPath, buktiNama,
--      verifikasi: 'menunggu'|'diterima'|'perbaikan', catatanVerifikasi, tanggalVerifikasi }]
--   bukti di sini = Bukti Perbaikan.
-- Skrip ini aman dijalankan ulang.

ALTER TABLE reviu_pembinaan
    ADD COLUMN IF NOT EXISTS indikator JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE reviu_pembinaan DROP CONSTRAINT IF EXISTS reviu_pembinaan_indikator_array;
ALTER TABLE reviu_pembinaan
    ADD CONSTRAINT reviu_pembinaan_indikator_array CHECK (jsonb_typeof(indikator) = 'array');
