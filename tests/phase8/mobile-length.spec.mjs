import { test, expect } from '@playwright/test';

// Phone pages must stay short, fit 320px, and keep every collapsed control reachable.
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());
const postNames = ['Pos BDARA', 'Pos BDMIM', 'Pos BDMSP', 'Pos Bilik Kawalan CCTV', 'Pos BSI Johor Bahru', 'Pos C1S', 'Pos Dewan Undangan Negeri (DUN)', 'Pos Lif LG Pejabat Menteri Besar Johor', 'Pos Lif LG Pejabat Setiausaha Kerajaan Johor', 'Pos Lobi Utama', 'Pos Pejabat Jurutulis', 'Pos Rumah SS', 'Pos Rumah VIP', 'Pos Tingkat 3 Pejabat Setiausaha Kerajaan Johor', 'Pos Tingkat 4 Belakang Pejabat Menteri Besar Johor', 'Pos Tingkat 4 Hadapan Pejabat Menteri Besar Johor', 'Pos UTC'];
const posts = postNames.map((nama_pos, i) => ({ id_pos: i + 1, nama_pos, nama_bangunan: "Bangunan Dato' Jaafar Muhammad", lokasi: 'Kota Iskandar', waktu_operasi: '24 Jam', status_pos: 'Aktif' }));
const roles = [{ id_peranan: 1, nama_peranan: 'Pentadbir Sistem' }, { id_peranan: 2, nama_peranan: 'Ketua Pengawal' }, { id_peranan: 3, nama_peranan: 'Pengawal Keselamatan' }];
const users = Array.from({ length: 10 }, (_, i) => ({ id_pengguna: i + 1, id_peranan: i ? 3 : 1, nama_penuh: `Muhammad Abdullah bin Rahman ${i + 1}`, nama_pengguna: `abdullah${i + 1}`, emel: `abdullah${i + 1}@penjaga.johor.gov.my`, nama_peranan: roles[i ? 2 : 0].nama_peranan, status_akaun: 'Aktif' }));
const checklist = ['Pintu dan pagar utama dikunci', 'Kamera CCTV berfungsi', 'Lampu kawasan menyala', 'Alat pemadam api berada di tempatnya', 'Rondaan dibuat mengikut jadual', 'Buku log pelawat dikemas kini', 'Peralatan komunikasi berfungsi'].map((nama_checklist, i) => ({ id_checklist: i + 1, nama_checklist }));
const reports = Array.from({ length: 8 }, (_, i) => ({ id_laporan: 40 + i, tajuk_laporan: `Pintu kecemasan tingkat ${i + 1} tidak dapat dikunci`, nama_penuh: 'Muhammad Amir bin Hassan', nama_pos: 'Pos Tingkat 3 Pejabat Setiausaha Kerajaan Johor', tarikh_laporan: today, masa_laporan: '08:15:00', status_laporan: 'Dihantar', tahap_risiko: 'High', lewat: i % 2 === 0, ada_tugasan: i % 3 !== 0 }));
const notifications = Array.from({ length: 9 }, (_, i) => ({ id_notifikasi: i + 1, tajuk_notifikasi: 'Laporan berisiko tinggi diterima', mesej_notifikasi: 'Laporan daripada Pos Lobi Utama memerlukan semakan segera oleh Ketua Pengawal.', tarikh_hantar: new Date().toISOString(), status_bacaan: i < 3 ? 'Belum Dibaca' : 'Dibaca', tahap_keutamaan: 'High', jenis_notifikasi: 'Laporan', id_laporan: 40 + i }));
const series = Array.from({ length: 14 }, (_, i) => ({ date: `2026-10-${String(i + 18).padStart(2, '0')}`, reports: 3 + (i % 5), previous: 2 + (i % 4), high: i % 3, previous_high: i % 2 }));
const dashboard = { cards: { total_laporan: 86, jadual_hari_ini: 14 }, priority: { laporan_menunggu_semakan: 18, laporan_perlu_tindakan: 3, tindakan_terbuka: 7, laporan_kritikal_menunggu: 5, laporan_belum_pasti_menunggu: 2, permintaan_kemaskini_ketua: 1 }, byRisk: [{ name: 'High', value: 22 }, { name: 'Low', value: 58 }], byCategory: [{ name: 'Kerosakan Aset', value: 38 }, { name: 'Rondaan', value: 30 }, { name: 'Lain-lain', value: 18 }], insights: { period: { from: '2026-10-18', to: '2026-10-31', observedTo: '2026-10-31', days: 14 }, current: { total: 86, classified: 80, high: 22, reviewed: 68 }, previous: { total: 64, high: 10 }, comparison: { from: '2026-10-04', to: '2026-10-17', volumeChange: 34.4, riskShareChange: 10.8 }, series, posts: postNames.slice(0, 5).map((name, i) => ({ id_pos: i + 1, name, reports: 23 - i, high: 8 - i, classified: 20 - i })), backlog: [{ age: '0–2 hari', count: 10 }, { age: '3–6 hari', count: 5 }, { age: '7+ hari', count: 3 }] } };
const hotspots = ['POST_DJM_MAIN_LOBBY', 'POST_DJM_CCTV_CONTROL', 'POST_DJM_SS_LEVEL_3', 'POST_DJM_MB_LEVEL_4_FRONT', 'POST_DJM_MB_LEVEL_4_REAR', 'POST_DJM_SS_LIFT_LG', 'POST_DJM_MB_LIFT_LG'];
const overview = { refreshed_at: new Date().toISOString(), totals: { linked_posts: 7, assignments: 1, checked_in: 0, reports: 0, high_critical: 0, open_actions: 0 }, locations: hotspots.map((hotspot_id, i) => ({ id_lokasi: i + 1, hotspot_id, id_pos: i + 1 })) };

