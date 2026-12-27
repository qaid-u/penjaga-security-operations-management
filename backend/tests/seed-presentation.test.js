process.env.NLP_WORKER_ENABLED = 'false';
process.env.NLP_AUTO_TRAIN_ENABLED = 'false';
process.env.PORT = '0';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../scripts/phase5-demo-config').configureDemo();
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const { dbOptions } = require('../config/dbOptions');
const { prepareDemo } = require('../scripts/demo-start');
const appPool = require('../config/db');
const { seedPresentation, removePresentation, REPORTS } = require('../scripts/seed-presentation');

assert.equal(dbOptions().host, '127.0.0.1', 'local cluster only');
assert.ok(!process.env.DATABASE_URL, 'local cluster only');

const FORBIDDEN = /demo|sint[eh]|synthetic|ujian|contoh|test/i;
const tables = ['tbl_pengguna', 'tbl_jadual_mingguan', 'tbl_jadual_bertugas', 'tbl_kehadiran_tugas', 'tbl_laporan_harian',
  'tbl_jawapan_checklist', 'tbl_hasil_nlp', 'tbl_pengesahan_laporan', 'tbl_tindakan_susulan', 'tbl_progress_tindakan',
  'tbl_notifikasi', 'tbl_audit_trail', 'tbl_model_labels'];

async function withSchema(run) {
  const admin = new Pool(dbOptions());
  const schema = `presentation_${process.pid}_${Date.now()}`;
  await admin.query(`create schema ${schema}`);
  const options = `-c search_path=${schema} -c timezone=Asia/Kuala_Lumpur`;
  const pool = new Pool({ ...dbOptions(), options });
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'presentation-'));
  try {
    await prepareDemo(pool);
    await run({ pool, outDir, options });
  } finally {
    await pool.end();
    await admin.query(`drop schema ${schema} cascade`);
    await admin.end();
    fs.rmSync(outDir, { recursive: true, force: true });
  }
}
const counts = async pool => Object.fromEntries(await Promise.all(tables.map(async table =>
  [table, (await pool.query(`select count(*)::int as n from ${table}`)).rows[0].n])));
// The seeded sample week covers the real current date, which the script rightly refuses to overlap.
const clearWeeks = pool => pool.query('delete from tbl_jadual_mingguan');

