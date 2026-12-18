const { test, expect, CARD, TODAY, seed, open, readLS } = require('./helpers');

test('Y4 renaming a card updates linked recurring plan method; next autopay hits the card, not the wallet', async ({ page, errors }) => {
  const plan = {
    id: 501, name: 'Netflix', amount: 20000, day: 1, method: 'Bonus', autoPay: true, active: true,
    createdAt: '2026-10-01T09:00:00.000Z', icon: 'fa-solid fa-n', cashbackType: 'none', cashbackValue: 0,
    campaignEndDate: null, lastProcessedMonth: '2026-12'
  };
  await seed(page, { exp_cards: [CARD], exp_methods: ['Nakit', 'Havale / EFT', 'Bonus'], exp_recurring_plans: [plan], exp_balance_logs: [] });
  await open(page, 'credit');
  await page.evaluate((id) => { state.activeViewCardId = id; openCardManagerModal(); }, CARD.id);
  await page.fill('#new-card-name', 'Bonus Plus');
  await page.click('#modal-actions .btn-confirm');

  const plans = await readLS(page, 'exp_recurring_plans');
  expect(plans[0].method).toBe('Bonus Plus');
  expect((await readLS(page, 'exp_cards'))[0].name).toBe('Bonus Plus');

  await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('exp_recurring_plans'));
    p[0].lastProcessedMonth = '2026-11';
    localStorage.setItem('exp_recurring_plans', JSON.stringify(p));
  });
  await page.reload();
  await page.waitForTimeout(500);

  const generated = (await readLS(page, 'exp_logs')).filter((x) => x.recurringPlanId === 501);
  expect(generated.map((x) => [x.isoDate, x.method, x.isCredit])).toEqual([['2026-12-01', 'Bonus Plus', true]]);
  expect((await readLS(page, 'exp_balance_logs')).filter((x) => x.recurringPlanId === 501)).toEqual([]);
  expect(errors.app).toEqual([]);
});

test('Y6 analysis chart and list exclude card payments (isPayment)', async ({ page, errors }) => {
  const expenses = [
    { id: 601, merchant: 'Teknosa', amount: 50000, method: 'Bonus', category: 'Teknoloji', isoDate: TODAY, date: '18.12.2026', isCredit: true },
    { id: 602, merchant: 'Kredi Kartı Borç Ödeme', amount: 50000, method: 'Bonus', category: 'Kart Ödemesi', isoDate: TODAY, date: '18.12.2026', isCredit: true, isPayment: true }
  ];
  await seed(page, { exp_cards: [CARD], exp_methods: ['Nakit', 'Havale / EFT', 'Bonus'], exp_logs: expenses });
  await open(page, 'analysis');
  await page.waitForFunction(() => state.chart && state.chart.data);
  const chart = await page.evaluate(() => ({ labels: state.chart.data.labels, data: state.chart.data.datasets[0].data }));
  expect(chart).toEqual({ labels: ['Teknoloji'], data: [500] });
  const listText = await page.locator('#analysis-list').innerText();
  expect(listText).toContain('Teknosa');
  expect(listText).not.toContain('Borç Ödeme');

  await page.evaluate(() => { const s = document.getElementById('filter-method'); s.value = 'Bonus'; s.dispatchEvent(new Event('change')); });
  await page.waitForTimeout(200);
  const chart2 = await page.evaluate(() => state.chart.data.labels);
  expect(chart2).toEqual(['Teknoloji']);
  expect(await page.locator('#analysis-list').innerText()).not.toContain('Borç Ödeme');
  expect(errors.app).toEqual([]);
});
