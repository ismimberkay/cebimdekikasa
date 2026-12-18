import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_CASH_ACCOUNT_ID,
  createDatabase,
  seedDefaultData,
  type CebimdekiKasaDB,
} from './db';
import {
  DEFAULT_BANK_ACCOUNT_ID,
  PRE_MIGRATION_BACKUP_KEY,
  importLegacyIntoDb,
  migrateLegacyToV3,
  readLegacyLocalStorage,
  type LegacyBackupData,
} from './migration';
import { createTransaction, listAccounts, listTransactions } from './repositories';

function createMemoryStorage(initial: Record<string, string>): Pick<Storage, 'getItem'> {
  return {
    getItem(key: string): string | null {
      return Object.prototype.hasOwnProperty.call(initial, key) ? (initial[key] ?? null) : null;
    },
  };
}

let dbCounter = 0;

function makeIsolatedDb(): CebimdekiKasaDB {
  dbCounter += 1;
  return createDatabase(`test_mig_${Date.now()}_${dbCounter}_${Math.random().toString(36).slice(2)}`);
}

describe('readLegacyLocalStorage', () => {
  it('reads all legacy localStorage keys including aliases and ignores malformed JSON', () => {
    const storage = createMemoryStorage({
      exp_data_version: '2',
      exp_data: JSON.stringify([{ merchant: 'Migros', amount: 15000, isoDate: '2025-04-01' }]),
      exp_cards: JSON.stringify([{ name: 'Bonus', limit: 5000000, cvc: '123', number: '4543 0000 1111 9876' }]),
      exp_balance_logs: JSON.stringify([{ title: 'Burs', amount: 250000, isoDate: '2025-04-02' }]),
      exp_recurring_plans: JSON.stringify([{ name: 'Netflix', amount: 22999, day: 15 }]),
      exp_recurring_incomes: JSON.stringify([{ name: 'Maaş', amount: 5000000, day: 1 }]),
      exp_assets: JSON.stringify([{ type: 'gram-altin', amount: 2, price: 350000, isoDate: '2025-04-03' }]),
      exp_categories: JSON.stringify(['Kahve', 'Kitap']),
      exp_theme: 'dark',
      exp_privacy: 'true',
      exp_last_sync: '2025-04-05T12:00:00.000Z',
    });

    const data = readLegacyLocalStorage(storage);
    expect(data.dataVersion).toBe(2);
    expect(data.expenses).toHaveLength(1);
    expect(data.cards).toHaveLength(1);
    expect(data.balanceLogs).toHaveLength(1);
    expect(data.recurringPlans).toHaveLength(1);
    expect(data.recurringIncomes).toHaveLength(1);
    expect(data.assets).toHaveLength(1);
    expect(data.categories).toEqual(['Kahve', 'Kitap']);
    expect(data.theme).toBe('dark');
    expect(data.isDark).toBe(true);
    expect(data.isPrivacyMode).toBe(true);
    expect(data.lastSync).toBe('2025-04-05T12:00:00.000Z');
  });

  it('prefers exp_logs over exp_data and handles corrupted JSON safely', () => {
    const storage = createMemoryStorage({
      exp_logs: JSON.stringify([{ merchant: 'A101', amount: 5000, isoDate: '2025-04-01' }]),
      exp_data: JSON.stringify([{ merchant: 'Old', amount: 1000, isoDate: '2025-04-01' }]),
      exp_cards: '{not-valid-json',
    });

    const data = readLegacyLocalStorage(storage);
    expect(data.expenses).toHaveLength(1);
    expect(data.expenses?.[0]?.merchant).toBe('A101');
    expect(data.cards).toEqual([]);
  });
});

