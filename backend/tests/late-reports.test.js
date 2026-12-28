// Late and missing daily reports, through the real API, in a disposable schema.
process.env.NLP_WORKER_ENABLED='false';
process.env.NLP_AUTO_TRAIN_ENABLED='false';
process.env.PORT='0';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
const {configureDemo}=require('../scripts/phase5-demo-config');
configureDemo();
const {Pool}=require('pg');
const {dbOptions}=require('../config/dbOptions');
const {loadMigrations,migrate}=require('../database/migrate');

test('guards are held to the end of their shift and chiefs are told once',async t=>{
  const target=dbOptions();
  assert.equal(target.connectionString?new URL(target.connectionString).hostname:target.host,'127.0.0.1');
  const schema=`penjaga_late_test_${process.pid}_${Date.now()}`;
  const admin=new Pool(dbOptions());
  const pool=require('../config/db');
  // A UTC session proves no rule depends on the database time zone.
  pool.options.options=`-c search_path=${schema} -c timezone=UTC`;
  let server;
  try{
    await admin.query(`create schema ${schema}`);
    const migrations=await loadMigrations();
    await migrate(pool,{initialize:true,migrations:migrations.filter(m=>m.name<'020')});

    // 1 and 2 are active chiefs, 3 an inactive one; guards start at 11.
    const user=(id,role,status='Aktif')=>pool.query('insert into tbl_pengguna(id_pengguna,id_peranan,nama_penuh,nama_pengguna,emel,kata_laluan,status_akaun) values($1,$2,$3,$4,$5,$6,$7)',[id,role,`User ${id}`,`u${id}`,`u${id}@example.invalid`,'unused',status]);
    await user(1,2);await user(2,2);await user(3,2,'Tidak Aktif');
    for(let id=11;id<=27;id++)await user(id,3,id===21?'Tidak Aktif':'Aktif');
    await pool.query("insert into tbl_jadual_mingguan(id_jadual_mingguan,tarikh_mula,tarikh_tamat,status_jadual) values(1,'2026-01-01','2026-12-31','Disahkan'),(2,'2026-01-01','2026-12-31','Draf'),(3,'2026-01-01','2026-12-31','Dikunci')");
    const post=(await pool.query('select id_pos,nama_pos from tbl_pos_kawalan order by id_pos limit 1')).rows[0];
    const checklist=(await pool.query('select id_checklist from tbl_checklist where status_aktif')).rows.map(row=>({id_checklist:row.id_checklist,jawapan:'Ya'}));

    const iso=value=>`to_char(${value},'YYYY-MM-DD"T"HH24:MI:SS')`;
    // A duty from `from` to `to` hours around the Malaysian clock of this moment.
    const duty=async(guard,from,to,week=1)=>(await pool.query(
      `with t as (select date_trunc('second',(now() at time zone 'Asia/Kuala_Lumpur')+make_interval(hours=>$3)) s,
                         date_trunc('second',(now() at time zone 'Asia/Kuala_Lumpur')+make_interval(hours=>$4)) e)
       insert into tbl_jadual_bertugas(id_jadual_mingguan,id_pengguna,id_pos,tarikh_tugas,syif,masa_mula,masa_tamat)
       select $1,$2,$5,s::date,'Pagi',s::time,e::time from t returning id_jadual, ${iso('(select e from t)')} as tamat`,
      [week,guard,from,to,post.id_pos])).rows[0];
    // A report already on file, sent the given number of hours ago.
    const earlier=(guard,hours)=>pool.query(
      `insert into tbl_laporan_harian(id_pengguna,id_pos,tajuk_laporan,syif,tarikh_laporan,masa_laporan,kandungan_laporan)
       select $1,$2,'Earlier','Pagi',s::date,s::time(0),'Routine' from (select (now() at time zone 'Asia/Kuala_Lumpur')-make_interval(hours=>$3) s) t`,
      [guard,post.id_pos,hours]);
    const alerts=async(where='true')=>(await pool.query(`select * from tbl_notifikasi where jenis_notifikasi='Laporan Lewat' and ${where} order by id_notifikasi`)).rows;
    const marked=async id=>(await pool.query('select laporan_lewat_dimaklumkan is not null as yes from tbl_jadual_bertugas where id_jadual=$1',[id])).rows[0].yes;

    server=require('../server');if(!server.listening)await new Promise(resolve=>server.once('listening',resolve));
    const base=`http://127.0.0.1:${server.address().port}/api`;
    const jwt=require('jsonwebtoken');const {jwtSecret}=require('../middleware/auth');
    const request=async(url,id,method='GET',body,authorization)=>{
      const response=await fetch(base+url,{method,headers:{'Content-Type':'application/json',Authorization:authorization||`Bearer ${jwt.sign({id},jwtSecret,{expiresIn:'5m'})}`},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
      const text=await response.text();let data;try{data=JSON.parse(text);}catch{data=text;}
      return {status:response.status,data};
    };
    const submit=async(guard,text='Rondaan biasa, tiada kejadian.')=>{
      const sent=await request('/reports',guard,'POST',{id_pos:post.id_pos,tajuk_laporan:'Late rule',kandungan_laporan:text,syif:'Pagi',checklist,lewat:false,tarikh_akhir_hantar:'2099-01-01T00:00:00'});
      assert.equal(sent.status,201);
      return sent.data.report;
    };
    const lateness=report=>[report.lewat,report.tarikh_akhir_hantar];

    const lateReports=require('../services/lateReports');
    const realNow=Date.now.bind(Date);let skipped=0;
    t.mock.method(Date,'now',()=>realNow()+skipped);
    const nextMinute=()=>{skipped+=61000;};

    let backfilled;
    await t.test('before migration 020 reports and polling keep working',async()=>{
      await duty(11,-6,-2);
      assert.deepEqual(lateness(await submit(11)),[false,null]);
      const poll=await request('/notifications/unread-count',1);
      assert.equal(poll.status,200);assert.equal(typeof poll.data.unread,'number');
      assert.equal((await request('/reports',1)).data.data[0].lewat,false);
    });

    await t.test('the upgrade from 019 keeps reports on time and silences ended duties',async()=>{
      backfilled=await duty(12,-6,-2);
      const running=await duty(13,-1,3);
      const upgraded=await migrate(pool);
      assert.deepEqual(upgraded.applied,migrations.filter(m=>m.name>='020').map(m=>m.name));
      assert.equal(await marked(backfilled.id_jadual),true);
      assert.equal(await marked(running.id_jadual),false);
      assert.deepEqual((await pool.query('select distinct lewat,tarikh_akhir_hantar from tbl_laporan_harian')).rows,[{lewat:false,tarikh_akhir_hantar:null}]);
      await lateReports.alertMissingReports(pool);
      assert.equal((await alerts()).length,0);
      await pool.query('delete from tbl_jadual_bertugas');
    });

    await t.test('a report sent during the shift is on time',async()=>{
      const shift=await duty(14,-2,2);
      const report=await submit(14);
      assert.deepEqual(lateness(report),[false,shift.tamat]);
      const locked=await duty(15,-2,2,3);
      assert.deepEqual(lateness(await submit(15)),[false,locked.tamat]);
      assert.equal((await alerts()).length,0);
    });

    await t.test('a late report is accepted and alerts each active chief once',async()=>{
      const shift=await duty(16,-5,-1);
      const report=await submit(16,'Kebakaran besar di stor, api merebak dan seorang pekerja cedera parah.');
      assert.deepEqual(lateness(report),[true,shift.tamat]);
      const sent=await alerts(`id_laporan=${report.id_laporan}`);
      assert.deepEqual(sent.map(row=>row.id_pengguna).sort(),[1,2]);
      const deadline=shift.tamat.replace(/(\d+)-(\d+)-(\d+)T(\d+:\d+).*/,'$3/$2/$1 $4');
      assert.equal(sent[0].tajuk_notifikasi,'Laporan lewat dihantar');
      assert.equal(sent[0].tahap_keutamaan,'Medium');
      assert.equal(sent[0].mesej_notifikasi,`User 16 · ${post.nama_pos} · Laporan #${report.id_laporan} · Tarikh akhir ${deadline}`);
      // The high-risk alert is separate and still raised.
      await require('../services/nlpJobs').drain(pool,{budgetMs:20000});
      assert.equal((await pool.query("select count(*)::int n from tbl_notifikasi where id_laporan=$1 and jenis_notifikasi='Risiko Tinggi'",[report.id_laporan])).rows[0].n,2);
      // The duty is now covered, so a further report is not late.
      assert.deepEqual(lateness(await submit(16)),[false,null]);
      assert.equal((await alerts()).length,2);
    });

    await t.test('an extra report after an on-time one is not late; no duty, old duty and draft weeks do not count',async()=>{
      await duty(17,-6,-1);await earlier(17,3);
      assert.deepEqual(lateness(await submit(17)),[false,null]);
      assert.deepEqual(lateness(await submit(18)),[false,null]);
      await duty(19,-30,-25);
      assert.deepEqual(lateness(await submit(19)),[false,null]);
      await duty(20,-5,-1,2);
      assert.deepEqual(lateness(await submit(20)),[false,null]);
      assert.equal((await alerts()).length,2);
    });

    await t.test('a night shift ends on the next day',async()=>{
      await pool.query("insert into tbl_jadual_bertugas(id_jadual_mingguan,id_pengguna,id_pos,tarikh_tugas,syif,masa_mula,masa_tamat) values(1,22,$1,'2026-03-02','Malam','23:00','07:00')",[post.id_pos]);
      const at=async(date,time)=>{
        const client=await pool.connect();
        try{
          await client.query('begin');
          const {rows:[row]}=await client.query("insert into tbl_laporan_harian(id_pengguna,id_pos,tajuk_laporan,syif,tarikh_laporan,masa_laporan,kandungan_laporan) values(22,$1,'Night','Malam',$2,$3,'Routine') returning id_laporan",[post.id_pos,date,time]);
          await lateReports.markLateness(client,row.id_laporan);
          return (await client.query("select lewat,to_jsonb(l)->>'tarikh_akhir_hantar' as tarikh_akhir_hantar from tbl_laporan_harian l where id_laporan=$1",[row.id_laporan])).rows[0];
        }finally{await client.query('rollback');client.release();}
      };
      assert.deepEqual(lateness(await at('2026-03-03','06:59')),[false,'2026-03-03T07:00:00']);
      assert.deepEqual(lateness(await at('2026-03-03','08:30')),[true,'2026-03-03T07:00:00']);
      assert.deepEqual(lateness(await at('2026-03-04','07:01')),[false,null]);
    });

    await t.test('only a chief poll checks for missing reports, and its failure keeps the count',async()=>{
      await pool.query('delete from tbl_notifikasi');
      nextMinute();
      let calls=0;
      const spy=t.mock.method(lateReports,'alertMissingReports',async()=>{calls++;throw new Error('synthetic failure');});
      const log=t.mock.method(console,'error',()=>{});
      assert.equal((await request('/notifications/unread-count',11)).status,200);
      assert.equal(calls,0);
      assert.deepEqual(await request('/notifications/unread-count',1),{status:200,data:{unread:0}});
      assert.equal(calls,1);assert.equal(log.mock.callCount(),1);
      await request('/notifications/unread-count',2);
      assert.equal(calls,1,'at most once a minute');
      spy.mock.restore();log.mock.restore();
    });

    await t.test('a shift that ends without a report alerts each active chief once',async()=>{
      await pool.query('delete from tbl_jadual_bertugas');
      const missing=await duty(23,-6,-2);
      const skippedDuties=[await duty(21,-6,-2),await duty(20,-6,-2,2),await duty(27,-60,-50),await duty(24,-2,2),await duty(17,-6,-1)];
      // Hold the duty row so both callers are waiting on it at the same moment.
      const holder=await pool.connect();
      let calls;
      try{
        await holder.query('begin');
        await holder.query('select 1 from tbl_jadual_bertugas where id_jadual=$1 for update',[missing.id_jadual]);
        calls=Promise.all([lateReports.alertMissingReports(pool),lateReports.alertMissingReports(pool),lateReports.alertMissingReports(pool)]);
        await delay(300);
        await holder.query('commit');
      }finally{holder.release();}
      await calls;
      const sent=await alerts();
      assert.deepEqual(sent.map(row=>row.id_pengguna).sort(),[1,2]);
      assert.equal(sent[0].tajuk_notifikasi,'Laporan belum dihantar');
      assert.equal(sent[0].id_laporan,null);
      assert.ok(sent[0].mesej_notifikasi.startsWith(`User 23 · ${post.nama_pos} · Syif Pagi · Tarikh akhir `));
      for(const row of skippedDuties)assert.equal(await marked(row.id_jadual),false);

      // A late report still follows the missing alert with its own.
      const report=await submit(23);
      assert.deepEqual(lateness(report),[true,missing.tamat]);
      assert.equal((await alerts()).length,4);

      // An on-time report for the next duty does not hide the earlier duty that got none.
      const unreported=await duty(26,-12,-4);await duty(26,-2,2);
      assert.equal((await submit(26)).lewat,false);
      await lateReports.alertMissingReports(pool);
      assert.equal(await marked(unreported.id_jadual),true);
      assert.equal((await alerts()).filter(row=>row.mesej_notifikasi.startsWith('User 26')).length,2);
    });

    await t.test('the chief poll and the daily run both raise the alert before answering',async()=>{
      await duty(25,-6,-2);
      nextMinute();
      await pool.query('delete from tbl_notifikasi');
      assert.equal((await request('/notifications/unread-count',1)).data.unread,1);
      const next=await duty(18,-30,-20);
      await pool.query('delete from tbl_laporan_harian where id_pengguna=18');
      const previous=process.env.CRON_SECRET;
      process.env.CRON_SECRET='synthetic-cron-secret';
      try{assert.equal((await request('/cron/nlp',null,'GET',undefined,'Bearer synthetic-cron-secret')).status,200);}
      finally{if(previous===undefined)delete process.env.CRON_SECRET;else process.env.CRON_SECRET=previous;}
      assert.equal(await marked(next.id_jadual),true);
      assert.equal((await alerts()).length,4);
    });

    await t.test('editing who or when resets the alert; other edits keep it',async()=>{
      const row=(await pool.query('select id_jadual from tbl_jadual_bertugas where laporan_lewat_dimaklumkan is not null limit 1')).rows[0];
      await pool.query("update tbl_jadual_bertugas set catatan='noted',status_bertugas='Selesai' where id_jadual=$1",[row.id_jadual]);
      assert.equal(await marked(row.id_jadual),true);
      await pool.query('update tbl_jadual_bertugas set tarikh_tugas=tarikh_tugas+7 where id_jadual=$1',[row.id_jadual]);
      assert.equal(await marked(row.id_jadual),false);
    });

    await t.test('lists, the opened report and the CSV carry the flag',async()=>{
      const list=(await request('/reports?limit=100',1)).data.data;
      const late=list.find(row=>row.lewat);
      assert.match(late.tarikh_akhir_hantar,/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
      const opened=(await request(`/reports/${late.id_laporan}`,1)).data.report;
      assert.deepEqual(lateness(opened),lateness(late));
      const lines=(await request('/reports/export.csv',1)).data.split('\r\n');
      assert.ok(lines[0].endsWith(',Laporan,Lewat'));
      assert.equal(lines.filter(line=>line.endsWith(',Ya')).length,list.filter(row=>row.lewat).length);
      assert.equal(lines.filter(line=>line.endsWith(',Tidak')).length,list.filter(row=>!row.lewat).length);
    });
  }finally{
    if(server)await new Promise(resolve=>server.close(resolve));
    await pool.end();
    await admin.query(`drop schema if exists ${schema} cascade`);
    await admin.end();
  }
});
