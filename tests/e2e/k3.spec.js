const { test, expect, CARD, seed, open, readLS } = require('./helpers');

const CASES = [
  ['1.500', 150000],
  ['12.50', 1250],
  ['12,50', 1250],
  ['1.234.567', 123456700],
  ['1.500,75', 150075],
  ['0,5', 50]
];

test('K3 dashboard: amount entered and submitted with Enter (no blur) is parsed as TR format', async ({ page, errors }) => {
  await seed(page, { exp_merchants: ['Migros'] });
  await open(page, 'index');
  const results = [];
  for (const [input] of CASES) {
    await page.fill('#exp-merchant', 'Migros');
    await page.fill('#exp-amount', input);
    await page.press('#exp-amount', 'Enter');
    await page.waitForTimeout(150);
    const logs = await readLS(page, 'exp_logs');
    results.push([input, logs.length ? logs[logs.length - 1].amount : null]);
  }
  expect(results).toEqual(CASES);
  expect(errors.app).toEqual([]);
});

test('K3 dashboard: amount submitted with the Ekle button after typing', async ({ page }) => {
  await seed(page, { exp_merchants: ['Migros'] });
  await open(page, 'index');
  await page.fill('#exp-merchant', 'Migros');
  await page.fill('#exp-amount', '1.500');
  await page.click('#add-btn');
  const logs = await readLS(page, 'exp_logs');
  expect(logs[logs.length - 1].amount).toBe(150000);
});

test('K3 dashboard: blur formatting is stable on repeated blur', async ({ page }) => {
  await seed(page);
  await open(page, 'index');
  const out = [];
  for (const [input, expected] of [['1.500', '1.500'], ['12.50', '12,5'], ['12,50', '12,5'], ['1.234.567', '1.234.567'], ['1.500,75', '1.500,75'], ['0,5', '0,5']]) {
    await page.fill('#exp-amount', input);
    await page.locator('#exp-amount').blur();
    const first = await page.inputValue('#exp-amount');
    await page.locator('#exp-amount').focus();
    await page.locator('#exp-amount').blur();
    const second = await page.inputValue('#exp-amount');
    out.push([input, first, second]);
    expect([input, first, second]).toEqual([input, expected, expected]);
  }
});

test('K3 credit form: TR amounts parsed with Enter submission', async ({ page, errors }) => {
  await seed(page, { exp_cards: [CARD], exp_methods: ['Nakit', 'Havale / EFT', 'Bonus'], exp_merchants: ['Teknosa'] });
  await open(page, 'credit');
  const results = [];
  for (const [input] of CASES) {
    await page.evaluate((id) => { document.getElementById('form-card-select').value = String(id); }, CARD.id);
    await page.fill('#cr-merchant', 'Teknosa');
    await page.fill('#cr-amount', input);
    await page.press('#cr-amount', 'Enter');
    await page.waitForTimeout(150);
    const logs = await readLS(page, 'exp_logs');
    const last = logs[logs.length - 1];
    results.push([input, last ? last.amount : null]);
    expect(last.method).toBe('Bonus');
  }
  expect(results).toEqual(CASES);
  expect(errors.app).toEqual([]);
});