const roleNames = { admin: 'Pentadbir Sistem', chief: 'Ketua Pengawal', guard: 'Pengawal Keselamatan' };

async function setup(page, role) {
  const requests = [], errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((nama_peranan) => {
    localStorage.setItem('token', 'synthetic-mobile-length');
    localStorage.setItem('penjaga_user', JSON.stringify({ id_pengguna: 1, nama_penuh: 'Ujian Telefon', nama_peranan }));
  }, roleNames[role]);
  await page.route((url) => url.pathname.startsWith('/api/'), (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.slice(4);
    requests.push({ method: request.method(), path, params: new URL(request.url()).searchParams, body: request.postData() });
    const json = (body) => route.fulfill({ json: body });
    if (request.method() !== 'GET') return json({ report: { id_laporan: 99, tajuk_laporan: 'Ujian' } });
    if (path === '/meta') return json({ roles, posts, guards: [], categories: [], checklist });
    if (path === '/users') return json(users);
    if (path === '/posts') return json(posts);
    if (path === '/dashboard') return json(dashboard);
    if (path === '/notifications/unread-count') return json({ unread: 3 });
    if (path === '/notifications') return json(notifications);
    if (path === '/reports') return json(role === 'chief' ? { data: reports, meta: { total: 8, totalPages: 1 }, filters: { posts: [] } } : { data: [], meta: { totalPages: 1 } });
    if (path === '/jadual/my-schedule') return json([{ id_pos: 14, nama_pos: postNames[13], syif: 'Pagi', tarikh_tugas: today, masa_mula: '00:00:00', masa_tamat: '23:59:00' }]);
    if (path === '/3d/overview') return json(overview);
    if (path === '/3d/filters') return json({ today, posts, categories: [] });
    if (path.startsWith('/3d/locations/')) return json({ linked: false, reason: 'Tiada pautan', period: { date: today, from: today, to: today }, location: { nama_paparan: 'Pos Lobi Utama', kawasan: 'Lobi' }, refreshed_at: new Date().toISOString() });
    if (path === '/3d/incidents') return json({ items: [], total: 0, limit: 20, period: { from: today, to: today }, refreshed_at: new Date().toISOString() });
    return json([]);
  });
  return { requests, errors };
}

