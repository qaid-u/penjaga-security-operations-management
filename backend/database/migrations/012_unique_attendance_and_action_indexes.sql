-- schema.sql creates these unique indexes, but databases initialised before they were added
-- never received them. Without uq_kehadiran_jadual, check-in fails: it inserts with
-- ON CONFLICT (id_jadual). Both create statements abort with a clear error if duplicates exist.
create unique index if not exists uq_kehadiran_jadual on tbl_kehadiran_tugas(id_jadual);
create unique index if not exists uq_tindakan_laporan on tbl_tindakan_susulan(id_laporan);
