// User guide API: real authentication and HTTP against a disposable PostgreSQL schema.
process.env.NLP_WORKER_ENABLED='false';
process.env.NLP_AUTO_TRAIN_ENABLED='false';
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
const {migrate}=require('../database/migrate');

const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64');

test('guides are role scoped, admin managed and expose only guide images',async()=>{
  const schema=`penjaga_guides_test_${process.pid}_${Date.now()}`;
  const admin=new Pool(dbOptions());
  const pool=require('../config/db');
  pool.options.options=`-c search_path=${schema} -c timezone=Asia/Kuala_Lumpur`;
  const uploads=path.join(__dirname,'../uploads');
  const evidence=`ujian-evidence-${process.pid}.png`;
  let server,uploaded;
  try{
    await admin.query(`create schema ${schema}`);
    await migrate(pool,{initialize:true});
    const password='Synthetic-guide-password-2026!';
    const hash=await bcrypt.hash(password,10);
    const users=[[1,1,'guide_admin'],[2,2,'guide_chief'],[3,3,'guide_guard']];
    for(const [id,role,username] of users)await pool.query('insert into tbl_pengguna(id_pengguna,id_peranan,nama_penuh,nama_pengguna,emel,kata_laluan) values($1,$2,$3,$3,$4,$5)',[id,role,username,username+'@example.invalid',hash]);
    server=require('../server');if(!server.listening)await new Promise(resolve=>server.once('listening',resolve));
    const base=`http://127.0.0.1:${server.address().port}/api`;
    const request=async(url,token,method='GET',body)=>{
      const form=body instanceof FormData;
      const response=await fetch(base+url,{method,headers:{...(form?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:form?body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
      const bytes=Buffer.from(await response.arrayBuffer());let data;try{data=JSON.parse(bytes);}catch{data=bytes;}
      return {status:response.status,data,type:response.headers.get('content-type')};
    };
    const tokens=[];
    for(const [,,username] of users)tokens.push((await request('/auth/login',null,'POST',{username,password})).data.token);
    const [adminToken,chief,guard]=tokens;
    const image=(bytes)=>{const form=new FormData();form.append('imej',new Blob([bytes],{type:'image/png'}),'x.png');return form;};

    assert.equal((await request('/panduan',null)).status,401);
    assert.equal((await request('/panduan/imej',guard,'POST',image(png))).status,403);
    assert.equal((await request('/panduan/imej',adminToken,'POST',image(Buffer.from('<html>not a png</html>')))).status,400);
    assert.equal((await request('/panduan/imej',adminToken,'POST',image(Buffer.alloc(8*1024*1024+1)))).status,413);
    const upload=await request('/panduan/imej',adminToken,'POST',image(png));
    assert.equal(upload.status,201);uploaded=upload.data.fail;
    assert.match(uploaded,/^panduan-[0-9a-f-]{36}\.png$/);
    await assert.rejects(fs.access(path.join(uploads,uploaded)),'guide images are kept in the database, not on disk');

    await fs.writeFile(path.join(uploads,evidence),png);
    const guide={slug:'ujian-ketua',tajuk:' Ujian ',kategori:'Ujian',peranan:['Ketua Pengawal'],kandungan:{penerangan:' x ',laluan:'/laporan',langkah:['satu'],extra:'dropped',imej:[{fail:uploaded,kapsyen:'k',petunjuk:['p'],extra:1}]}};
    assert.equal((await request('/panduan',guard,'POST',guide)).status,403);
    for(const bad of [
      {slug:'Bad Slug'},{tajuk:'  '},{peranan:[]},{peranan:['Lain']},{susunan:'1'},{diterbitkan:'ya'},{kandungan:[]},
      {kandungan:{penerangan:5}},{kandungan:{tujuan:'a\u0000'}},{kandungan:{laluan:'http://x'}},{kandungan:{laluan:'/a/b'}},{kandungan:{langkah:'satu'}},{kandungan:{tip:Array(21).fill('x')}},
      ...[evidence,'../server.js','..','.','panduan-/x','panduan-..png','panduan-a\\b'].map(fail=>({kandungan:{imej:[{fail}]}})),
    ])assert.equal((await request('/panduan',adminToken,'POST',{...guide,...bad})).status,400,JSON.stringify(bad));

    const created=await request('/panduan',adminToken,'POST',guide);
    assert.equal(created.status,201);
    assert.equal(created.data.tajuk,'Ujian');assert.equal(created.data.kandungan.penerangan,'x');assert.equal(created.data.maklum_balas,null);
    assert.ok(!('extra' in created.data.kandungan)&&!('extra' in created.data.kandungan.imej[0]));
    assert.equal((await request('/panduan',adminToken,'POST',guide)).status,409);
    assert.equal((await request('/panduan',adminToken,'POST',{...guide,slug:'ujian-draf',diterbitkan:false})).status,201);

    const slugs=async(token,query='')=>(await request('/panduan'+query,token)).data.map(row=>row.slug).filter(slug=>slug.startsWith('ujian-'));
    assert.deepEqual(await slugs(chief),['ujian-ketua']);
    assert.deepEqual(await slugs(chief,'?semua=1'),['ujian-ketua']);
    assert.deepEqual(await slugs(guard),[]);
    assert.deepEqual(await slugs(adminToken),[]);
    assert.deepEqual((await slugs(adminToken,'?semua=1')).sort(),['ujian-draf','ujian-ketua']);

    const url=`/panduan/ujian-ketua/imej/${uploaded}`;
    const served=await request(url,chief);
    assert.equal(served.status,200);assert.equal(served.type,'image/png');assert.deepEqual(served.data,png);
    assert.equal((await request(url,adminToken)).status,200);
    assert.equal((await request(url,guard)).status,404);
    assert.equal((await request(`/panduan/ujian-draf/imej/${uploaded}`,chief)).status,404);
    assert.equal((await request(`/panduan/ujian-ketua/imej/${evidence}`,adminToken)).status,404);
    // Even a row written around the API must not expose an evidence upload.
    await pool.query("update tbl_panduan set kandungan=$1 where slug='ujian-draf'",[{imej:[{fail:evidence}]}]);
    assert.equal((await request(`/panduan/ujian-draf/imej/${evidence}`,adminToken)).status,404);

    const feedback='/panduan/ujian-ketua/maklum-balas';
    assert.equal((await request(feedback,guard,'POST',{membantu:true})).status,404);
    assert.equal((await request(feedback,chief,'POST',{membantu:'ya'})).status,400);
    assert.equal((await request(feedback,chief,'POST',{membantu:true,komen:'x'.repeat(1001)})).status,400);
    assert.equal((await request(feedback,chief,'POST',{membantu:true,komen:'awal'})).status,200);
    assert.equal((await request(feedback,chief,'POST',{membantu:false,komen:'akhir'})).status,200);
    assert.equal((await request('/panduan',chief)).data.find(row=>row.slug==='ujian-ketua').maklum_balas,false);
    assert.equal((await request('/panduan/maklum-balas',chief)).status,403);
    const summary=(await request('/panduan/maklum-balas',adminToken)).data.find(row=>row.slug==='ujian-ketua');
    assert.equal(summary.ya,0);assert.equal(summary.tidak,1);
    assert.deepEqual(summary.komen.map(({komen,peranan})=>({komen,peranan})),[{komen:'akhir',peranan:'Ketua Pengawal'}]);

    const item=`/panduan/${created.data.id_panduan}`;
    assert.equal((await request(item,guard,'PUT',guide)).status,403);
    assert.equal((await request(item,guard,'DELETE')).status,403);
    assert.equal((await request(item,adminToken,'PUT',{...guide,slug:'ujian-draf'})).status,409);
    const updated=await request(item,adminToken,'PUT',{...guide,tajuk:'Baharu'});
    assert.equal(updated.status,200);assert.equal(updated.data.tajuk,'Baharu');
    assert.ok(updated.data.tarikh_kemaskini>created.data.tarikh_kemaskini);
    assert.equal((await request(item,adminToken,'DELETE')).status,200);
    assert.equal((await request(item,adminToken,'DELETE')).status,404);
    assert.equal((await request(item,adminToken,'PUT',guide)).status,404);
    assert.equal((await pool.query("select count(*)::int n from tbl_audit_trail where jenis_aktiviti in ('CREATE_GUIDE','UPDATE_GUIDE','DELETE_GUIDE')")).rows[0].n,4);

    await pool.query('drop table tbl_panduan_maklum_balas, tbl_panduan');
    assert.equal((await request('/panduan',chief)).status,503);
  }finally{
    if(server)await new Promise(resolve=>server.close(resolve));
    for(const file of [evidence,uploaded])if(file)await fs.rm(path.join(uploads,file),{force:true});
    await pool.end();
    if(/^penjaga_guides_test_\d+_\d+$/.test(schema))await admin.query(`drop schema if exists ${schema} cascade`);
    await admin.end();
  }
});
