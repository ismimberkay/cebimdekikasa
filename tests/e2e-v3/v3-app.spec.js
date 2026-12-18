const fs = require('node:fs');
const { test, expect } = require('@playwright/test');

const BASE_URL = process.env.V3_BASE_URL || 'http://127.0.0.1:8774/index.html';

const EXTERNAL_MARKET_NOISE_RE = /coingecko|frankfurter|api\.exchangerate|Failed to fetch|ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|net::ERR_/i;

function attachErrorCollectors(page) {
  const pageErrors = [];
  const consoleErrors = [];

  page.on('pageerror', (err) => {
    pageErrors.push(String(err));
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (!EXTERNAL_MARKET_NOISE_RE.test(text)) {
        consoleErrors.push(text);
      }
    }
  });

  return { pageErrors, consoleErrors };
}

function getCurrentAndPrevMonthDates() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const pad = (n) => String(n).padStart(2, '0');
  const todayISO = `${y}-${pad(m)}-${pad(now.getDate())}`;
  const currentMonthMid = `${y}-${pad(m)}-10`;

  const prevDate = new Date(y, m - 2, 10);
  const prevMonthMid = `${prevDate.getFullYear()}-${pad(prevDate.getMonth() + 1)}-10`;

  return { todayISO, currentMonthMid, prevMonthMid };
}

async function completeOnboarding(page, { openingCash } = {}) {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Cebimdeki Kasa'ya Hoş Geldiniz");

  if (openingCash) {
    await dialog.getByLabel('Başlangıç Nakit Bakiyesi (Opsiyonel)').fill(openingCash);
    await dialog.getByRole('button', { name: 'Başla' }).click();
  } else {
    await dialog.getByRole('button', { name: 'Atla' }).click();
  }

  await expect(dialog).toBeHidden();
}

async function navigateSidebar(page, label) {
  await page.locator('.ck-sidebar__nav').getByRole('button', { name: label, exact: true }).click();
}

async function addCreditCard(page, { name, limit = '20000', cutoffDay = '15', dueOffsetDays = '10', last4 = '' }) {
  await navigateSidebar(page, 'Hesaplar');
  await page.getByRole('button', { name: 'Yeni Hesap' }).click();
  const modal = page.getByRole('dialog');
  await expect(modal).toBeVisible();
  await modal.getByLabel('Hesap Adı').fill(name);
  await modal.getByLabel('Hesap Türü').selectOption('credit');
  await modal.getByLabel('Kart Limiti').fill(limit);
  await modal.getByLabel('Hesap Kesim Günü (1–31)').fill(cutoffDay);
  await modal.getByLabel('Son Ödeme (+Gün)').fill(dueOffsetDays);
  if (last4) {
    await modal.getByLabel('Son 4 Hane (Opsiyonel)').fill(last4);
  }
  await modal.getByRole('button', { name: 'Oluştur' }).click();
  await expect(modal).toBeHidden();
}

