import { test, expect } from '@playwright/test';

// Fixed Malaysian clock; 2026-12-28 is a Monday (Isnin). All API calls are intercepted.
const duty = (tarikh_tugas, masa_mula, masa_tamat, syif = 'Pagi', id_jadual = 1) => ({
  id_jadual, id_pos: 1, nama_pos: 'Pos Lobi', tarikh_tugas, syif, masa_mula: `${masa_mula}:00`, masa_tamat: `${masa_tamat}:00`,
});
const report = (tarikh_laporan, masa_laporan) => ({ id_laporan: 5, id_pos: 1, nama_pos: 'Pos Lobi', tajuk_laporan: 'Rondaan', status_laporan: 'Dihantar', tahap_risiko: 'Low', tarikh_laporan, masa_laporan });

async function open(page, { at, duties = [], reports = [] }) {
  const state = { reports: [...reports], posts: 0 };
  await page.clock.install({ time: new Date(`${at}+08:00`) });
  await page.addInitScript(() => { localStorage.setItem('token', 'synthetic-token'); localStorage.setItem('penjaga_user', JSON.stringify({ id_pengguna: 1, nama_peranan: 'Pengawal Keselamatan', nama_penuh: 'Test Guard' })); });
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/meta') return route.fulfill({ json: { posts: [{ id_pos: 1, nama_pos: 'Pos Lobi' }], guards: [], checklist: [], categories: [] } });
    if (path === '/api/jadual/my-schedule') return route.fulfill({ json: duties });
    if (path === '/api/reports' && route.request().method() === 'POST') {
      state.posts++;
      state.reports.unshift(report('2026-12-28', '16:30:00'));
      return route.fulfill({ status: 201, json: { report: { id_laporan: 5 } } });
    }
    if (path === '/api/reports') return route.fulfill({ json: { data: state.reports, meta: { totalPages: 1 } } });
    return route.fulfill({ json: [] });
  });
  await page.goto('/laporan');
  const panel = page.getByRole('region', { name: 'Hari dan tempoh laporan' });
  await expect(panel).toBeVisible();
  return { panel, state };
}

test('before the deadline: day, duty, deadline with time left and the next duty', async ({ page }) => {
  const { panel } = await open(page, { at: '2026-12-28T10:00:00', duties: [duty('2026-12-28', '08:00', '16:00'), duty('2026-12-30', '08:00', '16:00', 'Pagi', 2)] });
  await expect(panel).toContainText('Hari ini: Isnin, 28 Disember 2026');
  await expect(panel).toContainText('Tugas anda: Pos Lobi · Syif Pagi · 08:00–16:00');
  await expect(panel).toContainText('Hantar sebelum: Isnin, 28 Disember 2026, 4:00 petang');
  await expect(panel).toContainText('Baki masa: 6 jam');
  await expect(panel).toContainText('Tugasan seterusnya: Rabu, 30 Disember 2026');
  await expect(panel.getByRole('status')).toHaveText('Laporan untuk tugasan ini belum dihantar.');
  await expect(page.getByRole('definition').filter({ hasText: 'Isnin, 28 Disember 2026, 4:00 petang' })).toHaveCount(1);
  await page.clock.fastForward('05:00');
  await expect(panel).toContainText(/Baki masa: 5 jam 5[45] minit/);
});

test('last hour: a written warning, not only a colour', async ({ page }) => {
  const { panel } = await open(page, { at: '2026-12-28T15:20:00', duties: [duty('2026-12-28', '08:00', '16:00')]   await expect(page.getByText('tidak sepadan dengan masa')).toHaveCount(0);
});
  await expect(panel.getByRole('status')).toHaveText('Amaran: kurang 1 jam lagi. Hantar laporan sebelum tugasan tamat.');
  await expect(panel.getByRole('status').locator('svg')).toHaveCount(1);
  await expect(panel).toContainText('Baki masa: 40 minit');
});

test('past the deadline a late report still goes through, then shows as sent', async ({ page }) => {
  const { panel, state } = await open(page, { at: '2026-12-28T16:30:00', duties: [duty('2026-12-28', '08:00', '16:00')] });
  await expect(panel.getByRole('status')).toHaveText('Tempoh hantar telah tamat. Hantar laporan sekarang juga; laporan akan ditanda lewat.');
  await expect(panel).not.toContainText('Baki masa');
  await page.getByLabel('Kandungan laporan (wajib)', { exact: true }).fill('Rondaan selesai');
  await page.getByLabel('Tajuk laporan (wajib)', { exact: true }).fill('Rondaan');
  await page.getByRole('button', { name: 'Hantar laporan', exact: true }).click();
  await expect.poll(() => state.posts).toBe(1);
  await expect(panel.getByRole('status')).toHaveText('Laporan untuk tugasan ini sudah dihantar pada Isnin, 28 Disember 2026, jam 16:30.');
});

