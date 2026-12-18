const { test, expect, PAGES, seed, open, backupFile } = require('./helpers');

test('O2 settings restore triggers restoreBackup once, one modal, one reload', async ({ page }) => {
  await seed(page);
  await open(page, 'settings');
  await page.evaluate(() => {
    window.__restoreCalls = 0;
    window.__modalTitles = [];
    const orig = window.restoreBackup;
    window.restoreBackup = function (...args) { window.__restoreCalls++; return orig.apply(this, args); };
    new MutationObserver(() => {
      const t = document.getElementById('modal-title');
      if (t && t.textContent) window.__modalTitles.push(t.textContent);
    }).observe(document.getElementById('modal-title'), { childList: true, characterData: true, subtree: true });
  });
  let loads = 0;
  page.on('load', () => { loads++; });
  await page.setInputFiles('#restore-file-input', backupFile({ expenses: [], cards: [], dataVersion: 2 }));
  await expect(page.locator('#modal-title')).toHaveText('Tamamlandı');
  const calls = await page.evaluate(() => window.__restoreCalls);
  const titles = await page.evaluate(() => window.__modalTitles);
  await page.waitForTimeout(4500);
  expect(calls).toBe(1);
  expect(titles.filter((t) => t === 'Tamamlandı')).toHaveLength(1);
  expect(loads).toBe(1);
});

test('D11 every page loads main.js?v=24 and design.css?v=24', async ({ page }) => {
  await seed(page);
  const result = {};
  for (const name of PAGES) {
    const reqs = [];
    const handler = (req) => {
      const u = new URL(req.url());
      if (/\/(main\.js|design\.css)$/.test(u.pathname)) reqs.push(`${u.pathname.slice(1)}${u.search}`);
    };
    page.on('request', handler);
    await page.goto(`/${name}.html`);
    await page.waitForLoadState('load');
    page.off('request', handler);
    result[name] = reqs.sort();
  }
  const expected = Object.fromEntries(PAGES.map((p) => [p, ['design.css?v=24', 'main.js?v=24']]));
  expect(result).toEqual(expected);
});