test.describe('Cebimdeki Kasa v3 SPA E2E', () => {
  test('1a. Temiz başlangıçta Onboarding nakit bakiyesi Dashboard Net Varlıkta görünür', async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await page.goto(BASE_URL);

    await completeOnboarding(page, { openingCash: '10.000' });

    const netWorthCard = page.locator('.ck-stat-card', { hasText: 'Net Varlık' });
    await expect(netWorthCard).toContainText('₺10.000,00');
    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
  });

  test('1b. v2→v3 Göç: CVC silinir, eski veriler aktarılır ve borç ödemesi analizde çift sayılmaz', async ({ page }) => {
    const errors = attachErrorCollectors(page);
    const { todayISO } = getCurrentAndPrevMonthDates();

    await page.addInitScript((isoDate) => {
      if (localStorage.getItem('__v2_seeded__')) return;
      localStorage.setItem('__v2_seeded__', '1');
      localStorage.setItem('exp_data_version', '2');
      localStorage.setItem(
        'exp_cards',
        JSON.stringify([
          {
            id: 'card_1',
            name: 'Axess Kart',
            limit: 2500000,
            cutoffDay: 15,
            dueOffsetDays: 10,
            brand: 'Mastercard',
            last4: '5678',
            cvc: '987',
            cvv: '987',
          },
        ]),
      );
      localStorage.setItem(
        'exp_logs',
        JSON.stringify([
          {
            id: 'exp_1',
            merchant: 'Migros Harcama',
            amount: 25000,
            category: 'Market',
            method: 'Axess Kart',
            isoDate,
            note: 'v2 kart harcaması',
          },
          {
            id: 'exp_2',
            merchant: 'Axess Kart Borç Ödemesi',
            amount: 25000,
            category: 'Borç Ödeme',
            method: 'Axess Kart',
            isoDate,
            isPayment: true,
          },
        ]),
      );
      localStorage.setItem(
        'exp_balance_logs',
        JSON.stringify([
          {
            id: 'bal_1',
            title: 'Başlangıç',
            amount: 100000,
            isoDate,
          },
        ]),
      );
    }, todayISO);

    await page.goto(BASE_URL);

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Eski Sürüm Verisi Bulundu');
    const importBtn = dialog.getByRole('button', { name: 'Eski Verilerini Aktar' });
    await expect(importBtn).toBeVisible();
    await importBtn.click();
    await expect(dialog).toBeHidden();

    await navigateSidebar(page, 'Hesaplar');
    await expect(page.locator('.ck-card', { hasText: 'Axess Kart' }).first()).toBeVisible();

    const accountsInDb = await page.evaluate(async () => {
      return await new Promise((resolve, reject) => {
        const req = indexedDB.open('cebimdekikasa_v3');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('accounts', 'readonly');
          const store = tx.objectStore('accounts');
          const getAll = store.getAll();
          getAll.onsuccess = () => {
            const rows = getAll.result;
            db.close();
            resolve(rows);
          };
          getAll.onerror = () => reject(getAll.error);
        };
      });
    });

    const axess = accountsInDb.find((a) => a.name === 'Axess Kart');
    expect(axess).toBeTruthy();
    expect(JSON.stringify(axess)).not.toMatch(/cvc|cvv|987/i);

    await navigateSidebar(page, 'İşlemler');
    await expect(page.locator('.ck-list-item', { hasText: 'Migros Harcama' })).toBeVisible();
    await expect(page.locator('.ck-list-item', { hasText: '₺250,00' }).first()).toBeVisible();

    await navigateSidebar(page, 'Analiz');
    const marketRow = page.locator('table.ck-table tbody tr', { hasText: 'Market' });
    await expect(marketRow).toBeVisible();
    await expect(marketRow.locator('td').nth(1)).toHaveText('₺250,00');
    await expect(page.locator('table.ck-table tbody tr')).toHaveCount(1);

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
  });

  test('2. Birleşik İşlem Ekleme (N kısayolu, + Ekle), TR Tutar, Gelir, Transfer ve 3 Taksit', async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await page.goto(BASE_URL);
    await completeOnboarding(page, { openingCash: '10.000' });

    await addCreditCard(page, { name: 'Bonus Kart', limit: '30000', cutoffDay: '10', dueOffsetDays: '10' });

    await navigateSidebar(page, 'Özet');
    await page.keyboard.press('n');
    let modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();
    await expect(modal).toContainText('Hızlı İşlem Ekle');
    await modal.getByLabel('Tutar').fill('1.500');
    await modal.getByLabel('Yer / Kişi').fill('Carrefour');
    await modal.getByRole('button', { name: 'Kaydet' }).click();
    await expect(modal).toBeHidden();

    await page.locator('.ck-sidebar').getByRole('button', { name: 'İşlem Ekle' }).click();
    modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();
    await modal.getByRole('tab', { name: 'Gelir' }).click();
    await modal.getByLabel('Tutar').fill('5.000');
    await modal.getByLabel('Yer / Kişi').fill('Freelance Ödeme');
    await modal.getByRole('button', { name: 'Kaydet' }).click();
    await expect(modal).toBeHidden();

    await page.locator('.ck-sidebar').getByRole('button', { name: 'İşlem Ekle' }).click();
    modal = page.getByRole('dialog');
    await modal.getByRole('tab', { name: 'Transfer' }).click();
    await modal.getByLabel('Tutar').fill('500');
    await modal.getByLabel('Yer / Kişi').fill('Karta Transfer');
    await modal.getByRole('button', { name: 'Kaydet' }).click();
    await expect(modal).toBeHidden();

    await page.keyboard.press('N');
    modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();
    await modal.getByLabel('Tutar').fill('3.000');
    await modal.getByLabel('Hesap').selectOption({ label: 'Bonus Kart' });
    await modal.getByLabel('Taksit Sayısı (1–24)').fill('3');
    await modal.getByLabel('Yer / Kişi').fill('Buzdolabı');
    await modal.getByRole('button', { name: 'Kaydet' }).click();
    await expect(modal).toBeHidden();

    await navigateSidebar(page, 'İşlemler');
    await expect(page.locator('.ck-list-item', { hasText: 'Carrefour' })).toContainText('₺1.500,00');
    await expect(page.locator('.ck-list-item', { hasText: 'Freelance Ödeme' })).toContainText('+₺5.000,00');
    await expect(page.locator('.ck-list-item', { hasText: 'Karta Transfer' })).toContainText('₺500,00');

    await expect(page.locator('.ck-list-item', { hasText: 'Buzdolabı (1/3)' })).toBeVisible();
    await expect(page.locator('.ck-list-item', { hasText: 'Buzdolabı (2/3)' })).toBeVisible();
    await expect(page.locator('.ck-list-item', { hasText: 'Buzdolabı (3/3)' })).toBeVisible();

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
  });

  test('3. İşlemler: / kısayolu arama, düzenleme, 5 sn Undo ve Çöp Kutusu geri yükleme', async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await page.goto(BASE_URL);
    await completeOnboarding(page);

    await page.keyboard.press('n');
    let modal = page.getByRole('dialog');
    await modal.getByLabel('Tutar').fill('400');
    await modal.getByLabel('Kategori', { exact: true }).selectOption({ label: 'Market' });
    await modal.getByLabel('Yer / Kişi').fill('Migros Alışveriş');
    await modal.getByLabel('Açıklama / Not').fill('Haftalık sebze');
    await modal.getByRole('button', { name: 'Kaydet' }).click();
    await expect(modal).toBeHidden();

    await page.keyboard.press('n');
    modal = page.getByRole('dialog');
    await modal.getByLabel('Tutar').fill('250');
    await modal.getByLabel('Kategori', { exact: true }).selectOption({ label: 'Sağlık' });
    await modal.getByLabel('Yer / Kişi').fill('Merkez Eczane');
    await modal.getByRole('button', { name: 'Kaydet' }).click();
    await expect(modal).toBeHidden();

    await page.keyboard.press('/');
    const searchInput = page.getByLabel('Ara');
    await expect(searchInput).toBeFocused();

    await searchInput.fill('Haftalık sebze');
    await expect(page.locator('.ck-list-item')).toHaveCount(1);
    await expect(page.locator('.ck-list-item')).toContainText('Migros Alışveriş');

    await searchInput.fill('Sağlık');
    await expect(page.locator('.ck-list-item')).toHaveCount(1);
    await expect(page.locator('.ck-list-item')).toContainText('Merkez Eczane');

    await page.getByRole('button', { name: 'Filtreleri Temizle' }).click();
    await expect(page.locator('.ck-list-item')).toHaveCount(2);

    await page.locator('.ck-list-item', { hasText: 'Migros Alışveriş' }).click();
    modal = page.getByRole('dialog');
    await expect(modal).toContainText('İşlemi Düzenle');
    await modal.getByLabel('Kategori', { exact: true }).selectOption({ label: 'Yemek' });
    await modal.getByLabel('Açıklama / Not').fill('Güncel akşam yemeği');
    await modal.getByRole('button', { name: 'Güncelle' }).click();
    await expect(modal).toBeHidden();

    const editedItem = page.locator('.ck-list-item', { hasText: 'Migros Alışveriş' });
    await expect(editedItem).toContainText('Yemek');
    await expect(editedItem).toContainText('Güncel akşam yemeği');

    await editedItem.getByRole('button', { name: 'İşlemi sil' }).click();
    await expect(page.locator('.ck-list-item', { hasText: 'Migros Alışveriş' })).toHaveCount(0);

    const undoBtn = page.getByRole('button', { name: 'Geri Al' });
    await expect(undoBtn).toBeVisible();
    await undoBtn.click();
    await expect(page.locator('.ck-list-item', { hasText: 'Migros Alışveriş' })).toBeVisible();

    await page.locator('.ck-list-item', { hasText: 'Migros Alışveriş' }).getByRole('button', { name: 'İşlemi sil' }).click();
    await expect(page.locator('.ck-list-item', { hasText: 'Migros Alışveriş' })).toHaveCount(0);

    await page.getByRole('tab', { name: /Çöp Kutusu/ }).click();
    const trashedItem = page.locator('.ck-list-item', { hasText: 'Migros Alışveriş' });
    await expect(trashedItem).toBeVisible();
    await trashedItem.getByRole('button', { name: 'Geri Yükle' }).click();

    await page.getByRole('tab', { name: /Aktif İşlemler/ }).click();
    await expect(page.locator('.ck-list-item', { hasText: 'Migros Alışveriş' })).toBeVisible();

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
  });

  test('4. Hesaplar: Kart formunda CVC yok, ekstre paneli açılır ve Borç Öde Analizi şişirmez', async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await page.goto(BASE_URL);
    await completeOnboarding(page, { openingCash: '15.000' });

    await navigateSidebar(page, 'Hesaplar');
    await page.getByRole('button', { name: 'Yeni Hesap' }).click();
    const modal = page.getByRole('dialog');
    await modal.getByLabel('Hesap Adı').fill('Maximum Kart');
    await modal.getByLabel('Hesap Türü').selectOption('credit');

    const cvcFields = modal.locator('input[name*="cvc" i], input[name*="cvv" i], input[placeholder*="cvc" i], input[placeholder*="cvv" i]');
    await expect(cvcFields).toHaveCount(0);
    await expect(modal).not.toContainText(/cvc|cvv/i);

    await modal.getByLabel('Kart Limiti').fill('40000');
    await modal.getByLabel('Hesap Kesim Günü (1–31)').fill('20');
    await modal.getByLabel('Son Ödeme (+Gün)').fill('10');
    await modal.getByLabel('Son 4 Hane (Opsiyonel)').fill('4321');
    await modal.getByRole('button', { name: 'Oluştur' }).click();
    await expect(modal).toBeHidden();

    const statementCard = page.locator('.ck-card', { hasText: 'Kredi Kartı Ekstresi' });
    await expect(statementCard).toBeVisible();
    await expect(statementCard).toContainText('Maximum Kart');
    await expect(statementCard).toContainText('•••• 4321');
    await expect(statementCard).toContainText('Kullanılabilir Limit');

    await page.keyboard.press('n');
    const txModal = page.getByRole('dialog');
    await txModal.getByLabel('Tutar').fill('1.200');
    await txModal.getByLabel('Hesap').selectOption({ label: 'Maximum Kart' });
    await txModal.getByLabel('Kategori', { exact: true }).selectOption({ label: 'Market' });
    await txModal.getByLabel('Yer / Kişi').fill('Kart Market Harcaması');
    await txModal.getByRole('button', { name: 'Kaydet' }).click();
    await expect(txModal).toBeHidden();

    const cardTile = page.locator('.ck-card', { hasText: 'Maximum Kart' }).first();
    await cardTile.getByRole('button', { name: 'Borç Öde' }).click();
    const payModal = page.getByRole('dialog');
    await expect(payModal).toContainText('Maximum Kart — Borç Öde');
    await payModal.getByLabel('Ödeme Tutarı').fill('1.200');
    await payModal.getByRole('button', { name: 'Ödemeyi Kaydet' }).click();
    await expect(payModal).toBeHidden();

    await navigateSidebar(page, 'İşlemler');
    await expect(page.locator('.ck-list-item', { hasText: 'Maximum Kart Borç Ödemesi' })).toContainText('Nakit → Maximum Kart');

    await navigateSidebar(page, 'Analiz');
    const marketRow = page.locator('table.ck-table tbody tr', { hasText: 'Market' });
    await expect(marketRow).toBeVisible();
    await expect(marketRow.locator('td').nth(1)).toHaveText('₺1.200,00');
    await expect(page.locator('table.ck-table tbody tr')).toHaveCount(1);

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
  });

  test('5. Bütçeler: Kategori bütçesi %80 Dikkat ve %100 Aşıldı uyarılarını gösterir', async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await page.goto(BASE_URL);
    await completeOnboarding(page);

    await navigateSidebar(page, 'Bütçeler');
    await page.getByRole('button', { name: 'Bütçe Ekle' }).click();
    const modal = page.getByRole('dialog');
    await modal.getByLabel('Kapsam').selectOption({ label: 'Market' });
    await modal.getByLabel('Aylık Limit').fill('1.000');
    await modal.getByRole('button', { name: 'Kaydet' }).click();
    await expect(modal).toBeHidden();

    await page.keyboard.press('n');
    let txModal = page.getByRole('dialog');
    await txModal.getByLabel('Tutar').fill('850');
    await txModal.getByLabel('Kategori', { exact: true }).selectOption({ label: 'Market' });
    await txModal.getByRole('button', { name: 'Kaydet' }).click();
    await expect(txModal).toBeHidden();

    const catBudgetCard = page.locator('.ck-card', { hasText: 'Kategori Bütçeleri' });
    await expect(catBudgetCard).toContainText('%85 · Dikkat');
    await expect(catBudgetCard.locator('.ck-progress__meta--warning')).toBeVisible();

    await page.keyboard.press('n');
    txModal = page.getByRole('dialog');
    await txModal.getByLabel('Tutar').fill('250');
    await txModal.getByLabel('Kategori', { exact: true }).selectOption({ label: 'Market' });
    await txModal.getByRole('button', { name: 'Kaydet' }).click();
    await expect(txModal).toBeHidden();

    await expect(catBudgetCard).toContainText('%110 · Aşıldı');
    await expect(catBudgetCard.locator('.ck-progress__meta--exceeded')).toBeVisible();

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
  });

  test('6. Düzenli Ödemeler: Gelecek kampanya bitiş tarihi, manuel ödeme ve duraklatmada geçmiş korunur', async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await page.goto(BASE_URL);
    await completeOnboarding(page, { openingCash: '5.000' });

    await navigateSidebar(page, 'Düzenli');
    await page.getByRole('button', { name: 'Yeni Plan', exact: true }).click();
    const modal = page.getByRole('dialog');
    await modal.getByLabel('Plan Adı').fill('Spotify Aile');
    await modal.getByLabel('Tutar').fill('200');
    await modal.getByLabel('Ayın Günü (1–31)').fill('15');
    await modal.getByLabel('Cashback / İade').selectOption('percent');
    await modal.getByLabel('İade Yüzdesi (%)').fill('50');
    await modal.getByLabel('Kampanya Bitiş Tarihi').fill('2030-12-31');
    await modal.getByRole('button', { name: 'Kaydet' }).click();
    await expect(modal).toBeHidden();

    const planRow = page.locator('.ck-list-item', { hasText: 'Spotify Aile' });
    await expect(planRow).toBeVisible();
    await expect(planRow).toContainText('2030-12-31');
    await expect(planRow).toContainText('₺100,00');

    await planRow.getByRole('button', { name: 'Ödendi Olarak İşaretle' }).click();
    await expect(planRow).toContainText('Bu ay işlendi');

    await planRow.getByRole('button', { name: 'Planı duraklat' }).click();
    await expect(planRow).toContainText('Duraklatıldı');

    await navigateSidebar(page, 'İşlemler');
    const txRow = page.locator('.ck-list-item', { hasText: 'Spotify Aile' });
    await expect(txRow).toBeVisible();
    await expect(txRow).toContainText('₺100,00');

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
  });

  test('7. Birikimler: Altın alımı, fazla satış engeli ve silmede bağlı nakit hareketi kalkar', async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await page.route(/coingecko|frankfurter/i, (route) => route.abort());
    await page.goto(BASE_URL);
    await completeOnboarding(page, { openingCash: '50.000' });

    await navigateSidebar(page, 'Birikimler');
    await page.getByRole('button', { name: 'Alım / Satım Ekle' }).click();
    let modal = page.getByRole('dialog');
    await modal.getByLabel('Miktar').fill('2');
    await modal.getByLabel('Birim Fiyat').fill('3.000');
    await modal.getByRole('button', { name: 'Kaydet' }).click();
    await expect(modal).toBeHidden();

    const posCard = page.locator('.ck-card', { hasText: 'Portföy Pozisyonları' });
    await expect(posCard).toContainText('Gram Altın (XAU)');
    await expect(posCard.locator('tbody tr td').nth(1)).toHaveText('2');

    await navigateSidebar(page, 'İşlemler');
    await expect(page.locator('.ck-list-item')).toHaveCount(1);
    await expect(page.locator('.ck-list-item').first()).toContainText('₺6.000,00');

    await navigateSidebar(page, 'Birikimler');
    await page.getByRole('button', { name: 'Alım / Satım Ekle' }).click();
    modal = page.getByRole('dialog');
    await modal.getByRole('tab', { name: 'Satım' }).click();
    await modal.getByLabel('Miktar').fill('5');
    await modal.getByLabel('Birim Fiyat').fill('3.200');
    await modal.getByRole('button', { name: 'Kaydet' }).click();

    await expect(modal).toBeVisible();
    await expect(modal).toContainText('Portföyünüzde bu miktarda satış yapabilecek varlık bulunmuyor.');
    await modal.getByRole('button', { name: 'Vazgeç' }).click();
    await expect(modal).toBeHidden();

    const historyCard = page.locator('.ck-card', { hasText: 'Alım / Satım Geçmişi' });
    await historyCard.getByRole('button', { name: 'Varlık işlemini sil' }).click();
    const confirmModal = page.getByRole('dialog');
    await confirmModal.getByRole('button', { name: 'Sil' }).click();
    await expect(confirmModal).toBeHidden();

    await expect(historyCard).toContainText('İşlem geçmişi boş');

    await navigateSidebar(page, 'İşlemler');
    await expect(page.locator('.ck-list-item')).toHaveCount(0);

    await navigateSidebar(page, 'Hesaplar');
    await expect(page.locator('.ck-card', { hasText: 'Nakit' }).first()).toContainText('₺50.000,00');

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
  });

  test('8. Analiz & Takvim: SVG grafikler, Bu Ay vs Geçen Ay tablosu, gün detayı ve TR bayram rozeti', async ({ page }) => {
    const errors = attachErrorCollectors(page);
    const { currentMonthMid, prevMonthMid } = getCurrentAndPrevMonthDates();

    await page.goto(BASE_URL);
    await completeOnboarding(page);

    await page.keyboard.press('n');
    let modal = page.getByRole('dialog');
    await modal.getByLabel('Tutar').fill('1.000');
    await modal.getByLabel('Kategori', { exact: true }).selectOption({ label: 'Market' });
    await modal.getByLabel('Tarih').fill(currentMonthMid);
    await modal.getByLabel('Yer / Kişi').fill('Bu Ay Market');
    await modal.getByRole('button', { name: 'Kaydet' }).click();
    await expect(modal).toBeHidden();

    await page.keyboard.press('n');
    modal = page.getByRole('dialog');
    await modal.getByLabel('Tutar').fill('600');
    await modal.getByLabel('Kategori', { exact: true }).selectOption({ label: 'Market' });
    await modal.getByLabel('Tarih').fill(prevMonthMid);
    await modal.getByLabel('Yer / Kişi').fill('Geçen Ay Market');
    await modal.getByRole('button', { name: 'Kaydet' }).click();
    await expect(modal).toBeHidden();

    await navigateSidebar(page, 'Analiz');
    await expect(page.locator('svg[aria-label*="trend grafiği"]')).toBeVisible();
    await expect(page.locator('svg[aria-label*="kategori gider dağılımı"]')).toBeVisible();

    const compCard = page.locator('.ck-card', { hasText: 'Bu Ay vs Geçen Ay' });
    await expect(compCard).toBeVisible();
    const row = compCard.locator('tbody tr', { hasText: 'Market' });
    await expect(row.locator('td').nth(1)).toHaveText('₺1.000,00');
    await expect(row.locator('td').nth(2)).toHaveText('₺600,00');

    await navigateSidebar(page, 'Takvim');
    await page.locator('.ck-calendar-cell:not(.ck-calendar-cell--empty)', { hasText: /^10/ }).first().click();
    const detailCard = page.locator('.ck-card', { hasText: `Gün Detayı — ${currentMonthMid}` });
    await expect(detailCard).toBeVisible();
    await expect(detailCard).toContainText('Bu Ay Market');

    const monthLabel = page.locator('.ck-month-picker__label');
    for (let i = 0; i < 12; i += 1) {
      const text = (await monthLabel.textContent()) || '';
      if (text.trim().startsWith('Ocak ')) {
        break;
      }
      await page.getByRole('button', { name: 'Sonraki ay' }).click();
    }
    await expect(monthLabel).toContainText('Ocak');
    await page.locator('.ck-calendar-cell:not(.ck-calendar-cell--empty)', { hasText: /^1(\D|$)/ }).first().click();

    const holidayDetailCard = page.locator('.ck-card', { hasText: 'Gün Detayı —' });
    await expect(holidayDetailCard).toContainText('Resmi / Dini Tatil');

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
  });

  test('9. Ayarlar: Gizlilik + Tema çakışmaz, JSON Yedek günceller, SİL onayı olmadan sıfırlanmaz', async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await page.goto(BASE_URL);
    await completeOnboarding(page);

    await page.keyboard.press('n');
    const txModal = page.getByRole('dialog');
    await txModal.getByLabel('Tutar').fill('300');
    await txModal.getByLabel('Yer / Kişi').fill('Silinecek İşlem');
    await txModal.getByRole('button', { name: 'Kaydet' }).click();
    await expect(txModal).toBeHidden();

    await navigateSidebar(page, 'Ayarlar');

    const privacyCheckbox = page.getByLabel('Gizlilik modunu etkinleştir (tüm tutarları bulanıklaştır)');
    await privacyCheckbox.check();
    await expect(page.locator('html')).toHaveAttribute('data-privacy', 'true');

    const themeSelect = page.getByLabel('Tema', { exact: true });
    await themeSelect.selectOption('dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('html')).toHaveAttribute('data-privacy', 'true');

    await themeSelect.selectOption('light');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('html')).toHaveAttribute('data-privacy', 'true');

    const backupCard = page.locator('.ck-card', { hasText: 'Yedekleme ve Veri Aktarımı' });
    await expect(backupCard).toContainText('Yedek Alınmadı');
    const downloadPromise = page.waitForEvent('download');
    await backupCard.getByRole('button', { name: 'JSON Yedek İndir' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^cebimdekikasa-yedek-.*\.json$/);
    await expect(backupCard).toContainText('Yedek Mevcut');
    await expect(page.locator('.ck-sidebar')).toContainText('Yedek Güncel');

    await page.getByRole('button', { name: 'Tüm Verileri Sıfırla' }).click();
    const resetModal = page.getByRole('dialog');
    const confirmBtn = resetModal.getByRole('button', { name: 'Kalıcı Olarak Sıfırla' });
    await expect(confirmBtn).toBeDisabled();

    await resetModal.getByLabel('Onay için "SİL" yazın').fill('HAYIR');
    await expect(confirmBtn).toBeDisabled();

    await resetModal.getByLabel('Onay için "SİL" yazın').fill('SİL');
    await expect(confirmBtn).toBeEnabled();
    await confirmBtn.click();
    await expect(resetModal).toBeHidden();

    await navigateSidebar(page, 'İşlemler');
    await expect(page.locator('.ck-list-item')).toHaveCount(0);

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
  });

  test('10. Responsive (1440×900 & 375×812), Daha Fazla çekmecesi ve konsol temizliği', async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await page.route(/coingecko|frankfurter/i, (route) => route.abort());

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(BASE_URL);
    await completeOnboarding(page);

    const desktopRoutes = ['Özet', 'İşlemler', 'Hesaplar', 'Bütçeler', 'Düzenli', 'Birikimler', 'Analiz', 'Takvim', 'Ayarlar', 'Rehber & SSS'];
    for (const label of desktopRoutes) {
      await navigateSidebar(page, label);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `Desktop overflow on ${label}`).toBeLessThanOrEqual(0);
    }

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${BASE_URL}#/dashboard`);
    const mobileDashOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(mobileDashOverflow, 'Mobile overflow on dashboard').toBeLessThanOrEqual(0);

    const morePages = [
      { label: 'Bütçeler', heading: 'Bütçeler' },
      { label: 'Düzenli', heading: 'Düzenli Ödemeler ve Gelirler' },
      { label: 'Birikimler', heading: 'Birikimler ve Portföy' },
      { label: 'Analiz', heading: 'Analiz ve Raporlar' },
      { label: 'Takvim', heading: 'Takvim' },
      { label: 'Ayarlar', heading: 'Ayarlar' },
      { label: 'Rehber & SSS', heading: 'Rehber & SSS' },
    ];

    for (const item of morePages) {
      await page.locator('.ck-bottomnav').getByRole('button', { name: 'Daha Fazla' }).click();
      const sheet = page.getByRole('dialog', { name: 'Diğer sayfalar' });
      await expect(sheet).toBeVisible();
      await sheet.getByRole('button', { name: item.label, exact: true }).click();
      await expect(sheet).toBeHidden();
      await expect(page.locator('h1.ck-page-title')).toHaveText(item.heading);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `Mobile overflow on ${item.label}`).toBeLessThanOrEqual(0);
    }

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
  });

  test('11. Şifreli Yedek (AES-GCM): .enc.json indirilir, yanlış parolada hata verir, doğru parolada geri yüklenir', async ({ page }, testInfo) => {
    const errors = attachErrorCollectors(page);
    await page.goto(BASE_URL);
    await completeOnboarding(page, { openingCash: '12.500' });

    await page.keyboard.press('n');
    const txModal = page.getByRole('dialog');
    await expect(txModal).toBeVisible();
    await txModal.getByLabel('Tutar').fill('750');
    await txModal.getByLabel('Yer / Kişi').fill('Şifreli Yedek Testi');
    await txModal.getByRole('button', { name: 'Kaydet' }).click();
    await expect(txModal).toBeHidden();

    await navigateSidebar(page, 'Ayarlar');
    const backupCard = page.locator('.ck-card', { hasText: 'Yedekleme ve Veri Aktarımı' });
    await backupCard.getByLabel('Yedek Parolası (İsteğe Bağlı)').fill('CokGizliParola!2026');

    const downloadPromise = page.waitForEvent('download');
    await backupCard.getByRole('button', { name: 'Şifreli Yedek İndir (.enc.json)' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^cebimdekikasa-yedek-.*\.enc\.json$/);

    const encPath = testInfo.outputPath('backup.enc.json');
    await download.saveAs(encPath);
    const rawContent = fs.readFileSync(encPath, 'utf8');
    const envelope = JSON.parse(rawContent);
    expect(envelope.encrypted).toBe(true);
    expect(typeof envelope.ciphertext).toBe('string');
    expect(envelope.ciphertext.length).toBeGreaterThan(20);
    expect(rawContent).not.toContain('Şifreli Yedek Testi');

    await page.getByRole('button', { name: 'Tüm Verileri Sıfırla' }).click();
    const resetModal = page.getByRole('dialog');
    await resetModal.getByLabel('Onay için "SİL" yazın').fill('SİL');
    await resetModal.getByRole('button', { name: 'Kalıcı Olarak Sıfırla' }).click();
    await expect(resetModal).toBeHidden();

    await navigateSidebar(page, 'İşlemler');
    await expect(page.locator('.ck-list-item')).toHaveCount(0);

    await navigateSidebar(page, 'Ayarlar');
    const restoreCard = page.locator('.ck-card', { hasText: 'Yedekleme ve Veri Aktarımı' });
    await restoreCard.locator('input[type="file"][accept*=".json"]').setInputFiles(encPath);

    const decryptModal = page.getByRole('dialog');
    await expect(decryptModal).toBeVisible();
    await expect(decryptModal).toContainText('Şifreli Yedek Parolası');

    await decryptModal.getByLabel('Yedek Parolası', { exact: true }).fill('YanlisParola123');
    await decryptModal.getByRole('button', { name: 'Çöz ve Geri Yükle' }).click();
    await expect(decryptModal).toBeVisible();
    await expect(decryptModal).toContainText('Parola yanlış veya şifreli yedek dosyası bozulmuş.');

    await decryptModal.getByLabel('Yedek Parolası', { exact: true }).fill('CokGizliParola!2026');
    await decryptModal.getByRole('button', { name: 'Çöz ve Geri Yükle' }).click();
    await expect(decryptModal).toBeHidden();

    await navigateSidebar(page, 'İşlemler');
    const restoredItem = page.locator('.ck-list-item', { hasText: 'Şifreli Yedek Testi' });
    await expect(restoredItem).toBeVisible();
    await expect(restoredItem).toContainText('₺750,00');

    await navigateSidebar(page, 'Özet');
    const netWorthCard = page.locator('.ck-stat-card', { hasText: 'Net Varlık' });
    await expect(netWorthCard).toContainText('₺11.750,00');

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
  });

  test('12. PWA & Offline & 0 CDN: manifest ve sw.js 200 döner, dış CDN isteği yapılmaz, 0 hata', async ({ page, request }) => {
    const errors = attachErrorCollectors(page);
    const cdnRe = /cdnjs|fonts\.googleapis|fonts\.gstatic|jsdelivr|unpkg|esm\.sh|bootstrapcdn|cdn\.tailwindcss/i;
    const cdnRequests = [];

    page.on('request', (req) => {
      const url = req.url();
      if (cdnRe.test(url)) {
        cdnRequests.push(url);
      }
    });

    const baseDir = new URL('./', BASE_URL).toString();
    const manifestUrl = new URL('manifest.webmanifest', baseDir).toString();
    const swUrl = new URL('sw.js', baseDir).toString();

    const manifestRes = await request.get(manifestUrl);
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(typeof manifest.name).toBe('string');
    expect(manifest.name.length).toBeGreaterThan(0);
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(manifest.icons.length).toBeGreaterThan(0);
    expect(manifest.display).toBe('standalone');

    const swRes = await request.get(swUrl);
    expect(swRes.status()).toBe(200);
    const swText = await swRes.text();
    expect(swText.length).toBeGreaterThan(0);

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', /manifest\.webmanifest/);
    await completeOnboarding(page);

    expect(cdnRequests).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
  });

  test('13. Opsiyonel Ürün Turu (2 aşamalı) ve Rehber & SSS erişim, arama, akordeon, destek linkleri', async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await page.goto(BASE_URL);
    await completeOnboarding(page);

    await expect(page.getByRole('dialog')).toHaveCount(0);

    const inviteBanner = page.getByRole('region', { name: 'Uygulama turu daveti' });
    await expect(inviteBanner).toBeVisible();
    await expect(inviteBanner.getByRole('button', { name: 'Tura Başla' })).toBeVisible();
    await expect(inviteBanner.getByRole('button', { name: 'Şimdi değil' })).toBeVisible();

    await inviteBanner.getByRole('button', { name: 'Tura Başla' }).click();
    const tourModal = page.getByRole('dialog');
    await expect(tourModal).toBeVisible();
    await expect(tourModal).toContainText('Cebimdeki Kasa Turu');
    await expect(tourModal).toContainText('Bölüm 1 · Temel');
    await expect(tourModal).toContainText('Adım 1 / 8');

    await tourModal.getByRole('button', { name: 'İleri' }).click();
    await expect(tourModal).toContainText('Adım 2 / 8');
    await tourModal.getByRole('button', { name: 'İleri' }).click();
    await expect(tourModal).toContainText('Adım 3 / 8');
    await tourModal.getByRole('button', { name: 'İleri' }).click();
    await expect(tourModal).toContainText('Adım 4 / 8');
    await expect(tourModal).toContainText('Bölüm 1 (Temel Kullanım) tamamlandı!');
    await expect(tourModal.getByRole('button', { name: 'Temel Bilgiler Yeterli, Bitir' })).toBeVisible();

    await tourModal.getByRole('button', { name: 'Detaylı Özelliklere Geç' }).click();
    await expect(tourModal).toContainText('Bölüm 2 · Detaylar');
    await expect(tourModal).toContainText('Adım 5 / 8');

    await tourModal.getByRole('button', { name: 'İleri' }).click();
    await expect(tourModal).toContainText('Adım 6 / 8');
    await tourModal.getByRole('button', { name: 'İleri' }).click();
    await expect(tourModal).toContainText('Adım 7 / 8');
    await tourModal.getByRole('button', { name: 'İleri' }).click();
    await expect(tourModal).toContainText('Adım 8 / 8');

    await tourModal.getByRole('button', { name: 'Rehber & SSS Sayfasına Git' }).click();
    await expect(tourModal).toBeHidden();
    await expect(page).toHaveURL(/#\/guide$/);
    await expect(page.locator('h1.ck-page-title')).toHaveText('Rehber & SSS');

    await navigateSidebar(page, 'Özet');
    await expect(page.locator('h1.ck-page-title')).toHaveText('Genel Bakış');
    await expect(inviteBanner).toHaveCount(0);

    await page.reload();
    await expect(page.locator('h1.ck-page-title')).toHaveText('Genel Bakış');
    await expect(inviteBanner).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await navigateSidebar(page, 'Rehber & SSS');
    await expect(page).toHaveURL(/#\/guide$/);
    await expect(page.locator('h1.ck-page-title')).toHaveText('Rehber & SSS');

    const faqSearch = page.getByLabel('SSS içinde ara');
    await faqSearch.fill('CVC');
    const faqTriggers = page.locator('.ck-faq-trigger');
    await expect(faqTriggers).toHaveCount(1);
    const cvcTrigger = faqTriggers.first();
    await expect(cvcTrigger).toContainText('CVC / CVV');
    await expect(cvcTrigger).toHaveAttribute('aria-expanded', 'false');

    await cvcTrigger.click();
    await expect(cvcTrigger).toHaveAttribute('aria-expanded', 'true');
    const panelId = await cvcTrigger.getAttribute('aria-controls');
    expect(panelId).toBeTruthy();
    await expect(page.locator(`#${panelId}`)).toBeVisible();

    await cvcTrigger.click();
    await expect(cvcTrigger).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator(`#${panelId}`)).toBeHidden();

    await faqSearch.fill('');
    await expect(faqTriggers).toHaveCount(11);

    const guideMailLink = page.locator('a[href^="mailto:berkaymanci@gmail.com"]');
    await expect(guideMailLink).toBeVisible();

    await page.getByRole('button', { name: 'Uygulama Turunu Başlat' }).click();
    await expect(tourModal).toBeVisible();
    await expect(tourModal).toContainText('Adım 1 / 8');
    await tourModal.getByRole('button', { name: 'İleri' }).click();
    await tourModal.getByRole('button', { name: 'İleri' }).click();
    await tourModal.getByRole('button', { name: 'İleri' }).click();
    await expect(tourModal).toContainText('Adım 4 / 8');
    await tourModal.getByRole('button', { name: 'Temel Bilgiler Yeterli, Bitir' }).click();
    await expect(tourModal).toBeHidden();

    await page.getByRole('button', { name: 'Uygulama Turunu Başlat' }).click();
    await expect(tourModal).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tourModal).toBeHidden();

    await page.getByRole('button', { name: 'Uygulama Turunu Başlat' }).click();
    await expect(tourModal).toBeVisible();
    await tourModal.getByRole('button', { name: 'Atla' }).click();
    await expect(tourModal).toBeHidden();

    await navigateSidebar(page, 'Ayarlar');
    await expect(page.locator('h1.ck-page-title')).toHaveText('Ayarlar');
    await expect(page.locator('a[href^="mailto:berkaymanci@gmail.com"]')).toBeVisible();

    await page.setViewportSize({ width: 375, height: 812 });
    await page.locator('.ck-bottomnav').getByRole('button', { name: 'Daha Fazla' }).click();
    const moreSheet = page.getByRole('dialog', { name: 'Diğer sayfalar' });
    await expect(moreSheet).toBeVisible();
    await moreSheet.getByRole('button', { name: 'Rehber & SSS', exact: true }).click();
    await expect(moreSheet).toBeHidden();
    await expect(page).toHaveURL(/#\/guide$/);
    await expect(page.locator('h1.ck-page-title')).toHaveText('Rehber & SSS');

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
  });

  test('14. v2 UX Parity — 3D Kart, Hızlı Harcama/Kategori, Birikim Grafiği & Tümünü Sat, Google Sheets TSV', async ({ page, context }) => {
    const errors = attachErrorCollectors(page);
    await page.route(/coingecko|frankfurter/i, (route) => route.abort());
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(BASE_URL);
    await completeOnboarding(page, { openingCash: '50.000' });

    await navigateSidebar(page, 'Hesaplar');
    await page.getByRole('button', { name: 'Kredi Kartı Ekle' }).click();
    const cardModal = page.getByRole('dialog');
    await expect(cardModal).toBeVisible();
    await expect(cardModal.getByLabel('Hesap Türü')).toHaveValue('credit');
    await expect(cardModal.getByLabel('Kart Limiti')).toBeVisible();

    const cvcFields = cardModal.locator('input[name*="cvc" i], input[name*="cvv" i], input[placeholder*="cvc" i], input[placeholder*="cvv" i]');
    await expect(cvcFields).toHaveCount(0);
    await expect(cardModal).not.toContainText(/cvc|cvv/i);

    await cardModal.getByLabel('Hesap Adı').fill('World Kart');
    await cardModal.getByLabel('Kart Limiti').fill('50000');
    await cardModal.getByLabel('Hesap Kesim Günü (1–31)').fill('15');
    await cardModal.getByLabel('Son Ödeme (+Gün)').fill('10');
    await cardModal.getByLabel('Kart Markası (Opsiyonel)').fill('Visa');
    await cardModal.getByLabel('Son 4 Hane (Opsiyonel)').fill('8899');
    await cardModal.getByLabel('Son Kullanma (AA/YY)').fill('08/29');

    const emeraldSwatch = cardModal.getByRole('button', { name: 'Zümrüt' });
    await emeraldSwatch.click();
    await expect(emeraldSwatch).toHaveAttribute('aria-pressed', 'true');

    await cardModal.getByRole('button', { name: 'Oluştur' }).click();
    await expect(cardModal).toBeHidden();

    const visualCardBtn = page.locator('button.ck-cc-scene');
    await expect(visualCardBtn).toBeVisible();
    await expect(visualCardBtn.locator('.ck-cc-card--emerald')).toBeVisible();
    await expect(visualCardBtn).toContainText('•••• •••• •••• 8899');
    await expect(visualCardBtn).toContainText('World Kart');
    await expect(visualCardBtn).toContainText('VISA');
    await expect(visualCardBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(visualCardBtn).not.toHaveClass(/ck-cc-scene--flipped/);

    await visualCardBtn.click();
    await expect(visualCardBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(visualCardBtn).toHaveClass(/ck-cc-scene--flipped/);
    await expect(visualCardBtn.locator('.ck-cc-face--back')).toContainText('08/29');

    await visualCardBtn.click();
    await expect(visualCardBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(visualCardBtn).not.toHaveClass(/ck-cc-scene--flipped/);

    await page.getByRole('button', { name: 'Bu Karta Harcama / Taksit Ekle' }).click();
    const cardTxModal = page.getByRole('dialog');
    await expect(cardTxModal).toBeVisible();
    await expect(cardTxModal).toContainText('Hızlı İşlem Ekle');
    const selectedAccountLabel = await cardTxModal.getByLabel('Hesap').evaluate((el) => {
      const sel = el;
      return sel.options[sel.selectedIndex]?.text ?? '';
    });
    expect(selectedAccountLabel).toBe('World Kart');
    await expect(cardTxModal.getByLabel('Taksit Sayısı (1–24)')).toBeVisible();
    await cardTxModal.getByRole('button', { name: 'Vazgeç' }).click();
    await expect(cardTxModal).toBeHidden();

    const desktopAccountsOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(desktopAccountsOverflow, 'Desktop overflow on Hesaplar (with 3D card)').toBeLessThanOrEqual(0);

    await navigateSidebar(page, 'Özet');
    const quickCard = page.locator('.ck-card', { hasText: 'Hızlı Harcama Ekle' });
    await expect(quickCard).toHaveCount(1);
    await expect(quickCard).toBeVisible();

    await quickCard.getByRole('button', { name: 'Hızlı yeni kategori ekle' }).click();
    const newCatInput = quickCard.getByLabel('Hızlı yeni kategori adı');
    await expect(newCatInput).toBeVisible();
    await newCatInput.fill('Kahveci');
    await quickCard.getByRole('button', { name: 'Ekle', exact: true }).click();
    await expect(newCatInput).toBeHidden();

    const quickCatLabel = await quickCard.getByLabel('Kategori', { exact: true }).evaluate((el) => {
      const sel = el;
      return sel.options[sel.selectedIndex]?.text ?? '';
    });
    expect(quickCatLabel).toBe('Kahveci');

    const quickPayeeInput = quickCard.getByLabel('Harcama Yeri');
    await quickPayeeInput.fill('Starbucks Kadıköy');
    await quickCard.getByLabel('Hesap / Kart').selectOption({ label: 'Nakit' });
    await quickCard.getByLabel('Tutar').fill('185');
    await quickCard.getByRole('button', { name: 'Kaydet' }).click();
    await expect(quickPayeeInput).toHaveValue('');

    const listAttr = await quickPayeeInput.getAttribute('list');
    expect(listAttr).toBeTruthy();
    const datalistOptions = await page.locator(`datalist[id="${listAttr}"] option`).evaluateAll((opts) =>
      opts.map((opt) => opt.getAttribute('value')),
    );
    expect(datalistOptions).toContain('Starbucks Kadıköy');

    const desktopDashOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(desktopDashOverflow, 'Desktop overflow on Özet').toBeLessThanOrEqual(0);

    await navigateSidebar(page, 'Birikimler');
    await page.getByRole('button', { name: 'Alım / Satım Ekle' }).click();
    let tradeModal = page.getByRole('dialog');
    await tradeModal.getByLabel('Miktar').fill('2');
    await tradeModal.getByLabel('Birim Fiyat').fill('3.000');
    await tradeModal.getByLabel('Nakit Hesabı').selectOption({ label: 'Nakit' });
    await tradeModal.getByRole('button', { name: 'Kaydet' }).click();
    await expect(tradeModal).toBeHidden();

    const portfolioChart = page.locator('svg[aria-label="Portföy maliyet ve güncel değer değişim grafiği"]');
    await expect(portfolioChart).toBeVisible();
    expect(await portfolioChart.locator('circle').count()).toBeGreaterThanOrEqual(1);

    const desktopSavingsOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(desktopSavingsOverflow, 'Desktop overflow on Birikimler').toBeLessThanOrEqual(0);

    const posCard = page.locator('.ck-card', { hasText: 'Portföy Pozisyonları' });
    const goldRow = posCard.locator('tbody tr', { hasText: 'Gram Altın (XAU)' });
    await expect(goldRow).toBeVisible();
    await goldRow.getByRole('button', { name: 'Tümünü Sat' }).click();

    tradeModal = page.getByRole('dialog');
    await expect(tradeModal).toBeVisible();
    await expect(tradeModal.getByRole('tab', { name: 'Satım' })).toHaveAttribute('aria-selected', 'true');
    await expect(tradeModal.getByLabel('Miktar')).toHaveValue('2');
    await tradeModal.getByLabel('Birim Fiyat').fill('3.500');
    await tradeModal.getByLabel('Nakit Hesabı').selectOption({ label: 'Nakit' });
    await tradeModal.getByRole('button', { name: 'Kaydet' }).click();
    await expect(tradeModal).toBeHidden();

    await expect(goldRow.locator('td').nth(1)).toHaveText('0');
    await expect(goldRow).toContainText('Kapalı');
    await expect(goldRow.getByRole('button', { name: 'Tümünü Sat' })).toHaveCount(0);

    await navigateSidebar(page, 'Hesaplar');
    await expect(page.locator('.ck-card', { hasText: 'Nakit' }).first()).toContainText('₺50.815,00');

    await navigateSidebar(page, 'İşlemler');
    await page.getByRole('button', { name: "Google Sheets'e Kopyala" }).click();
    await expect(page.getByText(/Google Sheets'e yapıştırmak için panoya kopyalandı/)).toBeVisible();

    const tsvText = await page.evaluate(() => navigator.clipboard.readText());
    expect(tsvText).toContain('\t');
    const tsvLines = tsvText.trim().split(/\r?\n/);
    expect(tsvLines.length).toBeGreaterThanOrEqual(2);
    expect(tsvLines[0].split('\t').length).toBeGreaterThanOrEqual(5);
    expect(tsvText).toContain('Starbucks Kadıköy');
    expect(tsvText).toContain('Kahveci');

    const desktopTxOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(desktopTxOverflow, 'Desktop overflow on İşlemler').toBeLessThanOrEqual(0);

    await page.setViewportSize({ width: 375, height: 812 });
    const mobileHashes = ['#/dashboard', '#/accounts', '#/savings', '#/transactions', '#/settings'];
    for (const hash of mobileHashes) {
      await page.goto(`${BASE_URL}${hash}`);
      const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(mobileOverflow, `Mobile overflow on ${hash}`).toBeLessThanOrEqual(0);
    }

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
  });

  test('15. Spotlight Product Tour, Zorunlu Format Maskeleri & Erken Sürüm (Beta) Notu', async ({ page }) => {
    const errors = attachErrorCollectors(page);
    await page.route(/coingecko|frankfurter/i, (route) => route.abort());

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(BASE_URL);
    await completeOnboarding(page, { openingCash: '25.000' });

    const assertSpotlightMatchesTarget = async (targetLocator, label) => {
      const spotlight = page.locator('.ck-tour-spotlight');
      const popover = page.locator('.ck-tour-popover[role="dialog"]');
      await expect(spotlight, `${label}: spotlight visible`).toBeVisible();
      await expect(popover, `${label}: popover visible`).toBeVisible();

      await expect
        .poll(
          async () => {
            const sBox = await spotlight.boundingBox();
            const tBox = await targetLocator.boundingBox();
            if (!sBox || !tBox) return false;
            const tol = 24;
            return (
              Math.abs(sBox.x - (tBox.x - 8)) <= tol &&
              Math.abs(sBox.y - (tBox.y - 8)) <= tol &&
              Math.abs(sBox.width - (tBox.width + 16)) <= tol * 2 &&
              Math.abs(sBox.height - (tBox.height + 16)) <= tol * 2
            );
          },
          { message: `${label}: spotlight rect should align with target`, timeout: 5000 },
        )
        .toBe(true);

      const pBox = await popover.boundingBox();
      expect(pBox, `${label}: popover boundingBox`).not.toBeNull();
      const vp = page.viewportSize();
      expect(pBox.x, `${label}: popover left inside viewport`).toBeGreaterThanOrEqual(0);
      expect(pBox.y, `${label}: popover top inside viewport`).toBeGreaterThanOrEqual(0);
      expect(pBox.x + pBox.width, `${label}: popover right inside viewport`).toBeLessThanOrEqual(vp.width);
      expect(pBox.y + pBox.height, `${label}: popover bottom inside viewport`).toBeLessThanOrEqual(vp.height);
    };

    const inviteBanner = page.getByRole('region', { name: 'Uygulama turu daveti' });
    await expect(inviteBanner).toBeVisible();
    await inviteBanner.getByRole('button', { name: 'Tura Başla' }).click();

    const tourPopover = page.locator('.ck-tour-popover[role="dialog"]');
    await expect(tourPopover).toBeVisible();
    await expect(tourPopover).toContainText('Adım 1 / 8');
    await assertSpotlightMatchesTarget(page.locator('[data-tour="dashboard-stats"]'), 'Adım 1 (dashboard-stats)');

    await tourPopover.getByRole('button', { name: 'İleri' }).click();
    await expect(tourPopover).toContainText('Adım 2 / 8');
    await assertSpotlightMatchesTarget(page.locator('[data-tour="quick-expense"]'), 'Adım 2 (quick-expense)');

    await tourPopover.getByRole('button', { name: 'İleri' }).click();
    await expect(tourPopover).toContainText('Adım 3 / 8');
    await tourPopover.getByRole('button', { name: 'İleri' }).click();
    await expect(tourPopover).toContainText('Adım 4 / 8');

    await tourPopover.getByRole('button', { name: 'Detaylı Özelliklere Geç' }).click();
    await expect(tourPopover).toContainText('Bölüm 2 · Detaylar');
    await expect(tourPopover).toContainText('Adım 5 / 8');
    await expect(page).toHaveURL(/#\/accounts$/);
    await expect(page.locator('h1.ck-page-title')).toHaveText('Hesaplar ve Kartlar');
    await assertSpotlightMatchesTarget(
      page.locator('.ck-sidebar [data-tour="nav-accounts"]'),
      'Adım 5 (nav-accounts)',
    );

    await tourPopover.getByRole('button', { name: 'İleri' }).click();
    await expect(tourPopover).toContainText('Adım 6 / 8');
    await tourPopover.getByRole('button', { name: 'İleri' }).click();
    await expect(tourPopover).toContainText('Adım 7 / 8');
    await tourPopover.getByRole('button', { name: 'İleri' }).click();
    await expect(tourPopover).toContainText('Adım 8 / 8');

    await tourPopover.getByRole('button', { name: 'Rehber & SSS Sayfasına Git' }).click();
    await expect(tourPopover).toBeHidden();
    await expect(page).toHaveURL(/#\/guide$/);
    await expect(page.locator('h1.ck-page-title')).toHaveText('Rehber & SSS');

    await navigateSidebar(page, 'Hesaplar');
    await page.getByRole('button', { name: 'Kredi Kartı Ekle' }).click();
    const cardModal = page.getByRole('dialog');
    await expect(cardModal).toBeVisible();

    await cardModal.getByLabel('Hesap Adı').fill('Maske Test Kart');
    await cardModal.getByLabel('Kart Limiti').fill('30000');
    await cardModal.getByLabel('Hesap Kesim Günü (1–31)').fill('15');
    await cardModal.getByLabel('Son Ödeme (+Gün)').fill('10');

    const expiryInput = cardModal.getByLabel('Son Kullanma (AA/YY)');
    await expiryInput.click();
    await expiryInput.pressSequentially('1111');
    await expect(expiryInput).toHaveValue('11/11');

    await expiryInput.fill('');
    await expiryInput.pressSequentially('1329');
    await expect(expiryInput).toHaveValue('13/29');

    const last4Input = cardModal.getByLabel('Son 4 Hane (Opsiyonel)');
    await last4Input.click();
    await last4Input.pressSequentially('ab12');
    await expect(last4Input).toHaveValue('12');

    await cardModal.getByRole('button', { name: 'Oluştur' }).click();
    await expect(cardModal).toBeVisible();
    await expect(cardModal).toContainText('Son kullanma AA/YY biçiminde ve geçerli ay (01–12) olmalıdır.');
    await expect(cardModal).toContainText('Son 4 hane tam 4 rakam olmalıdır.');

    await expiryInput.fill('');
    await expiryInput.pressSequentially('0829');
    await expect(expiryInput).toHaveValue('08/29');

    await last4Input.fill('');
    await last4Input.pressSequentially('4321');
    await expect(last4Input).toHaveValue('4321');

    await cardModal.getByRole('button', { name: 'Oluştur' }).click();
    await expect(cardModal).toBeHidden();
    await expect(page.locator('button.ck-cc-scene')).toContainText('•••• •••• •••• 4321');

    await page.keyboard.press('n');
    const txModal = page.getByRole('dialog');
    await expect(txModal).toBeVisible();
    const moneyInput = txModal.getByLabel('Tutar');
    await moneyInput.click();
    await moneyInput.pressSequentially('abc12,345');
    await expect(moneyInput).toHaveValue('12,34');
    await txModal.getByRole('button', { name: 'Vazgeç' }).click();
    await expect(txModal).toBeHidden();

    await navigateSidebar(page, 'Birikimler');
    await page.getByRole('button', { name: 'Alım / Satım Ekle' }).click();
    const tradeModal = page.getByRole('dialog');
    await expect(tradeModal).toBeVisible();
    const qtyInput = tradeModal.getByLabel('Miktar');
    await qtyInput.click();
    await qtyInput.pressSequentially('abc0,123456789');
    await expect(qtyInput).toHaveValue('0.12345678');
    await tradeModal.getByRole('button', { name: 'Vazgeç' }).click();
    await expect(tradeModal).toBeHidden();

    const desktopBetaNote = page.locator('.ck-beta-note--sidebar');
    await expect(desktopBetaNote).toBeVisible();
    await expect(desktopBetaNote).toContainText('Erken Sürüm (Beta)');
    const desktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(desktopOverflow, 'Desktop overflow with beta note').toBeLessThanOrEqual(0);

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${BASE_URL}#/dashboard`);
    const mobileBetaNote = page.locator('.ck-beta-note--mobile');
    await expect(mobileBetaNote).toBeVisible();
    await expect(mobileBetaNote).toContainText('Erken Sürüm (Beta)');
    const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(mobileOverflow, 'Mobile overflow with beta note').toBeLessThanOrEqual(0);

    expect(errors.pageErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
  });
});
