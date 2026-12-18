const { test, expect, seed, open } = require('./helpers');

async function fpInfo(page, id) {
  await page.waitForFunction((i) => document.getElementById(i) && document.getElementById(i)._flatpickr, id);
  return page.evaluate((i) => {
    const fp = document.getElementById(i)._flatpickr;
    const d = (s) => { const [y, m, dd] = s.split('-').map(Number); return new Date(y, m - 1, dd); };
    return {
      maxDate: fp.config.maxDate ? fp.formatDate(fp.config.maxDate, 'Y-m-d') : null,
      minDate: fp.config.minDate ? fp.formatDate(fp.config.minDate, 'Y-m-d') : null,
      today: fp.isEnabled(d('2026-12-18')),
      tomorrow: fp.isEnabled(d('2026-12-19')),
      nextYear: fp.isEnabled(d('2027-06-30')),
      before2010: fp.isEnabled(d('2009-12-31')),
      yearMin: fp.currentYearElement.min,
      yearMax: fp.currentYearElement.max
    };
  }, id);
}

test('Y11 recurring campaign end date accepts future dates', async ({ page, errors }) => {
  await seed(page);
  await open(page, 'recurring');
  const info = await fpInfo(page, 'rec-camp-end');
  expect(info).toMatchObject({ maxDate: null, minDate: '2010-01-01', today: true, tomorrow: true, nextYear: true, before2010: false, yearMax: '2100' });
  await page.evaluate(() => document.getElementById('rec-camp-end')._flatpickr.setDate('2027-06-30', true));
  expect(await page.inputValue('#rec-camp-end')).toBe('2027-06-30');
  expect(errors.app).toEqual([]);
});

for (const [pageName, id] of [['index', 'exp-date'], ['credit', 'cr-date'], ['savings', 'asset-date']]) {
  test(`Y11 ${pageName} ${id} rejects future and pre-2010 dates`, async ({ page, errors }) => {
    await seed(page);
    await open(page, pageName);
    const info = await fpInfo(page, id);
    expect(info).toMatchObject({ maxDate: '2026-12-18', minDate: '2010-01-01', today: true, tomorrow: false, nextYear: false, before2010: false, yearMin: '2010', yearMax: '2026' });
    expect(errors.app).toEqual([]);
  });
}

test('Y11 month overlay works on a per-input flatpickr', async ({ page }) => {
  await seed(page);
  await open(page, 'recurring');
  await page.waitForFunction(() => document.getElementById('rec-camp-end')._flatpickr);
  await page.evaluate(() => document.getElementById('rec-camp-end')._flatpickr.open());
  const cal = page.locator('.flatpickr-calendar.open');
  await cal.locator('.cur-month').click();
  await expect(cal.locator('.flatpickr-month-overlay')).toHaveClass(/active/);
  await cal.locator('.flatpickr-month-option', { hasText: 'Mart' }).click();
  expect(await page.evaluate(() => document.getElementById('rec-camp-end')._flatpickr.currentMonth)).toBe(2);
  await expect(cal.locator('.flatpickr-month-overlay')).not.toHaveClass(/active/);
});

test('Y11 / D-3 campaign end date flatpickr altInput syncs on add and edit', async ({ page, errors }) => {
  await seed(page);
  await open(page, 'recurring');
  await page.waitForFunction(() => document.getElementById('rec-camp-end')._flatpickr);

  await page.fill('#rec-name', 'Kampanya1');
  await page.fill('#rec-amount', '100');
  await page.fill('#rec-day', '25');
  await page.evaluate(() => document.getElementById('rec-camp-end')._flatpickr.setDate('2027-01-15', true));
  await page.click('#add-rec-btn');
  await page.waitForTimeout(200);

  const afterAdd = await page.evaluate(() => {
    const el = document.getElementById('rec-camp-end');
    return { val: el.value, alt: el._flatpickr.altInput ? el._flatpickr.altInput.value : null };
  });
  expect(afterAdd).toEqual({ val: '', alt: '' });

  await page.fill('#rec-name', 'Kampanyasiz');
  await page.fill('#rec-amount', '50');
  await page.fill('#rec-day', '26');
  await page.click('#add-rec-btn');
  await page.waitForTimeout(200);

  const ids = await page.evaluate(() => JSON.parse(localStorage.getItem('exp_recurring_plans')).map((p) => [p.name, p.id, p.campaignEndDate]));
  const camp1 = ids.find(([n]) => n === 'Kampanya1');
  const plain = ids.find(([n]) => n === 'Kampanyasiz');
  expect(camp1[2]).toBe('2027-01-15');
  expect(plain[2]).toBeNull();

  await page.evaluate((id) => editRecurringPlan(id), camp1[1]);
  const onEditCamp = await page.evaluate(() => {
    const el = document.getElementById('rec-camp-end');
    return { val: el.value, alt: el._flatpickr.altInput ? el._flatpickr.altInput.value : '' };
  });
  expect(onEditCamp.val).toBe('2027-01-15');
  expect(onEditCamp.alt).toContain('2027');
  expect(onEditCamp.alt).toContain('15');

  await page.evaluate((id) => editRecurringPlan(id), plain[1]);
  const onEditPlain = await page.evaluate(() => {
    const el = document.getElementById('rec-camp-end');
    return { val: el.value, alt: el._flatpickr.altInput ? el._flatpickr.altInput.value : null };
  });
  expect(onEditPlain).toEqual({ val: '', alt: '' });
  expect(errors.app).toEqual([]);
});
