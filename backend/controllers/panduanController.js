const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const pool = require('../config/db');
const roles = require('../config/roles');
const { logAudit } = require('../utils/audit');
const { evidenceMime } = require('../utils/attachments');

const assetDir = path.join(__dirname, '..', 'guide-assets');
const uploadDir = path.join(__dirname, '..', 'uploads');
const slugPattern = /^[a-z0-9-]{1,80}$/;
const imageExtensions = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp' };

const invalid = (message) => Object.assign(new Error(message), { status: 400 });

const isFile = (file) => fs.statSync(file, { throwIfNoEntry: false })?.isFile() === true;

// Report evidence shares uploads/ (named uuid-originalname), so only bundled assets
// and 'panduan-' uploads may ever be referenced or served as guide images.
function imagePath(fail) {
  if (typeof fail !== 'string' || fail.length > 200 || !/^[A-Za-z0-9._-]+$/.test(fail) || fail.includes('..')) return null;
  if (isFile(path.join(assetDir, fail))) return { root: assetDir, name: fail };
  return fail.startsWith('panduan-') ? { root: uploadDir, name: fail } : null;
}

// PostgreSQL cannot store NUL in text or jsonb.
function text(value, label, max, required = false) {
  if (value === undefined) value = '';
  if (typeof value !== 'string' || value.includes('\0')) throw invalid(`${label} tidak sah`);
  const trimmed = value.trim();
  if (trimmed.length > max || (required && !trimmed)) throw invalid(`${label} tidak sah`);
  return trimmed;
}

function list(value, label, maxItems, item) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > maxItems) throw invalid(`${label} tidak sah`);
  return value.map(item);
}

const textList = (value, label, maxItems, max) =>
  list(value, label, maxItems, (entry) => text(entry, label, max, true));

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function content(value = {}) {
  if (!isObject(value)) throw invalid('Kandungan tidak sah');
  const laluan = text(value.laluan, 'Laluan', 100);
  if (laluan && !/^\/[a-z0-9-]*$/.test(laluan)) throw invalid('Laluan tidak sah');
  return {
    penerangan: text(value.penerangan, 'Penerangan', 2000),
    tujuan: text(value.tujuan, 'Tujuan', 2000),
    lokasi: text(value.lokasi, 'Lokasi', 200),
    laluan,
    prasyarat: text(value.prasyarat, 'Prasyarat', 2000),
    hasil: text(value.hasil, 'Hasil', 2000),
    langkah: textList(value.langkah, 'Langkah', 30, 1000),
    tip: textList(value.tip, 'Tip', 20, 1000),
    amaran: textList(value.amaran, 'Amaran', 20, 1000),
    berkaitan: textList(value.berkaitan, 'Panduan berkaitan', 20, 80),
    imej: list(value.imej, 'Imej', 20, (image) => {
      if (!isObject(image) || !imagePath(image.fail)) throw invalid('Fail imej tidak sah');
      return {
        fail: image.fail,
        kapsyen: text(image.kapsyen, 'Kapsyen', 300),
        petunjuk: textList(image.petunjuk, 'Petunjuk', 20, 300),
      };
    }),
  };
}

function guideValues(body = {}) {
  const { slug, peranan, diutamakan = false, diterbitkan = true, susunan = 100 } = body;
  if (typeof slug !== 'string' || !slugPattern.test(slug)) throw invalid('Slug tidak sah');
  if (!Array.isArray(peranan) || !peranan.length || !peranan.every((role) => Object.values(roles).includes(role))) {
    throw invalid('Peranan tidak sah');
  }
  if (typeof diutamakan !== 'boolean' || typeof diterbitkan !== 'boolean') throw invalid('Status panduan tidak sah');
  if (!Number.isInteger(susunan) || Math.abs(susunan) > 1000000) throw invalid('Susunan tidak sah');
  return [
    slug, text(body.tajuk, 'Tajuk', 160, true), text(body.kategori, 'Kategori', 80, true),
    [...new Set(peranan)], JSON.stringify(content(body.kandungan)), diutamakan, diterbitkan, susunan,
  ];
}

const guideId = (value) => {
  if (!/^[1-9]\d{0,8}$/.test(value)) throw invalid('ID panduan tidak sah');
  return Number(value);
};

async function visibleGuide(req) {
  if (!slugPattern.test(req.params.slug)) return undefined;
  const result = await pool.query(
    `select id_panduan, kandungan from tbl_panduan
     where slug = $1 and ($2::boolean or (diterbitkan and $3 = any(peranan)))`,
    [req.params.slug, req.user.nama_peranan === roles.admin, req.user.nama_peranan]
  );
  return result.rows[0];
}

const notFound = (res) => res.status(404).json({ message: 'Panduan tidak ditemui' });
const fileNotFound = (res) => res.status(404).json({ message: 'Fail tidak ditemui' });

async function inTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const result = await work(client);
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally { client.release(); }
}

