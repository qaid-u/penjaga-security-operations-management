process.env.NLP_WORKER_ENABLED='false';
process.env.PORT='0';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const bcrypt=require('bcrypt');
const {configureDemo}=require('../scripts/phase5-demo-config');
configureDemo();
const {Pool}=require('pg');
const {dbOptions}=require('../config/dbOptions');

test('POST /jadual/mingguan creates empty Monday weeks and guards see past shifts',async t=>{
  const schema=`penjaga_workflow_test_${process.pid}_${Date.now()}`;
  const admin=new Pool(dbOptions());
  const pool=require('../config/db');
  // A session zone whose date is not Malaysia's right now, so any use of current_date fails at every hour.
  const otherZone=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kuala_Lumpur',hour:'2-digit',hourCycle:'h23'}).format())<20?'Etc/GMT+12':'Pacific/Kiritimati';
  pool.options.options=`-c search_path=${schema} -c timezone=${otherZone}`;
  let server;
  try{
    await admin.query(`create schema ${schema}`);
    for(const file of ['schema.sql','roles.sql','migrations/003_lokasi_3d.sql','migrations/004_nlp_review.sql','migrations/007_database_integrity.sql','migrations/010_password_change_sessions.sql'])await pool.query(await fs.readFile(path.join(__dirname,'../database',file),'utf8'));
    const hash=await bcrypt.hash('Original-password-123',10);
    await pool.query(`insert into tbl_pengguna(id_pengguna,id_peranan,nama_penuh,nama_pengguna,emel,kata_laluan) values
      (1,1,'Admin','admin','admin@example.invalid',$1),(2,2,'Chief','chief','chief@example.invalid',$1),(3,3,'Guard','guard','guard@example.invalid',$1),(4,3,'Other','other','other@example.invalid',$1)`,[hash]);
    await pool.query(`insert into tbl_pos_kawalan(id_pos,nama_pos) values(1,'Post A');
      insert into tbl_jadual_mingguan(id_jadual_mingguan,tarikh_mula,tarikh_tamat,status_jadual) values(100,current_date-30,current_date+30,'Disahkan');
      insert into tbl_jadual_bertugas(id_jadual_mingguan,id_pengguna,id_pos,tarikh_tugas,syif,masa_mula,masa_tamat) values
      (100,3,1,(now() at time zone 'Asia/Kuala_Lumpur')::date-5,'Pagi','07:00','16:00'),
      (100,3,1,(now() at time zone 'Asia/Kuala_Lumpur')::date-20,'Pagi','07:00','16:00'),
      (100,4,1,(now() at time zone 'Asia/Kuala_Lumpur')::date-5,'Pagi','07:00','16:00');`);
    server=require('../server');if(!server.listening)await new Promise(resolve=>server.once('listening',resolve));
    const base=`http://127.0.0.1:${server.address().port}/api`;
    const jwt=require('jsonwebtoken');const {jwtSecret}=require('../middleware/auth');
    const request=async(url,user,method='GET',body)=>{
      const response=await fetch(base+url,{method,headers:{'Content-Type':'application/json',Authorization:`Bearer ${jwt.sign({id:user},jwtSecret,{expiresIn:'5m'})}`},body:body===undefined?undefined:JSON.stringify(body)});
      return {status:response.status,data:await response.json()};
    };
    await t.test('creates a draft Monday-Sunday week',async()=>{
      const created=await request('/jadual/mingguan',2,'POST',{tarikh_mula:'2027-03-01'});
      assert.equal(created.status,201);
      assert.equal(created.data.status_jadual,'Draf');
      assert.equal(created.data.tarikh_mula,'2027-03-01');
      assert.equal(created.data.tarikh_tamat,'2027-03-07');
    });
    await t.test('rejects non-Monday, overlap and guards',async()=>{
      assert.equal((await request('/jadual/mingguan',1,'POST',{tarikh_mula:'2027-03-02'})).status,400);
      assert.equal((await request('/jadual/mingguan',1,'POST',{tarikh_mula:'nope'})).status,400);
      assert.equal((await request('/jadual/mingguan',1,'POST',{tarikh_mula:'2027-03-01'})).status,409);
      assert.equal((await request('/jadual/mingguan',3,'POST',{tarikh_mula:'2027-03-08'})).status,403);
    });
    await t.test('chief confirms a draft week but cannot lock or reopen it',async()=>{
      const week=(await pool.query("select id_jadual_mingguan id from tbl_jadual_mingguan where tarikh_mula='2027-03-01'")).rows[0].id;
      const act=async(action,user=2)=>(await request(`/jadual/mingguan/${week}/${action}`,user,'POST')).status;
      assert.equal(await act('confirm',3),403);
      assert.equal(await act('lock'),403);
      assert.equal(await act('confirm'),200);
      assert.equal(await act('unlock'),403);
      assert.equal(await act('lock',1),200);
      assert.equal(await act('confirm'),403,'confirm must not unlock a locked week');
    });
    await t.test('guard sees own shifts from the last 14 days only',async()=>{
      const mine=await request('/jadual/my-schedule',3);
      assert.equal(mine.status,200);
      assert.equal(mine.data.length,1);
      assert.equal(mine.data[0].id_pengguna,3);
      assert.equal(mine.data[0].upcoming,false);
    });
    await t.test('guards cannot see or check in to duties in a draft week until it is confirmed',async()=>{
      const duty=(await pool.query("insert into tbl_jadual_bertugas(id_jadual_mingguan,id_pengguna,id_pos,tarikh_tugas,syif,masa_mula,masa_tamat) values(100,3,1,(now() at time zone 'Asia/Kuala_Lumpur')::date,'Pagi','00:00','23:59') returning id_jadual")).rows[0].id_jadual;
      const ids=async()=>(await request('/jadual/my-schedule',3)).data.map(row=>row.id_jadual);
      await pool.query("update tbl_jadual_mingguan set status_jadual='Draf' where id_jadual_mingguan=100");
      assert.ok(!(await ids()).includes(duty));
      assert.equal((await request(`/jadual/assignments/${duty}/check-in`,3,'POST')).status,404);
      await pool.query("update tbl_jadual_mingguan set status_jadual='Disahkan' where id_jadual_mingguan=100");
      assert.ok((await ids()).includes(duty));
      assert.equal((await request(`/jadual/assignments/${duty}/check-in`,3,'POST')).status,200);
      await pool.query("update tbl_jadual_mingguan set status_jadual='Draf' where id_jadual_mingguan=100");
      assert.ok((await ids()).includes(duty),'a recorded check-in stays visible if the week is reopened');
      const home=(await request('/dashboard/guard',3)).data;
      assert.ok(home.duty.some(row=>row.id_jadual===duty));assert.equal(home.today.tugasan_hari_ini,1);
    });
  }finally{
    if(server)await new Promise(resolve=>server.close(resolve));
    await pool.end();
    if(/^penjaga_workflow_test_\d+_\d+$/.test(schema))await admin.query(`drop schema if exists ${schema} cascade`);
    await admin.end();
  }
});
