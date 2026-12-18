const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const { PAGES, CARD, seed, waitAppReady, trackErrors } = require('./helpers');

const RICH = {
  exp_cards: [CARD],
  exp_methods: ['Nakit', 'Havale / EFT', 'Bonus'],
  exp_merchants: ['Migros', 'Teknosa'],
  exp_logs: [
    { id: 11, merchant: 'Migros', amount: 25000, method: 'Nakit', category: 'Market', isoDate: '2026-12-10', date: '10.12.2026', isCredit: false },
    { id: 12, merchant: 'Teknosa (1/3)', amount: 100000, method: 'Bonus', category: 'Teknoloji', isoDate: '2026-12-05', date: '05.12.2026', isCredit: true },
    { id: 13, merchant: 'Teknosa (2/3)', amount: 100000, method: 'Bonus', category: 'Teknoloji', isoDate: '2027-01-05', date: '05.01.2027', isCredit: true },
    { id: 14, merchant: 'Teknosa (3/3)', amount: 100000, method: 'Bonus', category: 'Teknoloji', isoDate: '2027-02-05', date: '05.02.2027', isCredit: true },
    { id: 15, merchant: 'Kredi Kartı Borç Ödeme', amount: 50000, method: 'Bonus', category: 'Kart Ödemesi', isoDate: '2026-12-12', date: '12.12.2026', isCredit: true, isPayment: true },
    { id: 16, merchant: 'Netflix', amount: 19999, method: 'Bonus', category: 'Abonelik', isoDate: '2026-12-05', date: '05.12.2026', isCredit: true, isRecurring: true, recurringPlanId: 21, recurrenceFrequency: 'monthly' }
  ],
  exp_recurring_plans: [
    { id: 21, name: 'Netflix', amount: 19999, day: 5, method: 'Bonus', autoPay: true, active: true, createdAt: '2026-01-01T09:00:00.000Z', icon: 'fa-solid fa-n', cashbackType: 'none', cashbackValue: 0, campaignEndDate: null, lastProcessedMonth: '2026-12' },
    { id: 22, name: 'Kira', amount: 1500000, day: 28, method: 'Havale / EFT', autoPay: false, active: true, createdAt: '2026-01-01T09:00:00.000Z', icon: 'fa-solid fa-house', cashbackType: 'none', cashbackValue: 0, campaignEndDate: null, lastProcessedMonth: null }
  ],
  exp_recurring_income: [{ id: 31, name: 'Maaş', amount: 3000000, day: 1, active: true, lastProcessedMonth: '2026-12' }],
  exp_balance_logs: [{ id: 41, title: 'Başlangıç', amount: 5000000, date: '2026-12-01', createdAt: '2026-12-01T09:00:00.000Z' }],
  exp_assets: [{ id: 51, type: 'gram-altin', tradeType: 'buy', amount: 2, price: 750000, isoDate: '2026-11-01', date: '01.11.2026' }]
};

const OUT_DIR = path.join(__dirname, '..', 'test-results', 'smoke-external');

for (const variant of ['empty', 'rich']) {
  for (const name of PAGES) {
    test(`SMOKE ${name}.html (${variant} data): no app console errors / pageerrors`, async ({ page }) => {
      const errors = trackErrors(page);
      await seed(page, variant === 'rich' ? RICH : {});
      await page.goto(`/${name}.html`);
      await waitAppReady(page);
      await page.waitForTimeout(2500);
      fs.mkdirSync(OUT_DIR, { recursive: true });
      fs.writeFileSync(path.join(OUT_DIR, `${name}-${variant}.json`), JSON.stringify(errors, null, 2));
      for (const e of errors.external) test.info().annotations.push({ type: 'external-error', description: e });
      expect(errors.app).toEqual([]);
    });
  }
}
