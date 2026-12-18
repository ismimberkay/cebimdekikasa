const { test, expect, TODAY, seed, open, toast } = require('./helpers');

test('Y12 theme toggle keeps privacy-active class and blur; openDetails stays blocked', async ({ page, errors }) => {
  const expense = { id: 1201, merchant: 'Migros', amount: 25000, method: 'Nakit', category: 'Market', isoDate: TODAY, date: '18.12.2026', isCredit: false };
  await seed(page, { privacy_mode: 'true', dark_mode: 'false', exp_logs: [expense] });
  await open(page, 'index');
  const body = page.locator('body');
  await expect(body).toHaveClass(/privacy-active/);

  await page.click('#theme-btn');
  await expect(body).toHaveClass(/dark-theme/);
  await expect(body).toHaveClass(/privacy-active/);
  const filter = await page.locator('#grand-total').evaluate((el) => getComputedStyle(el).filter);
  expect(filter).toContain('blur');

  await page.click('#theme-btn');
  await expect(body).not.toHaveClass(/dark-theme/);
  await expect(body).toHaveClass(/privacy-active/);

  await page.evaluate((id) => openDetails(id), expense.id);
  await expect(toast(page, 'Gizlilik Modu')).toBeVisible();
  await expect(page.locator('#app-modal')).not.toHaveClass(/active/);
  expect(errors.app).toEqual([]);
});

test('Y12 dark theme on load keeps privacy-active class', async ({ page }) => {
  await seed(page, { privacy_mode: 'true', dark_mode: 'true' });
  await open(page, 'credit');
  await expect(page.locator('body')).toHaveClass(/dark-theme/);
  await expect(page.locator('body')).toHaveClass(/privacy-active/);
});