describe('migrateLegacyToV3', () => {
  it('strips CVC (K4), maps card names to accountId (Y4), converts isPayment to transfer (Y6), parses installments (O11), migrates standalone balanceLogs, and ensures Abonelik category (D4)', () => {
    const legacy: LegacyBackupData = {
      dataVersion: 2,
      cards: [
        {
          name: 'Bonus Kart',
          limit: 5000000,
          cutoff: 15,
          dueOffsetDays: 10,
          brand: 'Garanti',
          number: '4543 1234 5678 4321',
          cvc: '987',
        },
        {
          name: 'Axess',
          limit: 3000000,
          cutoffDay: 20,
          cvv: '321',
        },
      ],
      expenses: [
        {
          merchant: 'Teknosa (1/3)',
          amount: 333400,
          category: 'Elektronik',
          method: 'Bonus Kart',
          isoDate: '2025-01-10',
        },
        {
          merchant: 'Teknosa (2/3)',
          amount: 333300,
          category: 'Elektronik',
          method: 'Bonus Kart',
          isoDate: '2025-02-10',
        },
        {
          merchant: 'Teknosa (3/3)',
          amount: 333300,
          category: 'Elektronik',
          method: 'Bonus Kart',
          isoDate: '2025-03-10',
        },
        {
          merchant: 'Bonus Kart Ekstre Ödemesi',
          amount: 333400,
          method: 'Bonus Kart',
          isoDate: '2025-01-25',
          isPayment: true,
        },
        {
          merchant: 'Kira Havale',
          amount: 1500000,
          category: 'Fatura',
          method: 'Banka Havale',
          isoDate: '2025-01-05',
        },
      ],
      balanceLogs: [
        {
          title: 'Linked Expense Log',
          amount: -333400,
          isoDate: '2025-01-10',
          expenseId: 101,
        },
        {
          title: 'Linked Asset Log',
          amount: -700000,
          isoDate: '2025-01-12',
          assetId: 202,
        },
        {
          title: 'Freelance Gelir',
          amount: 400000,
          isoDate: '2025-01-15',
        },
        {
          title: 'Nakit Düzeltme',
          amount: -5000,
          isoDate: '2025-01-16',
        },
      ],
      recurringPlans: [
        {
          name: 'Spotify',
          amount: 9999,
          day: 12,
          method: 'Axess',
          autoPay: true,
          cashbackType: 'percent',
          cashbackValue: 50,
          campaignEnd: '2025-12-31',
          startDate: '2025-01-01',
        },
      ],
      recurringIncomes: [
        {
          name: 'Maaş',
          amount: 5000000,
          day: 1,
          startDate: '2025-01-01',
        },
      ],
      assets: [
        {
          type: 'gram-altin',
          amount: 2,
          price: 350000,
          isoDate: '2025-01-12',
          tradeType: 'buy',
        },
      ],
      categories: ['Elektronik'],
      isDark: true,
      isPrivacyMode: true,
    };

    const result = migrateLegacyToV3(legacy, {
      now: '2025-05-01',
      exportedAt: '2025-05-01T10:00:00.000Z',
    });

    expect(result.needsUnitConfirmation).toBeUndefined();
    expect(result.report.unitUsed).toBe('kurus');
    expect(result.report.strippedCvcCount).toBe(2);
    expect(result.report.transfersMigrated).toBe(1);
    expect(result.report.installmentsMigrated).toBe(3);

    const bonusAccount = result.payload.accounts.find((a) => a.name === 'Bonus Kart');
    const axessAccount = result.payload.accounts.find((a) => a.name === 'Axess');
    expect(bonusAccount).toBeDefined();
    expect(axessAccount).toBeDefined();
    expect(bonusAccount?.credit?.last4).toBe('4321');
    expect('cvc' in (bonusAccount?.credit ?? {})).toBe(false);
    expect('cvv' in (axessAccount?.credit ?? {})).toBe(false);

    const installments = result.payload.transactions.filter((t) => t.installment !== undefined);
    expect(installments).toHaveLength(3);
    expect(installments.every((t) => t.accountId === bonusAccount?.id)).toBe(true);
    expect(installments.every((t) => t.payee === 'Teknosa')).toBe(true);
    const groupIds = new Set(installments.map((t) => t.installment?.groupId));
    expect(groupIds.size).toBe(1);
    expect(installments.map((t) => t.installment?.index)).toEqual([1, 2, 3]);

    const transfer = result.payload.transactions.find((t) => t.type === 'transfer');
    expect(transfer).toBeDefined();
    expect(transfer?.accountId).toBe(DEFAULT_CASH_ACCOUNT_ID);
    expect(transfer?.toAccountId).toBe(bonusAccount?.id);
    expect(transfer?.amount).toBe(333400);

    const bankTx = result.payload.transactions.find((t) => t.payee === 'Kira Havale');
    expect(bankTx?.accountId).toBe(DEFAULT_BANK_ACCOUNT_ID);

    const freelance = result.payload.transactions.find((t) => t.payee === 'Freelance Gelir');
    expect(freelance?.type).toBe('income');
    expect(freelance?.amount).toBe(400000);
    expect(freelance?.categoryId).toBe('cat_ek_gelir');

    const cashAdj = result.payload.transactions.find((t) => t.payee === 'Nakit Düzeltme');
    expect(cashAdj?.type).toBe('expense');
    expect(cashAdj?.amount).toBe(5000);

    expect(
      result.payload.transactions.some((t) => t.payee === 'Linked Expense Log' || t.payee === 'Linked Asset Log'),
    ).toBe(false);

    expect(result.payload.categories.some((c) => c.id === 'cat_abonelik' && c.name === 'Abonelik')).toBe(true);
    const spotifyRule = result.payload.recurringRules.find((r) => r.name === 'Spotify');
    expect(spotifyRule?.categoryId).toBe('cat_abonelik');
    expect(spotifyRule?.accountId).toBe(axessAccount?.id);

    expect(result.payload.assetTrades).toHaveLength(1);
    expect(result.payload.assetTrades[0]?.symbol).toBe('XAU_G');
    expect(result.payload.settings.theme).toBe('dark');
    expect(result.payload.settings.privacy).toBe(true);
  });

  it('distinguishes v1 TL, v2 kurus, and ambiguous unit requiring confirmation', () => {
    const v1 = migrateLegacyToV3({
      dataVersion: 1,
      expenses: [{ merchant: 'Kahve', amount: 125.5, isoDate: '2025-04-01' }],
    });
    expect(v1.report.unitUsed).toBe('tl');
    expect(v1.needsUnitConfirmation).toBeUndefined();
    expect(v1.payload.transactions[0]?.amount).toBe(12550);

    const v2 = migrateLegacyToV3({
      dataVersion: 2,
      expenses: [{ merchant: 'Kahve', amount: 12550, isoDate: '2025-04-01' }],
    });
    expect(v2.report.unitUsed).toBe('kurus');
    expect(v2.needsUnitConfirmation).toBeUndefined();
    expect(v2.payload.transactions[0]?.amount).toBe(12550);

    const ambiguous = migrateLegacyToV3({
      expenses: [
        { merchant: 'Ekmek', amount: 100, isoDate: '2025-04-01' },
        { merchant: 'Su', amount: 250, isoDate: '2025-04-02' },
      ],
    });
    expect(ambiguous.needsUnitConfirmation).toBe(true);

    const overridden = migrateLegacyToV3(
      {
        expenses: [{ merchant: 'Ekmek', amount: 100, isoDate: '2025-04-01' }],
      },
      { unitOverride: 'tl' },
    );
    expect(overridden.needsUnitConfirmation).toBeUndefined();
    expect(overridden.report.unitUsed).toBe('tl');
    expect(overridden.payload.transactions[0]?.amount).toBe(10000);
  });

  it('preserves recurringPlans.campaignEndDate as cashback.until and expenses.description as note', () => {
    const result = migrateLegacyToV3({
      dataVersion: 2,
      expenses: [
        {
          merchant: 'Migros',
          amount: 12000,
          isoDate: '2025-04-10',
          description: 'Haftalık mutfak alışverişi',
        },
      ],
      recurringPlans: [
        {
          name: 'YouTube Premium',
          amount: 7999,
          day: 5,
          cashbackType: 'percent',
          cashbackValue: 50,
          campaignEndDate: '2025-12-31',
          startDate: '2025-01-05',
        },
      ],
    });

    expect(result.payload.transactions[0]?.note).toBe('Haftalık mutfak alışverişi');
    expect(result.payload.recurringRules[0]?.cashback).toEqual({
      type: 'percent',
      value: 50,
      until: '2025-12-31',
    });
  });

  it('skips asset-related balanceLogs without assetId to prevent double counting', () => {
    const result = migrateLegacyToV3({
      dataVersion: 2,
      balanceLogs: [
        { title: 'Varlık Satışı (Tümü): Gram Altın', amount: 700000, isoDate: '2025-04-01' },
        { title: 'Düzenleme: USD alımı', amount: -38000, isoDate: '2025-04-02' },
        { title: 'İptal: BTC', amount: 100000, isoDate: '2025-04-03' },
        { title: 'Bağımsız Gelir', amount: 250000, isoDate: '2025-04-04' },
      ],
    });

    expect(result.payload.transactions).toHaveLength(1);
    expect(result.payload.transactions[0]?.payee).toBe('Bağımsız Gelir');
  });

  it('migrates scientific-notation BTC quantity (1e-7) cleanly as "0.0000001"', () => {
    const result = migrateLegacyToV3({
      dataVersion: 2,
      assets: [
        {
          type: 'btc',
          amount: 0.0000001,
          price: 350000000,
          isoDate: '2025-04-05',
          tradeType: 'buy',
        },
      ],
    });

    expect(result.payload.assetTrades).toHaveLength(1);
    expect(result.payload.assetTrades[0]?.symbol).toBe('BTC');
    expect(result.payload.assetTrades[0]?.quantity).toBe('0.0000001');
  });
});

