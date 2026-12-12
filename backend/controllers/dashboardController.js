const {dashboardInsights} = require('../services/dashboardInsights');
const {dateRange} = require('../utils/dateRange');
const pool = require('../config/db');
const { todaySql } = require('../utils/attendance');

const buildFilters = (query) => {
  const params = [];
  const conditions = [];
  if (query.date) {
    dateRange({from:query.date,to:query.date});
    params.push(query.date);
    conditions.push(`l.tarikh_laporan = $${params.length}::date`);
  }
  if (query.location) {
    if(typeof query.location !== 'string' || !/^[1-9]\d*$/.test(query.location) || Number(query.location)>2147483647)throw Object.assign(new Error('Pos tidak sah'),{status:400});
    params.push(query.location);
    conditions.push(`l.id_pos = $${params.length}::int`);
  }
  if (query.risk) {
    if(!['Low','Medium','High','Critical','Unknown'].includes(query.risk))throw Object.assign(new Error('Risiko tidak sah'),{status:400});
    params.push(query.risk);
    conditions.push(`case when n.tahap_risiko in ('Low','Medium','High','Critical') then n.tahap_risiko else 'Unknown' end = $${params.length}`);
  }
  const range = dateRange(query);
  if (range) { params.push(range.from);conditions.push(`l.tarikh_laporan >= $${params.length}::date`);params.push(range.to);conditions.push(`l.tarikh_laporan <= $${params.length}::date`); }
  return { params, where: conditions.length ? `where ${conditions.join(' and ')}` : '' };
};

const getDashboard = async (req, res) => {
  let client;
  try {
    client = await pool.connect();
    await client.query('begin isolation level repeatable read read only');
    const { params, where } = buildFilters(req.query);
    const [cards, priority, trend, byCategory, byRisk, keywords, latest] = [
      await client.query(
        `select count(*)::int as total_laporan,
                count(*) filter (where case when n.tahap_risiko in ('Low','Medium','High','Critical') then n.tahap_risiko else 'Unknown' end in ('High', 'Critical'))::int as risiko_tinggi,
                count(*) filter (where l.lampiran_fail is not null and l.lampiran_fail <> '[]')::int as laporan_berlampiran
         from tbl_laporan_harian l
         left join lateral (select * from tbl_hasil_nlp where id_laporan=l.id_laporan order by tarikh_analisis desc,id_nlp desc limit 1) n on true
         ${where}`,
        params
      ),
      await client.query(
        `select
           (select count(*)::int from tbl_laporan_harian where status_laporan = 'Dihantar') as laporan_menunggu_semakan,
           (select count(*)::int from tbl_laporan_harian l left join lateral (select * from tbl_hasil_nlp where id_laporan=l.id_laporan order by tarikh_analisis desc,id_nlp desc limit 1) n on true
             where l.status_laporan = 'Dihantar' and case when n.tahap_risiko in ('Low','Medium','High','Critical') then n.tahap_risiko else 'Unknown' end in ('High', 'Critical')) as laporan_kritikal_menunggu,
           (select count(*)::int from tbl_laporan_harian l left join lateral (select * from tbl_hasil_nlp where id_laporan=l.id_laporan order by tarikh_analisis desc,id_nlp desc limit 1) n on true
             where l.status_laporan = 'Dihantar' and coalesce(n.tahap_risiko,'Unknown') not in ('Low','Medium','High','Critical')) as laporan_belum_pasti_menunggu,
           (select count(*)::int from tbl_tindakan_susulan where status_tindakan <> 'Selesai') as tindakan_terbuka,
           (select count(*)::int from tbl_laporan_harian l
             where l.status_laporan = 'Diluluskan' and l.perlu_tindakan_susulan = true
               and not exists (select 1 from tbl_tindakan_susulan a where a.id_laporan = l.id_laporan)) as laporan_perlu_tindakan,
           (select count(*)::int from tbl_progress_tindakan where jenis_progress = 'Permintaan Admin' and perlu_respon_ketua = true) as permintaan_kemaskini_ketua,
           (select count(*)::int from tbl_notifikasi where id_pengguna = $1 and status_bacaan = 'Belum Dibaca') as notifikasi_belum_dibaca`,
        [req.user.id_pengguna]
      ),
      await client.query(
        `select to_char(l.tarikh_laporan, 'YYYY-MM-DD') as date, count(*)::int as laporan
         from tbl_laporan_harian l
         left join lateral (select * from tbl_hasil_nlp where id_laporan=l.id_laporan order by tarikh_analisis desc,id_nlp desc limit 1) n on true
         ${where} ${req.query.from ? '' : `${where ? 'and' : 'where'} l.tarikh_laporan >= ${todaySql} - interval '6 days'`}
         group by l.tarikh_laporan order by l.tarikh_laporan`,
        params
      ),
      await client.query(
        `select coalesce(n.kategori_dikesan, 'Tidak Diklasifikasikan') as name, count(*)::int as value
         from tbl_laporan_harian l left join lateral (select * from tbl_hasil_nlp where id_laporan=l.id_laporan order by tarikh_analisis desc,id_nlp desc limit 1) n on true
         ${where} group by n.kategori_dikesan order by value desc`,
        params
      ),
      await client.query(
        `select case when n.tahap_risiko in ('Low','Medium','High','Critical') then n.tahap_risiko else 'Unknown' end as name, count(*)::int as value
         from tbl_laporan_harian l left join lateral (select * from tbl_hasil_nlp where id_laporan=l.id_laporan order by tarikh_analisis desc,id_nlp desc limit 1) n on true
         ${where} group by case when n.tahap_risiko in ('Low','Medium','High','Critical') then n.tahap_risiko else 'Unknown' end order by value desc`,
        params
      ),
      await client.query(
        `select keyword, count(*)::int as value from (
           select unnest(n.kata_kunci_dikesan) as keyword
           from tbl_laporan_harian l join lateral (select * from tbl_hasil_nlp where id_laporan=l.id_laporan order by tarikh_analisis desc,id_nlp desc limit 1) n on true
           ${where}
         ) matched group by keyword order by value desc, keyword limit 10`,
        params
      ),
      await client.query(
        `select l.id_laporan, l.tajuk_laporan, to_char(l.tarikh_laporan,'YYYY-MM-DD') as tarikh_laporan, pos.nama_pos,
                case when n.tahap_risiko in ('Low','Medium','High','Critical') then n.tahap_risiko else 'Unknown' end as tahap_risiko
         from tbl_laporan_harian l
         left join lateral (select * from tbl_hasil_nlp where id_laporan=l.id_laporan order by tarikh_analisis desc,id_nlp desc limit 1) n on true
         left join tbl_pos_kawalan pos on pos.id_pos = l.id_pos
         ${where}
         order by l.tarikh_laporan desc, l.masa_laporan desc limit 10`,
        params
      ),
    ];
    const scheduleToday = await client.query(
      `select count(*)::int as count from tbl_jadual_bertugas where tarikh_tugas = ${todaySql}`
    );
    const insights = await dashboardInsights(client,req.query);
    await client.query('commit');
    res.json({
      insights,
      cards: {
        ...cards.rows[0],
        jadual_hari_ini: scheduleToday.rows[0].count,
        tindakan_belum_selesai: priority.rows[0].tindakan_terbuka,
      },
      priority: priority.rows[0],
      trend: trend.rows,
      byCategory: byCategory.rows,
      byRisk: byRisk.rows,
      keywords: keywords.rows,
      latest: latest.rows,
    });
  } catch (error) {
    if(client)await client.query('rollback').catch(()=>{});
    if (error.status === 400) return res.status(400).json({message:error.message});
    console.error('Get dashboard error:', error.code || error.name);
    res.status(500).json({ message: 'Gagal memuatkan dashboard' });
  } finally {
    client?.release();
  }
};

