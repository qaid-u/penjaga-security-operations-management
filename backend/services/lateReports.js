// A guard's daily report is due when the duty ends. Late and missing reports are told to the chiefs.
const roles = require('../config/roles');

// Duty times are Malaysian wall clock; an end earlier than the start is on the next day.
const dutyStart = 'j.tarikh_tugas + j.masa_mula';
const dutyEnd = "j.tarikh_tugas + j.masa_tamat + case when j.masa_tamat < j.masa_mula then interval '1 day' else interval '0' end";
const nowKL = "(now() at time zone 'Asia/Kuala_Lumpur')";
// The server's Malaysian date and time of submission. tarikh_dicipta follows the session time zone.
const sentAt = alias => `${alias}.tarikh_laporan + ${alias}.masa_laporan`;
const activeChiefs = `select c.id_pengguna from tbl_pengguna c join tbl_peranan r using(id_peranan)
  where r.nama_peranan = $1 and c.status_akaun = 'Aktif'`;

// The code can be live before migration 020 is: until then lateness is simply not recorded.
const ready = async db => (await db.query(`select count(*) = 3 as ready from pg_attribute where not attisdropped and (
  (attrelid = to_regclass('tbl_laporan_harian') and attname in ('lewat', 'tarikh_akhir_hantar')) or
  (attrelid = to_regclass('tbl_jadual_bertugas') and attname = 'laporan_lewat_dimaklumkan'))`)).rows[0].ready;

// Call inside the submission transaction, after a guard's report is inserted.
async function markLateness(client, reportId) {
  if (!await ready(client)) return;
  const sent = sentAt('n');
  // The duty in progress, else the latest one that ended within 24 hours and has no report yet.
  const { rows: [marked] } = await client.query(
    `update tbl_laporan_harian l set tarikh_akhir_hantar = d.tamat, lewat = d.tamat < ${sentAt('l')}
     from (
       select j.id_pos, ${dutyEnd} as tamat
       from tbl_laporan_harian n
       join tbl_jadual_bertugas j on j.id_pengguna = n.id_pengguna
       join tbl_jadual_mingguan w on w.id_jadual_mingguan = j.id_jadual_mingguan
       where n.id_laporan = $1 and w.status_jadual <> 'Draf'
         and ${dutyStart} <= ${sent} and ${dutyEnd} >= ${sent} - interval '24 hours'
         and (${dutyEnd} >= ${sent} or not exists(
           select 1 from tbl_laporan_harian o where o.id_pengguna = n.id_pengguna and o.id_laporan <> n.id_laporan
             and ${sentAt('o')} between ${dutyStart} and ${sent}))
       order by ${dutyEnd} >= ${sent} desc, tamat desc
       limit 1
     ) d
     where l.id_laporan = $1
     returning l.lewat, d.id_pos`,
    [reportId]
  );
  if (!marked?.lewat) return;
  await client.query(
    `insert into tbl_notifikasi(id_pengguna,id_laporan,tajuk_notifikasi,mesej_notifikasi,jenis_notifikasi,tahap_keutamaan)
     select chief.id_pengguna, l.id_laporan, 'Laporan lewat dihantar',
            concat(u.nama_penuh, ' · ', p.nama_pos, ' · Laporan #', l.id_laporan, ' · Tarikh akhir ', to_char(l.tarikh_akhir_hantar, 'DD/MM/YYYY HH24:MI')),
            'Laporan Lewat', 'Medium'
     from tbl_laporan_harian l
     join tbl_pengguna u on u.id_pengguna = l.id_pengguna
     join tbl_pos_kawalan p on p.id_pos = $3
     cross join (${activeChiefs}) chief
     where l.id_laporan = $2`,
    [roles.chief, reportId, marked.id_pos]
  );
}

// A report already tied to another duty does not cover this one. 48 hours outlasts a gap between two daily runs.
// Safe to call often and concurrently: one statement marks each duty and alerts, so a second caller skips it.
async function alertMissingReports(db) {
  if (!await ready(db)) return;
  await db.query(
    `with due as (
       update tbl_jadual_bertugas j set laporan_lewat_dimaklumkan = ${nowKL}
       from tbl_jadual_mingguan w, tbl_pengguna u
       where w.id_jadual_mingguan = j.id_jadual_mingguan and u.id_pengguna = j.id_pengguna
         and w.status_jadual <> 'Draf' and u.status_akaun = 'Aktif' and j.laporan_lewat_dimaklumkan is null
         and j.tarikh_tugas >= ${nowKL}::date - 3
         and ${dutyEnd} < ${nowKL} and ${dutyEnd} >= ${nowKL} - interval '48 hours'
         and not exists(select 1 from tbl_laporan_harian l where l.id_pengguna = j.id_pengguna
           and ${sentAt('l')} between ${dutyStart} and ${nowKL}
           and coalesce(l.tarikh_akhir_hantar, ${dutyEnd}) = ${dutyEnd})
       returning j.id_pos, j.syif, u.nama_penuh, ${dutyEnd} as tamat
     )
     insert into tbl_notifikasi(id_pengguna,tajuk_notifikasi,mesej_notifikasi,jenis_notifikasi,tahap_keutamaan)
     select chief.id_pengguna, 'Laporan belum dihantar',
            concat(due.nama_penuh, ' · ', p.nama_pos, ' · Syif ', due.syif, ' · Tarikh akhir ', to_char(due.tamat, 'DD/MM/YYYY HH24:MI')),
            'Laporan Lewat', 'Medium'
     from due join tbl_pos_kawalan p using(id_pos) cross join (${activeChiefs}) chief`,
    [roles.chief]
  );
}

module.exports = { markLateness, alertMissingReports };
