const fs = require('fs');
const { test, expect, CARD, seed, open, readLS, restoreAndWaitReload } = require('./helpers');

const CARD_WITH_CVC = { ...CARD, cvc: '913' };

async function expectNoCvcInModal(page) {
  await expect(page.locator('#app-modal')).toHaveClass(/active/);
  const body = page.locator('#modal-body');
  expect(await body.locator('input[id*="cvc" i], input[name*="cvc" i], input[placeholder*="cvc" i], input[id*="cvv" i]').count()).toBe(0);
  expect((await body.innerText()).toUpperCase()).not.toMatch(/CVC|CVV|ŞİFRELİ/);
}

test('K4 new-card modal has no CVC field', async ({ page }) => {
  await seed(page);
  await open(page, 'credit');
  await page.evaluate(() => { state.activeViewCardId = 'all'; openCardManagerModal(); });
  await expectNoCvcInModal(page);
});

test('K4 edit-card modal has no CVC field and saving keeps cvc out of storage', async ({ page }) => {
  await seed(page, { exp_cards: [CARD], exp_methods: ['Nakit', 'Havale / EFT', 'Bonus'] });
  await open(page, 'credit');
  await page.evaluate((id) => { state.activeViewCardId = id; openCardManagerModal(); }, CARD.id);
  await expectNoCvcInModal(page);
  await page.click('#modal-actions .btn-confirm');
  const cards = await readLS(page, 'exp_cards');
  expect(cards).toHaveLength(1);
  expect(cards[0]).not.toHaveProperty('cvc');
});

test('K4 legacy localStorage card with cvc is migrated (cvc removed) on load', async ({ page }) => {
  await seed(page, { exp_cards: [CARD_WITH_CVC], exp_methods: ['Nakit', 'Havale / EFT', 'Bonus'] });
  await open(page, 'index');
  const cards = await readLS(page, 'exp_cards');
  expect(cards[0]).not.toHaveProperty('cvc');
  expect(cards[0].name).toBe('Bonus');
});

test('K4 credit page does not display stored cvc anywhere', async ({ page }) => {
  await seed(page, { exp_cards: [CARD_WITH_CVC], exp_methods: ['Nakit', 'Havale / EFT', 'Bonus'] });
  await open(page, 'credit');
  await page.evaluate((id) => { state.activeViewCardId = id; updateStatementView(); }, CARD.id);
  expect(await page.locator('body').innerText()).not.toContain('913');
});

test('K4 restoring a backup that contains cvc strips it', async ({ page }) => {
  await seed(page);
  await open(page, 'settings');
  await restoreAndWaitReload(page, { expenses: [], cards: [CARD_WITH_CVC], dataVersion: 2 });
  const cards = await readLS(page, 'exp_cards');
  expect(cards).toHaveLength(1);
  expect(cards[0]).not.toHaveProperty('cvc');
});

test('K4 downloaded backup contains no cvc', async ({ page }) => {
  await seed(page, { exp_cards: [CARD_WITH_CVC], exp_methods: ['Nakit', 'Havale / EFT', 'Bonus'] });
  await open(page, 'settings');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Yedek İndir/ }).click()
  ]);
  const text = fs.readFileSync(await download.path(), 'utf8');
  const json = JSON.parse(text);
  expect(json.cards).toHaveLength(1);
  expect(text.toLowerCase()).not.toContain('cvc');
});
