import { test, expect } from '@playwright/test';

const guide = { id_panduan: 1, slug: 'tulis-laporan', tajuk: 'Tulis laporan harian', kategori: 'Laporan Harian', peranan: ['Pengawal Keselamatan'], diutamakan: true, diterbitkan: true, susunan: 1, tarikh_dicipta: '2026-12-01', tarikh_kemaskini: '2026-12-01', maklum_balas: null, kandungan: { penerangan: 'Rekod kejadian.', langkah: ['Tekan Hantar laporan.'], berkaitan: [], imej: [] } };

test('help centre: search, guide, contextual link and a walkthrough that submits nothing', async ({ page }) => {
  const writes = [];
  await page.addInitScript(() => {
    localStorage.setItem('token', 'x');
    localStorage.setItem('penjaga_last_activity', String(Date.now()));
    localStorage.setItem('penjaga_user', JSON.stringify({ id_pengguna: 3, nama_penuh: 'Ujian', nama_peranan: 'Pengawal Keselamatan' }));
  });
  await page.route('http://127.0.0.1:3098/api/**', route => {
    const url = new URL(route.request().url());
    if (route.request().method() !== 'GET') writes.push(url.pathname);
    if (url.pathname === '/api/panduan') return route.fulfill({ json: [guide] });
    if (url.pathname === '/api/meta') return route.fulfill({ json: { posts: [], categories: [], checklist: [] } });
    if (url.pathname === '/api/reports') return route.fulfill({ json: { data: [], meta: {} } });
    return route.fulfill({ json: url.pathname.includes('unread') ? { unread: 0 } : [] });
  });

  await page.goto('/laporan');
  await page.getByRole('link', { name: 'Cara guna halaman ini' }).click();
  await expect(page.getByRole('heading', { name: 'Tulis laporan harian' })).toBeVisible();
  await page.getByRole('button', { name: 'Mulakan panduan interaktif' }).click();
  const card = page.getByRole('dialog', { name: 'Panduan langkah demi langkah' });
  await expect(card).toContainText('Langkah 1 daripada 5');
  await expect(page.getByTestId('tour-highlight')).toBeVisible();
  await card.getByRole('button', { name: 'Seterusnya' }).click();
  await card.getByRole('button', { name: 'Kembali' }).click();
  await expect(card).toContainText('Langkah 1 daripada 5');
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);

  await page.goto('/panduan');
  await page.getByLabel('Cari panduan').fill('hantar');
  await expect(page.getByRole('status').filter({ hasText: '1 panduan ditemui.' })).toBeVisible();
  await page.getByLabel('Cari panduan').fill('zzzz');
  await expect(page.getByText('Tiada padanan')).toBeVisible();
  expect(writes).toEqual([]);
});

// Every walkthrough must find its targets, and the duty flow must only offer the role's own work.
const ROLES = {
  'Pengawal Keselamatan': ['utama-pengawal', 'notifikasi', 'kata-laluan'],
  'Ketua Pengawal': ['ringkasan'],
  'Pentadbir Sistem': ['ringkasan', 'pos-kawalan', 'rekod-aktiviti'],
};

for (const [role, tours] of Object.entries(ROLES)) {
  test(`duty flow and new walkthroughs: ${role}`, async ({ page }) => {
    const writes = [];
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(name => {
      localStorage.setItem('token', 'x');
      localStorage.setItem('penjaga_last_activity', String(Date.now()));
      localStorage.setItem('penjaga_user', JSON.stringify({ id_pengguna: 3, nama_penuh: 'Ujian', nama_peranan: name }));
    }, role);
    await page.route('http://127.0.0.1:3098/api/**', route => {
      const url = new URL(route.request().url());
      if (route.request().method() !== 'GET') writes.push(url.pathname);
      if (url.pathname === '/api/panduan') return route.fulfill({ json: tours.map((slug, index) => ({ ...guide, id_panduan: index, slug, tajuk: slug, peranan: [role] })) });
      if (url.pathname === '/api/meta') return route.fulfill({ json: { posts: [], categories: [], checklist: [], roles: [] } });
      if (url.pathname === '/api/dashboard') return route.fulfill({ json: { cards: {}, priority: {}, latest: [] } });
      if (url.pathname === '/api/dashboard/guard') return route.fulfill({ json: { today: {}, duty: [] } });
      if (url.pathname === '/api/audit') return route.fulfill({ json: { data: [], meta: {} } });
      return route.fulfill({ json: url.pathname.includes('unread') ? { unread: 0 } : [] });
    });

    await page.goto('/panduan');
    await expect(page.getByText(`Tanggungjawab ${role}`)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Buka halaman: Daftarkan pengguna' })).toHaveCount(role === 'Pentadbir Sistem' ? 1 : 0);

    for (const slug of tours) {
      await page.goto('/panduan');
      await page.getByRole('button', { name: new RegExp(`^${slug} \\d+ langkah`) }).click();
      const card = page.getByRole('dialog', { name: 'Panduan langkah demi langkah' });
      for (let step = 0; !(await card.getByText('Tamat', { exact: true }).count()); step += 1) {
        await expect(page.getByTestId('tour-highlight'), `${slug} step ${step + 1}`).toBeVisible();
        if (step === 0) await page.keyboard.press('ArrowRight');
        else await card.getByRole('button', { name: /^(Seterusnya|Selesai)$/ }).click();
      }
    }
    expect(writes).toEqual([]);
    expect(errors).toEqual([]);
  });
}
