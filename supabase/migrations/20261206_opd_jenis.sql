-- Daftar instansi dibagi dua: OPD (perangkat daerah) dan stakeholder (instansi vertikal, BUMN/BUMD, rumah sakit).
-- Admin bisa memindahkan instansi antarkelompok dari halaman Daftar Instansi.
-- Pengelompokan awal hanya diisi saat kolom pertama kali dibuat, jadi menjalankan ulang
-- skrip ini tidak menimpa pindahan yang sudah dilakukan admin.

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'opd' AND column_name = 'jenis'
    ) THEN
        ALTER TABLE opd ADD COLUMN jenis TEXT NOT NULL DEFAULT 'opd';
        ALTER TABLE opd ADD CONSTRAINT opd_jenis_valid CHECK (jenis IN ('opd', 'stakeholder'));
        UPDATE opd SET jenis = 'stakeholder'
        WHERE kode IN ('BPJSTK', 'KEMENAG', 'PDAM', 'PTPOS', 'RSI-IBNUSINA', 'RSUD-TIB')
           OR nama ILIKE 'BPJS%' OR nama ILIKE 'RSUD%' OR nama ILIKE 'RS %' OR nama ILIKE 'RSI %';
    END IF;
END $$;