const width = (page) => page.evaluate(() => document.documentElement.scrollWidth);

const pages = [
  ['/laporan', 'guard', 2700, '[data-tour="laporan-checklist"] button'],
  ['/pengguna', 'admin', 2000, '[data-tour="pengguna-senarai"] .app-row'],
  ['/pos', 'admin', 2200, '[data-tour="pos-senarai"] .app-row'],
  ['/semakan', 'chief', 1900, '.review-record'],
  ['/notifikasi', 'chief', 1900, '.notification-record'],
  ['/dashboard', 'admin', 2500, '.ds-fold'],
  ['/3d-command-centre', 'admin', 2600, '[aria-label="Analitik operasi"] button:enabled'],
];

for (const [path, role, limit, ready] of pages) {
  test(`${path} stays within ${limit}px on a phone and fits 320px`, async ({ page }, info) => {
    const api = await setup(page, role);
    await page.goto(path);
    await expect(page.locator(ready).first()).toBeAttached();
    await page.waitForLoadState('networkidle');
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    console.log(`height ${path} ${height}`);
    await page.screenshot({ path: info.outputPath('phone.png'), fullPage: true });
    expect.soft(height).toBeLessThanOrEqual(limit);
    expect(await width(page)).toBeLessThanOrEqual(390);
    await page.setViewportSize({ width: 320, height: 700 });
    expect(await page.evaluate(() => [...document.querySelectorAll('main *')].filter((el) => el.getBoundingClientRect().right > 321 && !el.closest('.workspace-tabs, .building-gallery')).slice(0, 6).map((el) => `${el.tagName}.${el.className} ${Math.round(el.getBoundingClientRect().right)}`))).toEqual([]);
    expect(await width(page)).toBeLessThanOrEqual(320);
    expect(api.errors).toEqual([]);
  });
}

test('a checklist note opens, keeps its text and is submitted with the report', async ({ page }) => {
  const api = await setup(page, 'guard');
  await page.goto('/laporan');
  const first = checklist[0].nama_checklist;
  const note = page.getByLabel(`Catatan: ${first}`, { exact: true });
  await expect(page.getByRole('button', { name: `Tambah catatan: ${first}` })).toBeVisible();
  await expect(note).toBeHidden();
  await page.getByRole('button', { name: `Tambah catatan: ${first}` }).click();
  await expect(note).toBeFocused();
  await note.fill('Kunci longgar');
  // Answering Tidak opens the note without being asked.
  await page.getByRole('button', { name: `${checklist[1].nama_checklist}: Tidak`, exact: true }).click();
  await expect(page.getByLabel(`Catatan: ${checklist[1].nama_checklist}`, { exact: true })).toBeVisible();
  for (const item of checklist) await page.getByRole('button', { name: `${item.nama_checklist}: Ya`, exact: true }).click();
  await expect(note).toHaveValue('Kunci longgar');
  const boxes = await page.getByRole('button', { name: new RegExp(`^${first}: `) }).evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().toJSON()));
  expect(new Set(boxes.map((box) => Math.round(box.y))).size).toBe(1);
  expect(Math.round(Math.min(...boxes.map((box) => box.height)))).toBeGreaterThanOrEqual(44);
  await page.getByLabel('Kandungan laporan (wajib)', { exact: true }).fill('Rondaan selesai.');
  await page.getByLabel('Tajuk laporan (wajib)', { exact: true }).fill('Rondaan pagi');
  await page.getByRole('button', { name: 'Hantar laporan', exact: true }).click();
  await expect.poll(() => api.requests.find((r) => r.method === 'POST' && r.path === '/reports')?.body).toContain('Kunci longgar');
});

