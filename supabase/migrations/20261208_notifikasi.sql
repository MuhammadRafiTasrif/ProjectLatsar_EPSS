-- Notifikasi di dalam web untuk setiap peran.
-- Notifikasi dibuat oleh trigger database, jadi tetap muncul dari halaman mana pun data diubah.
-- Sasaran satu notifikasi (cukup salah satu yang cocok):
--   untuk_peran : daftar role_id penerima (mis. admin dan Tim Statistik Sektoral)
--   untuk_opd   : akun OPD (Produsen Data / Walidata) milik instansi ini
--   untuk_user  : satu akun tertentu
-- kunci dipakai agar kejadian beruntun (mis. 25 indikator reviu diunggah sekaligus)
-- hanya menghasilkan satu notifikasi dalam 6 jam.
-- Dibaca lewat api/notifikasi.js dengan service role key. Skrip ini aman dijalankan ulang.

CREATE TABLE IF NOT EXISTS notifikasi (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    untuk_peran TEXT[] NOT NULL DEFAULT '{}',
    untuk_opd TEXT,
    untuk_user TEXT,
    jenis TEXT NOT NULL,
    judul TEXT NOT NULL,
    isi TEXT NOT NULL DEFAULT '',
    tab TEXT,
    kunci TEXT,
    dibuat TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifikasi_dibuat_idx ON notifikasi (dibuat DESC);
CREATE INDEX IF NOT EXISTS notifikasi_peran_idx ON notifikasi USING gin (untuk_peran);
CREATE INDEX IF NOT EXISTS notifikasi_opd_idx ON notifikasi (untuk_opd, dibuat DESC);
CREATE INDEX IF NOT EXISTS notifikasi_kunci_idx ON notifikasi (kunci, dibuat DESC);

CREATE TABLE IF NOT EXISTS notifikasi_baca (
    notifikasi_id UUID NOT NULL REFERENCES notifikasi(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    dibaca TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (notifikasi_id, user_id)
);

ALTER TABLE notifikasi ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifikasi_baca ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE notifikasi, notifikasi_baca FROM anon, authenticated;

CREATE OR REPLACE FUNCTION buat_notifikasi(
    p_peran TEXT[], p_opd TEXT, p_user TEXT, p_jenis TEXT, p_judul TEXT, p_isi TEXT, p_tab TEXT, p_kunci TEXT
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    IF p_kunci IS NOT NULL AND EXISTS (
        SELECT 1 FROM notifikasi WHERE kunci = p_kunci AND dibuat > now() - interval '6 hours'
    ) THEN
        RETURN;
    END IF;
    INSERT INTO notifikasi (untuk_peran, untuk_opd, untuk_user, jenis, judul, isi, tab, kunci)
    VALUES (COALESCE(p_peran, '{}'), p_opd, p_user, p_jenis, p_judul, COALESCE(p_isi, ''), p_tab, p_kunci);
END $$;
REVOKE EXECUTE ON FUNCTION buat_notifikasi(TEXT[], TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

-- ── Pembinaan ──
CREATE OR REPLACE FUNCTION notif_pembinaan() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    bps CONSTANT TEXT[] := ARRAY['role-admin', 'role-ketua-tim'];
BEGIN
    IF TG_OP = 'INSERT' THEN
        PERFORM buat_notifikasi(bps, NULL, NULL, 'pembinaan-baru', 'Pengajuan pembinaan baru',
            NEW.opd_nama || ': ' || NEW.topik, 'permohonan', 'pembinaan-baru:' || NEW.id);
    ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status = 'Disetujui' THEN
        PERFORM buat_notifikasi(NULL, NEW.opd_id, NULL, 'pembinaan-disetujui', 'Pengajuan pembinaan disetujui',
            NEW.topik || COALESCE(', jadwal ' || NULLIF(NEW.tanggal_pelaksanaan, '-'), ''), 'permohonan', NULL);
    ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status = 'Selesai' THEN
        PERFORM buat_notifikasi(NULL, NEW.opd_id, NULL, 'pembinaan-selesai', 'Pembinaan selesai dicatat BPS',
            NEW.topik, 'riwayat', NULL);
    ELSIF NEW.status = 'Disetujui' AND NEW.tanggal_pelaksanaan IS DISTINCT FROM OLD.tanggal_pelaksanaan THEN
        PERFORM buat_notifikasi(NULL, NEW.opd_id, NULL, 'pembinaan-jadwal', 'Jadwal pembinaan diubah BPS',
            NEW.topik || COALESCE(', jadwal baru ' || NULLIF(NEW.tanggal_pelaksanaan, '-'), ''), 'permohonan', NULL);
    END IF;
    RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS pembinaan_notif ON pembinaan;
CREATE TRIGGER pembinaan_notif AFTER INSERT OR UPDATE ON pembinaan FOR EACH ROW EXECUTE FUNCTION notif_pembinaan();

-- ── Kompromin ──
CREATE OR REPLACE FUNCTION notif_kompromin() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    bps CONSTANT TEXT[] := ARRAY['role-admin', 'role-ketua-tim'];
    lama TEXT := CASE WHEN TG_OP = 'UPDATE' THEN OLD.status_verifikasi END;
BEGIN
    IF NEW.status_verifikasi IS NOT DISTINCT FROM lama THEN
        RETURN NEW;
    END IF;
    IF NEW.status_verifikasi IN ('Dalam Review', 'Dalam Penelaahan') THEN
        PERFORM buat_notifikasi(bps, NULL, NULL, 'kompromin-review', 'Kompromin menunggu verifikasi',
            NEW.opd_nama || ': ' || NEW.judul, 'kompromin', 'kompromin-review:' || NEW.id);
    ELSIF NEW.status_verifikasi = 'Terverifikasi' THEN
        PERFORM buat_notifikasi(NULL, NEW.opd_id, NULL, 'kompromin-terbit', 'Kompromin terverifikasi dan terbit',
            NEW.judul, 'kompromin', 'kompromin-terbit:' || NEW.id);
    END IF;
    RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS kompromin_notif ON kompromin;
CREATE TRIGGER kompromin_notif AFTER INSERT OR UPDATE ON kompromin FOR EACH ROW EXECUTE FUNCTION notif_kompromin();

-- ── Reviu Kompromin ──
CREATE OR REPLACE FUNCTION notif_reviu_kompromin() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    k RECORD;
BEGIN
    SELECT judul, opd_id, opd_nama INTO k FROM kompromin WHERE id = NEW.kompromin_id;
    IF NOT FOUND THEN
        RETURN NEW;
    END IF;
    IF (NEW.walidata_path IS NOT NULL OR NEW.walidata_catatan IS NOT NULL) AND (TG_OP = 'INSERT'
        OR NEW.walidata_path IS DISTINCT FROM OLD.walidata_path OR NEW.walidata_catatan IS DISTINCT FROM OLD.walidata_catatan) THEN
        PERFORM buat_notifikasi(NULL, k.opd_id, NULL, 'reviu-baru', 'Hasil reviu baru dari Walidata',
            k.judul || ', reviu ' || NEW.tahun, 'reviu', 'reviu:walidata:' || NEW.kompromin_id || ':' || NEW.tahun);
    END IF;
    IF (NEW.bps_path IS NOT NULL OR NEW.bps_catatan IS NOT NULL) AND (TG_OP = 'INSERT'
        OR NEW.bps_path IS DISTINCT FROM OLD.bps_path OR NEW.bps_catatan IS DISTINCT FROM OLD.bps_catatan) THEN
        PERFORM buat_notifikasi(NULL, k.opd_id, NULL, 'reviu-baru', 'Hasil reviu baru dari Tim Statistik Sektoral BPS',
            k.judul || ', reviu ' || NEW.tahun, 'reviu', 'reviu:bps:' || NEW.kompromin_id || ':' || NEW.tahun);
    END IF;
    IF NEW.tl_status IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.tl_status IS DISTINCT FROM OLD.tl_status) THEN
        PERFORM buat_notifikasi(ARRAY['role-admin', 'role-ketua-tim', 'role-walidata-opd'], NULL, NULL, 'reviu-tindak-lanjut',
            'OPD mengonfirmasi tindak lanjut reviu', k.opd_nama || ': ' || k.judul || ', reviu ' || NEW.tahun,
            'reviu', 'reviu-tl:' || NEW.kompromin_id || ':' || NEW.tahun);
    END IF;
    RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS reviu_kompromin_notif ON reviu_kompromin;
CREATE TRIGGER reviu_kompromin_notif AFTER INSERT OR UPDATE ON reviu_kompromin FOR EACH ROW EXECUTE FUNCTION notif_reviu_kompromin();

-- ── Feedback ──
CREATE OR REPLACE FUNCTION notif_feedback() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    nama_opd TEXT;
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT nama INTO nama_opd FROM opd WHERE id = NEW.opd_id;
        PERFORM buat_notifikasi(ARRAY['role-admin', 'role-ketua-tim'], NULL, NULL, 'feedback-baru', 'Feedback baru dari OPD',
            COALESCE(nama_opd, NEW.opd_id) || ': ' || left(NEW.pesan, 120), 'feedback', NULL);
    ELSIF NEW.balasan <> '' AND NEW.balasan IS DISTINCT FROM OLD.balasan THEN
        PERFORM buat_notifikasi(NULL, NULL, NEW.user_id, 'feedback-dibalas', 'Feedback Anda dibalas BPS',
            left(NEW.balasan, 160), 'feedback', NULL);
    END IF;
    RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS feedback_notif ON feedback;
CREATE TRIGGER feedback_notif AFTER INSERT OR UPDATE ON feedback FOR EACH ROW EXECUTE FUNCTION notif_feedback();

-- ── Aliran Data OPD ──
CREATE OR REPLACE FUNCTION notif_adopd_upload() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    nama_aliran TEXT;
    nama_opd TEXT;
BEGIN
    SELECT nama INTO nama_aliran FROM adopd_aliran WHERE id = NEW.aliran_id;
    IF TG_OP = 'INSERT' THEN
        SELECT nama INTO nama_opd FROM opd WHERE id = NEW.opd_id;
        PERFORM buat_notifikasi(ARRAY['role-admin', 'role-ketua-tim'], NULL, NULL, 'aliran-kirim', 'Data aliran OPD dikirim',
            COALESCE(nama_opd, NEW.opd_id) || ': ' || COALESCE(nama_aliran, 'aliran data'), 'aliranExcel', NULL);
    ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status = 'Perlu Perbaikan' THEN
        PERFORM buat_notifikasi(NULL, NEW.opd_id, NULL, 'aliran-perbaikan', 'Data aliran perlu diperbaiki',
            COALESCE(nama_aliran, 'Aliran data') || COALESCE(': ' || NULLIF(NEW.catatan_verifikasi, ''), ''), 'aliranExcel', NULL);
    ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status = 'Terverifikasi' THEN
        PERFORM buat_notifikasi(NULL, NEW.opd_id, NULL, 'aliran-terverifikasi', 'Data aliran terverifikasi',
            COALESCE(nama_aliran, 'Aliran data'), 'aliranExcel', NULL);
    END IF;
    RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS adopd_upload_notif ON adopd_upload;
CREATE TRIGGER adopd_upload_notif AFTER INSERT OR UPDATE ON adopd_upload FOR EACH ROW EXECUTE FUNCTION notif_adopd_upload();

CREATE OR REPLACE FUNCTION notif_adopd_unggah_langsung() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    nama_opd TEXT;
BEGIN
    SELECT nama INTO nama_opd FROM opd WHERE id = NEW.opd_id;
    PERFORM buat_notifikasi(ARRAY['role-admin', 'role-ketua-tim'], NULL, NULL, 'aliran-unggah', 'Unggahan data OPD baru',
        COALESCE(nama_opd, NEW.opd_id) || ': ' || NEW.judul, 'aliranExcel', NULL);
    RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS adopd_unggah_langsung_notif ON adopd_unggah_langsung;
CREATE TRIGGER adopd_unggah_langsung_notif AFTER INSERT ON adopd_unggah_langsung FOR EACH ROW EXECUTE FUNCTION notif_adopd_unggah_langsung();
