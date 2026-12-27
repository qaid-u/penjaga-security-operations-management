const test = require('node:test');
const assert = require('node:assert/strict');
require('../scripts/phase5-demo-config').configureDemo();
const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const { dbOptions } = require('../config/dbOptions');
const { prepareDemo } = require('../scripts/demo-start');
const { resetAdminPassword } = require('../scripts/reset-admin-password');

test('recovery resets only an active administrator, ends sessions and is audited', async () => {
  const admin = new Pool(dbOptions());
  const schema = `reset_admin_${process.pid}_${Date.now()}`;
  await admin.query('create schema ' + schema);
  const pool = new Pool({ ...dbOptions(), options: `-c search_path=${schema}` });
  const hashes = async () => Object.fromEntries((await pool.query('select nama_pengguna, kata_laluan from tbl_pengguna')).rows.map(row => [row.nama_pengguna, row.kata_laluan]));
  try {
    await prepareDemo(pool);
    const before = await hashes();
    await assert.rejects(resetAdminPassword(pool, 'admin', 'Password123!'));
    await assert.rejects(resetAdminPassword(pool, 'ketua', 'kuda-hijau-lompat-7'));
    assert.deepEqual(await hashes(), before);
    await resetAdminPassword(pool, 'admin', 'kuda-hijau-lompat-7');
    const after = await hashes();
    assert.ok(await bcrypt.compare('kuda-hijau-lompat-7', after.admin));
    assert.deepEqual({ ...after, admin: null }, { ...before, admin: null });
    assert.ok((await pool.query("select kata_laluan_ditukar from tbl_pengguna where nama_pengguna='admin'")).rows[0].kata_laluan_ditukar);
    assert.equal((await pool.query("select 1 from tbl_audit_trail where jenis_aktiviti='RESET_PASSWORD'")).rowCount, 1);
  } finally {
    await pool.end();
    await admin.query(`drop schema ${schema} cascade`);
    await admin.end();
  }
});