test('sent: no countdown', async ({ page }) => {
  const { panel } = await open(page, { at: '2026-12-28T15:30:00', duties: [duty('2026-12-28', '08:00', '16:00')], reports: [report('2026-12-28', '09:05:00')] });
  await expect(panel.getByRole('status')).toContainText('sudah dihantar');
  await expect(panel).not.toContainText('Hantar sebelum');
});

test('no duty today: says so and shows no deadline', async ({ page }) => {
  const { panel } = await open(page, { at: '2026-12-28T10:00:00', duties: [duty('2026-12-29', '08:00', '16:00')] });
  await expect(panel.getByRole('status')).toHaveText('Tiada tugasan direkod untuk anda hari ini. Laporan hari ini belum dihantar.');
  await expect(panel).not.toContainText('Hantar sebelum');
  await expect(panel).toContainText('Tugasan seterusnya: Selasa, 29 Disember 2026');
});

test('night duty after midnight is still the current duty, due this morning', async ({ page }) => {
  const night = duty('2026-12-27', '23:00', '08:00', 'Malam');
  const { panel } = await open(page, { at: '2026-12-28T00:30:00', duties: [night] });
  await expect(panel).toContainText('(bermula Ahad, 27 Disember 2026)');
  await expect(panel).toContainText('Hantar sebelum: Isnin, 28 Disember 2026, 8:00 pagi');
  await expect(panel).toContainText('mungkin dipaparkan sebagai');
  await expect(panel).not.toContainText('Tiada tugasan direkod untuk anda');
});

test('a night report sent before midnight counts for the same duty', async ({ page }) => {
  const { panel } = await open(page, { at: '2026-12-28T00:30:00', duties: [duty('2026-12-27', '23:00', '08:00', 'Malam')], reports: [report('2026-12-27', '23:40:00')] });
  await expect(panel.getByRole('status')).toContainText('sudah dihantar pada Ahad, 27 Disember 2026');
});

test('two duties in one day: the current one, then the next one', async ({ page }) => {
  const { panel } = await open(page, { at: '2026-12-28T09:00:00', duties: [duty('2026-12-28', '07:00', '11:00'), duty('2026-12-28', '15:00', '23:00', 'Petang', 2)], reports: [report('2026-12-28', '08:00:00')] });
  await expect(panel.getByRole('status')).toContainText('sudah dihantar');
  // The app signs out after 30 idle minutes; drop the activity stamp before jumping three hours.
  await page.evaluate(() => localStorage.removeItem('penjaga_last_activity'));
  await page.clock.fastForward('03:00:00');
  await expect(panel).toContainText('Hantar sebelum: Isnin, 28 Disember 2026, 11:00 malam');
  await expect(panel.getByRole('status')).toHaveText('Laporan untuk tugasan ini belum dihantar.');
});

test('the day and date follow the clock past midnight, and history rows name the day', async ({ page }) => {
  const { panel } = await open(page, { at: '2026-12-28T23:59:00', reports: [report('2026-12-27', '10:00:00')] });
  await expect(panel).toContainText('Hari ini: Isnin, 28 Disember 2026');
  await page.clock.fastForward('02:00');
  await expect(panel).toContainText('Hari ini: Selasa, 29 Disember 2026');
  await page.getByRole('button', { name: 'Laporan saya', exact: true }).click();
  await expect(page.getByText('Ahad, 27 Disember 2026', { exact: true })).toBeVisible();
});

test('only a report the server marks late gets the Lewat badge', async ({ page }) => {
  await open(page, { at: '2026-12-28T10:00:00', reports: [
    { ...report('2026-12-27', '18:00:00'), id_laporan: 1, tajuk_laporan: 'Hantar lewat', lewat: true },
    { ...report('2026-12-26', '10:00:00'), id_laporan: 2, tajuk_laporan: 'Hantar awal', lewat: false },
    { ...report('2026-12-25', '10:00:00'), id_laporan: 3, tajuk_laporan: 'Rekod lama' },
  ] });
  await page.getByRole('button', { name: 'Laporan saya', exact: true }).click();
  await expect(page.getByText('Hantar lewat', { exact: true })).toBeVisible();
  await expect(page.getByText('Lewat', { exact: true })).toHaveCount(1);
});
