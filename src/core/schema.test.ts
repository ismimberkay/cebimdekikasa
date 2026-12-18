import { describe, expect, it } from 'vitest';
import {
  AssetTradeSchema,
  BackupPayloadV3Schema,
  CashbackConfigSchema,
  CreditAccountConfigSchema,
  ISODateSchema,
  MoneySchema,
  NonNegativeMoneySchema,
  PositiveMoneySchema,
  SafeIdSchema,
  TransactionSchema,
  YearMonthSchema,
  validateBackupV3,
} from './schema';

function makeValidBackup() {
  return {
    schemaVersion: 3 as const,
    exportedAt: '2025-05-01T10:00:00.000Z',
    accounts: [
      {
        id: 'acc_cash_default',
        name: 'Nakit',
        type: 'cash' as const,
        currency: 'TRY' as const,
        openingBalance: 0,
      },
      {
        id: 'acc_card_1',
        name: 'Bonus Kart',
        type: 'credit' as const,
        currency: 'TRY' as const,
        openingBalance: 0,
        credit: {
          limit: 5000000,
          cutoffDay: 15,
          dueOffsetDays: 10,
          brand: 'Garanti',
          last4: '1234',
        },
      },
    ],
    categories: [
      {
        id: 'cat_market',
        name: 'Market',
        icon: 'shopping-cart',
        color: '#10B981',
        kind: 'expense' as const,
      },
    ],
    transactions: [
      {
        id: 'tx_1',
        type: 'expense' as const,
        amount: 12550,
        date: '2025-05-01',
        accountId: 'acc_cash_default',
        categoryId: 'cat_market',
        payee: 'Migros',
        createdAt: '2025-05-01T10:00:00.000Z',
        updatedAt: '2025-05-01T10:00:00.000Z',
      },
    ],
    recurringRules: [
      {
        id: 'rec_1',
        kind: 'expense' as const,
        name: 'Netflix',
        amount: 22999,
        dayOfMonth: 10,
        accountId: 'acc_card_1',
        categoryId: 'cat_market',
        autoPost: true,
        active: true,
        startDate: '2025-01-10',
      },
    ],
    assetTrades: [
      {
        id: 'trade_1',
        symbol: 'XAU_G',
        side: 'buy' as const,
        quantity: '2.5',
        unitPrice: 350000,
        date: '2025-05-01',
        cashTxId: 'tx_cash_1',
      },
    ],
    budgets: [
      {
        id: 'bud_1',
        period: 'monthly' as const,
        categoryId: 'cat_market',
        limit: 1000000,
      },
    ],
    settings: {
      theme: 'dark' as const,
      privacy: false,
      lastBackupAt: '2025-05-01T10:00:00.000Z',
      schemaVersion: 3 as const,
    },
  };
}

describe('SafeIdSchema (O1)', () => {
  it('accepts alphanumeric identifiers with hyphens and underscores', () => {
    expect(SafeIdSchema.safeParse('acc_cash_default').success).toBe(true);
    expect(SafeIdSchema.safeParse('A1-b_2').success).toBe(true);
    expect(SafeIdSchema.safeParse('a'.repeat(128)).success).toBe(true);
  });

  it('rejects XSS payloads, whitespace, empty strings, and invalid prefixes', () => {
    expect(SafeIdSchema.safeParse('1);alert(1)//').success).toBe(false);
    expect(SafeIdSchema.safeParse('<script>alert(1)</script>').success).toBe(false);
    expect(SafeIdSchema.safeParse('').success).toBe(false);
    expect(SafeIdSchema.safeParse('_leading_underscore').success).toBe(false);
    expect(SafeIdSchema.safeParse('-leading-hyphen').success).toBe(false);
    expect(SafeIdSchema.safeParse('id with space').success).toBe(false);
    expect(SafeIdSchema.safeParse('a'.repeat(129)).success).toBe(false);
  });
});

describe('MoneySchema (Y13)', () => {
  it('accepts finite integer kurus values', () => {
    expect(MoneySchema.safeParse(0).success).toBe(true);
    expect(MoneySchema.safeParse(100).success).toBe(true);
    expect(MoneySchema.safeParse(-2500).success).toBe(true);
    expect(NonNegativeMoneySchema.safeParse(0).success).toBe(true);
    expect(NonNegativeMoneySchema.safeParse(-1).success).toBe(false);
    expect(PositiveMoneySchema.safeParse(1).success).toBe(true);
    expect(PositiveMoneySchema.safeParse(0).success).toBe(false);
  });

  it('rejects strings, decimals, NaN, and Infinity', () => {
    expect(MoneySchema.safeParse('100').success).toBe(false);
    expect(MoneySchema.safeParse(12.5).success).toBe(false);
    expect(MoneySchema.safeParse(Number.NaN).success).toBe(false);
    expect(MoneySchema.safeParse(Number.POSITIVE_INFINITY).success).toBe(false);
    expect(MoneySchema.safeParse(Number.NEGATIVE_INFINITY).success).toBe(false);
  });
});

