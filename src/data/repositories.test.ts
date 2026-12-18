import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_CASH_ACCOUNT_ID,
  DEFAULT_CATEGORIES,
  DEFAULT_SETTINGS,
  createDatabase,
  seedDefaultData,
  type CebimdekiKasaDB,
} from './db';
import {
  addTrade,
  archiveAccount,
  createAccount,
  createCategory,
  createInstallments,
  createRecurringRule,
  createTransaction,
  getAccount,
  getSettings,
  getTransaction,
  hardDeleteTransaction,
  listAccounts,
  listBudgets,
  listCategories,
  listRecurringRules,
  listTrades,
  listTransactions,
  processDueRules,
  purgeExpiredTrash,
  removeBudget,
  removeCategory,
  removeRecurringRule,
  removeTrade,
  restoreFromTrash,
  softDeleteTransaction,
  toggleRecurringActive,
  unarchiveAccount,
  updateAccount,
  updateCategory,
  updateRecurringRule,
  updateSettings,
  updateTransaction,
  upsertBudget,
} from './repositories';

let dbCounter = 0;

function makeIsolatedDb(): CebimdekiKasaDB {
  dbCounter += 1;
  return createDatabase(`test_repos_${Date.now()}_${dbCounter}_${Math.random().toString(36).slice(2)}`);
}

