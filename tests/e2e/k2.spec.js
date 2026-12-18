const { test, expect, CARD, seed, open, readLS, toast } = require('./helpers');

async function fillStorage(page) {
  return page.evaluate(() => {
    let i = 0;
    let size = 1024 * 1024;
    while (size >= 8) {
      try {
        localStorage.setItem(`__filler_${i++}`, 'x'.repeat(size));
      } catch (e) {
        size = Math.floor(size / 2);
      }
    }
    return i;
  });
}

async function clearFiller(page) {
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('__filler_')).forEach((k) => localStorage.removeItem(k)));
}

test.describe('K2 quota full', () => {
  test('K2 saveData failure shows "Kayıt Hatası" toast, no uncaught error (existing merchant)', async ({ page, errors }) => {
    await seed(page, { exp_merchants: ['Migros'] });
    await open(page, 'index');
    await fillStorage(page);
    await page.fill('#exp-merchant', 'Migros');
    await page.fill('#exp-amount', '50');
    await page.click('#add-btn');
    await expect(toast(page, 'Kayıt Hatası')).toBeVisible();
    await clearFiller(page);
    expect(errors.app.filter((e) => e.startsWith('pageerror'))).toEqual([]);
  });

  test('K2 saveData failure with a NEW merchant name also shows "Kayıt Hatası" (no uncaught QuotaExceededError)', async ({ page, errors }) => {
    test.fail(true, 'KNOWN BUG: saveMerchant() calls localStorage.setItem outside try/catch before saveData()');
    await seed(page, { exp_merchants: ['Migros'] });
    await open(page, 'index');
    await fillStorage(page);
    await page.fill('#exp-merchant', 'Yeni Market Adı Uzun');
    await page.fill('#exp-amount', '50');
    await page.click('#add-btn');
    await page.waitForTimeout(800);
    const pageErrors = errors.app.filter((e) => e.startsWith('pageerror'));
    const errorToast = await toast(page, 'Kayıt Hatası').count();
    await clearFiller(page);
    expect(pageErrors).toEqual([]);
    expect(errorToast).toBeGreaterThan(0);
  });

  test('D-4 / K2 when save fails, success toast is not shown and form is not cleared', async ({ page }) => {
    await seed(page, { exp_merchants: ['Migros'] });
    await open(page, 'index');
    await fillStorage(page);
    await page.fill('#exp-merchant', 'Migros');
    await page.fill('#exp-amount', '50');
    await page.click('#add-btn');
    await expect(toast(page, 'Kayıt Hatası')).toBeVisible();
    const successCount = await toast(page, 'Başarılı').count();
    const amountAfter = await page.inputValue('#exp-amount');
    await clearFiller(page);
    expect(successCount).toBe(0);
    expect(amountAfter).toBe('50');
  });
});

test.describe('K2 stale file handle in IndexedDB', () => {
  const fileData = {
    expenses: [{ id: 1, merchant: 'ESKI_DOSYA', amount: 100, method: 'Nakit', category: 'Market', isoDate: '2026-01-01', date: '01.01.2026' }],
    cards: [], balanceLogs: [], dataVersion: 2, lastSync: '2026-01-01T00:00:00.000Z'
  };

  test.beforeEach(async ({ page }) => {
    await page.addInitScript((data) => {
      window.__fsWrites = [];
      const handle = {
        kind: 'file',
        name: '01.01.2026 tarihli Cebimdeki Kasa.json',
        queryPermission: async () => 'granted',
        requestPermission: async () => 'granted',
        getFile: async () => new File([JSON.stringify(data)], '01.01.2026 tarihli Cebimdeki Kasa.json', { type: 'application/json' }),
        createWritable: async () => ({ write: async (d) => { window.__fsWrites.push(String(d)); }, close: async () => {} })
      };
      const origGet = IDBObjectStore.prototype.get;
      IDBObjectStore.prototype.get = function (key) {
        if (key === 'db_handle') {
          const req = { result: handle, error: null, onsuccess: null, onerror: null };
          setTimeout(() => req.onsuccess && req.onsuccess({ target: req }), 0);
          return req;
        }
        return origGet.call(this, key);
      };
    }, fileData);
  });

  test('K2 opening the app does not roll localStorage back to file contents', async ({ page, errors }) => {
    await seed(page, {
      exp_logs: [{ id: 2, merchant: 'YENI_YEREL', amount: 5000, method: 'Nakit', category: 'Market', isoDate: '2026-12-10', date: '10.12.2026' }],
      exp_merchants: ['Migros']
    });
    await open(page, 'index');
    await page.waitForTimeout(800);
    const logs = await readLS(page, 'exp_logs');
    expect(logs.map((x) => x.merchant)).toEqual(['YENI_YEREL']);
    const stateMerchants = await page.evaluate(() => state.expenses.map((x) => x.merchant));
    expect(stateMerchants).toEqual(['YENI_YEREL']);
    expect(errors.app).toEqual([]);
  });

  test('K2 saving writes local state to the file (local -> file)', async ({ page }) => {
    await seed(page, {
      exp_logs: [{ id: 2, merchant: 'YENI_YEREL', amount: 5000, method: 'Nakit', category: 'Market', isoDate: '2026-12-10', date: '10.12.2026' }],
      exp_merchants: ['Migros']
    });
    await open(page, 'index');
    await page.fill('#exp-merchant', 'Migros');
    await page.fill('#exp-amount', '25');
    await page.click('#add-btn');
    await page.waitForFunction(() => window.__fsWrites.length > 0);
    const written = JSON.parse(await page.evaluate(() => window.__fsWrites[window.__fsWrites.length - 1]));
    expect(written.expenses.map((x) => x.merchant).sort()).toEqual(['Migros', 'YENI_YEREL']);
    expect(written.dataVersion).toBe(2);
  });
});

test('K2 settings "Yedek Dosyası Seç" opens the restore file input', async ({ page }) => {
  await seed(page, { exp_cards: [CARD] });
  await open(page, 'settings');
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 5000 }),
    page.getByRole('button', { name: /Yedek Dosyası Seç/ }).click()
  ]);
  expect(await chooser.element().getAttribute('id')).toBe('restore-file-input');
});
