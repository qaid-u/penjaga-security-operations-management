import { test, expect } from '@playwright/test';

async function session(page, role, handler) {
  await page.addInitScript(role => {
    localStorage.setItem('token', 'synthetic-workflow-token');
    localStorage.setItem('penjaga_user', JSON.stringify({id_pengguna:3,nama_penuh:'Test User',nama_peranan:role}));
  }, role);
  await page.route(url => url.pathname.startsWith('/api/'), async route => {
    const url = new URL(route.request().url());
    if (await handler(route,url)) return;
    if (url.pathname === '/api/meta') return route.fulfill({json:{posts:[],guards:[],roles:[],categories:[],checklist:[]}});
    return route.fulfill({json:[]});
  });
}

test('server filters reset pagination and CSV receives the same filters', async ({page}) => {
  const requests=[];
  await session(page,'Ketua Pengawal',async(route,url)=>{
    requests.push(url);
    if (url.pathname==='/api/reports/export.csv') { await route.fulfill({contentType:'text/csv',body:'ID,Tajuk\r\n66,Old needle'});return true; }
    if (url.pathname==='/api/reports') {
      const search=url.searchParams.get('search');
      await route.fulfill({json:{data:[{id_laporan:66,tajuk_laporan:search?'Old needle':'Current report',status_laporan:'Dihantar',nama_pos:'Post B',tarikh_laporan:'2026-10-01',tahap_risiko:'Critical'}],filters:{posts:[{id_pos:2,nama_pos:'Post B'}]},meta:{page:Number(url.searchParams.get('page')),total:search?1:60,totalPages:search?1:2}}});return true;
    }
    return false;
  });
  await page.goto('/semakan');
  await page.getByRole('button',{name:'Seterusnya',exact:true}).click();
  await expect.poll(()=>requests.filter(u=>u.pathname==='/api/reports').at(-1)?.searchParams.get('page')).toBe('2');
  await page.getByPlaceholder('Cari tajuk, pengawal, pos').fill('needle');
  await expect(page.getByText('Old needle',{exact:true})).toBeVisible();
  await expect.poll(()=>requests.filter(u=>u.pathname==='/api/reports').at(-1)?.searchParams.get('page')).toBe('1');
  await page.getByText('Penapis tambahan', {exact:false}).first().click();
  await page.locator('select').filter({has:page.locator('option[value="2"]')}).selectOption('2');
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'CSV',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Muat turun',exact:true}).click();await download;
  const exported=requests.find(u=>u.pathname==='/api/reports/export.csv');
  expect(exported.searchParams.get('search')).toBe('needle');expect(exported.searchParams.get('post')).toBe('2');expect(exported.searchParams.get('status')).toBe('Dihantar');
});

test('guard can use server-authorized overnight checkout',async({page})=>{
  let checked=false;
  await session(page,'Pengawal Keselamatan',async(route,url)=>{
    if(url.pathname==='/api/jadual/my-schedule'){
      await route.fulfill({json:[{id_jadual:9,nama_pos:'Night post',tarikh_tugas:'2026-01-01',syif:'Malam',masa_mula:'23:00',masa_tamat:'08:00',masa_check_in:'2026-01-01T23:00:00',can_check_in:false,can_check_out:!checked,masa_check_out:checked?'2026-01-02T08:00:00':null}]});return true;
    }
    if(url.pathname==='/api/jadual/assignments/9/check-out'){checked=true;await route.fulfill({json:{}});return true;}
    return false;
  });
  await page.goto('/jadual');
  await page.getByRole('button',{name:'Check-out',exact:true}).click();
  await expect.poll(()=>checked).toBe(true);
  await expect(page.getByRole('button',{name:'Check-out',exact:true})).toHaveCount(0);
});

test('audit CSV preserves selected filters and uses supported API',async({page})=>{
  let exported;
  await session(page,'Pentadbir Sistem',async(route,url)=>{
    if(url.pathname==='/api/audit'){
      if(url.searchParams.get('format')==='csv'){exported=url;await route.fulfill({contentType:'text/csv',body:'ID,Modul\r\n1,System'});}
      else await route.fulfill({json:{data:[],meta:{total:0,totalPages:0}}});
      return true;
    }
    return false;
  });
  await page.goto('/audit');
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'CSV',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Muat turun',exact:true}).click();await download;
  expect(exported.pathname).toBe('/api/audit');expect(exported.searchParams.get('format')).toBe('csv');expect(exported.searchParams.get('dateMode')).toBe('all');
});

