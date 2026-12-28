import { test, expect } from '@playwright/test';

const demoBuild = process.env.VITE_DEMO_LOGIN === 'true';

test('the official login links to the demo site and offers no demo login', async ({ page }) => {
  test.skip(demoBuild, 'official build only');
  await page.goto('/login');
  await expect(page.getByRole('link', { name: 'Cuba demo (data contoh)' })).toHaveAttribute('href', 'https://demo.example/login');
  await expect(page.getByRole('button', { name: 'Ketua', exact: true })).toHaveCount(0);
});

// Run with VITE_DEMO_LOGIN=true.
test('the demo site waits for its server, then logs in with one click', async ({ page }, info) => {
  test.skip(!demoBuild, 'demo build only');
  let ready = false; let sent;
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
  await page.route('http://127.0.0.1:3098/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (path.endsWith('/ready')) return route.fulfill({ status: ready ? 200 : 502, json: {}, headers: cors });
    if (path.endsWith('/auth/login')) { sent = route.request().postDataJSON(); return route.fulfill({ status: 401, json: { message: 'Ujian' }, headers: cors }); }
    return route.fulfill({ json: [], headers: cors });
  });
  await page.goto('/login');
  const chief = page.getByRole('button', { name: 'Ketua', exact: true });
  await expect(chief).toBeDisabled();
  await expect(page.getByText('Menyediakan pelayan demo')).toBeVisible();
  ready = true;
  await expect(chief).toBeEnabled({ timeout: 10000 });
  await page.screenshot({ path: info.outputPath('demo-login.png') });
  await chief.click();
  await expect.poll(() => sent?.username).toBe('ketua.halim');
});