describe('importLegacyIntoDb', () => {
  let db: CebimdekiKasaDB;

  beforeEach(() => {
    db = makeIsolatedDb();
  });

  afterEach(async () => {
    await db.delete();
  });

  it('saves preMigrationBackup snapshot before atomically writing migrated data', async () => {
    await seedDefaultData(db);
    await createTransaction(db, {
      type: 'expense',
      amount: 9999,
      date: '2025-01-01',
      accountId: DEFAULT_CASH_ACCOUNT_ID,
      payee: 'Existing Tx Before Migration',
    });

    const result = await importLegacyIntoDb(db, {
      dataVersion: 2,
      cards: [{ name: 'World', limit: 1000000, cutoffDay: 5 }],
      expenses: [{ merchant: 'Market', amount: 4500, method: 'World', isoDate: '2025-04-10' }],
    });

    expect(result.report.transactionsMigrated).toBe(1);

    const snapshot = await db.meta.get(PRE_MIGRATION_BACKUP_KEY);
    expect(snapshot).toBeDefined();
    const snapshotValue = snapshot?.value as { transactions: Array<{ payee?: string }> };
    expect(snapshotValue.transactions).toHaveLength(1);
    expect(snapshotValue.transactions[0]?.payee).toBe('Existing Tx Before Migration');

    const currentTxs = await listTransactions(db);
    expect(currentTxs).toHaveLength(1);
    expect(currentTxs[0]?.payee).toBe('Market');

    const currentAccounts = await listAccounts(db);
    expect(currentAccounts.some((a) => a.name === 'World')).toBe(true);
  });

  it('throws on ambiguous legacy unit without unitOverride and leaves existing DB intact', async () => {
    await seedDefaultData(db);
    await createTransaction(db, {
      type: 'expense',
      amount: 4200,
      date: '2025-03-01',
      accountId: DEFAULT_CASH_ACCOUNT_ID,
      payee: 'Untouched Existing Tx',
    });

    await expect(
      importLegacyIntoDb(db, {
        expenses: [{ merchant: 'Simit', amount: 20, isoDate: '2025-04-01' }],
      }),
    ).rejects.toThrow(/unit confirmation/i);

    const txs = await listTransactions(db);
    expect(txs).toHaveLength(1);
    expect(txs[0]?.payee).toBe('Untouched Existing Tx');
    expect(await db.meta.get(PRE_MIGRATION_BACKUP_KEY)).toBeUndefined();
  });

  it('normalizes legacy card expiry and last4 and drops invalid values safely', () => {
    const result = migrateLegacyToV3({
      dataVersion: 2,
      cards: [
        { name: 'Normalize Kart', limit: 100000, cutoffDay: 10, last4: 'ab4321', expiry: '0829' },
        { name: 'Invalid Kart', limit: 100000, cutoffDay: 15, last4: '12', expiry: '13/99' },
      ],
    });

    const normalized = result.payload.accounts.find((a) => a.name === 'Normalize Kart');
    const invalid = result.payload.accounts.find((a) => a.name === 'Invalid Kart');
    expect(normalized?.credit?.last4).toBe('4321');
    expect(normalized?.credit?.expiry).toBe('08/29');
    expect(invalid?.credit?.last4).toBeUndefined();
    expect(invalid?.credit?.expiry).toBeUndefined();
  });
});