for (const [label, now] of [['Sunday 27th evening', new Date('2026-12-27T20:00:00+08:00')], ['Monday 28th morning', new Date('2026-12-28T09:00:00+08:00')]]) {
  test(`presentation data: ${label}`, () => withSchema(async ({ pool, outDir, options }) => {
    const stamp = now.toLocaleString('sv-SE', { timeZone: 'Asia/Kuala_Lumpur' });
    await assert.rejects(seedPresentation(pool, { now, outDir }), /bertindih/);
    assert.deepEqual(fs.readdirSync(outDir), []);
    await clearWeeks(pool);
    const oldUser = async () => (await pool.query("select * from tbl_pengguna where nama_pengguna='ketua'")).rows[0];
    const oldReport = async () => (await pool.query('select * from tbl_laporan_harian where id_laporan=1')).rows[0];
    const oldNotes = async () => (await pool.query('select * from tbl_notifikasi order by 1')).rows;
    const before = { user: await oldUser(), report: await oldReport(), notes: await oldNotes(), counts: await counts(pool) };

    // The no-flag CLI, pointed at this schema through an explicit local URL that .env cannot override.
    const { PGUSER, PGPASSWORD, PGHOST, PGPORT, PGDATABASE } = process.env;
    assert.equal(PGHOST, '127.0.0.1');
    const output = execFileSync(process.execPath, [path.join(__dirname, '../scripts/seed-presentation.js')], { encoding: 'utf8', env: {
      ...process.env, PGOPTIONS: options, PGSSLMODE: 'disable', NODE_ENV: 'development',
      DATABASE_URL: `postgres://${encodeURIComponent(PGUSER)}:${encodeURIComponent(PGPASSWORD)}@127.0.0.1:${PGPORT}/${PGDATABASE}` } });
    assert.match(output, new RegExp(`127\\.0\\.0\\.1/${PGDATABASE}`));
    assert.match(output, new RegExp(`laporan_harian=${before.counts.tbl_laporan_harian} `));
    assert.deepEqual(await counts(pool), before.counts);

    const manifest = await seedPresentation(pool, { now, outDir });
    const size = Object.fromEntries(Object.entries(manifest).map(([name, list]) => [name, list.length]));
    assert.deepEqual([size.users, size.weeks, size.duties, size.reports, size.reviews, size.actions], [6, 2, 48, 24, 16, 6]);
    assert.equal(size.checklist, 24 * 7);
    const one = async (sql, params) => (await pool.query(sql, params)).rows;
    assert.deepEqual(await one('select status_laporan as s, count(*)::int as n from tbl_laporan_harian where id_laporan=any($1) group by 1 order by 1', [manifest.reports]),
      [{ s: 'Dihantar', n: 8 }, { s: 'Diluluskan', n: 14 }, { s: 'Ditolak', n: 2 }]);
    assert.deepEqual((await one('select distinct status_tindakan as s from tbl_tindakan_susulan where id_tindakan=any($1) order by 1', [manifest.actions])).map(r => r.s),
      ['Baru', 'Dalam Tindakan', 'Selesai']);
    assert.equal(new Set((await one('select kategori_dikesan from tbl_hasil_nlp where id_nlp=any($1)', [manifest.nlp])).map(r => r.kategori_dikesan).filter(c => c !== 'Unknown')).size, 8);

    for (const [table, key, list] of [['tbl_pengguna', 'id_pengguna', manifest.users.map(u => u.id)], ['tbl_laporan_harian', 'id_laporan', manifest.reports],
      ['tbl_hasil_nlp', 'id_nlp', manifest.nlp], ['tbl_pengesahan_laporan', 'id_pengesahan', manifest.reviews], ['tbl_tindakan_susulan', 'id_tindakan', manifest.actions],
      ['tbl_progress_tindakan', 'id_progress', manifest.progress], ['tbl_notifikasi', 'id_notifikasi', manifest.notifications], ['tbl_jadual_mingguan', 'id_jadual_mingguan', manifest.weeks]]) {
      for (const row of await one(`select * from ${table} where ${key}=any($1)`, [list])) {
        delete row.kata_laluan;
        delete row.metadata?.synthetic; // the training-exclusion flag, never shown in the app
        assert.doesNotMatch(JSON.stringify(Object.values(row)), FORBIDDEN, table);
      }
    }
    assert.doesNotMatch(JSON.stringify(await one("select * from tbl_audit_trail where jenis_aktiviti='LOAD_PRESENTATION_DATA'")), FORBIDDEN);
    assert.equal((await one("select 1 from tbl_audit_trail where penerangan_aktiviti='Data persembahan dimuatkan'")).length, 1);

    // Nothing dated or timed after "now"; only the schedule looks ahead.
    for (const sql of ['select (tarikh_laporan+masa_laporan)::text as t from tbl_laporan_harian where id_laporan=any($1)']) {
      for (const { t } of await one(sql, [manifest.reports])) assert.ok(t <= stamp, t);
    }
    for (const [table, column, key, list] of [['tbl_pengesahan_laporan', 'tarikh_pengesahan', 'id_pengesahan', manifest.reviews], ['tbl_progress_tindakan', 'tarikh_progress', 'id_progress', manifest.progress],
      ['tbl_notifikasi', 'tarikh_hantar', 'id_notifikasi', manifest.notifications], ['tbl_kehadiran_tugas', 'greatest(masa_check_in, masa_check_out)', 'id_kehadiran', manifest.attendance],
      ['tbl_tindakan_susulan', 'coalesce(tarikh_selesai, tarikh_mula)', 'id_tindakan', manifest.actions]]) {
      for (const { t } of await one(`select ${column}::text as t from ${table} where ${key}=any($1)`, [list])) assert.ok(t <= stamp, `${table} ${t}`);
    }
    // Every report matches its guard's duty; no guard is double booked; past duties are attended.
    const duty = "tbl_jadual_bertugas";
    assert.equal((await one(`select 1 from tbl_laporan_harian r where id_laporan=any($1) and tarikh_laporan >= '2026-12-21' and not exists(
      select 1 from ${duty} j where j.id_pengguna=r.id_pengguna and j.id_pos=r.id_pos and j.tarikh_tugas=r.tarikh_laporan and j.syif=r.syif)`, [manifest.reports])).length, 0);
    const span = a => `tsrange(${a}.tarikh_tugas+${a}.masa_mula, ${a}.tarikh_tugas+${a}.masa_tamat+case when ${a}.masa_tamat<${a}.masa_mula then interval '1 day' else interval '0' end)`;
    assert.equal((await one(`select 1 from ${duty} a join ${duty} b on a.id_pengguna=b.id_pengguna and a.id_jadual<b.id_jadual where ${span('a')} && ${span('b')}`)).length, 0);
    assert.equal((await one(`select 1 from ${duty} j where tarikh_tugas < $1 and not exists(select 1 from tbl_kehadiran_tugas k where k.id_jadual=j.id_jadual)
      and not (tarikh_tugas='2026-12-28' and id_pengguna=$2)`, [stamp.slice(0, 10), manifest.users[2].id])).length, 0);
    assert.deepEqual(await one('select tarikh_mula::text as m, status_jadual as s from tbl_jadual_mingguan order by 1'),
      [{ m: '2026-12-21', s: 'Disahkan' }, { m: '2026-12-28', s: 'Disahkan' }]);
    const open = await one(`select j.id_jadual from ${duty} j join tbl_pos_kawalan p using(id_pos) left join tbl_kehadiran_tugas k using(id_jadual)
      where j.id_pengguna=$1 and tarikh_tugas='2026-12-28' and syif='Pagi' and nama_pos ilike '%lobi utama%' and k.id_kehadiran is null`, [manifest.users[2].id]);
    assert.equal(open.length, 1);

    // Existing rows are untouched, no chief outside the show accounts was notified, and nothing feeds training.
    assert.deepEqual(await oldUser(), before.user);
    assert.deepEqual(await oldReport(), before.report);
    assert.deepEqual((await oldNotes()).filter(n => !manifest.notifications.includes(n.id_notifikasi)), before.notes);
    assert.ok((await one("select 1 from tbl_notifikasi where id_notifikasi=any($1) and status_bacaan='Belum Dibaca'", [manifest.notifications])).length === 3);
    assert.equal((await counts(pool)).tbl_model_labels, before.counts.tbl_model_labels);
    assert.equal((await one("select 1 from tbl_hasil_nlp where id_nlp=any($1) and metadata->>'synthetic'='true'", [manifest.nlp])).length, manifest.nlp.length);

    const credentials = fs.readFileSync(path.join(outDir, 'akaun-persembahan.txt'), 'utf8').trim().split('\n').map(line => line.split('\t'));
    assert.equal(credentials.length, 6);
    for (const [, username, password] of credentials) {
      assert.ok(password.length >= 14);
      const [{ kata_laluan }] = await one('select kata_laluan from tbl_pengguna where nama_pengguna=$1', [username]);
      assert.ok(await bcrypt.compare(password, kata_laluan), username);
    }

    const after = await counts(pool);
    await assert.rejects(seedPresentation(pool, { now, outDir }), /sudah dimuatkan/);
    await assert.rejects(seedPresentation(pool, { now, outDir: path.join(outDir, 'lain') }), /sudah dimuatkan/);
    assert.deepEqual(await counts(pool), after);

    console.log(`\n${label}`);
    console.table((await one(`select r.tarikh_laporan::text as tarikh, r.syif, r.tajuk_laporan as tajuk, n.kategori_dikesan as kategori, n.tahap_risiko as risiko, r.kandungan_laporan as teks
      from tbl_laporan_harian r join tbl_hasil_nlp n using(id_laporan) where r.id_laporan=any($1) order by r.id_laporan`, [manifest.reports])));
    assert.equal(REPORTS.length, 24);

    await assert.rejects(removePresentation(pool, { ...manifest, users: [{ id: manifest.users[0].id, username: 'orang.lain' }] }), /tidak sepadan/);
    assert.deepEqual(await counts(pool), after);
    // Rows added later (a live check-in, a chief's review) keep their parents.
    const pending = manifest.reports.at(-1);
    await pool.query("insert into tbl_kehadiran_tugas(id_jadual,id_pengguna,masa_check_in) values($1,$2,now())", [open[0].id_jadual, manifest.users[2].id]);
    await pool.query("insert into tbl_pengesahan_laporan(id_laporan,id_pengguna_pengesah,status_pengesahan) values($1,$2,'Diluluskan')", [pending, manifest.users[1].id]);
    const removed = await removePresentation(pool, manifest);
    assert.deepEqual(removed.kept.laporan, [pending]);
    assert.deepEqual(removed.kept.tugasan, [open[0].id_jadual]);
    assert.deepEqual([removed.deleted.reports, removed.deleted.duties, removed.deleted.weeks, removed.deactivated], [23, 47, 1, 6]);
    const left = await counts(pool);
    for (const table of tables) {
      const extra = { tbl_pengguna: 6, tbl_audit_trail: 1, tbl_laporan_harian: 1, tbl_jawapan_checklist: 7, tbl_hasil_nlp: 1,
        tbl_pengesahan_laporan: 1, tbl_jadual_mingguan: 1, tbl_jadual_bertugas: 1, tbl_kehadiran_tugas: 1 }[table] || 0;
      // Clearing the sample week above happened before the baseline was taken.
      assert.equal(left[table], before.counts[table] + extra, table);
    }
  }));
}