test('password form submits current and new password and clears on success',async({page})=>{
  let submitted;
  await session(page,'Pengawal Keselamatan',async(route,url)=>{
    if(url.pathname==='/api/auth/change-password'){submitted=route.request().postDataJSON();await route.fulfill({json:{message:'Kata laluan berjaya ditukar'}});return true;}
    return false;
  });
  await page.goto('/kata-laluan');
  await page.getByLabel('Kata laluan semasa',{exact:true}).fill('Original-password-123');
  await page.getByLabel('Kata laluan baharu (minimum 10 aksara)',{exact:true}).fill('Replacement-password-456');
  await page.getByLabel('Sahkan kata laluan baharu',{exact:true}).fill('Replacement-password-456');
  await page.getByRole('button',{name:'Tukar kata laluan',exact:true}).click();
  await expect.poll(()=>submitted?.newPassword).toBe('Replacement-password-456');
  await expect(page.getByLabel('Kata laluan semasa',{exact:true})).toHaveValue('');
});

test('completed classification is shown on the review page',async({page})=>{
  let polls=0;
  const report={id_laporan:66,tajuk_laporan:'Local result available',kandungan_laporan:'Routine patrol',status_laporan:'Dihantar',nama_pos:'Post A',tarikh_laporan:'2026-10-29'};
  const analysis={id_nlp:7,id_laporan:66,kategori_dikesan:'Rondaan Biasa',tahap_risiko:'Low',skor_risiko:10,metadata:{}};
  await session(page,'Ketua Pengawal',async(route,url)=>{
    if(url.pathname==='/api/reports/66'){await route.fulfill({json:{report,analysis,analysisJob:{status:'completed'},checklist:[],reviews:[],actions:[]}});return true;}
    if(url.pathname==='/api/reports/66/analysis'){
      polls++;await route.fulfill({json:{analysis,job:{status:'completed'}}});return true;
    }
    if(url.pathname==='/api/reports'){await route.fulfill({json:{data:[report],meta:{totalPages:1}}});return true;}
    return false;
  });
  await page.goto('/semakan?report=66');
  await expect(page.getByRole('region',{name:'Klasifikasi automatik'})).toBeVisible();
  await expect(page.getByRole('region',{name:'Klasifikasi automatik'}).getByText('Rondaan Biasa',{exact:true})).toBeVisible();
  expect(polls).toBeGreaterThanOrEqual(1);
});

test('camera cannot capture a black photo before the first frame arrives',async({page})=>{
  await page.addInitScript(()=>{
    const canvas=document.createElement('canvas');canvas.width=320;canvas.height=240;
    // A captureStream with nothing drawn delivers no frame until draw() is called.
    window.draw=()=>{const ctx=canvas.getContext('2d');ctx.fillStyle='red';ctx.fillRect(0,0,320,240);};
    const stream=canvas.captureStream();
    Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>stream}});
  });
  await session(page,'Pengawal Keselamatan',async()=>false);
  await page.goto('/laporan');
  await page.getByRole('button',{name:/kamera/i}).first().click();
  await expect(page.getByRole('button',{name:'Menunggu kamera...'})).toBeDisabled();
  await page.evaluate(()=>{window.draw();setInterval(window.draw,50);});
  await expect(page.getByRole('button',{name:'Tangkap gambar'})).toBeEnabled();
});

test('evidence photos load from the server root, not under /api',async({page})=>{
  const paths=[];
  page.on('request',request=>{ if(request.url().includes('/uploads/')) paths.push(new URL(request.url()).pathname); });
  await session(page,'Ketua Pengawal',async(route,url)=>{
    if(url.pathname!=='/api/reports/7') return false;
    await route.fulfill({json:{report:{id_laporan:7,tajuk_laporan:'Evidence',status_laporan:'Diluluskan',kandungan_laporan:'x',lampiran_fail:'["/uploads/proof.png"]'},checklist:[],actions:[],reviews:[]}});return true;
  });
  await page.goto('/semakan?report=7');
  await expect.poll(()=>paths.length).toBeGreaterThan(0);
  expect(paths.every(path=>path==='/uploads/proof.png')).toBe(true);
});

test('a double tap on submit sends one report',async({page})=>{
  let posts=0;
  await session(page,'Pengawal Keselamatan',async(route,url)=>{
    if(url.pathname==='/api/meta'){await route.fulfill({json:{posts:[{id_pos:1,nama_pos:'Pos A'}],guards:[],roles:[],categories:[],checklist:[]}});return true;}
    if(url.pathname==='/api/reports'&&route.request().method()==='POST'){posts++;await new Promise(resolve=>setTimeout(resolve,300));await route.fulfill({status:201,json:{report:{id_laporan:9}}});return true;}
    return false;
  });
  await page.goto('/laporan');
  await page.getByRole('combobox',{name:'Pos kawalan',exact:true}).selectOption('1');
  await page.getByLabel('Kandungan laporan (wajib)',{exact:true}).fill('Rondaan selesai');
  await page.getByLabel('Tajuk laporan (wajib)',{exact:true}).fill('Rondaan');
  await page.getByRole('button',{name:'Hantar laporan',exact:true}).evaluate(button=>{button.click();button.click();});
  await expect(page.getByText('Laporan berjaya disimpan.',{exact:false})).toBeVisible();
  expect(posts).toBe(1);
});
