import { test, expect } from '@playwright/test';

// Set REPORT_SHOTS to a directory to keep screenshots and the PDF for a visual check.
const out = process.env.REPORT_SHOTS;
const paragraph = 'Pengawal membuat rondaan di sekitar bangunan dan memeriksa pintu, tingkap serta lampu kecemasan. Tiada orang tidak dikenali dilihat.';
const report = { id_laporan: 42, tajuk_laporan: 'Pemeriksaan pintu masuk utama', kandungan_laporan: Array.from({ length: 40 }, (_, i) => `${i + 1}. ${paragraph}`).join('\n'), kata_kunci_dikesan: ['pintu'], nama_pos: 'Pos Pintu Utama', nama_penuh: 'Ahmad bin Ali', syif: 'Pagi', tarikh_laporan: '2026-10-29', masa_laporan: '09:30', tahap_risiko: 'High', kategori_dikesan: 'Kerosakan Aset', status_laporan: 'Diluluskan', perlu_tindakan_susulan: true, ada_tugasan: false, lampiran_fail: ['uploads/bukti.png'] };
const detail = {
  report, analysis: null, analysisJob: { status: 'completed' },
  checklist: Array.from({ length: 30 }, (_, i) => ({ id_jawapan: i + 1, nama_checklist: `Pemeriksaan kawasan ${i + 1}`, jawapan: i % 3 ? 'Ya' : 'Tidak', catatan: i % 3 ? null : 'Kunci perlu dibaiki oleh pihak penyelenggaraan' })),
  reviews: [{ id_pengesahan: 1, status_pengesahan: 'Diluluskan', catatan_pengesahan: 'Sila baiki kunci.', nama_penuh: 'Ketua Contoh', tarikh_pengesahan: '2026-10-29T10:00:00Z' }],
  actions: [{ id_tindakan: 1, tahap_keutamaan: 'High', status_tindakan: 'Baru', tindakan_diambil: 'Baiki kunci pintu utama', pegawai_bertanggungjawab: 'Penyelia' }],
};

async function open(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    localStorage.setItem('token', 'synthetic-report');
    localStorage.setItem('penjaga_user', JSON.stringify({ id_pengguna: 1, nama_penuh: 'Test User', nama_peranan: 'Pentadbir Sistem' }));
    window.print = () => { window.dispatchEvent(new Event('beforeprint')); window.printedTitle = document.title; window.dispatchEvent(new Event('afterprint')); };
  });
  await page.route(url => url.pathname.startsWith('/api/'), route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/api/reports/42') return route.fulfill({ json: detail });
    if (pathname === '/api/reports/42/analysis') return route.fulfill({ json: { analysis: null, job: { status: 'completed' } } });
    if (pathname === '/api/reports') return route.fulfill({ json: { data: [report], filters: { posts: [] }, meta: { total: 1, totalPages: 1 } } });
    if (pathname === '/api/meta') return route.fulfill({ json: { posts: [], guards: [], categories: [], checklist: [] } });
    return route.fulfill({ json: pathname.endsWith('unread-count') ? { unread: 0 } : [] });
  });
  await page.route('**/uploads/**', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240"><rect width="400" height="240" fill="#64748b"/></svg>' }));
  await page.goto('/semakan?report=42');
  const dialog = page.getByRole('dialog', { name: 'Dokumen Laporan #42' });
  await expect(dialog.getByRole('article')).toBeVisible();
  return { dialog, errors };
}

test('an opened report is an A4 document that prints on its own', async ({ page, browserName }) => {
  const { dialog, errors } = await open(page);
  const paper = dialog.getByRole('article', { name: 'Laporan harian 42' });
  await expect(paper.getByRole('heading', { name: 'LAPORAN HARIAN KESELAMATAN' })).toBeVisible();
  for (const text of ['PENJAGA', 'Sistem Pengurusan Operasi Keselamatan', 'No. Laporan: 42', 'Tiada tugasan direkod.']) await expect(paper.getByText(text, { exact: true }).first()).toBeVisible();
  await expect(paper.getByRole('table', { name: 'Butiran laporan' }).getByRole('rowheader')).toHaveText(['Pengawal', 'Pos Kawalan', 'Syif', 'Tarikh / Masa']);
  await expect(paper.getByRole('heading', { level: 4 })).toHaveText(['1. Kandungan Laporan', '2. Analisis', '3. Checklist Pemeriksaan', '4. Sejarah Semakan', '5. Tindakan Susulan']);
  await expect(paper.getByRole('row')).toHaveCount(35);
  await expect(paper.getByRole('img', { name: 'Bukti laporan 1' })).toBeVisible();
  if (out) await page.screenshot({ path: `${out}/report-desktop.png` });

  const title = await page.title();
  await dialog.getByRole('button', { name: 'Simpan PDF / Cetak' }).click();
  expect(await page.evaluate(() => window.printedTitle)).toBe('Laporan-42');
  expect(await page.title()).toBe(title);

  await page.emulateMedia({ media: 'print' });
  await expect(paper).toBeVisible();
  await expect(paper.locator('.report-footer')).toBeVisible();
  for (const selector of ['.workspace-sidebar', '.workspace-topbar', '.report-flow', '.report-actions']) await expect(page.locator(selector).first()).toBeHidden();
  await expect(page.locator('button:visible')).toHaveCount(0);
  // Nothing may stay clipped inside the dialog: the page is as tall as the sheet and starts at its top.
  const layout = await page.evaluate(() => { const box = document.querySelector('.report-paper').getBoundingClientRect(); return { top: box.top + scrollY, height: box.height, scroll: document.documentElement.scrollHeight }; });
  expect(layout.top).toBeLessThan(5);
  expect(layout.scroll).toBeGreaterThanOrEqual(Math.floor(layout.height));
  expect(layout.height).toBeGreaterThan(2000);
  if (browserName === 'chromium') {
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, ...(out && { path: `${out}/report.pdf` }) });
    expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g).length).toBeGreaterThan(1);
  }
  expect(errors).toEqual([]);
});

test('the sheet fits a phone and stays white in dark mode', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const { dialog, errors } = await open(page);
  const paper = dialog.getByRole('article');
  // The dialog scrolls vertically only.
  expect(await paper.evaluate(node => { const scroller = node.closest('.overflow-y-auto'); return scroller.scrollWidth - scroller.clientWidth; })).toBeLessThanOrEqual(0);
  if (out) await page.screenshot({ path: `${out}/report-mobile.png` });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.evaluate(() => document.documentElement.classList.add('dark'));
  await expect(paper).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(paper).toHaveCSS('color', 'rgb(31, 41, 55)');
  if (out) await page.screenshot({ path: `${out}/report-dark.png` });
  expect(errors).toEqual([]);
});
