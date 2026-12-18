import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Account, Category, Transaction } from '../core/types';
import {
  exportBackupV3,
  exportTransactionsCSV,
  exportTransactionsTSV,
  importBackup,
  parseTransactionsCSV,
} from './backup';
import {
  DEFAULT_CASH_ACCOUNT_ID,
  createDatabase,
  seedDefaultData,
  type CebimdekiKasaDB,
} from './db';
import { PRE_MIGRATION_BACKUP_KEY } from './migration';
import {
  createAccount,
  createTransaction,
  getSettings,
  listAccounts,
  listTransactions,
  softDeleteTransaction,
  updateSettings,
} from './repositories';

let dbCounter = 0;

function makeIsolatedDb(): CebimdekiKasaDB {
  dbCounter += 1;
  return createDatabase(`test_bkp_${Date.now()}_${dbCounter}_${Math.random().toString(36).slice(2)}`);
}

describe('backup export/import (Y10)', () => {
  let db1: CebimdekiKasaDB;
  let db2: CebimdekiKasaDB;

  beforeEach(() => {
    db1 = makeIsolatedDb();
    db2 = makeIsolatedDb();
  });

  afterEach(async () => {
    await db1.delete();
    await db2.delete();
  });

  it('exportBackupV3 updates lastBackupAt and importBackup performs v3 round-trip while clearing lastBackupAt and saving preMigrationBackup', async () => {
    await seedDefaultData(db1);
    const bank = await createAccount(db1, {
      name: 'Enpara',
      type: 'bank',
      openingBalance: 500000,
    });
    await createTransaction(db1, {
      type: 'expense',
      amount: 12550,
      date: '2025-05-01',
      accountId: bank.id,
      categoryId: 'cat_market',
      payee: 'Migros',
    });
    await updateSettings(db1, { theme: 'dark', privacy: true });

    const exportTime = '2025-05-02T09:30:00.000Z';
    const exported = await exportBackupV3(db1, exportTime);

    expect(exported.schemaVersion).toBe(3);
    expect(exported.exportedAt).toBe(exportTime);
    expect(exported.settings.lastBackupAt).toBe(exportTime);
    expect((await getSettings(db1)).lastBackupAt).toBe(exportTime);

    await seedDefaultData(db2);
    await createTransaction(db2, {
      type: 'expense',
      amount: 7777,
      date: '2025-04-01',
      accountId: DEFAULT_CASH_ACCOUNT_ID,
      payee: 'Old DB2 Tx',
    });

    const imported = await importBackup(db2, exported);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.sourceVersion).toBe(3);
    }

    const db2Accounts = await listAccounts(db2);
    expect(db2Accounts.some((a) => a.name === 'Enpara')).toBe(true);
    const db2Txs = await listTransactions(db2);
    expect(db2Txs).toHaveLength(1);
    expect(db2Txs[0]?.payee).toBe('Migros');

    const db2Settings = await getSettings(db2);
    expect(db2Settings.theme).toBe('dark');
    expect(db2Settings.privacy).toBe(true);
    expect(db2Settings.lastBackupAt).toBeUndefined();

    const preBackup = await db2.meta.get(PRE_MIGRATION_BACKUP_KEY);
    expect(preBackup).toBeDefined();
    const snapshot = preBackup?.value as { transactions: Array<{ payee?: string }> };
    expect(snapshot.transactions[0]?.payee).toBe('Old DB2 Tx');
  });

  it('auto-migrates legacy v1/v2 payloads and requests confirmation when unit is ambiguous', async () => {
    await seedDefaultData(db1);

    const v1Res = await importBackup(db1, {
      dataVersion: 1,
      expenses: [{ merchant: 'Kahve', amount: 85.5, isoDate: '2025-05-01' }],
    });
    expect(v1Res.ok).toBe(true);
    if (v1Res.ok && v1Res.sourceVersion === 'legacy') {
      expect(v1Res.report.unitUsed).toBe('tl');
    }
    expect((await listTransactions(db1))[0]?.amount).toBe(8550);

    const ambiguousRes = await importBackup(db2, {
      expenses: [{ merchant: 'Simit', amount: 20, isoDate: '2025-05-01' }],
    });
    expect(ambiguousRes.ok).toBe(false);
    if (!ambiguousRes.ok) {
      expect(ambiguousRes.needsUnitConfirmation).toBe(true);
    }

    const confirmedRes = await importBackup(
      db2,
      {
        expenses: [{ merchant: 'Simit', amount: 20, isoDate: '2025-05-01' }],
      },
      { unitOverride: 'tl' },
    );
    expect(confirmedRes.ok).toBe(true);
    expect((await listTransactions(db2))[0]?.amount).toBe(2000);
  });

  it('rejects malformed or invalid payloads without modifying existing DB', async () => {
    await seedDefaultData(db1);
    await createTransaction(db1, {
      type: 'expense',
      amount: 1000,
      date: '2025-05-01',
      accountId: DEFAULT_CASH_ACCOUNT_ID,
      payee: 'Keep Me',
    });

    expect((await importBackup(db1, 'not-an-object')).ok).toBe(false);
    expect((await importBackup(db1, {})).ok).toBe(false);
    expect((await importBackup(db1, { schemaVersion: 3, accounts: 'bad' })).ok).toBe(false);

    const txs = await listTransactions(db1);
    expect(txs).toHaveLength(1);
    expect(txs[0]?.payee).toBe('Keep Me');
  });
});

