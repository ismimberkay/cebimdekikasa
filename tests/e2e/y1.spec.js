const { test, expect, seed, open, readLS } = require('./helpers');

const plan = (id, day, extra = {}) => ({
  id, name: `Plan-${day}`, amount: 10000, day, method: 'Nakit', autoPay: true, active: true,
  createdAt: '2026-12-18T08:00:00.000Z', icon: 'fa-solid fa-bolt', cashbackType: 'none', cashbackValue: 0,
  campaignEndDate: null, lastProcessedMonth: null, ...extra
});

const forPlan = (logs, id) => (logs || []).filter((x) => x.recurringPlanId === id);

test('Y1 autopay plan created today: day=today processed this month, tomorrow/yesterday not, no duplicates', async ({ page, errors }) => {
  await seed(page, { exp_recurring_plans: [plan(1, 18), plan(2, 19), plan(3, 17)], exp_balance_logs: [] });
  await open(page, 'index');

  let expenses = await readLS(page, 'exp_logs');
  expect(forPlan(expenses, 1).map((x) => x.isoDate)).toEqual(['2026-12-18']);
  expect(forPlan(expenses, 2)).toEqual([]);
  expect(forPlan(expenses, 3)).toEqual([]);
  expect(forPlan(await readLS(page, 'exp_balance_logs'), 1).map((x) => x.amount)).toEqual([-10000]);

  await page.reload();
  await page.waitForTimeout(500);
  await page.reload();
  await page.waitForTimeout(500);
  expenses = await readLS(page, 'exp_logs');
  expect(forPlan(expenses, 1)).toHaveLength(1);
  expect(forPlan(await readLS(page, 'exp_balance_logs'), 1)).toHaveLength(1);
  expect(errors.app).toEqual([]);
});

test('Y1 plan created mid-month with day=31 (clamped) is processed only when the clamped day arrives', async ({ page }) => {
  await seed(page, { exp_recurring_plans: [plan(4, 31)] });
  await open(page, 'index');
  expect(forPlan(await readLS(page, 'exp_logs'), 4)).toEqual([]);
});

test('Y1 adding a plan from the recurring form with day=today pays it immediately; day=yesterday/tomorrow do not', async ({ page, errors }) => {
  await seed(page);
  await open(page, 'recurring');
  for (const day of [18, 17, 19]) {
    await page.fill('#rec-name', `UI-${day}`);
    await page.fill('#rec-amount', '250');
    await page.fill('#rec-day', String(day));
    await page.evaluate(() => { document.getElementById('rec-autopay').checked = true; });
    await page.click('#add-rec-btn');
    await page.waitForTimeout(200);
  }
  const before = await readLS(page, 'exp_logs');
  const byName = (list, n) => list.filter((x) => x.merchant === n);
  expect(byName(before, 'UI-18').map((x) => [x.isoDate, x.amount])).toEqual([['2026-12-18', 25000]]);
  expect(byName(before, 'UI-17')).toEqual([]);
  expect(byName(before, 'UI-19')).toEqual([]);

  await page.reload();
  await page.waitForTimeout(500);
  const after = await readLS(page, 'exp_logs');
  expect(byName(after, 'UI-18')).toHaveLength(1);
  expect(byName(after, 'UI-17')).toEqual([]);
  expect(byName(after, 'UI-19')).toEqual([]);
  expect(errors.app).toEqual([]);
});
