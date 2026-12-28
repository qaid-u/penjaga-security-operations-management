// Recovery for an administrator who cannot sign in and has no other administrator to reset the password.
// Usage: node backend/scripts/reset-admin-password.js <username>. The password is typed at a hidden prompt.
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const readline = require('node:readline');
const bcrypt = require('bcrypt');
const pool = require('../config/db');
const { passwordProblem } = require('../utils/passwordPolicy');
const { logAudit } = require('../utils/audit');

async function resetAdminPassword(db, username, password) {
  const problem = passwordProblem(password, { username });
  if (problem) throw new Error(problem);
  const client = await db.connect();
  try {
    await client.query('begin');
    const { rows: [user] } = await client.query(
      `select p.id_pengguna from tbl_pengguna p join tbl_peranan r using(id_peranan)
       where p.nama_pengguna = $1 and p.status_akaun = 'Aktif' and r.nama_peranan = 'Pentadbir Sistem' for update of p`, [username]);
    if (!user) throw new Error('Tiada akaun Pentadbir Sistem aktif dengan nama pengguna ini.');
    // Same boundary as the in-app reset: every earlier session is signed out.
    await client.query(
      "update tbl_pengguna set kata_laluan = $1, tarikh_kemaskini = now(), kata_laluan_ditukar = date_trunc('second', now()) + interval '1 second' where id_pengguna = $2",
      [await bcrypt.hash(password, 10), user.id_pengguna]);
    await logAudit(client, user.id_pengguna, 'RESET_PASSWORD', `Pengguna #${user.id_pengguna}`, `Kata laluan ditetapkan semula melalui skrip pemulihan: ${username}`);
    await client.query('commit');
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally { client.release(); }
}

function askHidden(question) {
  return new Promise(resolve => {
    const input = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    input.question(question, answer => { input.close(); process.stdout.write('\n'); resolve(answer); });
    input._writeToOutput = () => {}; // Set after the question is printed, so typed characters never appear.
  });
}

async function main() {
  const username = process.argv[2];
  if (!username || process.argv.length > 3) throw new Error('Usage: node backend/scripts/reset-admin-password.js <username>');
  if (!process.stdin.isTTY) throw new Error('Run this in an interactive terminal.');
  const { rows: [target] } = await pool.query('select current_database() as name');
  console.log(`Pangkalan data: ${pool.options.connectionString ? new URL(pool.options.connectionString).hostname : pool.options.host}/${target.name} | Akaun: ${username}`);
  const password = await askHidden('Kata laluan baharu (tidak dipaparkan): ');
  if (password !== await askHidden('Taip sekali lagi: ')) throw new Error('Kata laluan tidak sepadan. Tiada perubahan dibuat.');
  await resetAdminPassword(pool, username, password);
  console.log('Kata laluan ditetapkan semula.');
}
if (require.main === module) main().catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => pool.end());
module.exports = { resetAdminPassword };
