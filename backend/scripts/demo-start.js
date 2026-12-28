// Start command of the public demo API only: loads the day's fictional presentation data, then serves.
const fs = require('node:fs/promises');
const path = require('node:path');
const { Client } = require('pg');
const { migrate } = require('../database/migrate');

const sql = name => fs.readFile(path.join(__dirname, '../database', name), 'utf8');

async function prepareDemo(pool) {
  const { rows } = await pool.query("select to_regclass('tbl_pengguna') is null as empty");
  // One multi-statement query is one transaction, so a failed seed leaves the database empty.
  if (rows[0].empty) await pool.query((await sql('schema.sql')) + '\n' + (await sql('seed.sql')));
  await migrate(pool);
}

// Rebuilds the whole demo database once per Malaysian day; a restart on the same day keeps visitors' changes.
// It DROPS every table, so it must never run against the official database.
async function refreshDemo(pool, { now = new Date() } = {}) {
  if (process.env.DEMO_SEED !== 'true') throw new Error('Demo rebuild needs DEMO_SEED=true and its own demo database.');
  const { host } = new Client(pool.options); // resolves DATABASE_URL or PG* settings without connecting
  if (/(^|\.)supabase\.(co|com)\.?$/i.test(host)) throw new Error('Demo rebuild refuses a Supabase database.');

  await prepareDemo(pool);
  const loaded = await pool.query(`select 1 from tbl_audit_trail where jenis_aktiviti = 'LOAD_PRESENTATION_DATA'
    and (tarikh_masa_aktiviti at time zone current_setting('TimeZone') at time zone 'Asia/Kuala_Lumpur')::date
      >= ($1::timestamptz at time zone 'Asia/Kuala_Lumpur')::date limit 1`, [now]);
  if (loaded.rowCount) return console.log('Demo data: already loaded today, kept as it is.');

  console.log('Demo data: rebuilding for today...');
  const started = Date.now();
  // Required late: it loads backend/.env, which must not choose this process's database.
  const { seedPresentation } = require('./seed-presentation');
  const client = await pool.connect();
  // migrate() and seedPresentation() open their own transactions; inside this one those become savepoints.
  const nested = { begin: 'savepoint demo', commit: 'release savepoint demo', rollback: 'rollback to savepoint demo' };
  const inside = { connect: async () => ({ query: (text, values) => client.query(nested[text] || text, values), release() {} }) };
  try {
    await client.query('begin');
    await client.query(`do $$ declare t text; begin
      for t in select tablename from pg_tables where schemaname = current_schema() and starts_with(tablename, 'tbl_') loop
        execute format('drop table %I cascade', t);
      end loop;
    end $$`);
    await client.query((await sql('schema.sql')) + '\n' + (await sql('seed.sql')));
    // Only the seed's accounts and reference data stay. Must run before migrate() makes the audit trail append-only.
    await client.query('truncate tbl_laporan_harian, tbl_jadual_mingguan, tbl_status_bertugas, tbl_notifikasi, tbl_audit_trail restart identity cascade');
    await migrate(inside);
    await seedPresentation(inside, { now, publicPassword: 'Password123!' });
    await client.query('commit');
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally { client.release(); }
  console.log(`Demo data: rebuilt in ${((Date.now() - started) / 1000).toFixed(1)} s.`);
}

if (require.main === module) {
  // Guards against ever putting demo accounts into a real database.
  if (process.env.DEMO_SEED !== 'true') throw new Error('demo-start.js needs DEMO_SEED=true and its own demo database.');
  refreshDemo(require('../config/db')).then(() => require('../server'), error => {
    console.error('Demo setup failed:', error.code || error.message);
    process.exit(1);
  });
}
module.exports = { prepareDemo, refreshDemo };