describe('CSV export & parse', () => {
  const accounts: Account[] = [
    { id: 'acc_1', name: 'Nakit', type: 'cash', currency: 'TRY', openingBalance: 0 },
    { id: 'acc_2', name: 'Banka', type: 'bank', currency: 'TRY', openingBalance: 0 },
  ];
  const categories: Category[] = [
    { id: 'cat_1', name: 'Market', icon: 'cart', color: '#10B981', kind: 'expense' },
  ];

  it('exports UTF-8 BOM, semicolon delimiter, skips deleted rows, and neutralizes formula injection', async () => {
    const db = makeIsolatedDb();
    try {
      await seedDefaultData(db);
      const txs: Transaction[] = [
        {
          id: 'tx_1',
          type: 'expense',
          amount: 150075,
          date: '2025-05-01',
          accountId: 'acc_1',
          categoryId: 'cat_1',
          payee: '=CMD()',
          note: '+1+1',
          createdAt: '2025-05-01T10:00:00.000Z',
          updatedAt: '2025-05-01T10:00:00.000Z',
        },
        {
          id: 'tx_2',
          type: 'income',
          amount: 25000,
          date: '2025-05-02',
          accountId: 'acc_2',
          payee: '-1*2',
          note: '@SUM(A1:A2)',
          createdAt: '2025-05-02T10:00:00.000Z',
          updatedAt: '2025-05-02T10:00:00.000Z',
        },
        {
          id: 'tx_deleted',
          type: 'expense',
          amount: 500,
          date: '2025-05-03',
          accountId: 'acc_1',
          payee: 'Deleted',
          createdAt: '2025-05-03T10:00:00.000Z',
          updatedAt: '2025-05-03T10:00:00.000Z',
          deletedAt: '2025-05-03T11:00:00.000Z',
        },
      ];

      const stored = await createTransaction(db, {
        type: 'expense',
        amount: 500,
        date: '2025-05-03',
        accountId: DEFAULT_CASH_ACCOUNT_ID,
      });
      await softDeleteTransaction(db, stored.id);

      const csv = exportTransactionsCSV(txs, accounts, categories);
      expect(csv.startsWith('\uFEFF')).toBe(true);

      const lines = csv.slice(1).split('\r\n');
      expect(lines).toHaveLength(3);
      expect(lines[0]).toContain(';');
      expect(lines[1]).toContain("'=CMD()");
      expect(lines[1]).toContain("'+1+1");
      expect(lines[1]).toContain('1500,75');
      expect(lines[2]).toContain("'-1*2");
      expect(lines[2]).toContain("'@SUM(A1:A2)");
      expect(csv).not.toContain('Deleted');
    } finally {
      await db.delete();
    }
  });

  it('escapes tab and carriage-return prefixed formula payloads in CSV export', () => {
    const txs: Transaction[] = [
      {
        id: 'tx_tab_cr',
        type: 'expense',
        amount: 1000,
        date: '2025-05-05',
        accountId: 'acc_1',
        payee: '\t=1+1',
        note: '\r+1',
        createdAt: '2025-05-05T10:00:00.000Z',
        updatedAt: '2025-05-05T10:00:00.000Z',
      },
    ];

    const csv = exportTransactionsCSV(txs, accounts, categories);
    expect(csv).toContain("'\t=1+1");
    expect(csv).toContain('"\'\r+1"');
  });

  it('parses Turkish amounts and dates, infers type, and reports skipped rows', () => {
    const csv = [
      '\uFEFFTarih;Tür;Tutar (TL);Açıklama;Kategori',
      '15.03.2025;Gider;1.500,75;Migros;Market',
      '16/03/2025;Gelir;25.000,00;Maaş;Maaş',
      '2025-03-17;;-120,50;Kahve;Yemek',
      '2025-03-18;Transfer;500,00;Kart Ödeme;',
      'gecersiz-tarih;Gider;100,00;Bozuk;',
      '2025-03-19;Gider;abc;Bozuk Tutar;',
    ].join('\r\n');

    const parsed = parseTransactionsCSV(csv);
    expect(parsed.rows).toHaveLength(4);
    expect(parsed.skippedRows).toHaveLength(2);

    expect(parsed.rows[0]).toEqual({
      line: 2,
      date: '2025-03-15',
      amount: 150075,
      type: 'expense',
      payee: 'Migros',
      category: 'Market',
    });
    expect(parsed.rows[1]).toEqual({
      line: 3,
      date: '2025-03-16',
      amount: 2500000,
      type: 'income',
      payee: 'Maaş',
      category: 'Maaş',
    });
    expect(parsed.rows[2]).toEqual({
      line: 4,
      date: '2025-03-17',
      amount: 12050,
      type: 'expense',
      payee: 'Kahve',
      category: 'Yemek',
    });
    expect(parsed.rows[3]).toEqual({
      line: 5,
      date: '2025-03-18',
      amount: 50000,
      type: 'transfer',
      payee: 'Kart Ödeme',
    });

    const missingHeader = parseTransactionsCSV('Foo;Bar\r\n1;2');
    expect(missingHeader.rows).toHaveLength(0);
    expect(missingHeader.skippedRows).toHaveLength(1);
  });
});

