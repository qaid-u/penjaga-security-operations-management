const fs = require('node:fs/promises');
const path = require('node:path');

const uploadDir = path.join(__dirname, '..', 'uploads');

// shortcut: whole files in PostgreSQL (Supabase free holds 500 MB); move to object storage when it fills.
async function saveUpload(db, name, data) {
  await db.query('insert into tbl_fail_muat_naik (nama_fail, kandungan) values ($1, $2)', [name, data]);
}

// Call inside the transaction that records the files, so neither is saved without the other.
async function saveUploads(db, files) {
  for (const file of files) await saveUpload(db, file.filename, await fs.readFile(file.path));
}

// Falls back to the disk for files uploaded before the database kept them. Returns null if neither has it.
async function readUpload(db, name) {
  const { rows } = await db.query('select kandungan from tbl_fail_muat_naik where nama_fail = $1', [name]);
  if (rows.length) return rows[0].kandungan;
  return fs.readFile(path.join(uploadDir, name)).catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
}

module.exports = { uploadDir, saveUpload, saveUploads, readUpload };
