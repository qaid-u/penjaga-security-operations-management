import { test, expect } from '@playwright/test';

const report = { id_laporan: 42, tajuk_laporan: 'Rondaan malam', kandungan_laporan: 'Tiada kejadian.', nama_pos: 'Pos Utama', nama_penuh: 'Ahmad bin Ali', syif: 'Malam', tarikh_laporan: '2026-10-29', masa_laporan: '08:30:00', status_laporan: 'Dihantar', tahap_risiko: 'Low', ada_tugasan: true };

async function open(page, fields) {
  const row = { ...report, ...fields };
  await page.addInitScript(() => {
    localStorage.setItem('token', 'synthetic-late');
    localStorage.setItem('penjaga_user', JSON.stringify({ id_pengguna: 1, nama_penuh: 'Test User', nama_peranan: 'Pentadbir Sistem' }));
  });
  await page.route(url => url.pathname.startsWith('/api/'), route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/api/reports/42') return route.fulfill({ json: { report: row, analysis: null, analysisJob: { status: 'completed' }, checklist: [], reviews: [], actions: [] } });
    if (pathname === '/api/reports/42/analysis') return route.fulfill({ json: { analysis: null, job: { status: 'completed' } } });
    if (pathname === '/api/reports') return route.fulfill({ json: { data: [row], filters: { posts: [] }, meta: { total: 1, totalPages: 1 } } });
    if (pathname === '/api/meta') return route.fulfill({ json: { posts: [], guards: [], categories: [], checklist: [] } });
    return route.fulfill({ json: pathname.endsWith('unread-count') ? { unread: 0 } : [] });
  });
  await page.goto('/semakan');
  const item = page.getByRole('article').filter({ hasText: 'Rondaan malam' });
  await expect(item).toBeVisible();
  return item;
}

test('a late report is marked in the review list and the opened report', async ({ page }) => {
  const item = await open(page, { lewat: true, tarikh_akhir_hantar: '2026-10-29T08:00:00' });
  await expect(item.getByText('Lewat', { exact: true })).toBeVisible();
  await item.getByRole('button', { name: 'Detail' }).click();
  const paper = page.getByRole('article', { name: 'Laporan harian 42' });
  await expect(paper.getByText('Lewat', { exact: true })).toBeVisible();
  await expect(paper.getByRole('row', { name: /Tarikh akhir hantar/ })).toContainText(/29 Oktober 2026.*8:00/);
  await page.emulateMedia({ media: 'print' });
  await expect(paper.getByText('Lewat', { exact: true })).toBeVisible();
});

for (const [name, fields] of [['on time', { lewat: false, tarikh_akhir_hantar: null }], ['without the fields', {}]]) {
  test(`a report ${name} shows no late mark`, async ({ page }) => {
    const item = await open(page, fields);
    await expect(item.getByText('Lewat', { exact: true })).toHaveCount(0);
    await item.getByRole('button', { name: 'Detail' }).click();
    const paper = page.getByRole('article', { name: 'Laporan harian 42' });
    await expect(paper).toBeVisible();
    await expect(paper.getByText('Lewat', { exact: true })).toHaveCount(0);
    await expect(paper.getByText('Tarikh akhir hantar')).toHaveCount(0);
  });
}
