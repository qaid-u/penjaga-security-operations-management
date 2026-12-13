-- Uploaded files live in the database: Render's free disk is wiped on every redeploy or restart.
create table tbl_fail_muat_naik (
  nama_fail text primary key,
  kandungan bytea not null,
  tarikh_dicipta timestamptz not null default now()
);
alter table tbl_fail_muat_naik enable row level security;
