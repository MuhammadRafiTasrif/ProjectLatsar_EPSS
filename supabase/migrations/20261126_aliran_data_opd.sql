-- Aliran Data OPD berbasis template Excel.
-- Semua tabel memakai prefiks adopd_ agar tidak bentrok dengan tabel aliran_data lama.
-- Tabel-tabel ini sengaja tidak diberi policy RLS untuk anon/authenticated:
-- akses hanya lewat serverless API (api/aliran-opd.js) yang memakai service role key.
-- Skrip ini aman dijalankan ulang.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS adopd_aliran (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kode TEXT NOT NULL UNIQUE CHECK (kode ~ '^[A-Z0-9][A-Z0-9_-]{1,39}$'),
    nama TEXT NOT NULL CHECK (length(trim(nama)) > 0),
    deskripsi TEXT,
    periode TEXT NOT NULL CHECK (periode IN ('triwulanan', 'tahunan')),
    versi_template INTEGER NOT NULL DEFAULT 1 CHECK (versi_template > 0),
    aktif BOOLEAN NOT NULL DEFAULT true,
    dibuat_oleh TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- nilai_min/nilai_maks: rentang nilai untuk kolom angka, panjang karakter untuk kolom teks.
CREATE TABLE IF NOT EXISTS adopd_kolom (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    aliran_id UUID NOT NULL REFERENCES adopd_aliran(id) ON DELETE CASCADE,
    urutan INTEGER NOT NULL,
    kode TEXT NOT NULL CHECK (kode ~ '^[a-z][a-z0-9_]{0,39}$'),
    label TEXT NOT NULL CHECK (length(trim(label)) > 0),
    tipe TEXT NOT NULL CHECK (tipe IN ('teks', 'angka', 'bulat', 'persen', 'tanggal', 'pilihan')),
    wajib BOOLEAN NOT NULL DEFAULT false,
    nilai_min NUMERIC,
    nilai_maks NUMERIC,
    pola TEXT,
    opsi JSONB NOT NULL DEFAULT '[]'::jsonb,
    satuan TEXT,
    contoh TEXT,
    keterangan TEXT,
    kunci_unik BOOLEAN NOT NULL DEFAULT false,
    dijumlah BOOLEAN NOT NULL DEFAULT false,
    UNIQUE (aliran_id, kode),
    UNIQUE (aliran_id, urutan)
);

CREATE TABLE IF NOT EXISTS adopd_aliran_opd (
    aliran_id UUID NOT NULL REFERENCES adopd_aliran(id) ON DELETE CASCADE,
    opd_id TEXT NOT NULL REFERENCES opd(id) ON DELETE CASCADE,
    PRIMARY KEY (aliran_id, opd_id)
);
CREATE INDEX IF NOT EXISTS adopd_aliran_opd_opd_idx ON adopd_aliran_opd (opd_id);

CREATE TABLE IF NOT EXISTS adopd_periode (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    jenis TEXT NOT NULL CHECK (jenis IN ('triwulanan', 'tahunan')),
    tahun INTEGER NOT NULL CHECK (tahun BETWEEN 2000 AND 2100),
    triwulan SMALLINT CHECK (triwulan BETWEEN 1 AND 4),
    status TEXT NOT NULL DEFAULT 'buka' CHECK (status IN ('buka', 'tutup')),
    tenggat DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((jenis = 'triwulanan' AND triwulan IS NOT NULL) OR (jenis = 'tahunan' AND triwulan IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS adopd_periode_unik ON adopd_periode (jenis, tahun, COALESCE(triwulan, 0));

-- Satu baris per file yang tersimpan. Unggah ulang menambah versi baru dan
-- menonaktifkan versi sebelumnya (is_aktif = false) tanpa menghapus datanya.
CREATE TABLE IF NOT EXISTS adopd_upload (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    aliran_id UUID NOT NULL REFERENCES adopd_aliran(id) ON DELETE RESTRICT,
    opd_id TEXT NOT NULL REFERENCES opd(id) ON DELETE RESTRICT,
    periode_id UUID NOT NULL REFERENCES adopd_periode(id) ON DELETE RESTRICT,
    versi INTEGER NOT NULL CHECK (versi > 0),
    nama_file TEXT NOT NULL,
    storage_path TEXT NOT NULL,
    ukuran_byte INTEGER NOT NULL CHECK (ukuran_byte > 0),
    versi_template INTEGER NOT NULL,
    jumlah_baris INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Sudah Mengirim'
        CHECK (status IN ('Sudah Mengirim', 'Perlu Perbaikan', 'Terverifikasi')),
    is_aktif BOOLEAN NOT NULL DEFAULT true,
    catatan_verifikasi TEXT,
    diverifikasi_oleh TEXT REFERENCES users(id) ON DELETE SET NULL,
    diverifikasi_pada TIMESTAMPTZ,
    diunggah_oleh TEXT REFERENCES users(id) ON DELETE SET NULL,
    diunggah_pada TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (aliran_id, opd_id, periode_id, versi)
);
CREATE UNIQUE INDEX IF NOT EXISTS adopd_upload_aktif_unik
    ON adopd_upload (aliran_id, opd_id, periode_id) WHERE is_aktif;
CREATE INDEX IF NOT EXISTS adopd_upload_periode_idx ON adopd_upload (periode_id, aliran_id);
CREATE INDEX IF NOT EXISTS adopd_upload_opd_idx ON adopd_upload (opd_id, diunggah_pada DESC);

-- Isi baris disimpan sebagai JSONB { kode_kolom: nilai } supaya satu tabel
-- bisa menampung semua aliran data dengan struktur kolom berbeda.
CREATE TABLE IF NOT EXISTS adopd_data_isian (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    upload_id UUID NOT NULL REFERENCES adopd_upload(id) ON DELETE CASCADE,
    aliran_id UUID NOT NULL REFERENCES adopd_aliran(id) ON DELETE RESTRICT,
    opd_id TEXT NOT NULL REFERENCES opd(id) ON DELETE RESTRICT,
    periode_id UUID NOT NULL REFERENCES adopd_periode(id) ON DELETE RESTRICT,
    nomor_baris INTEGER NOT NULL,
    nilai JSONB NOT NULL
);
CREATE INDEX IF NOT EXISTS adopd_data_isian_upload_idx ON adopd_data_isian (upload_id, nomor_baris);
CREATE INDEX IF NOT EXISTS adopd_data_isian_filter_idx ON adopd_data_isian (aliran_id, periode_id, opd_id);
CREATE INDEX IF NOT EXISTS adopd_data_isian_nilai_idx ON adopd_data_isian USING GIN (nilai jsonb_path_ops);

CREATE TABLE IF NOT EXISTS adopd_audit_log (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    waktu TIMESTAMPTZ NOT NULL DEFAULT now(),
    user_id TEXT,
    user_nama TEXT,
    peran TEXT,
    opd_id TEXT,
    aksi TEXT NOT NULL,
    entitas TEXT NOT NULL,
    entitas_id TEXT,
    detail JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip TEXT
);
CREATE INDEX IF NOT EXISTS adopd_audit_log_waktu_idx ON adopd_audit_log (waktu DESC);

ALTER TABLE adopd_aliran ENABLE ROW LEVEL SECURITY;
ALTER TABLE adopd_kolom ENABLE ROW LEVEL SECURITY;
ALTER TABLE adopd_aliran_opd ENABLE ROW LEVEL SECURITY;
ALTER TABLE adopd_periode ENABLE ROW LEVEL SECURITY;
ALTER TABLE adopd_upload ENABLE ROW LEVEL SECURITY;
ALTER TABLE adopd_data_isian ENABLE ROW LEVEL SECURITY;
ALTER TABLE adopd_audit_log ENABLE ROW LEVEL SECURITY;

-- Simpan unggahan secara atomik: kunci kombinasi aliran/OPD/periode, arsipkan
-- versi aktif, buat versi baru, lalu masukkan seluruh baris data.
CREATE OR REPLACE FUNCTION adopd_simpan_upload(
    p_aliran_id UUID,
    p_opd_id TEXT,
    p_periode_id UUID,
    p_user_id TEXT,
    p_nama_file TEXT,
    p_storage_path TEXT,
    p_ukuran INTEGER,
    p_versi_template INTEGER,
    p_baris JSONB
) RETURNS adopd_upload
LANGUAGE plpgsql
AS $$
DECLARE
    v_versi INTEGER;
    v_baru adopd_upload;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtext(p_aliran_id::text || '|' || p_opd_id || '|' || p_periode_id::text));

    SELECT COALESCE(MAX(versi), 0) + 1 INTO v_versi
    FROM adopd_upload
    WHERE aliran_id = p_aliran_id AND opd_id = p_opd_id AND periode_id = p_periode_id;

    UPDATE adopd_upload SET is_aktif = false
    WHERE aliran_id = p_aliran_id AND opd_id = p_opd_id AND periode_id = p_periode_id AND is_aktif;

    INSERT INTO adopd_upload (aliran_id, opd_id, periode_id, versi, nama_file, storage_path,
                              ukuran_byte, versi_template, jumlah_baris, diunggah_oleh)
    VALUES (p_aliran_id, p_opd_id, p_periode_id, v_versi, p_nama_file, p_storage_path,
            p_ukuran, p_versi_template, jsonb_array_length(p_baris), p_user_id)
    RETURNING * INTO v_baru;

    INSERT INTO adopd_data_isian (upload_id, aliran_id, opd_id, periode_id, nomor_baris, nilai)
    SELECT v_baru.id, p_aliran_id, p_opd_id, p_periode_id, (e->>'baris')::int, e->'nilai'
    FROM jsonb_array_elements(p_baris) AS e;

    RETURN v_baru;
END;
$$;

-- Simpan definisi aliran beserta kolom dan daftar OPD dalam satu transaksi.
-- p_naikkan_versi diisi server saat struktur kolom berubah, agar template lama ditolak.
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
        INSERT INTO adopd_aliran (kode, nama, deskripsi, periode, aktif, dibuat_oleh)
        VALUES (p_aliran->>'kode', p_aliran->>'nama', p_aliran->>'deskripsi', p_aliran->>'periode',
                COALESCE((p_aliran->>'aktif')::boolean, true), p_user_id)
        RETURNING id INTO v_id;
    ELSE
        UPDATE adopd_aliran SET
            kode = p_aliran->>'kode',
            nama = p_aliran->>'nama',
            deskripsi = p_aliran->>'deskripsi',
            periode = p_aliran->>'periode',
            aktif = COALESCE((p_aliran->>'aktif')::boolean, true),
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

-- Fungsi di schema public otomatis terbuka lewat PostgREST; hanya service role yang boleh memanggil.
REVOKE ALL ON FUNCTION adopd_simpan_upload(UUID, TEXT, UUID, TEXT, TEXT, TEXT, INTEGER, INTEGER, JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION adopd_simpan_aliran(UUID, JSONB, JSONB, TEXT[], BOOLEAN, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION adopd_simpan_upload(UUID, TEXT, UUID, TEXT, TEXT, TEXT, INTEGER, INTEGER, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION adopd_simpan_aliran(UUID, JSONB, JSONB, TEXT[], BOOLEAN, TEXT) TO service_role;

-- Bucket privat untuk file asli. Batas ukuran dan tipe juga ditegakkan oleh Storage.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('aliran-opd', 'aliran-opd', false, 5242880,
        ARRAY['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
ON CONFLICT (id) DO UPDATE
SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Data contoh: 3 OPD (Disdik opd-3, Dinkes opd-4, Distan opd-8), operator per OPD,
-- periode 2026, dan dua aliran data.

INSERT INTO users (id, nip, nama, email, instansi, opd_id, role_id, password, status) VALUES
('usr-adopd-distan', '199003152018011010', 'Operator Data Dinas Pertanian', 'operator.distan@pasamankab.go.id', 'Dinas Pertanian', 'opd-8', 'role-produsen-opd', 'bps1309pasaman', 'Aktif'),
('usr-adopd-disdik', '199106202019022011', 'Operator Data Dinas Pendidikan', 'operator.disdik@pasamankab.go.id', 'Dinas Pendidikan', 'opd-3', 'role-produsen-opd', 'bps1309pasaman', 'Aktif')
ON CONFLICT (id) DO NOTHING;

INSERT INTO adopd_periode (jenis, tahun, triwulan, status, tenggat) VALUES
('triwulanan', 2026, 1, 'buka', '2026-04-15'),
('triwulanan', 2026, 2, 'buka', '2026-07-15'),
('triwulanan', 2026, 3, 'buka', '2026-10-15'),
('triwulanan', 2026, 4, 'buka', '2027-01-15'),
('tahunan', 2026, NULL, 'buka', '2027-02-28'),
('tahunan', 2025, NULL, 'tutup', '2026-02-28')
ON CONFLICT DO NOTHING;

INSERT INTO adopd_aliran (kode, nama, deskripsi, periode) VALUES
('PANGAN-TW', 'Produksi Tanaman Pangan',
 'Luas tanam, luas panen, dan produksi komoditas tanaman pangan per kecamatan setiap triwulan.', 'triwulanan'),
('LAYANAN-DASAR', 'Sarana dan Tenaga Layanan Dasar',
 'Jumlah sarana dan tenaga layanan kesehatan dan pendidikan per kecamatan, dimutakhirkan setiap tahun.', 'tahunan')
ON CONFLICT (kode) DO NOTHING;

INSERT INTO adopd_kolom (aliran_id, urutan, kode, label, tipe, wajib, nilai_min, nilai_maks, opsi, satuan, contoh, keterangan, kunci_unik, dijumlah)
SELECT a.id, k.urutan, k.kode, k.label, k.tipe, k.wajib, k.nilai_min, k.nilai_maks, k.opsi::jsonb, k.satuan, k.contoh, k.keterangan, k.kunci_unik, k.dijumlah
FROM adopd_aliran a
JOIN (VALUES
  (1, 'kecamatan', 'Kecamatan', 'pilihan', true, NULL::numeric, NULL::numeric,
   '["Bonjol","Duo Koto","Lubuk Sikaping","Mapat Tunggul","Mapat Tunggul Selatan","Padang Gelugur","Panti","Rao","Rao Selatan","Rao Utara","Simpang Alahan Mati","Tigo Nagari"]',
   NULL, 'Lubuk Sikaping', 'Pilih dari daftar kecamatan.', true, false),
  (2, 'komoditas', 'Komoditas', 'pilihan', true, NULL, NULL,
   '["Padi Sawah","Padi Ladang","Jagung","Kedelai","Kacang Tanah","Ubi Kayu","Ubi Jalar"]',
   NULL, 'Padi Sawah', 'Satu baris untuk setiap pasangan kecamatan dan komoditas.', true, false),
  (3, 'luas_tanam', 'Luas Tanam', 'angka', true, 0, 100000, '[]', 'ha', '1250.5', 'Luas tanam selama triwulan berjalan.', false, true),
  (4, 'luas_panen', 'Luas Panen', 'angka', true, 0, 100000, '[]', 'ha', '1180', 'Luas panen selama triwulan berjalan.', false, true),
  (5, 'produksi', 'Produksi', 'angka', true, 0, 1000000, '[]', 'ton', '6372.4', 'Produksi dalam ton gabah kering giling atau pipilan kering.', false, true),
  (6, 'keterangan', 'Keterangan', 'teks', false, NULL, 200, '[]', NULL, 'Puso 12 ha akibat banjir', 'Opsional, maksimal 200 karakter.', false, false)
) AS k(urutan, kode, label, tipe, wajib, nilai_min, nilai_maks, opsi, satuan, contoh, keterangan, kunci_unik, dijumlah) ON true
WHERE a.kode = 'PANGAN-TW'
ON CONFLICT (aliran_id, kode) DO NOTHING;

INSERT INTO adopd_kolom (aliran_id, urutan, kode, label, tipe, wajib, nilai_min, nilai_maks, opsi, satuan, contoh, keterangan, kunci_unik, dijumlah)
SELECT a.id, k.urutan, k.kode, k.label, k.tipe, k.wajib, k.nilai_min, k.nilai_maks, k.opsi::jsonb, k.satuan, k.contoh, k.keterangan, k.kunci_unik, k.dijumlah
FROM adopd_aliran a
JOIN (VALUES
  (1, 'kecamatan', 'Kecamatan', 'pilihan', true, NULL::numeric, NULL::numeric,
   '["Bonjol","Duo Koto","Lubuk Sikaping","Mapat Tunggul","Mapat Tunggul Selatan","Padang Gelugur","Panti","Rao","Rao Selatan","Rao Utara","Simpang Alahan Mati","Tigo Nagari"]',
   NULL, 'Rao', 'Pilih dari daftar kecamatan.', true, false),
  (2, 'jenis_sarana', 'Jenis Sarana', 'pilihan', true, NULL, NULL,
   '["Puskesmas","Puskesmas Pembantu","Posyandu","PAUD","SD/MI","SMP/MTs"]',
   NULL, 'Puskesmas', 'Dinas Kesehatan mengisi sarana kesehatan, Dinas Pendidikan mengisi sarana pendidikan.', true, false),
  (3, 'jumlah_unit', 'Jumlah Unit', 'bulat', true, 0, 5000, '[]', 'unit', '3', 'Sarana yang beroperasi per 31 Desember.', false, true),
  (4, 'jumlah_tenaga', 'Jumlah Tenaga', 'bulat', true, 0, 50000, '[]', 'orang', '42', 'Tenaga kesehatan atau tenaga pendidik yang bertugas.', false, true),
  (5, 'tanggal_pemutakhiran', 'Tanggal Pemutakhiran', 'tanggal', true, NULL, NULL, '[]', NULL, '31/12/2026', 'Tanggal data terakhir diperbarui, format dd/mm/yyyy.', false, false)
) AS k(urutan, kode, label, tipe, wajib, nilai_min, nilai_maks, opsi, satuan, contoh, keterangan, kunci_unik, dijumlah) ON true
WHERE a.kode = 'LAYANAN-DASAR'
ON CONFLICT (aliran_id, kode) DO NOTHING;

INSERT INTO adopd_aliran_opd (aliran_id, opd_id)
SELECT a.id, o.opd_id
FROM adopd_aliran a
JOIN (VALUES ('PANGAN-TW', 'opd-8'), ('LAYANAN-DASAR', 'opd-4'), ('LAYANAN-DASAR', 'opd-3')) AS o(kode, opd_id)
  ON a.kode = o.kode
ON CONFLICT DO NOTHING;