describe('repositories & db', () => {
  let db: CebimdekiKasaDB;

  beforeEach(() => {
    db = makeIsolatedDb();
  });

  afterEach(async () => {
    await db.delete();
  });

  describe('seedDefaultData', () => {
    it('is idempotent and does not duplicate or overwrite existing records', async () => {
      await seedDefaultData(db);
      await updateSettings(db, { theme: 'dark', privacy: true });
      await seedDefaultData(db);

      const accounts = await listAccounts(db, { includeArchived: true });
      const categories = await listCategories(db);
      const settings = await getSettings(db);

      expect(accounts).toHaveLength(1);
      expect(accounts[0]?.id).toBe(DEFAULT_CASH_ACCOUNT_ID);
      expect(categories).toHaveLength(DEFAULT_CATEGORIES.length);
      expect(settings.theme).toBe('dark');
      expect(settings.privacy).toBe(true);
    });
  });

  describe('accountsRepo (O9, O10)', () => {
    it('enforces case-insensitive Turkish unique account names on create and update', async () => {
      await seedDefaultData(db);

      await expect(
        createAccount(db, { name: '  nakit  ', type: 'cash' }),
      ).rejects.toThrow(/already exists/i);

      await expect(
        createAccount(db, { name: 'NAKİT', type: 'bank' }),
      ).rejects.toThrow(/already exists/i);

      const bank = await createAccount(db, {
        name: 'İş Bankası',
        type: 'bank',
        openingBalance: 100000,
      });
      expect(bank.currency).toBe('TRY');

      await expect(
        updateAccount(db, bank.id, { name: 'Nakit' }),
      ).rejects.toThrow(/already exists/i);

      const renamed = await updateAccount(db, bank.id, { name: 'Garanti Bankası' });
      expect(renamed.name).toBe('Garanti Bankası');
    });

    it('archives and unarchives accounts without deleting them', async () => {
      await seedDefaultData(db);
      const card = await createAccount(db, {
        name: 'Maximum',
        type: 'credit',
        credit: { limit: 2000000, cutoffDay: 10, dueOffsetDays: 10 },
      });

      const archived = await archiveAccount(db, card.id);
      expect(archived.archived).toBe(true);

      const activeOnly = await listAccounts(db);
      expect(activeOnly.some((a) => a.id === card.id)).toBe(false);

      const withArchived = await listAccounts(db, { includeArchived: true });
      expect(withArchived.some((a) => a.id === card.id)).toBe(true);

      const creditOnly = await listAccounts(db, { includeArchived: true, type: 'credit' });
      expect(creditOnly).toHaveLength(1);
      expect(creditOnly[0]?.id).toBe(card.id);

      const fetched = await getAccount(db, card.id);
      expect(fetched?.archived).toBe(true);

      const unarchived = await unarchiveAccount(db, card.id);
      expect(unarchived.archived).toBe(false);
      expect((await listAccounts(db)).some((a) => a.id === card.id)).toBe(true);
    });
  });

  describe('categoriesRepo', () => {
    it('lists by kind, enforces unique name per kind, updates, and removes', async () => {
      await seedDefaultData(db);
      const expenses = await listCategories(db, 'expense');
      const incomes = await listCategories(db, 'income');
      expect(expenses.every((c) => c.kind === 'expense')).toBe(true);
      expect(incomes.every((c) => c.kind === 'income')).toBe(true);

      await expect(
        createCategory(db, {
          name: 'market',
          icon: 'tag',
          color: '#000000',
          kind: 'expense',
        }),
      ).rejects.toThrow(/already exists/i);

      const customIncome = await createCategory(db, {
        name: 'Market',
        icon: 'tag',
        color: '#111111',
        kind: 'income',
      });
      expect(customIncome.kind).toBe('income');

      const updated = await updateCategory(db, customIncome.id, { name: 'Kira Geliri' });
      expect(updated.name).toBe('Kira Geliri');

      await removeCategory(db, customIncome.id);
      const afterRemove = await listCategories(db, 'income');
      expect(afterRemove.some((c) => c.id === customIncome.id)).toBe(false);
    });
  });

  describe('transactionsRepo (O11, trash retention)', () => {
    it('filters by type, accountId (including toAccountId), category, date range, and Turkish search', async () => {
      await seedDefaultData(db);
      const bank = await createAccount(db, { name: 'Ziraat', type: 'bank' });

      const tx1 = await createTransaction(db, {
        type: 'expense',
        amount: 5000,
        date: '2025-04-10',
        accountId: DEFAULT_CASH_ACCOUNT_ID,
        categoryId: 'cat_market',
        payee: 'İstanbul Market',
        note: 'Haftalık alışveriş',
        tags: ['gıda'],
      });

      const tx2 = await createTransaction(db, {
        type: 'transfer',
        amount: 20000,
        date: '2025-04-15',
        accountId: DEFAULT_CASH_ACCOUNT_ID,
        toAccountId: bank.id,
        payee: 'Bankaya Yatırma',
      });

      const tx3 = await createTransaction(db, {
        type: 'income',
        amount: 100000,
        date: '2025-04-20',
        accountId: bank.id,
        categoryId: 'cat_maas',
        payee: 'Maaş',
      });

      const byBank = await listTransactions(db, { accountId: bank.id });
      expect(byBank.map((t) => t.id)).toEqual([tx3.id, tx2.id]);

      const byRange = await listTransactions(db, {
        startDate: '2025-04-12',
        endDate: '2025-04-18',
      });
      expect(byRange.map((t) => t.id)).toEqual([tx2.id]);

      const byType = await listTransactions(db, { type: 'expense' });
      expect(byType.map((t) => t.id)).toEqual([tx1.id]);

      const byCategory = await listTransactions(db, { categoryId: 'cat_market' });
      expect(byCategory.map((t) => t.id)).toEqual([tx1.id]);

      const bySearch = await listTransactions(db, { search: 'istanbul' });
      expect(bySearch.map((t) => t.id)).toEqual([tx1.id]);

      const byTag = await listTransactions(db, { search: 'GIDA' });
      expect(byTag.map((t) => t.id)).toEqual([tx1.id]);

      const updated = await updateTransaction(db, tx1.id, { amount: 6500 });
      expect(updated.amount).toBe(6500);

      await hardDeleteTransaction(db, tx3.id);
      expect(await getTransaction(db, tx3.id)).toBeUndefined();
    });

    it('creates atomic installments with remainder on first installment and clamped dates (O11)', async () => {
      await seedDefaultData(db);

      const created = await createInstallments(db, {
        totalAmount: 10000,
        count: 3,
        startDate: '2025-01-31',
        accountId: DEFAULT_CASH_ACCOUNT_ID,
        categoryId: 'cat_diger',
        payee: 'Telefon',
      });

      expect(created).toHaveLength(3);
      expect(created.map((t) => t.amount)).toEqual([3334, 3333, 3333]);
      expect(created.map((t) => t.date)).toEqual(['2025-01-31', '2025-02-28', '2025-03-31']);

      const groupId = created[0]!.installment!.groupId;
      expect(created.map((t) => t.installment)).toEqual([
        { groupId, index: 1, count: 3 },
        { groupId, index: 2, count: 3 },
        { groupId, index: 3, count: 3 },
      ]);

      const stored = await listTransactions(db);
      expect(stored).toHaveLength(3);

      await expect(
        createInstallments(db, {
          totalAmount: 10000,
          count: 0,
          startDate: '2025-01-01',
          accountId: DEFAULT_CASH_ACCOUNT_ID,
        }),
      ).rejects.toThrow(RangeError);
    });

    it('supports softDelete, restoreFromTrash, and purgeExpiredTrash at 30-day boundary', async () => {
      await seedDefaultData(db);
      const nowMs = Date.parse('2025-05-31T12:00:00.000Z');
      const dayMs = 24 * 60 * 60 * 1000;

      const txActive = await createTransaction(db, {
        type: 'expense',
        amount: 1000,
        date: '2025-05-01',
        accountId: DEFAULT_CASH_ACCOUNT_ID,
      });
      const txRecentTrash = await createTransaction(db, {
        type: 'expense',
        amount: 2000,
        date: '2025-05-02',
        accountId: DEFAULT_CASH_ACCOUNT_ID,
      });
      const txExpiredTrash = await createTransaction(db, {
        type: 'expense',
        amount: 3000,
        date: '2025-04-01',
        accountId: DEFAULT_CASH_ACCOUNT_ID,
      });

      await softDeleteTransaction(
        db,
        txRecentTrash.id,
        new Date(nowMs - 29 * dayMs).toISOString(),
      );
      await softDeleteTransaction(
        db,
        txExpiredTrash.id,
        new Date(nowMs - 30 * dayMs).toISOString(),
      );

      expect((await listTransactions(db)).map((t) => t.id)).toEqual([txActive.id]);
      expect((await listTransactions(db, { onlyDeleted: true })).map((t) => t.id).sort()).toEqual(
        [txRecentTrash.id, txExpiredTrash.id].sort(),
      );
      expect(await listTransactions(db, { includeDeleted: true })).toHaveLength(3);

      const purgedCount = await purgeExpiredTrash(db, 30, nowMs);
      expect(purgedCount).toBe(1);
      expect(await getTransaction(db, txExpiredTrash.id)).toBeUndefined();
      expect(await getTransaction(db, txRecentTrash.id)).toBeDefined();

      const restored = await restoreFromTrash(db, txRecentTrash.id);
      expect(restored.deletedAt).toBeUndefined();
      expect((await listTransactions(db)).map((t) => t.id).sort()).toEqual(
        [txActive.id, txRecentTrash.id].sort(),
      );
    });
  });

  describe('recurringRepo (Y7, backfill & idempotency)', () => {
    it('backfills due occurrences with cashback, is idempotent, and toggleRecurringActive preserves history', async () => {
      await seedDefaultData(db);

      const autoRule = await createRecurringRule(db, {
        kind: 'expense',
        name: 'Spotify',
        amount: 10000,
        dayOfMonth: 5,
        accountId: DEFAULT_CASH_ACCOUNT_ID,
        categoryId: 'cat_abonelik',
        autoPost: true,
        cashback: { type: 'percent', value: 50, until: '2025-02-28' },
        startDate: '2025-01-01',
      });

      const manualRule = await createRecurringRule(db, {
        kind: 'expense',
        name: 'Kira',
        amount: 1500000,
        dayOfMonth: 1,
        accountId: DEFAULT_CASH_ACCOUNT_ID,
        autoPost: false,
        startDate: '2025-01-01',
      });

      const posted = await processDueRules(db, '2025-03-10');
      expect(posted).toHaveLength(3);
      expect(posted.map((t) => ({ date: t.date, amount: t.amount }))).toEqual([
        { date: '2025-01-05', amount: 5000 },
        { date: '2025-02-05', amount: 5000 },
        { date: '2025-03-05', amount: 10000 },
      ]);
      expect(posted.every((t) => t.recurringId === autoRule.id)).toBe(true);

      const secondRun = await processDueRules(db, '2025-03-10');
      expect(secondRun).toHaveLength(0);

      const toggledOff = await toggleRecurringActive(db, autoRule.id, false);
      expect(toggledOff.active).toBe(false);

      const historyAfterToggle = await listTransactions(db);
      expect(historyAfterToggle).toHaveLength(3);

      const aprilRun = await processDueRules(db, '2025-04-10');
      expect(aprilRun).toHaveLength(0);

      const activeRules = await listRecurringRules(db, { activeOnly: true });
      expect(activeRules.map((r) => r.id)).toEqual([manualRule.id]);

      const updatedManual = await updateRecurringRule(db, manualRule.id, { amount: 1600000 });
      expect(updatedManual.amount).toBe(1600000);

      await removeRecurringRule(db, manualRule.id);
      expect(await listRecurringRules(db, { kind: 'expense' })).toHaveLength(1);
    });
  });

  describe('assetsRepo (O15, Y9)', () => {
    it('links buy/sell cash transactions, prevents negative stock (O15), and atomically removes trade + cashTx (Y9)', async () => {
      await seedDefaultData(db);

      const buy = await addTrade(db, {
        symbol: 'XAU_G',
        side: 'buy',
        quantity: '2.5',
        unitPrice: 300000,
        date: '2025-05-01',
        cashAccountId: DEFAULT_CASH_ACCOUNT_ID,
      });

      expect(buy.cashTx.type).toBe('expense');
      expect(buy.cashTx.amount).toBe(750000);
      expect(buy.cashTx.assetTradeId).toBe(buy.trade.id);
      expect(buy.trade.cashTxId).toBe(buy.cashTx.id);

      await expect(
        addTrade(db, {
          symbol: 'XAU_G',
          side: 'sell',
          quantity: '3',
          unitPrice: 310000,
          date: '2025-05-02',
          cashAccountId: DEFAULT_CASH_ACCOUNT_ID,
        }),
      ).rejects.toThrow(/Insufficient holdings/i);

      expect(await listTrades(db, 'XAU_G')).toHaveLength(1);
      expect(await listTransactions(db)).toHaveLength(1);

      const sell = await addTrade(db, {
        symbol: 'XAU_G',
        side: 'sell',
        quantity: '1.5',
        unitPrice: 320000,
        date: '2025-05-03',
        cashAccountId: DEFAULT_CASH_ACCOUNT_ID,
      });

      expect(sell.cashTx.type).toBe('income');
      expect(sell.cashTx.amount).toBe(480000);
      expect(await listTrades(db, 'XAU_G')).toHaveLength(2);
      expect(await listTransactions(db)).toHaveLength(2);

      await removeTrade(db, sell.trade.id);

      expect((await listTrades(db)).map((t) => t.id)).toEqual([buy.trade.id]);
      expect(await getTransaction(db, sell.cashTx.id)).toBeUndefined();
      expect(await getTransaction(db, buy.cashTx.id)).toBeDefined();
    });
  });

  describe('budgetsRepo & settingsRepo', () => {
    it('upserts and removes overall and category budgets', async () => {
      await seedDefaultData(db);

      const overall = await upsertBudget(db, { limit: 2000000 });
      const market = await upsertBudget(db, { categoryId: 'cat_market', limit: 500000 });
      expect(await listBudgets(db)).toHaveLength(2);

      const marketUpdated = await upsertBudget(db, { categoryId: 'cat_market', limit: 600000 });
      expect(marketUpdated.id).toBe(market.id);
      expect(marketUpdated.limit).toBe(600000);
      expect(await listBudgets(db)).toHaveLength(2);

      await removeBudget(db, overall.id);
      expect((await listBudgets(db)).map((b) => b.id)).toEqual([market.id]);
    });

    it('reads default settings when empty, updates fields, and clears lastBackupAt', async () => {
      const initial = await getSettings(db);
      expect(initial).toEqual(DEFAULT_SETTINGS);

      const updated = await updateSettings(db, {
        theme: 'light',
        privacy: true,
        lastBackupAt: '2025-05-01T10:00:00.000Z',
      });
      expect(updated).toEqual({
        theme: 'light',
        privacy: true,
        lastBackupAt: '2025-05-01T10:00:00.000Z',
        schemaVersion: 3,
      });

      const cleared = await updateSettings(db, { lastBackupAt: undefined });
      expect(cleared.lastBackupAt).toBeUndefined();
      expect((await getSettings(db)).lastBackupAt).toBeUndefined();
    });
  });
});