describe('TSV export for Google Sheets', () => {
  const accounts: Account[] = [
    { id: 'acc_1', name: 'Nakit', type: 'cash', currency: 'TRY', openingBalance: 0 },
    { id: 'acc_2', name: 'Axess Kart', type: 'credit', currency: 'TRY', openingBalance: 0 },
  ];
  const categories: Category[] = [
    { id: 'cat_1', name: 'Market', icon: 'cart', color: '#10B981', kind: 'expense' },
  ];

  it('produces tab-separated rows, skips deleted items, and formats transfers', () => {
    const txs: Transaction[] = [
      {
        id: 'tx_1',
        type: 'expense',
        amount: 45250,
        date: '2025-06-01',
        accountId: 'acc_1',
        categoryId: 'cat_1',
        payee: 'Migros',
        note: 'Haftalık alışveriş',
        createdAt: '2025-06-01T10:00:00.000Z',
        updatedAt: '2025-06-01T10:00:00.000Z',
      },
      {
        id: 'tx_2',
        type: 'transfer',
        amount: 100000,
        date: '2025-06-02',
        accountId: 'acc_1',
        toAccountId: 'acc_2',
        payee: 'Kart Borç Ödemesi',
        createdAt: '2025-06-02T10:00:00.000Z',
        updatedAt: '2025-06-02T10:00:00.000Z',
      },
      {
        id: 'tx_3',
        type: 'expense',
        amount: 999,
        date: '2025-06-03',
        accountId: 'acc_1',
        payee: 'Silinmiş',
        createdAt: '2025-06-03T10:00:00.000Z',
        updatedAt: '2025-06-03T10:00:00.000Z',
        deletedAt: '2025-06-03T11:00:00.000Z',
      },
    ];

    const tsv = exportTransactionsTSV(txs, accounts, categories);
    const lines = tsv.split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe('Tarih\tTür\tHesap\tKategori\tYer\tTutar (TL)\tNot');
    expect(lines[1]).toBe('2025-06-01\tGider\tNakit\tMarket\tMigros\t452,50\tHaftalık alışveriş');
    expect(lines[2]).toBe('2025-06-02\tTransfer\tNakit → Axess Kart\t\tKart Borç Ödemesi\t1000,00\t');
    expect(tsv).not.toContain('Silinmiş');
  });

  it('neutralizes formula injection and preserves 7 columns when cells contain tabs or newlines', () => {
    const txs: Transaction[] = [
      {
        id: 'tx_inj',
        type: 'expense',
        amount: 1200,
        date: '2025-06-05',
        accountId: 'acc_1',
        payee: '=IMPORTXML("http://evil")',
        note: '+1+1\tcol2\nline2',
        createdAt: '2025-06-05T10:00:00.000Z',
        updatedAt: '2025-06-05T10:00:00.000Z',
      },
      {
        id: 'tx_inj2',
        type: 'income',
        amount: 3400,
        date: '2025-06-06',
        accountId: 'acc_1',
        payee: '\t=SUM(A1:A2)',
        note: '@HYPERLINK("x")',
        createdAt: '2025-06-06T10:00:00.000Z',
        updatedAt: '2025-06-06T10:00:00.000Z',
      },
    ];

    const tsv = exportTransactionsTSV(txs, accounts, categories);
    const lines = tsv.split('\n');
    expect(lines).toHaveLength(3);

    const row1Cols = (lines[1] ?? '').split('\t');
    expect(row1Cols).toHaveLength(7);
    expect(row1Cols[4]).toBe('\'=IMPORTXML("http://evil")');
    expect(row1Cols[6]).toBe("'+1+1 col2 line2");

    const row2Cols = (lines[2] ?? '').split('\t');
    expect(row2Cols).toHaveLength(7);
    expect(row2Cols[4]).toBe("' =SUM(A1:A2)");
    expect(row2Cols[6]).toBe('\'@HYPERLINK("x")');
  });
});
