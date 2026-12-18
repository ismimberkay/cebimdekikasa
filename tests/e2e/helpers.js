const base = require('@playwright/test');
const { expect } = base;

const PAGES = ['index', 'credit', 'recurring', 'expenses', 'calendar', 'analysis', 'savings', 'settings', 'guide', 'feedback'];

const FIXED_NOW = new Date('2026-12-18T12:00:00+03:00');
const TODAY = '2026-12-18';

const CARD = { id: 1700000000000001, name: 'Bonus', cutoff: 10, limit: 10000000000, brand: 'visa', last4: '1234', expiry: '12/30' };

const GREETINGS = {
  index: 'Finansal durumunu kontrol et.',
  credit: 'Limitlerini ve taksitlerini yönet.',
  expenses: 'Harcamalar ve borç ödemelerini incele.',
  analysis: 'Harcamalarının grafiksel dağılımı.',
  recurring: 'Fatura, kira ve abonelik takibi.',
  calendar: 'Günlük harcama performansı.',
  settings: 'Veri yönetimi ve yedekleme.',
  guide: 'Uygulamanın tüm inceliklerini öğrenin.',
  feedback: 'Görüşleriniz bizim için değerli.'
};

function isExternalUrl(url) {
  try {
    const u = new URL(url);
    return !['127.0.0.1', 'localhost'].includes(u.hostname);
  } catch {
    return false;
  }
}

function trackErrors(page) {
  const errors = { app: [], external: [] };
  page.on('pageerror', (e) => errors.app.push(`pageerror: ${e.message}`));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const url = (msg.location() && msg.location().url) || '';
    const text = msg.text();
    const external = isExternalUrl(url) || /coingecko|frankfurter|CORS|cdn\.jsdelivr|cdnjs|fonts\.googleapis|fonts\.gstatic/i.test(text);
    (external ? errors.external : errors.app).push(`console.error: ${text}${url ? ` @ ${url}` : ''}`);
  });
  page.on('requestfailed', (req) => {
    const entry = `requestfailed: ${req.url()} (${req.failure() && req.failure().errorText})`;
    (isExternalUrl(req.url()) ? errors.external : errors.app).push(entry);
  });
  return errors;
}

async function mockMarket(page) {
  await page.route(/api\.coingecko\.com/, (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({ tether: { try: 43.5 }, 'pax-gold': { try: 235000 }, bitcoin: { try: 4000000 } })
  }));
  await page.route(/api\.frankfurter\.app/, (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({ rates: { TRY: 50.1 } })
  }));
}

async function seed(page, data = {}) {
  await page.goto('/salary.png');
  await page.evaluate((entries) => {
    localStorage.clear();
    sessionStorage.clear();
    for (const [k, v] of Object.entries(entries)) {
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }
  }, { exp_data_version: '2', ...data });
}

async function waitAppReady(page) {
  await page.waitForFunction(() => {
    const el = document.querySelector('#sync-status');
    return !!el && !/Bağlantı/.test(el.textContent);
  });
  await page.waitForTimeout(300);
}

async function open(page, name) {
  await page.goto(`/${name}.html`);
  await waitAppReady(page);
}

async function readLS(page, key) {
  return page.evaluate((k) => {
    const raw = localStorage.getItem(k);
    try { return JSON.parse(raw); } catch { return raw; }
  }, key);
}

function backupFile(obj, name = 'yedek.json') {
  return { name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(obj)) };
}

async function restoreAndWaitReload(page, obj, inputSelector = '#restore-file-input') {
  const loaded = page.waitForEvent('load', { timeout: 10000 });
  await page.setInputFiles(inputSelector, backupFile(obj));
  await expect(page.locator('#modal-title')).toHaveText('Tamamlandı');
  await loaded;
  await waitAppReady(page);
}

function toast(page, title) {
  return page.locator('.toast .toast-title', { hasText: title });
}

const test = base.test.extend({
  errors: async ({ page }, use) => {
    await use(trackErrors(page));
  },
  page: async ({ page }, use) => {
    await page.clock.setFixedTime(FIXED_NOW);
    await mockMarket(page);
    await use(page);
  }
});

module.exports = {
  test, expect, PAGES, FIXED_NOW, TODAY, CARD, GREETINGS,
  trackErrors, mockMarket, seed, waitAppReady, open, readLS, backupFile, restoreAndWaitReload, toast, isExternalUrl
};