const getGuardDashboard = async (req, res) => {
  let client;
  try {
    client = await pool.connect();
    const [today, duty] = [
      await client.query(
        `select
           (select count(*)::int from tbl_jadual_bertugas j join tbl_jadual_mingguan w on w.id_jadual_mingguan = j.id_jadual_mingguan where j.id_pengguna = $1 and j.tarikh_tugas = ${todaySql} and (w.status_jadual <> 'Draf' or exists (select 1 from tbl_kehadiran_tugas k where k.id_jadual = j.id_jadual and k.masa_check_in is not null))) as tugasan_hari_ini,
           (select count(*)::int from tbl_laporan_harian where id_pengguna = $1 and tarikh_laporan = ${todaySql}) as laporan_dihantar`,
        [req.user.id_pengguna]
      ),
      await client.query(
        `select s.*, s.tarikh_tugas::text as tarikh_tugas, pos.nama_pos, pos.nama_bangunan, pos.lokasi,
                coalesce(a.status_kehadiran, 'Belum Hadir') as status_kehadiran,
                a.masa_check_in, a.masa_check_out
         from tbl_jadual_bertugas s
         join tbl_pos_kawalan pos on pos.id_pos = s.id_pos
         join tbl_jadual_mingguan w on w.id_jadual_mingguan = s.id_jadual_mingguan
         left join tbl_kehadiran_tugas a on a.id_jadual = s.id_jadual
         where s.id_pengguna = $1 and s.tarikh_tugas >= ${todaySql} and (w.status_jadual <> 'Draf' or a.masa_check_in is not null)
         order by s.tarikh_tugas, s.masa_mula limit 5`,
        [req.user.id_pengguna]
      ),
    ];
    res.json({ today: today.rows[0], duty: duty.rows });
  } catch (error) {
    console.error('Get guard dashboard error:', error.code || error.name);
    res.status(500).json({ message: 'Gagal memuatkan dashboard pengawal' });
  } finally {
    client?.release();
  }
};

module.exports = require('../utils/asyncHandlers')({ getDashboard, getGuardDashboard });
