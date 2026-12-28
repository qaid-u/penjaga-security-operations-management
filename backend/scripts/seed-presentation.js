// PRESENTATION DATA, NOT REAL OPERATIONS. Adds fictional show accounts, duties, reports and follow-ups for a
// walkthrough. It only inserts, and writes one audit row "Data persembahan dimuatkan" so the history says so.
// Usage: node backend/scripts/seed-presentation.js            (shows the target and row counts, changes nothing)
//        node backend/scripts/seed-presentation.js --apply    (loads the data)
//        node backend/scripts/seed-presentation.js --remove   (deletes what --apply created, deactivates its accounts)
const fs = require('node:fs');
const path = require('node:path');
const { randomInt } = require('node:crypto');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const bcrypt = require('bcrypt');
const pool = require('../config/db');
const roles = require('../config/roles');
const { passwordProblem } = require('../utils/passwordPolicy');
const { logAudit } = require('../utils/audit');
const { processNLP, context } = require('../ml/nlpService');
const { saveAnalysis } = require('../services/nlpJobs');

const OUT_DIR = path.join(__dirname, '../../.hosting.local');
const CREDENTIALS = 'akaun-persembahan.txt';
const MANIFEST = 'presentation-manifest.json';

const ACCOUNTS = [
  ['pentadbir.razak', 'Razak bin Othman', roles.admin],
  ['ketua.halim', 'Halim bin Yusof', roles.chief],
  ['pengawal.aiman', 'Aiman Hakimi bin Zulkarnain', roles.guard],
  ['pengawal.suraya', 'Suraya binti Kamaruddin', roles.guard],
  ['pengawal.devan', 'Devan a/l Subramaniam', roles.guard],
  ['pengawal.weijie', 'Tan Wei Jie', roles.guard],
];
// One fixed shift and one weekly day off (0 = Monday) per guard, in ACCOUNTS order, so duties never overlap.
const GUARDS = [
  { syif: 'Pagi', mula: '07:00', tamat: '16:00', off: 6, from: 7 * 60 + 20, span: 480 },
  { syif: 'Petang', mula: '14:45', tamat: '23:45', off: 1, from: 15 * 60 + 5, span: 500 },
  { syif: 'Malam', mula: '23:00', tamat: '08:00', off: 2, from: 23 * 60 + 5, span: 50 },
  { syif: 'Pagi', mula: '07:00', tamat: '16:00', off: 3, from: 7 * 60 + 40, span: 460 },
];

