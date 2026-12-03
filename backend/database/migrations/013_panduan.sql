-- User guides and per-user feedback. Content is seeded by a later migration.
create table if not exists tbl_panduan (
  id_panduan serial primary key,
  slug varchar(80) unique not null check (slug ~ '^[a-z0-9-]+$'),
  tajuk varchar(160) not null,
  kategori varchar(80) not null,
  peranan text[] not null check (
    cardinality(peranan) > 0
    and peranan <@ array['Pentadbir Sistem', 'Ketua Pengawal', 'Pengawal Keselamatan']::text[]
  ),
  kandungan jsonb not null default '{}',
  diutamakan boolean not null default false,
  diterbitkan boolean not null default true,
  susunan int not null default 100,
  tarikh_dicipta timestamptz not null default now(),
  tarikh_kemaskini timestamptz not null default now()
);

create table if not exists tbl_panduan_maklum_balas (
  id_panduan int not null references tbl_panduan(id_panduan) on delete cascade,
  id_pengguna int not null references tbl_pengguna(id_pengguna) on delete cascade,
  membantu boolean not null,
  komen varchar(1000),
  tarikh timestamptz not null default now(),
  primary key (id_panduan, id_pengguna)
);