test('users: add form and row controls open and work', async ({ page }) => {
  const api = await setup(page, 'admin');
  await page.goto('/pengguna');
  const row = page.locator('[data-tour="pengguna-senarai"] .app-row').nth(1);
  await expect(row).toContainText('Pengawal Keselamatan · Aktif');
  await expect(page.getByLabel('Nama penuh', { exact: true })).toBeHidden();
  await expect(row.getByRole('combobox')).toBeHidden();
  const manage = page.getByRole('button', { name: `Urus ${users[1].nama_penuh}`, exact: true });
  await manage.click();
  await expect(manage).toHaveAttribute('aria-expanded', 'true');
  await row.getByRole('combobox').selectOption('2');
  await page.getByRole('dialog').getByRole('button', { name: 'Sahkan' }).click();
  await expect.poll(() => api.requests.find((r) => r.method === 'PATCH')?.path).toBe('/users/2');
  await page.getByRole('button', { name: 'Buka borang' }).click();
  const form = page.locator('#borang-pengguna');
  await form.getByLabel('Peranan').selectOption('3');
  await form.getByLabel('Nama penuh').fill('Pengawal Baharu');
  await form.getByLabel('Nama pengguna').fill('baharu');
  await form.getByLabel('Emel').fill('baharu@contoh.my');
  await form.locator('input[type=password]').fill('Sementara-123456');
  await page.getByRole('button', { name: 'Tambah pengguna', exact: true }).click();
  await expect.poll(() => api.requests.find((r) => r.method === 'POST' && r.path === '/users')?.body).toContain('Pengawal Baharu');
});

test('posts: add form and status control open and work', async ({ page }) => {
  const api = await setup(page, 'admin');
  await page.goto('/pos');
  await expect(page.getByRole('button', { name: 'Buka borang' })).toBeVisible();
  await expect(page.getByLabel('Nama pos', { exact: true })).toBeHidden();
  await page.getByRole('button', { name: `Urus ${postNames[0]}`, exact: true }).click();
  await page.locator('#urus-pos-1').click();
  await expect.poll(() => api.requests.find((r) => r.method === 'PATCH')?.body).toContain('Tidak Aktif');
  await page.getByRole('button', { name: 'Buka borang' }).click();
  await page.getByLabel('Nama pos', { exact: true }).fill('Pos Baharu');
  await page.getByRole('button', { name: 'Simpan pos', exact: true }).click();
  await expect.poll(() => api.requests.find((r) => r.method === 'POST')?.body).toContain('Pos Baharu');
});

test('dashboard sections open with a sized chart and are included when printing', async ({ page }, info) => {
  await setup(page, 'admin');
  await page.goto('/dashboard');
  const category = page.getByRole('button', { name: /^Kategori insiden/ });
  await expect(category).toContainText('Terbanyak: Kerosakan Aset (38)');
  await expect(category).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('link', { name: 'Buka barisan semakan' })).toBeHidden();
  for (const name of [/^Pos dengan laporan/, /^Berapa lama/, /^Kategori insiden/]) await page.getByRole('button', { name }).click();
  await expect(page.getByRole('link', { name: 'Buka barisan semakan' })).toBeVisible();
  const chart = page.locator('.ds-fold').last().locator('.recharts-surface').first();
  expect((await chart.boundingBox()).width).toBeGreaterThan(200);
  await page.screenshot({ path: info.outputPath('phone-open.png'), fullPage: true });
  await category.click();
  await expect(chart).toBeHidden();
  await page.emulateMedia({ media: 'print' });
  await expect(chart).toBeVisible();
});

test('3D data controls start closed, name what is applied and open', async ({ page }) => {
  const api = await setup(page, 'admin');
  await page.goto('/3d-command-centre');
  const toggle = page.getByRole('button', { name: /^Tempoh & penapis/ });
  await expect(toggle).toContainText(today);
  await expect(toggle).toContainText('Semua pos');
  await expect(page.getByLabel('Laporan dari')).toBeHidden();
  await toggle.click();
  await page.getByLabel('Paparan operasi').selectOption('incidents');
  await page.getByLabel('Pos keselamatan bangunan').selectOption('POST_DJM_MAIN_LOBBY');
  await expect(toggle).toContainText('Pos Lobi Utama');
  await expect.poll(() => api.requests.filter((r) => r.path === '/3d/overview').at(-1).params.get('zone')).toBe('POST_DJM_MAIN_LOBBY');
});
