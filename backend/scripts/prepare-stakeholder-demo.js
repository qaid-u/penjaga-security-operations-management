// Rebuilds the local stakeholder demo database `penjaga_demo` from scratch: schema, seed.sql, migrations, extra demo rows.
// Drops only a database with that exact name on a local server; never touches penjaga_db.
const { configureDemo } = require('./phase5-demo-config');
const { dbOptions } = require('../config/dbOptions');
const { Pool } = require('pg');
const fs = require('node:fs/promises');
const path = require('node:path');
const { migrate } = require('../database/migrate');
const { enqueue, runOne } = require('../services/nlpJobs');
const NAME = 'penjaga_demo';
const sql = file => fs.readFile(path.join(__dirname, '..', 'database', file), 'utf8');

async function main() {
  configureDemo(NAME);
  const config = dbOptions();
  // Read the name from the URL path, so query options such as ?connect_timeout= do not matter.
  const url = config.connectionString && new URL(config.connectionString);
  if ((url ? url.pathname.slice(1) : config.database) !== NAME) throw new Error('Refusing: target is not ' + NAME);
  if (url) url.pathname = '/postgres';
  const admin = new Pool(url ? { ...config, connectionString: url.toString() } : { ...config, database: 'postgres' });
  try {
    await admin.query(`drop database if exists ${NAME} with (force)`);
    await admin.query(`create database ${NAME}`);
  } finally { await admin.end(); }
  const pool = new Pool(config);
  try {
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query(await sql('schema.sql'));
      await client.query(await sql('seed.sql'));
      await client.query('commit');
    } catch (error) { await client.query('rollback'); throw error; }
    finally { client.release(); }
    await migrate(pool);
    await pool.query(await fs.readFile(path.join(__dirname, 'stakeholder-demo.sql'), 'utf8'));
    // Classify every report through the production NLP worker path (results, risk levels, chief alerts, audit).
    for (const report of (await pool.query('select * from tbl_laporan_harian order by id_laporan')).rows) await enqueue(pool, report, report.id_pengguna);
    while (await runOne(pool));
    const failed = (await pool.query("select count(*)::int n from tbl_job_nlp where status<>'completed'")).rows[0].n;
    if (failed) throw new Error(`${failed} NLP jobs did not complete`);
    // Date each analysis and alert just after its report, the seed placeholder first so the real result stays latest.
    await pool.query(`update tbl_hasil_nlp n set tarikh_analisis=l.tarikh_laporan+l.masa_laporan+case when n.metadata='{}' then interval '1 minute' else interval '2 minute' end
      from tbl_laporan_harian l where l.id_laporan=n.id_laporan`);
    await pool.query(`update tbl_notifikasi n set tarikh_hantar=l.tarikh_laporan+l.masa_laporan+interval '2 minute',
      status_bacaan=case when l.tarikh_laporan<current_date-2 then 'Dibaca' else 'Belum Dibaca' end
      from tbl_laporan_harian l where l.id_laporan=n.id_laporan and n.jenis_notifikasi='Risiko Tinggi'`);
    // The worker's ANALYSE_REPORT audit rows carry setup time; date them with their report. Audit is append-only,
    // so the trigger is paused only inside this transaction, on this freshly built demo database.
    await pool.query(`begin; alter table tbl_audit_trail disable trigger trg_audit_append_only;
      update tbl_audit_trail a set tarikh_masa_aktiviti=l.tarikh_laporan+l.masa_laporan+interval '2 minute'
        from tbl_laporan_harian l where a.jenis_aktiviti='ANALYSE_REPORT' and a.rekod_terlibat='Laporan #'||l.id_laporan;
      update tbl_audit_trail set tarikh_masa_aktiviti=current_date-14+time '09:00' where peranti_pengguna='seed';
      alter table tbl_audit_trail enable trigger trg_audit_append_only; commit;`);
    console.table((await pool.query('select tahap_risiko, status_laporan, count(*)::int from tbl_laporan_harian group by 1,2 order by 1,2')).rows);
    const counts = (await pool.query(`select
      (select count(*) from tbl_pengguna) users, (select count(*) from tbl_pos_kawalan) posts,
      (select count(*) from tbl_laporan_harian) reports, (select count(*) from tbl_jadual_bertugas) shifts,
      (select count(*) from tbl_tindakan_susulan) actions, (select count(*) from tbl_notifikasi) notifications,
      (select count(*) from tbl_audit_trail) audit`)).rows[0];
    console.log(`Rebuilt ${NAME}:`, counts);
  } finally { await pool.end(); }
}
main().catch(error => { console.error('Demo setup failed:', error.message); process.exitCode = 1; });
