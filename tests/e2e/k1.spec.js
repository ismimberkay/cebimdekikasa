const { test, expect, CARD, GREETINGS, seed, open, readLS } = require('./helpers');

const income = { id: 9001, name: 'Maaş', amount: 1000000, day: 18, active: true, lastProcessedMonth: '2026-11' };

function k1Seed() {
  return {
    exp_cards: [CARD],
    exp_methods: ['Nakit', 'Havale / EFT', 'Bonus'],
    exp_recurring_income: [income],
    exp_balance_logs: []
  };
}

const PAGES_K1 = ['index', 'credit', 'expenses', 'analysis', 'recurring', 'calendar', 'settings', 'guide', 'feedback', 'savings'];

for (const name of PAGES_K1) {
  test(`K1 due recurring income on ${name}.html: no error, greeting intact, wallet +1 once`, async ({ page, errors }) => {
    await seed(page, k1Seed());
    await open(page, name);

    expect(errors.app).toEqual([]);

    const logs = (await readLS(page, 'exp_balance_logs')).filter((l) => l.recurringIncomeId === income.id);
    expect(logs).toHaveLength(1);
    expect(logs[0].amount).toBe(1000000);
    expect((await readLS(page, 'exp_recurring_income'))[0].lastProcessedMonth).toBe('2026-12');

    const greeting = (await page.locator('.greeting p').first().textContent()).trim();
    if (name === 'savings') {
      expect(greeting).toContain('Cüzdan:');
      expect(greeting).toContain('10.000');
    } else {
      expect(greeting).toBe(GREETINGS[name]);
    }

    if (name === 'index') {
      await expect(page.locator('#exp-method-select option')).toHaveText(['Nakit', 'Havale / EFT', 'Bonus']);
    }
    if (name === 'credit') {
      await expect(page.locator('#form-card-select option')).toHaveText(['Kart Seçiniz...', 'Bonus']);
    }
    if (name === 'recurring') {
      expect(await page.locator('#rec-method-select option').count()).toBeGreaterThanOrEqual(3);
    }

    await page.reload();
    await page.waitForTimeout(500);
    const logsAfter = (await readLS(page, 'exp_balance_logs')).filter((l) => l.recurringIncomeId === income.id);
    expect(logsAfter).toHaveLength(1);
    expect(errors.app).toEqual([]);
  });
}