const handlers = {
  async getGuides(req, res) {
    const all = req.user.nama_peranan === roles.admin && req.query.semua === '1';
    const result = await pool.query(
      `select p.*, m.membantu as maklum_balas from tbl_panduan p
       left join tbl_panduan_maklum_balas m on m.id_panduan = p.id_panduan and m.id_pengguna = $1
       where $2::boolean or (p.diterbitkan and $3 = any(p.peranan))
       order by p.susunan, p.tajuk`,
      [req.user.id_pengguna, all, req.user.nama_peranan]
    );
    res.json(result.rows);
  },

  async createGuide(req, res) {
    const values = guideValues(req.body);
    const guide = await inTransaction(async (client) => {
      const { rows: [row] } = await client.query(
        `insert into tbl_panduan (slug, tajuk, kategori, peranan, kandungan, diutamakan, diterbitkan, susunan)
         values ($1, $2, $3, $4, $5, $6, $7, $8) returning *`,
        values
      );
      await logAudit(client, req.user.id_pengguna, 'CREATE_GUIDE', `Panduan #${row.id_panduan}`, `Panduan dicipta: ${row.slug}`);
      return row;
    });
    res.status(201).json({ ...guide, maklum_balas: null });
  },

  async updateGuide(req, res) {
    const id = guideId(req.params.id);
    const values = guideValues(req.body);
    const guide = await inTransaction(async (client) => {
      const { rows: [row] } = await client.query(
        `update tbl_panduan set slug = $1, tajuk = $2, kategori = $3, peranan = $4, kandungan = $5,
           diutamakan = $6, diterbitkan = $7, susunan = $8, tarikh_kemaskini = now()
         where id_panduan = $9 returning *`,
        [...values, id]
      );
      if (!row) return null;
      await logAudit(client, req.user.id_pengguna, 'UPDATE_GUIDE', `Panduan #${id}`, `Panduan dikemas kini: ${row.slug}`);
      const own = await client.query('select membantu from tbl_panduan_maklum_balas where id_panduan = $1 and id_pengguna = $2', [id, req.user.id_pengguna]);
      return { ...row, maklum_balas: own.rows[0]?.membantu ?? null };
    });
    if (!guide) return notFound(res);
    res.json(guide);
  },

  async deleteGuide(req, res) {
    const id = guideId(req.params.id);
    const deleted = await inTransaction(async (client) => {
      const { rows: [row] } = await client.query('delete from tbl_panduan where id_panduan = $1 returning slug', [id]);
      if (row) await logAudit(client, req.user.id_pengguna, 'DELETE_GUIDE', `Panduan #${id}`, `Panduan dipadam: ${row.slug}`);
      return row;
    });
    if (!deleted) return notFound(res);
    res.json({ message: 'Panduan dipadam' });
  },

  // shortcut: images replaced or removed from guides stay in uploads/; add a sweep if they accumulate.
  async uploadImage(req, res) {
    const extension = req.file && imageExtensions[evidenceMime(req.file.buffer)];
    if (!extension) throw invalid('Imej PNG, JPEG atau WebP diperlukan');
    const fail = `panduan-${randomUUID()}${extension}`;
    await fs.promises.writeFile(path.join(uploadDir, fail), req.file.buffer, { flag: 'wx' });
    res.status(201).json({ fail });
  },

  async getImage(req, res) {
    const guide = await visibleGuide(req);
    const { fail } = req.params;
    const listed = guide?.kandungan.imej?.some((image) => image.fail === fail);
    const file = listed && imagePath(fail);
    if (!file || !isFile(path.join(file.root, file.name))) return fileNotFound(res);
    const header = Buffer.alloc(12);
    const handle = await fs.promises.open(path.join(file.root, file.name), 'r');
    try { await handle.read(header, 0, 12, 0); } finally { await handle.close(); }
    const mime = evidenceMime(header);
    if (!imageExtensions[mime]) return fileNotFound(res);
    res.type(mime).sendFile(file.name, { root: file.root, cacheControl: false });
  },

  async saveFeedback(req, res) {
    const { membantu, komen } = req.body || {};
    if (typeof membantu !== 'boolean') throw invalid('Maklum balas tidak sah');
    const comment = text(komen ?? '', 'Komen', 1000) || null;
    const guide = await visibleGuide(req);
    if (!guide) return notFound(res);
    await pool.query(
      `insert into tbl_panduan_maklum_balas (id_panduan, id_pengguna, membantu, komen) values ($1, $2, $3, $4)
       on conflict (id_panduan, id_pengguna) do update set membantu = excluded.membantu, komen = excluded.komen, tarikh = now()`,
      [guide.id_panduan, req.user.id_pengguna, membantu, comment]
    );
    res.json({ membantu });
  },

  async getFeedbackSummary(_req, res) {
    const result = await pool.query(
      `select p.id_panduan, p.slug, p.tajuk,
         count(*) filter (where m.membantu)::int as ya,
         count(*) filter (where not m.membantu)::int as tidak,
         coalesce((
           select json_agg(json_build_object('komen', k.komen, 'tarikh', k.tarikh, 'peranan', k.nama_peranan) order by k.tarikh desc)
           from (
             select f.komen, f.tarikh, r.nama_peranan from tbl_panduan_maklum_balas f
             join tbl_pengguna u on u.id_pengguna = f.id_pengguna
             join tbl_peranan r on r.id_peranan = u.id_peranan
             where f.id_panduan = p.id_panduan and f.komen is not null
             order by f.tarikh desc limit 20
           ) k
         ), '[]'::json) as komen
       from tbl_panduan p join tbl_panduan_maklum_balas m on m.id_panduan = p.id_panduan
       group by p.id_panduan order by p.susunan, p.tajuk`
    );
    res.json(result.rows);
  },
};

// Every guide handler shares the same error mapping.
module.exports = Object.fromEntries(Object.entries(handlers).map(([name, handler]) => [name, async (req, res) => {
  try {
    await handler(req, res);
  } catch (error) {
    if (error.status === 400) return res.status(400).json({ message: error.message });
    if (error.code === '23505') return res.status(409).json({ message: 'Slug panduan telah digunakan' });
    if (error.code === '42P01') return res.status(503).json({ message: 'Panduan belum tersedia. Jalankan migrasi pangkalan data.' });
    console.error(`Guide ${name} error:`, error.code || error.name);
    res.status(500).json({ message: 'Gagal memproses panduan' });
  }
}]));
