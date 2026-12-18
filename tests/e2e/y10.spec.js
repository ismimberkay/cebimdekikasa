const { test, expect, CARD, seed, open, readLS, restoreAndWaitReload } = require('./helpers');

test('Y10 "Yedek İndir" turns sync status green immediately and it stays green after reload', async ({ page }) => {
  await seed(page, { exp_cards: [CARD] });
  await open(page, 'settings');
  await expect(page.locator('#sync-status')).toContainText('Yedek Yükle');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Yedek İndir/ }).click()
  ]);
  expect(download.suggestedFilename()).toBe('18.12.2026 tarihli Cebimdeki Kasa.json');
  await expect(page.locator('#sync-status')).toContainText('Yakın zamanda yedeklendi');
  expect(await readLS(page, 'exp_last_sync')).toBeTruthy();

  await page.reload();
  await page.waitForTimeout(500);
  await expect(page.locator('#sync-status')).toContainText('Yakın zamanda yedeklendi');
  const color = await page.locator('#sync-status').evaluate((el) => el.style.color);
  expect(color).toMatch(/46, 204, 113|#2ecc71/);
});

test('Y10 restoring a backup does not count as a backup (status shows "Yedek Yükle")', async ({ page }) => {
  await seed(page, { exp_last_sync: '2026-12-18T08:00:00.000Z' });
  await open(page, 'settings');
  await expect(page.locator('#sync-status')).toContainText('Yakın zamanda yedeklendi');
  await restoreAndWaitReload(page, { expenses: [], cards: [], dataVersion: 2, lastSync: '2026-12-18T09:00:00.000Z' });
  expect(await readLS(page, 'exp_last_sync')).toBeNull();
  await expect(page.locator('#sync-status')).toContainText('Yedek Yükle');
});
