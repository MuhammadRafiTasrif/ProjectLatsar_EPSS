-- Menandai Kompromin yang penyusunannya dibina BPS. Hanya Kompromin bertanda ini
-- yang masuk Reviu Kompromin (halaman Reviu dan api/reviu-kompromin.js).
-- Tanda diisi akun BPS lewat form Publikasi Kompromin dan tidak ditampilkan ke tamu.
-- Kompromin yang sudah ada mulai sebagai tidak dibina sampai ditandai lewat tombol Edit.
-- Skrip ini aman dijalankan ulang.

ALTER TABLE kompromin ADD COLUMN IF NOT EXISTS dibina_bps BOOLEAN NOT NULL DEFAULT false;