describe('TransactionSchema', () => {
  const baseTx = {
    id: 'tx_1',
    amount: 5000,
    date: '2025-05-01',
    accountId: 'acc_1',
    createdAt: '2025-05-01T10:00:00.000Z',
    updatedAt: '2025-05-01T10:00:00.000Z',
  };

  it('accepts valid expense, income, and transfer transactions', () => {
    expect(TransactionSchema.safeParse({ ...baseTx, type: 'expense' }).success).toBe(true);
    expect(TransactionSchema.safeParse({ ...baseTx, type: 'income' }).success).toBe(true);
    expect(
      TransactionSchema.safeParse({
        ...baseTx,
        type: 'transfer',
        toAccountId: 'acc_2',
      }).success,
    ).toBe(true);
  });

  it('rejects transfer missing toAccountId or with toAccountId equal to accountId', () => {
    const missing = TransactionSchema.safeParse({
      ...baseTx,
      type: 'transfer',
    });
    expect(missing.success).toBe(false);

    const sameAccount = TransactionSchema.safeParse({
      ...baseTx,
      type: 'transfer',
      toAccountId: 'acc_1',
    });
    expect(sameAccount.success).toBe(false);
  });

  it('rejects installment where index exceeds count', () => {
    const res = TransactionSchema.safeParse({
      ...baseTx,
      type: 'expense',
      installment: {
        groupId: 'grp_1',
        index: 4,
        count: 3,
      },
    });
    expect(res.success).toBe(false);
  });
});

describe('AssetTradeSchema', () => {
  const validTrade = {
    id: 'trade_1',
    symbol: 'BTC',
    side: 'buy' as const,
    quantity: '0.025',
    unitPrice: 320000000,
    date: '2025-05-01',
    cashTxId: 'tx_1',
  };

  it('accepts valid buy and sell trades', () => {
    expect(AssetTradeSchema.safeParse(validTrade).success).toBe(true);
    expect(AssetTradeSchema.safeParse({ ...validTrade, side: 'sell', quantity: '10' }).success).toBe(
      true,
    );
  });

  it('rejects invalid quantity, symbol, side, or unitPrice', () => {
    expect(AssetTradeSchema.safeParse({ ...validTrade, quantity: '0' }).success).toBe(false);
    expect(AssetTradeSchema.safeParse({ ...validTrade, quantity: '-1' }).success).toBe(false);
    expect(AssetTradeSchema.safeParse({ ...validTrade, quantity: 'abc' }).success).toBe(false);
    expect(AssetTradeSchema.safeParse({ ...validTrade, symbol: 'USD$' }).success).toBe(false);
    expect(AssetTradeSchema.safeParse({ ...validTrade, side: 'hold' }).success).toBe(false);
    expect(AssetTradeSchema.safeParse({ ...validTrade, unitPrice: 12.5 }).success).toBe(false);
    expect(AssetTradeSchema.safeParse({ ...validTrade, unitPrice: -100 }).success).toBe(false);
  });
});

describe('Auxiliary schemas', () => {
  it('validates ISO dates, year-months, credit config, and cashback config', () => {
    expect(ISODateSchema.safeParse('2025-02-28').success).toBe(true);
    expect(ISODateSchema.safeParse('2025-02-29').success).toBe(false);
    expect(YearMonthSchema.safeParse('2025-12').success).toBe(true);
    expect(YearMonthSchema.safeParse('2025-13').success).toBe(false);

    expect(
      CreditAccountConfigSchema.safeParse({
        limit: 100000,
        cutoffDay: 15,
        dueOffsetDays: 10,
        last4: '4321',
        expiry: '08/29',
      }).success,
    ).toBe(true);
    expect(
      CreditAccountConfigSchema.safeParse({
        limit: 100000,
        cutoffDay: 15,
        dueOffsetDays: 10,
        last4: '12',
      }).success,
    ).toBe(false);
    expect(
      CreditAccountConfigSchema.safeParse({
        limit: 100000,
        cutoffDay: 15,
        dueOffsetDays: 10,
        last4: '12ab',
      }).success,
    ).toBe(false);
    expect(
      CreditAccountConfigSchema.safeParse({
        limit: 100000,
        cutoffDay: 15,
        dueOffsetDays: 10,
        expiry: '1111',
      }).success,
    ).toBe(false);
    expect(
      CreditAccountConfigSchema.safeParse({
        limit: 100000,
        cutoffDay: 15,
        dueOffsetDays: 10,
        expiry: '13/28',
      }).success,
    ).toBe(false);
    expect(
      CreditAccountConfigSchema.safeParse({
        limit: 100000,
        cutoffDay: 15,
        dueOffsetDays: 10,
        expiry: '00/28',
      }).success,
    ).toBe(false);

    expect(CashbackConfigSchema.safeParse({ type: 'percent', value: 100 }).success).toBe(true);
    expect(CashbackConfigSchema.safeParse({ type: 'percent', value: 101 }).success).toBe(false);
    expect(CashbackConfigSchema.safeParse({ type: 'fixed', value: 500 }).success).toBe(true);
    expect(CashbackConfigSchema.safeParse({ type: 'fixed', value: 12.5 }).success).toBe(false);
  });
});

describe('BackupPayloadV3Schema & validateBackupV3', () => {
  it('accepts a valid v3 backup payload', () => {
    const valid = makeValidBackup();
    expect(BackupPayloadV3Schema.safeParse(valid).success).toBe(true);
    const result = validateBackupV3(valid);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.schemaVersion).toBe(3);
      expect(result.data.accounts).toHaveLength(2);
    }
  });

  it('rejects invalid schemaVersion, XSS ids, or malformed nested entries', () => {
    const wrongVersion = { ...makeValidBackup(), schemaVersion: 2 };
    const r1 = validateBackupV3(wrongVersion);
    expect(r1.ok).toBe(false);
    if (!r1.ok) {
      expect(r1.errors.length).toBeGreaterThan(0);
    }

    const withXssId = makeValidBackup();
    withXssId.accounts[0]!.id = '1);alert(1)//';
    const r2 = validateBackupV3(withXssId);
    expect(r2.ok).toBe(false);
    if (!r2.ok) {
      expect(r2.errors.some((e) => e.includes('accounts.0.id'))).toBe(true);
    }

    const r3 = validateBackupV3(null);
    expect(r3.ok).toBe(false);
    if (!r3.ok) {
      expect(r3.errors[0]).toContain('root');
    }
  });
});