// Oldest first: the first 16 are reviewed, the last 8 still wait. tolak = rejection reason,
// tindakan = follow-up [status, action, progress note], tidak = checklist item answered "Tidak".
const REPORTS = [
  { tajuk: 'Rondaan kawasan selesai', teks: 'Rondaan kawasan pos selesai mengikut jadual. Semua pintu berkunci, keadaan terkawal dan tiada insiden.' },
  { tajuk: 'Lampu koridor rosak', teks: 'Dua lampu koridor berhampiran tangga kecemasan rosak dan tidak menyala. Unit fasiliti dimaklumkan.', tidak: /lampu/i,
    tindakan: ['Selesai', 'Ganti lampu koridor yang rosak.', 'Juruteknik telah menukar kedua-dua lampu dan koridor kembali terang.'] },
  { tajuk: 'Pintu stor tidak berkunci', teks: 'Pintu stor belakang didapati tidak berkunci semasa pemeriksaan. Pintu dikunci semula dan catatan direkodkan.', tidak: /pintu/i },
  { tajuk: 'Pelawat tanpa pas keselamatan', teks: 'Seorang lelaki cuba masuk tanpa pas ke kawasan pejabat. Akses ditolak dan beliau diarahkan mendaftar di kaunter.',
    tindakan: ['Selesai', 'Semak rakaman CCTV dan peringatkan kaunter tentang pendaftaran pelawat.', 'Rakaman disemak. Pelawat telah mendaftar dan urusannya disahkan oleh pegawai berkenaan.'] },
  { tajuk: 'Serah tugas tanpa insiden', teks: 'Rondaan selesai dan keadaan terkawal sepanjang tempoh bertugas. Buku laporan dikemas kini sebelum serah tugas.' },
  { tajuk: 'Aduan lif', teks: 'Lif rosak.', tidak: /terkawal/i, tolak: 'Sila nyatakan lif yang terlibat, masa kejadian dan tindakan awal yang diambil.' },
  { tajuk: 'Kad akses hilang', teks: 'Kad akses sementara milik kontraktor dilaporkan hilang selepas kerja penyelenggaraan. Rekod pinjaman disemak dan Ketua dimaklumkan.',
    tindakan: ['Dalam Tindakan', 'Batalkan kad akses yang hilang dan keluarkan kad gantian.', 'Kad lama telah dinyahaktifkan. Menunggu borang gantian daripada kontraktor.'] },
  { tajuk: 'Contengan pada dinding tempat letak kereta', teks: 'Dinding tempat letak kereta didapati diconteng dengan cat semburan. Gambar bukti diambil.' },
  { tajuk: 'Rondaan bangunan terkawal', teks: 'Rondaan di sekitar bangunan selesai. Keadaan terkawal dan tiada insiden dilaporkan.' },
  { tajuk: 'Pertengkaran di kaunter', teks: 'Berlaku pertengkaran antara dua pelawat di kaunter pertanyaan sehingga mengganggu urusan orang ramai. Pihak terlibat dileraikan dan keadaan dikawal.', tidak: /terkawal/i,
    tindakan: ['Dalam Tindakan', 'Ambil keterangan kakitangan kaunter dan sediakan laporan susulan.', 'Keterangan dua kakitangan telah direkodkan.'] },
  { tajuk: 'CCTV laluan belakang tidak berfungsi', teks: 'Paparan CCTV di laluan belakang tidak berfungsi sejak awal syif. Pemantauan secara rondaan ditambah.', tidak: /cctv/i,
    tindakan: ['Baru', 'Hubungi vendor CCTV untuk membaiki kamera laluan belakang.'] },
  { tajuk: 'Pagar terbuka', teks: 'Pagar terbuka.', tolak: 'Sila nyatakan pagar yang terlibat, masa dikesan dan tindakan yang telah diambil.' },
  { tajuk: 'Laluan kecemasan terhalang', teks: 'Laluan kecemasan terhalang oleh timbunan kotak dan perabot lama. Pihak pentadbiran aras diminta mengalihkannya.', tidak: /terkawal/i,
    tindakan: ['Baru', 'Alihkan barang yang menghalang laluan kecemasan dan beri peringatan kepada jabatan terlibat.'] },
  { tajuk: 'Pemeriksaan pos selesai', teks: 'Pemeriksaan pintu utama dan lampu kawasan telah dibuat. Keadaan terkawal dan tiada insiden.' },
  { tajuk: 'Komputer riba dilaporkan hilang', teks: 'Seorang pegawai melaporkan komputer riba jabatan hilang dari bilik mesyuarat. Rakaman CCTV disemak dan Ketua dimaklumkan.', tidak: /terkawal/i },
  { tajuk: 'Cermin tingkap dipecahkan', teks: 'Cermin tingkap di bahagian tepi bangunan didapati dipecahkan. Kawasan ditanda dan gambar bukti diambil.', tidak: /terkawal/i },
  { tajuk: 'Rondaan kawasan pos terkawal', teks: 'Rondaan selesai dan keadaan terkawal. Tiada individu mencurigakan dikesan di kawasan pos.' },
  { tajuk: 'Individu memanjat pagar', teks: 'Seorang individu dilihat memanjat pagar belakang bangunan. Individu ditahan dan Ketua dimaklumkan.', tidak: /mencurigakan/i },
  { tajuk: 'Asap di bilik pantri', teks: 'Asap dan bau hangit dikesan dari bilik pantri. Suis utama dimatikan, kawasan dikosongkan dan bomba dimaklumkan.', tidak: /terkawal/i },
  { tajuk: 'Pelawat pengsan di lobi', teks: 'Seorang pelawat wanita pengsan di ruang menunggu. Bantuan awal diberikan dan ambulans dipanggil.', tidak: /terkawal/i },
  { tajuk: 'Pintu kecemasan terbuka', teks: 'Pintu terbuka di tangga kecemasan tanpa pengawasan. Pintu ditutup dan diperiksa semula.', tidak: /pintu/i },
  { tajuk: 'Pergaduhan di tempat letak kereta', teks: 'Dua orang lelaki bergaduh dan saling menolak di tempat letak kereta. Seorang daripadanya cedera ringan dan polis dimaklumkan.', tidak: /terkawal/i },
  { tajuk: 'Penghawa dingin bilik kawalan rosak', teks: 'Penghawa dingin di bilik pengawal rosak dan tidak berfungsi. Aduan telah direkodkan.' },
  { tajuk: 'Rondaan awal syif', teks: 'Rondaan awal syif selesai. Semua pintu berkunci dan keadaan terkawal.' },
];

