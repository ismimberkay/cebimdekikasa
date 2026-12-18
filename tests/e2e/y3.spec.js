const { test, expect, seed, open, readLS, backupFile, restoreAndWaitReload } = require('./helpers');

const mkExpenses = (...amounts) => amounts.map((amount, i) => ({
  id: 100 + i, merchant: `Kayit${i}`, amount, method: 'Nakit', category: 'Market', isoDate: '2026-12-0' + (i + 1), date: `0${i + 1}.12.2026`
}));
const existing = [{ id: 1, merchant: 'MEVCUT', amount: 777, method: 'Nakit', category: 'Market', isoDate: '2026-12-10', date: '10.12.2026' }];
const amounts = async (page) => (await readLS(page, 'exp_logs')).map((x) => x.amount);

test.beforeEach(async ({ page }) => {
  await seed(page, { exp_logs: existing });
  await open(page, 'settings');
});

test('Y3 (a) versionless backup with 5+ large integer kuruş values loads without x100 and without prompt', async ({ page }) => {
  await restoreAndWaitReload(page, { expenses: mkExpenses(150000, 250000, 400000, 800000, 1200000), cards: [] });
  expect(await amounts(page)).toEqual([150000, 250000, 400000, 800000, 1200000]);
  expect(await readLS(page, 'exp_data_version')).toBe(2);
});

test('Y3 (b) versionless backup with decimal TL values is converted x100 automatically', async ({ page }) => {
  await restoreAndWaitReload(page, { expenses: mkExpenses(12.5, 99.9, 150.75), cards: [] });
  expect(await amounts(page)).toEqual([1250, 9990, 15075]);
  expect(await readLS(page, 'exp_data_version')).toBe(2);
});

test('Y3 (c) ambiguous versionless backup shows "Tutar Birimi" modal; Vazgeç changes nothing', async ({ page }) => {
  await page.setInputFiles('#restore-file-input', backupFile({ expenses: mkExpenses(150, 2500, 80), cards: [] }));
  await expect(page.locator('#modal-title')).toHaveText('Tutar Birimi');
  await expect(page.locator('#modal-actions button')).toHaveText(['Vazgeç', 'TL', 'Kuruş']);
  await page.locator('#modal-actions button', { hasText: 'Vazgeç' }).click();
  await expect(page.locator('#app-modal')).not.toHaveClass(/active/);
  await page.waitForTimeout(2000);
  expect(await amounts(page)).toEqual([777]);
  expect(await readLS(page, 'exp_data_version')).toBe(2);
});

test('Y3 (c) ambiguous backup -> TL converts x100', async ({ page }) => {
  const loaded = page.waitForEvent('load', { timeout: 10000 });
  await page.setInputFiles('#restore-file-input', backupFile({ expenses: mkExpenses(150, 2500, 80), cards: [] }));
  await expect(page.locator('#modal-title')).toHaveText('Tutar Birimi');
  await page.locator('#modal-actions button', { hasText: /^TL$/ }).click();
  await loaded;
  await page.waitForTimeout(500);
  expect(await amounts(page)).toEqual([15000, 250000, 8000]);
  expect(await readLS(page, 'exp_data_version')).toBe(2);
});

test('Y3 (c) ambiguous backup -> Kuruş keeps values', async ({ page }) => {
  const loaded = page.waitForEvent('load', { timeout: 10000 });
  await page.setInputFiles('#restore-file-input', backupFile({ expenses: mkExpenses(150, 2500, 80), cards: [] }));
  await expect(page.locator('#modal-title')).toHaveText('Tutar Birimi');
  await page.locator('#modal-actions button', { hasText: 'Kuruş' }).click();
  await loaded;
  await page.waitForTimeout(500);
  expect(await amounts(page)).toEqual([150, 2500, 80]);
});

test('Y3 (d) backup with dataVersion 2 loads as-is without prompt', async ({ page }) => {
  await restoreAndWaitReload(page, { expenses: mkExpenses(150, 2500, 80), cards: [], dataVersion: 2 });
  expect(await amounts(page)).toEqual([150, 2500, 80]);
});

test('Y3 (e) backup with dataVersion 1 is converted x100', async ({ page }) => {
  await restoreAndWaitReload(page, { expenses: mkExpenses(150, 2500, 80), cards: [], dataVersion: 1 });
  expect(await amounts(page)).toEqual([15000, 250000, 8000]);
});

test('Y3 / D-1 kurus backup with single decimal asks instead of silently multiplying x100', async ({ page }) => {
  await page.setInputFiles('#restore-file-input', backupFile({ expenses: mkExpenses(1500000, 4500.4, 3000), cards: [] }));
  await expect(page.locator('#modal-title')).toHaveText('Tutar Birimi');
  await page.locator('#modal-actions button', { hasText: 'Vazgeç' }).click();
  await expect(page.locator('#app-modal')).not.toHaveClass(/active/);
  expect(await amounts(page)).toEqual([777]);
});

test('Y3 / D-1 fewer than 5 integer records asks instead of guessing kurus', async ({ page }) => {
  await page.setInputFiles('#restore-file-input', backupFile({ expenses: mkExpenses(150000, 250000, 1200000), cards: [] }));
  await expect(page.locator('#modal-title')).toHaveText('Tutar Birimi');
  await page.locator('#modal-actions button', { hasText: 'Vazgeç' }).click();
  expect(await amounts(page)).toEqual([777]);
});

test('Y3 / D-2 pressing Enter on the "Tutar Birimi" modal does not pick TL or reload', async ({ page }) => {
  await page.setInputFiles('#restore-file-input', backupFile({ expenses: mkExpenses(150, 2500, 80), cards: [] }));
  await expect(page.locator('#modal-title')).toHaveText('Tutar Birimi');
  let reloaded = false;
  page.on('load', () => { reloaded = true; });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
  expect(reloaded).toBe(false);
  await expect(page.locator('#app-modal')).toHaveClass(/active/);
  expect(await amounts(page)).toEqual([777]);
});

test('Y3 / N-5 after Vazgeç, selecting the same file again re-opens the "Tutar Birimi" modal', async ({ page }) => {
  const file = backupFile({ expenses: mkExpenses(150, 2500, 80), cards: [] }, 'same.json');
  await page.setInputFiles('#restore-file-input', file);
  await expect(page.locator('#modal-title')).toHaveText('Tutar Birimi');
  await page.locator('#modal-actions button', { hasText: 'Vazgeç' }).click();
  await expect(page.locator('#app-modal')).not.toHaveClass(/active/);

  await page.setInputFiles('#restore-file-input', file);
  await expect(page.locator('#modal-title')).toHaveText('Tutar Birimi');
});
