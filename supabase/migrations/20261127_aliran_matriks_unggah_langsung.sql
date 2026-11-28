-- Lanjutan Aliran Data Excel: tabel bentuk matriks, unggah langsung tanpa template,
-- dan instansi vertikal/BUMD yang ikut mengirim data. Jalankan setelah
-- 20261126_aliran_data_opd.sql. Aman dijalankan ulang.

INSERT INTO opd (id, nama, kode, penanggung_jawab, kontak, email, status) VALUES
('opd-24', 'BPJS Ketenagakerjaan Kabupaten Pasaman', 'BPJSTK', NULL, NULL, NULL, 'Aktif'),
('opd-25', 'Kantor Kementerian Agama Kabupaten Pasaman', 'KEMENAG', NULL, NULL, NULL, 'Aktif'),
('opd-26', 'PDAM Kabupaten Pasaman', 'PDAM', NULL, NULL, NULL, 'Aktif'),
('opd-27', 'PT Pos Indonesia Lubuk Sikaping', 'PTPOS', NULL, NULL, NULL, 'Aktif'),
('opd-28', 'RSI Ibnu Sina Panti Yarsi Sumbar', 'RSI-IBNUSINA', NULL, NULL, NULL, 'Aktif'),
('opd-29', 'RSUD Tuanku Imam Bonjol', 'RSUD-TIB', NULL, NULL, NULL, 'Aktif')
ON CONFLICT (id) DO NOTHING;

-- bentuk 'daftar': satu baris satu catatan, kolom di adopd_kolom.
-- bentuk 'matriks': variabel x waktu (x rincian), konfigurasi di kolom matriks.
ALTER TABLE adopd_aliran ADD COLUMN IF NOT EXISTS bentuk TEXT NOT NULL DEFAULT 'daftar';
ALTER TABLE adopd_aliran ADD COLUMN IF NOT EXISTS matriks JSONB;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'adopd_aliran_bentuk_cek') THEN
        ALTER TABLE adopd_aliran ADD CONSTRAINT adopd_aliran_bentuk_cek
            CHECK (bentuk IN ('daftar', 'matriks') AND (bentuk = 'daftar' OR matriks IS NOT NULL));
    END IF;
END $$;

CREATE OR REPLACE FUNCTION adopd_simpan_aliran(
    p_id UUID,
    p_aliran JSONB,
    p_kolom JSONB,
    p_opd TEXT[],
    p_naikkan_versi BOOLEAN,
    p_user_id TEXT
) RETURNS UUID
LANGUAGE plpgsql
AS $$
DECLARE
    v_id UUID := p_id;
BEGIN
    IF v_id IS NULL THEN
        INSERT INTO adopd_aliran (kode, nama, deskripsi, periode, aktif, bentuk, matriks, dibuat_oleh)
        VALUES (p_aliran->>'kode', p_aliran->>'nama', p_aliran->>'deskripsi', p_aliran->>'periode',
                COALESCE((p_aliran->>'aktif')::boolean, true), COALESCE(p_aliran->>'bentuk', 'daftar'),
                p_aliran->'matriks', p_user_id)
        RETURNING id INTO v_id;
    ELSE
        UPDATE adopd_aliran SET
            kode = p_aliran->>'kode',
            nama = p_aliran->>'nama',
            deskripsi = p_aliran->>'deskripsi',
            periode = p_aliran->>'periode',
            aktif = COALESCE((p_aliran->>'aktif')::boolean, true),
            bentuk = COALESCE(p_aliran->>'bentuk', 'daftar'),
            matriks = p_aliran->'matriks',
            versi_template = versi_template + CASE WHEN p_naikkan_versi THEN 1 ELSE 0 END,
            updated_at = now()
        WHERE id = v_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Aliran data % tidak ditemukan', v_id;
        END IF;
    END IF;

    DELETE FROM adopd_kolom WHERE aliran_id = v_id;
    INSERT INTO adopd_kolom (aliran_id, urutan, kode, label, tipe, wajib, nilai_min, nilai_maks,
                             pola, opsi, satuan, contoh, keterangan, kunci_unik, dijumlah)
    SELECT v_id, k.ord::int, k.e->>'kode', k.e->>'label', k.e->>'tipe',
           COALESCE((k.e->>'wajib')::boolean, false),
           NULLIF(k.e->>'nilaiMin', '')::numeric, NULLIF(k.e->>'nilaiMaks', '')::numeric,
           NULLIF(k.e->>'pola', ''), COALESCE(k.e->'opsi', '[]'::jsonb),
           NULLIF(k.e->>'satuan', ''), NULLIF(k.e->>'contoh', ''), NULLIF(k.e->>'keterangan', ''),
           COALESCE((k.e->>'kunciUnik')::boolean, false), COALESCE((k.e->>'dijumlah')::boolean, false)
    FROM jsonb_array_elements(p_kolom) WITH ORDINALITY AS k(e, ord);

    DELETE FROM adopd_aliran_opd WHERE aliran_id = v_id;
    INSERT INTO adopd_aliran_opd (aliran_id, opd_id)
    SELECT v_id, unnest(p_opd);

    RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION adopd_simpan_aliran(UUID, JSONB, JSONB, TEXT[], BOOLEAN, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION adopd_simpan_aliran(UUID, JSONB, JSONB, TEXT[], BOOLEAN, TEXT) TO service_role;

-- Unggah langsung: file Excel bebas tanpa template. Isi setiap sheet disimpan
-- sebagai grid (nilai + sel gabungan) agar bisa ditampilkan apa adanya di UI.
CREATE TABLE IF NOT EXISTS adopd_unggah_langsung (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    opd_id TEXT NOT NULL REFERENCES opd(id) ON DELETE RESTRICT,
    judul TEXT NOT NULL CHECK (length(trim(judul)) > 0),
    keterangan TEXT,
    tahun INTEGER CHECK (tahun BETWEEN 2000 AND 2100),
    periode_label TEXT,
    nama_file TEXT NOT NULL,
    storage_path TEXT NOT NULL,
    ukuran_byte INTEGER NOT NULL CHECK (ukuran_byte > 0),
    sheets JSONB NOT NULL DEFAULT '[]'::jsonb,
    -- Nama dan ukuran tiap sheet, agar daftar unggahan tidak perlu memuat seluruh grid.
    ringkasan JSONB NOT NULL DEFAULT '[]'::jsonb,
    diunggah_oleh TEXT REFERENCES users(id) ON DELETE SET NULL,
    diunggah_pada TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS adopd_unggah_langsung_opd_idx ON adopd_unggah_langsung (opd_id, diunggah_pada DESC);
CREATE INDEX IF NOT EXISTS adopd_unggah_langsung_tahun_idx ON adopd_unggah_langsung (tahun);
ALTER TABLE adopd_unggah_langsung ENABLE ROW LEVEL SECURITY;