const pad = n => String(n).padStart(2, '0');
const clock = minutes => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}:00`;
const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const weekday = date => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7; // 0 = Monday
const addMinutes = (stamp, minutes) => new Date(Date.parse(`${stamp.replace(' ', 'T')}Z`) + minutes * 60_000).toISOString().slice(0, 19).replace('T', ' ');
const earlier = (a, b) => (a < b ? a : b);
// Malaysian wall-clock "YYYY-MM-DD HH:MM:SS", the form the timestamp columns hold.
const localStamp = now => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'short', timeStyle: 'medium' }).format(now);

function randomPassword(username) {
  const pick = letters => letters[randomInt(letters.length)];
  const word = () => [0, 1].map(() => pick('bdghjkmnprstwy') + pick('aeiou')).join('');
  let password;
  do password = `${word()}-${word()}-${word()}-${randomInt(10, 100)}`; while (passwordProblem(password, { username }));
  return password;
}

// Inserts one row and returns it, remembering the id for --remove.
async function insert(client, table, idColumn, values, ids) {
  const columns = Object.keys(values);
  const { rows: [row] } = await client.query(
    `insert into ${table}(${columns.join(',')}) values(${columns.map((_, i) => `$${i + 1}`)}) returning *`, Object.values(values));
  ids?.push(row[idColumn]);
  return row;
}

// publicPassword is for the demo server only: every show account gets it and no credential or manifest file is written.
async function seedPresentation(db, { now = new Date(), outDir = OUT_DIR, publicPassword } = {}) {
  const files = publicPassword ? [] : [path.join(outDir, CREDENTIALS), path.join(outDir, MANIFEST)];
  if (files.some(file => fs.existsSync(file))) throw new Error(`Data persembahan sudah dimuatkan: fail wujud dalam ${outDir}`);
  const stamp = localStamp(now);
  const today = stamp.slice(0, 10);
  // The Monday of tomorrow's week: the 28th when run on Sunday the 27th or on the 28th itself.
  const tomorrow = addDays(today, 1);
  const weekStart = addDays(tomorrow, -weekday(tomorrow));
  const manifest = { users: [], weeks: [], duties: [], attendance: [], reports: [], checklist: [], nlp: [], reviews: [], actions: [], progress: [], notifications: [] };
  const written = [];
  const client = await db.connect();
  try {
    await client.query('begin');
    await client.query('select pg_advisory_xact_lock(7413, 1)'); // same lock as creating a schedule week
    const usernames = ACCOUNTS.map(([username]) => username);
    if ((await client.query('select 1 from tbl_pengguna where lower(nama_pengguna) = any($1)', [usernames])).rowCount) {
      throw new Error('Data persembahan sudah dimuatkan: nama pengguna persembahan sudah wujud.');
    }
    const overlap = await client.query('select tarikh_mula::text, tarikh_tamat::text from tbl_jadual_mingguan where tarikh_mula <= $2 and tarikh_tamat >= $1',
      [addDays(weekStart, -7), addDays(weekStart, 6)]);
    if (overlap.rowCount) throw new Error(`Minggu jadual sedia ada bertindih: ${overlap.rows.map(row => `${row.tarikh_mula} hingga ${row.tarikh_tamat}`).join(', ')}`);
    const posts = (await client.query("select id_pos, nama_pos from tbl_pos_kawalan where status_pos='Aktif' order by id_pos")).rows;
    const lobby = posts.find(post => /lobi utama/i.test(post.nama_pos));
    const checklist = (await client.query('select id_checklist, nama_checklist from tbl_checklist where status_aktif order by id_checklist')).rows;
    const refs = await context(client);
    if (posts.length < GUARDS.length || !lobby || !checklist.length || !refs.categories.length) {
      throw new Error('Rujukan tidak lengkap: perlu pos aktif (termasuk Lobi Utama), kategori insiden aktif dan checklist aktif.');
    }

    const credentials = [];
    const users = [];
    for (const [username, name, role] of ACCOUNTS) {
      const password = publicPassword || randomPassword(username);
      const { rows: [{ id_peranan }] } = await client.query('select id_peranan from tbl_peranan where nama_peranan=$1', [role]);
      const user = await insert(client, 'tbl_pengguna', 'id_pengguna', { id_peranan, nama_penuh: name, nama_pengguna: username,
        emel: `${username}@penjaga.example`, kata_laluan: await bcrypt.hash(password, 10) });
      manifest.users.push({ id: user.id_pengguna, username });
      users.push(user);
      credentials.push(`${role}\t${username}\t${password}`);
    }
    const [admin, chief, ...guards] = users;

    const dayOff = (g, date) => weekday(date) === GUARDS[g].off;
    const postFor = (g, date) => g === 0 && date === weekStart ? lobby
      : posts[(Date.parse(date) / 86_400_000 * GUARDS.length + g) % posts.length];

    for (const start of [addDays(weekStart, -7), weekStart]) {
      const week = await insert(client, 'tbl_jadual_mingguan', 'id_jadual_mingguan', { tarikh_mula: start, tarikh_tamat: addDays(start, 6),
        tajuk_jadual: 'Jadual Mingguan Operasi Keselamatan', status_jadual: 'Disahkan', dicipta_oleh: chief.id_pengguna,
        disahkan_oleh: admin.id_pengguna, tarikh_dicipta: stamp, tarikh_disahkan: stamp }, manifest.weeks);
      for (let day = 0; day < 7; day++) {
        const date = addDays(start, day);
        for (const [g, shift] of GUARDS.entries()) {
          if (dayOff(g, date)) continue;
          const begins = `${date} ${shift.mula}:00`;
          const ends = `${shift.tamat < shift.mula ? addDays(date, 1) : date} ${shift.tamat}:00`;
          // Aiman's first duty of the week stays open so check-in can be shown live.
          const checkIn = begins <= stamp && !(g === 0 && date === weekStart) ? earlier(addMinutes(begins, -5), stamp) : null;
          const checkOut = checkIn && ends <= stamp ? earlier(addMinutes(ends, 3), stamp) : null;
          const status = checkOut ? 'Selesai' : checkIn ? 'Hadir' : null;
          const duty = await insert(client, 'tbl_jadual_bertugas', 'id_jadual', { id_jadual_mingguan: week.id_jadual_mingguan,
            id_pengguna: guards[g].id_pengguna, id_pos: postFor(g, date).id_pos, tarikh_tugas: date, syif: shift.syif,
            masa_mula: shift.mula, masa_tamat: shift.tamat, status_bertugas: status || 'Dijadualkan', dicipta_oleh: chief.id_pengguna }, manifest.duties);
          if (checkIn) await insert(client, 'tbl_kehadiran_tugas', 'id_kehadiran', { id_jadual: duty.id_jadual, id_pengguna: duty.id_pengguna,
            masa_check_in: checkIn, masa_check_out: checkOut, status_kehadiran: status }, manifest.attendance);
        }
      }
    }

    for (const [i, item] of REPORTS.entries()) {
      // Spread over the last 14 days, never later than now and never on the guard's day off.
      let g, date, time;
      for (let turn = 0; ; turn++) {
        g = (i + turn) % GUARDS.length;
        date = addDays(today, -(13 - Math.floor(i * 14 / REPORTS.length)));
        time = clock(GUARDS[g].from + (i * 97) % GUARDS[g].span);
        if (`${date} ${time}` > stamp) date = addDays(date, -1);
        if (!dayOff(g, date)) break;
      }
      const sent = `${date} ${time}`;
      const reviewedAt = i < 16 ? earlier(addMinutes(sent, 120), stamp) : null;
      const status = !reviewedAt ? 'Dihantar' : item.tolak ? 'Ditolak' : 'Diluluskan';
      const report = await insert(client, 'tbl_laporan_harian', 'id_laporan', { id_pengguna: guards[g].id_pengguna, id_pos: postFor(g, date).id_pos,
        tajuk_laporan: item.tajuk, syif: GUARDS[g].syif, tarikh_laporan: date, masa_laporan: time, kandungan_laporan: item.teks,
        status_laporan: status, perlu_tindakan_susulan: Boolean(item.tindakan), tarikh_dicipta: sent, tarikh_kemaskini: reviewedAt || sent }, manifest.reports);
      for (const check of checklist) {
        await insert(client, 'tbl_jawapan_checklist', 'id_jawapan', { id_laporan: report.id_laporan, id_checklist: check.id_checklist,
          jawapan: item.tidak?.test(check.nama_checklist) ? 'Tidak' : 'Ya', tarikh_jawapan: sent }, manifest.checklist);
      }
      const analysis = await processNLP(item.teks, { db: client, context: refs, selectedPostId: report.id_pos });
      const saved = await saveAnalysis(client, report, analysis);
      manifest.nlp.push(saved.id_nlp);
      // The flag automaticLearning.js checks: invented reports must never train the model.
      await client.query(`update tbl_hasil_nlp set tarikh_analisis=$1, metadata=coalesce(metadata,'{}'::jsonb)||'{"synthetic":true}'::jsonb where id_nlp=$2`, [sent, saved.id_nlp]);
      // saveAnalysis alerts every active chief; only the show accounts may receive these.
      await client.query('delete from tbl_notifikasi where id_laporan=$1 and id_pengguna <> all($2)', [report.id_laporan, users.map(user => user.id_pengguna)]);
      const alerts = await client.query('update tbl_notifikasi set tarikh_hantar=$1 where id_laporan=$2 returning id_notifikasi', [sent, report.id_laporan]);
      manifest.notifications.push(...alerts.rows.map(row => row.id_notifikasi));

      if (!reviewedAt) continue;
      await insert(client, 'tbl_pengesahan_laporan', 'id_pengesahan', { id_laporan: report.id_laporan, id_pengguna_pengesah: chief.id_pengguna,
        status_pengesahan: status, catatan_pengesahan: item.tolak || 'Laporan disemak dan diterima.', tarikh_pengesahan: reviewedAt }, manifest.reviews);
      if (!item.tindakan) continue;
      const [actionStatus, task, note] = item.tindakan;
      const started = reviewedAt.slice(0, 10);
      const finished = actionStatus === 'Selesai' ? earlier(addDays(started, 2), today) : null;
      const updatedAt = note ? earlier(addMinutes(reviewedAt, 24 * 60), stamp) : reviewedAt;
      const action = await insert(client, 'tbl_tindakan_susulan', 'id_tindakan', { id_laporan: report.id_laporan,
        pegawai_bertanggungjawab: chief.nama_penuh, tindakan_diambil: task, status_tindakan: actionStatus,
        tahap_keutamaan: ['Low', 'Medium', 'High', 'Critical'].includes(saved.tahap_risiko) ? saved.tahap_risiko : 'Medium',
        tarikh_mula: started, tarikh_selesai: finished, tarikh_kemaskini: updatedAt }, manifest.actions);
      if (!note) continue;
      await insert(client, 'tbl_progress_tindakan', 'id_progress', { id_tindakan: action.id_tindakan, id_pengguna: chief.id_pengguna,
        catatan_progress: note, jenis_progress: 'Kemaskini Ketua', tarikh_progress: updatedAt, dilihat_admin: actionStatus === 'Selesai' }, manifest.progress);
      if (actionStatus === 'Dalam Tindakan') {
        await insert(client, 'tbl_progress_tindakan', 'id_progress', { id_tindakan: action.id_tindakan, id_pengguna: admin.id_pengguna,
          catatan_progress: 'Mohon kemas kini perkembangan terkini.', jenis_progress: 'Permintaan Admin', perlu_respon_ketua: true,
          tarikh_progress: earlier(addMinutes(updatedAt, 60), stamp) }, manifest.progress);
      }
    }
    // The newest three alerts stay unread.
    await client.query(`update tbl_notifikasi set status_bacaan='Dibaca', tarikh_dibaca=$2 where id_notifikasi = any($1)
      and id_notifikasi not in (select id_notifikasi from tbl_notifikasi where id_notifikasi = any($1) order by tarikh_hantar desc limit 3)`,
    [manifest.notifications, stamp]);
    await logAudit(client, null, 'LOAD_PRESENTATION_DATA', 'Data persembahan', 'Data persembahan dimuatkan');

    // Written before COMMIT, so committed accounts are never left without their passwords and manifest.
    const contents = [`${credentials.join('\n')}\n`, JSON.stringify(manifest, null, 2)];
    if (files.length) fs.mkdirSync(outDir, { recursive: true });
    for (const [i, file] of files.entries()) {
      fs.writeFileSync(file, contents[i], { flag: 'wx', mode: 0o600 });
      written.push(file);
    }
    await client.query('commit');
    return manifest;
  } catch (error) {
    await client.query('rollback').catch(() => {});
    for (const file of written) fs.rmSync(file, { force: true });
    throw error;
  } finally { client.release(); }
}

// Deletes only manifest ids. A report, duty or week that has since gained other rows is kept and reported.
async function removePresentation(db, manifest) {
  const client = await db.connect();
  try {
    await client.query('begin');
    const userIds = manifest.users.map(user => user.id);
    const found = (await client.query('select id_pengguna, nama_pengguna from tbl_pengguna where id_pengguna = any($1) for update', [userIds])).rows;
    if (manifest.users.some(user => !found.some(row => row.id_pengguna === user.id && row.nama_pengguna === user.username))) {
      throw new Error('Manifest tidak sepadan dengan pangkalan data ini. Tiada perubahan dibuat.');
    }
    const ids = async (sql, params) => (await client.query(sql, params)).rows.map(row => row.id);
    const keptReports = await ids(`
      select id_laporan as id from tbl_laporan_harian r where id_laporan = any($1) and (
        exists(select 1 from tbl_pengesahan_laporan x where x.id_laporan=r.id_laporan and x.id_pengesahan <> all($2::int[])) or
        exists(select 1 from tbl_jawapan_checklist x where x.id_laporan=r.id_laporan and x.id_jawapan <> all($3::int[])) or
        exists(select 1 from tbl_hasil_nlp x where x.id_laporan=r.id_laporan and x.id_nlp <> all($4::int[])) or
        exists(select 1 from tbl_hasil_nlp x join tbl_maklum_balas_nlp f using(id_nlp) where x.id_laporan=r.id_laporan) or
        exists(select 1 from tbl_job_nlp x where x.id_laporan=r.id_laporan) or
        exists(select 1 from tbl_model_labels x where x.id_laporan=r.id_laporan) or
        exists(select 1 from tbl_tindakan_susulan x where x.id_laporan=r.id_laporan and (x.id_tindakan <> all($5::int[]) or
          exists(select 1 from tbl_progress_tindakan p where p.id_tindakan=x.id_tindakan and p.id_progress <> all($6::int[])))))`,
    [manifest.reports, manifest.reviews, manifest.checklist, manifest.nlp, manifest.actions, manifest.progress]);
    const keptDuties = await ids(`select distinct id_jadual as id from tbl_kehadiran_tugas where id_jadual = any($1) and id_kehadiran <> all($2::int[])`,
      [manifest.duties, manifest.attendance]);
    const free = 'id_laporan <> all($2::int[])';
    const remove = async (table, column, list, extra, params = []) => (await client.query(
      `delete from ${table} where ${column} = any($1)${extra ? ` and ${extra}` : ''}`, [list, ...params])).rowCount;
    const freeAction = `id_tindakan in (select id_tindakan from tbl_tindakan_susulan where ${free})`;
    const deleted = {
      progress: await remove('tbl_progress_tindakan', 'id_progress', manifest.progress, freeAction, [keptReports]),
      actions: await remove('tbl_tindakan_susulan', 'id_tindakan', manifest.actions, free, [keptReports]),
      notifications: await remove('tbl_notifikasi', 'id_notifikasi', manifest.notifications, `(id_laporan is null or ${free})`, [keptReports]),
      checklist: await remove('tbl_jawapan_checklist', 'id_jawapan', manifest.checklist, free, [keptReports]),
      reviews: await remove('tbl_pengesahan_laporan', 'id_pengesahan', manifest.reviews, free, [keptReports]),
      nlp: await remove('tbl_hasil_nlp', 'id_nlp', manifest.nlp, free, [keptReports]),
      reports: await remove('tbl_laporan_harian', 'id_laporan', manifest.reports, free, [keptReports]),
      attendance: await remove('tbl_kehadiran_tugas', 'id_kehadiran', manifest.attendance, 'id_jadual <> all($2::int[])', [keptDuties]),
      duties: await remove('tbl_jadual_bertugas', 'id_jadual', manifest.duties, 'id_jadual <> all($2::int[])', [keptDuties]),
      weeks: await remove('tbl_jadual_mingguan', 'id_jadual_mingguan', manifest.weeks,
        'not exists(select 1 from tbl_jadual_bertugas j where j.id_jadual_mingguan=tbl_jadual_mingguan.id_jadual_mingguan) and not exists(select 1 from tbl_fail_jadual f where f.id_jadual_mingguan=tbl_jadual_mingguan.id_jadual_mingguan)'),
    };
    const deactivated = (await client.query("update tbl_pengguna set status_akaun='Tidak Aktif', tarikh_kemaskini=now() where id_pengguna = any($1)", [userIds])).rowCount;
    const later = (await client.query(`select
        (select count(*)::int from tbl_laporan_harian where id_pengguna = any($1) and id_laporan <> all($2::int[])) as laporan_baharu,
        (select count(*)::int from tbl_jadual_mingguan where id_jadual_mingguan = any($3)) as minggu_dikekalkan`,
    [userIds, manifest.reports, manifest.weeks])).rows[0];
    await client.query('commit');
    return { deleted, deactivated, kept: { laporan: keptReports, tugasan: keptDuties, ...later } };
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally { client.release(); }
}

async function main() {
  const mode = process.argv[2];
  if (process.argv.length > 3 || (mode && !['--apply', '--remove'].includes(mode))) {
    throw new Error('Usage: node backend/scripts/seed-presentation.js [--apply | --remove]');
  }
  const { rows: [counts] } = await pool.query(`select current_database() as database,
    ${['pengguna', 'pos_kawalan', 'jadual_mingguan', 'jadual_bertugas', 'laporan_harian', 'tindakan_susulan', 'notifikasi']
    .map(name => `(select count(*)::int from tbl_${name}) as ${name}`).join(', ')}`);
  const { database, ...rows } = counts;
  console.log(`Pangkalan data: ${pool.options.connectionString ? new URL(pool.options.connectionString).hostname : pool.options.host}/${database}`);
  console.log(`Baris semasa: ${Object.entries(rows).map(([name, n]) => `${name}=${n}`).join(' ')}`);
  if (!mode) return console.log('Tiada perubahan. Guna --apply untuk memuatkan atau --remove untuk membuang.');
  if (mode === '--apply') {
    const manifest = await seedPresentation(pool);
    console.log(`Dimuatkan: ${Object.entries(manifest).map(([name, list]) => `${name}=${list.length}`).join(' ')}`);
    console.log(`Akaun: ${path.join(OUT_DIR, CREDENTIALS)}`);
  } else {
    const result = await removePresentation(pool, JSON.parse(fs.readFileSync(path.join(OUT_DIR, MANIFEST), 'utf8')));
    console.log(JSON.stringify(result, null, 2));
  }
}
if (require.main === module) main().catch(error => { console.error(error.code || error.message); process.exitCode = 1; }).finally(() => pool.end());
module.exports = { seedPresentation, removePresentation, REPORTS };
