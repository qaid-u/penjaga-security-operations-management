const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const bcrypt = require('bcrypt');
require('../scripts/phase5-demo-config').configureDemo();
const { Pool } = require('pg');
const { dbOptions } = require('../config/dbOptions');
const { prepareDemo, refreshDemo } = require('../scripts/demo-start');

test('demo setup seeds an empty database once and the advertised password works', async () => {
  const admin = new Pool(dbOptions());
  const schema = 'demo_start_' + Date.now();
  await admin.query('create schema ' + schema);
  const pool = new Pool({ ...dbOptions(), options: '-c search_path=' + schema });
  try {
    await prepareDemo(pool);
    await prepareDemo(pool); // a restart must not seed again or fail
    const { rows } = await pool.query("select kata_laluan from tbl_pengguna where nama_pengguna in ('admin','ketua','amir','siti','kumar')");
    assert.equal(rows.length, 5);
    for (const row of rows) assert.ok(await bcrypt.compare('Password123!', row.kata_laluan));
  } finally {
    await pool.end();
    await admin.query('drop schema ' + schema + ' cascade');
    await admin.end();
  }
});

const SHOW = ['pentadbir.razak', 'ketua.halim', 'pengawal.aiman', 'pengawal.suraya', 'pengawal.devan', 'pengawal.weijie'];
const tomorrow = () => new Date(Date.now() + 86_400_000);

async function withSchema(run) {
  const admin = new Pool(dbOptions());
  const schema = `demo_refresh_${process.pid}_${Date.now()}`;
  await admin.query('create schema ' + schema);
  const pool = new Pool({ ...dbOptions(), options: `-c search_path=${schema} -c timezone=Asia/Kuala_Lumpur` });
  process.env.DEMO_SEED = 'true';
  try { await run(pool); } finally {
    delete process.env.DEMO_SEED;
    await pool.end();
    await admin.query(`drop schema ${schema} cascade`);
    await admin.end();
  }
}
const rows = async (pool, sql, params) => (await pool.query(sql, params)).rows;
const reference = async pool => (await rows(pool, `select
  (select json_agg(nama_pos || '/' || status_pos order by id_pos) from tbl_pos_kawalan) as posts,
  (select json_agg(nama_kategori order by id_kategori_insiden) from tbl_kategori_insiden where status_kategori='Aktif') as categories,
  (select json_agg(nama_checklist order by id_checklist) from tbl_checklist where status_aktif) as checklist,
  (select json_agg(slug order by slug) from tbl_panduan) as guides,
  (select count(*)::int from tbl_peranan) as roles, (select count(*)::int from tbl_lokasi_3d) as locations,
  (select count(*)::int from tbl_keperluan_pos) as requirements`))[0];
const state = async pool => (await rows(pool, `select
  (select json_agg(id_pengguna || nama_pengguna || kata_laluan order by id_pengguna) from tbl_pengguna) as users,
  (select json_agg(id_laporan || tajuk_laporan order by id_laporan) from tbl_laporan_harian) as reports,
  (select count(*)::int from tbl_audit_trail) as audits, (select count(*)::int from tbl_notifikasi) as notifications`))[0];
const visit = pool => pool.query("insert into tbl_pos_kawalan(nama_pos) values('Pos pelawat')");

async function assertPresentation(pool) {
  const [size] = await rows(pool, `select (select count(*)::int from tbl_laporan_harian) as reports,
    (select count(*)::int from tbl_jadual_mingguan) as weeks, (select count(*)::int from tbl_jadual_bertugas) as duties,
    (select count(*)::int from tbl_tindakan_susulan) as actions, (select count(*)::int from tbl_status_bertugas) as old_duties,
    (select count(*)::int from tbl_audit_trail) as audits,
    (select count(*)::int from tbl_notifikasi n join tbl_pengguna u using(id_pengguna) where u.nama_pengguna <> all($1)) as other_notifications`, [SHOW]);
  assert.deepEqual(size, { reports: 24, weeks: 2, duties: 48, actions: 6, old_duties: 0, audits: 1, other_notifications: 0 });
  const users = await rows(pool, "select nama_pengguna, kata_laluan from tbl_pengguna where status_akaun='Aktif' and nama_pengguna = any($1)",
    [[...SHOW, 'admin', 'ketua', 'amir', 'siti', 'kumar']]);
  assert.equal(users.length, 11);
  for (const user of users) assert.ok(await bcrypt.compare('Password123!', user.kata_laluan), user.nama_pengguna);
}
// Fails on the rebuild's very last write, after everything has been dropped and reloaded.
const failing = pool => ({ options: pool.options, query: pool.query.bind(pool), connect: async () => {
  const client = await pool.connect();
  return { release: () => client.release(), query: (text, values) =>
    values?.includes('LOAD_PRESENTATION_DATA') ? Promise.reject(new Error('gagal separuh jalan')) : client.query(text, values) };
} });

test('empty database: presentation data is loaded, kept for the day and rebuilt the next day', () => withSchema(async pool => {
  await refreshDemo(pool);
  await assertPresentation(pool);
  const pristine = await reference(pool);
  assert.ok(pristine.posts.length && pristine.categories.length && pristine.checklist.length && pristine.guides.length);

  await visit(pool);
  await pool.query("update tbl_pos_kawalan set status_pos='Tidak Aktif' where id_pos=1");
  await pool.query('delete from tbl_panduan where id_panduan=1');
  const before = [await state(pool), await reference(pool)];
  await refreshDemo(pool);
  assert.deepEqual([await state(pool), await reference(pool)], before);

  await refreshDemo(pool, { now: tomorrow() });
  await assertPresentation(pool);
  assert.deepEqual(await reference(pool), pristine);
}));

test('old seed-only database: a failed rebuild changes nothing, the next start replaces the old data', () => withSchema(async pool => {
  await prepareDemo(pool);
  const pristine = await reference(pool);
  await visit(pool);
  const before = [await state(pool), await reference(pool)];
  await assert.rejects(refreshDemo(failing(pool)), /separuh jalan/);
  assert.deepEqual([await state(pool), await reference(pool)], before);
  await refreshDemo(pool);
  await assertPresentation(pool);
  assert.deepEqual(await reference(pool), pristine);
}));

test('empty database: a failed rebuild leaves the plain seed demo, repaired at the next start', () => withSchema(async pool => {
  await assert.rejects(refreshDemo(failing(pool)), /separuh jalan/);
  assert.equal((await rows(pool, "select 1 from tbl_pengguna where nama_pengguna='ketua'")).length, 1);
  await refreshDemo(pool);
  await assertPresentation(pool);
}));

test('the rebuild refuses without DEMO_SEED and for a Supabase host', () => withSchema(async pool => {
  await prepareDemo(pool);
  const before = await state(pool);
  delete process.env.DEMO_SEED;
  await assert.rejects(refreshDemo(pool), /DEMO_SEED/);
  process.env.DEMO_SEED = 'true';
  const touched = () => { throw new Error('database touched'); };
  for (const options of [{ connectionString: 'postgres://u:p@db.abc.supabase.co:5432/postgres' },
    { host: 'aws-0-ap-southeast-1.pooler.supabase.com' }]) {
    await assert.rejects(refreshDemo({ options, query: touched, connect: touched }), /Supabase/);
  }
  assert.deepEqual(await state(pool), before);
}));
