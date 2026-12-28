-- Guards send their daily report before the duty ends. A report keeps the deadline applied to it;
-- a duty keeps when the chiefs were told that no report came. All times are Malaysian wall clock.
alter table tbl_laporan_harian add column if not exists lewat boolean not null default false;
alter table tbl_laporan_harian add column if not exists tarikh_akhir_hantar timestamp null;
alter table tbl_jadual_bertugas add column if not exists laporan_lewat_dimaklumkan timestamp null;

-- Go-live must not flood the chiefs about duties that have already ended.
update tbl_jadual_bertugas set laporan_lewat_dimaklumkan = now() at time zone 'Asia/Kuala_Lumpur'
where laporan_lewat_dimaklumkan is null
  and tarikh_tugas + masa_tamat + case when masa_tamat < masa_mula then interval '1 day' else interval '0' end
      <= now() at time zone 'Asia/Kuala_Lumpur';

-- A duty edited to another guard or time is a new duty: it must be able to raise its own alert.
create or replace function penjaga_reset_laporan_lewat() returns trigger language plpgsql as $$
begin
  new.laporan_lewat_dimaklumkan := null;
  return new;
end $$;
drop trigger if exists trg_reset_laporan_lewat on tbl_jadual_bertugas;
create trigger trg_reset_laporan_lewat before update on tbl_jadual_bertugas
for each row when ((old.id_pengguna, old.tarikh_tugas, old.masa_mula, old.masa_tamat)
  is distinct from (new.id_pengguna, new.tarikh_tugas, new.masa_mula, new.masa_tamat))
execute function penjaga_reset_laporan_lewat();
