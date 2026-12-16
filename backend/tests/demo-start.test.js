const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const bcrypt = require('bcrypt');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const { Pool } = require('pg');
const { dbOptions } = require('../config/dbOptions');
const { prepareDemo } = require('../scripts/demo-start');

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