test('new admin, chief and guard sign in through the API and see the data', () => withSchema(async ({ pool, outDir, options }) => {
  await clearWeeks(pool);
  // shortcut: fixed Monday 2026-12-28; my-schedule only reaches back 14 days, so this fails after 2027-01-11.
  await seedPresentation(pool, { now: new Date('2026-12-27T12:00:00+08:00'), outDir });
  appPool.options.options = options;
  const server = require('../server');
  if (!server.listening) await new Promise(resolve => server.once('listening', resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}/api`;
    const tokens = {};
    const credentials = fs.readFileSync(path.join(outDir, 'akaun-persembahan.txt'), 'utf8').trim().split('\n').map(line => line.split('\t'));
    for (const [, username, password] of credentials.slice(0, 3)) {
      const response = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
      assert.equal(response.status, 200, username);
      tokens[username.split('.')[0]] = (await response.json()).token;
    }
    const get = async (who, url) => {
      const response = await fetch(base + url, { headers: { Authorization: `Bearer ${tokens[who]}` } });
      assert.equal(response.status, 200, `${who} ${url}`);
      return response.json();
    };
    for (const who of ['pentadbir', 'ketua']) {
      assert.ok((await get(who, '/dashboard')).cards.total_laporan >= 24);
      const reports = await get(who, '/reports?limit=100');
      assert.ok(reports.data.filter(row => row.nama_penuh === 'Devan a/l Subramaniam').length);
      assert.ok((await get(who, '/actions')).filter(row => row.pegawai_bertanggungjawab === 'Halim bin Yusof').length === 6);
      const week = (await get(who, '/jadual/mingguan')).find(row => row.tarikh_mula === '2026-12-28');
      assert.equal((await get(who, `/jadual/mingguan/${week.id_jadual_mingguan}/coverage-summary?date=2026-12-28`)).details.length, 4);
    }
    const duty = (await get('pengawal', '/jadual/my-schedule')).find(row => row.tarikh_tugas === '2026-12-28');
    assert.equal(duty.syif, 'Pagi');
    assert.match(duty.nama_pos, /Lobi Utama/i);
    assert.equal(duty.status_kehadiran, 'Belum Hadir');
    assert.ok((await get('pengawal', '/reports?limit=100')).meta.total > 0);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}));

test.after(() => appPool.end());
