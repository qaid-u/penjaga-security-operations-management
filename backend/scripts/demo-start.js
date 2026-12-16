// Start command of the public demo API only: loads the dummy data into an empty database, then serves.
const fs = require('node:fs/promises');
const path = require('node:path');
const { migrate } = require('../database/migrate');

async function prepareDemo(pool) {
  const sql = name => fs.readFile(path.join(__dirname, '../database', name), 'utf8');
  const { rows } = await pool.query("select to_regclass('tbl_pengguna') is null as empty");
  // One multi-statement query is one transaction, so a failed seed leaves the database empty.
  if (rows[0].empty) await pool.query((await sql('schema.sql')) + '\n' + (await sql('seed.sql')));
  await migrate(pool);
}

if (require.main === module) {
  // Guards against ever putting demo accounts into a real database.
  if (process.env.DEMO_SEED !== 'true') throw new Error('demo-start.js needs DEMO_SEED=true and its own demo database.');
  prepareDemo(require('../config/db')).then(() => require('../server'), error => {
    console.error('Demo setup failed:', error.code || error.message);
    process.exit(1);
  });
}
module.exports = { prepareDemo };
