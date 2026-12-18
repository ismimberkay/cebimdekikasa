import { describe, expect, it } from 'vitest';
import type { Account, Transaction } from '../core/types';
import { getCardStatement } from './statement';

const NOW = '2025-01-01T00:00:00.000Z';

function makeTx(
  overrides: Partial<Transaction> & Pick<Transaction, 'id' | 'type' | 'amount' | 'date' | 'accountId'>,
): Transaction {
  return {
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeCard(overrides?: Partial<Account>): Account {
  return {
    id: 'card-1',
    name: 'Bonus',
    type: 'credit',
    currency: 'TRY',
    openingBalance: 0,
    credit: {
      limit: 1000000,
      cutoffDay: 15,
      dueOffsetDays: 10,
    },
    ...overrides,
  };
}

describe('getCardStatement', () => {
  it('computes period range, previous balance, expenses, payments, debt, and available limit', () => {
    const card = makeCard({ openingBalance: -100000 });
    const txs: Transaction[] = [
      makeTx({ id: 't1', type: 'expense', amount: 50000, date: '2025-02-10', accountId: 'card-1' }),
      makeTx({ id: 't2', type: 'expense', amount: 80000, date: '2025-02-16', accountId: 'card-1' }),
      makeTx({
        id: 't3',
        type: 'transfer',
        amount: 20000,
        date: '2025-03-01',
        accountId: 'card-1',
        toAccountId: 'bank-1',
      }),
      makeTx({
        id: 't4',
        type: 'transfer',
        amount: 120000,
        date: '2025-03-05',
        accountId: 'bank-1',
        toAccountId: 'card-1',
      }),
      makeTx({ id: 't5', type: 'income', amount: 10000, date: '2025-03-10', accountId: 'card-1' }),
      makeTx({
        id: 't6',
        type: 'expense',
        amount: 99999,
        date: '2025-03-12',
        accountId: 'card-1',
        deletedAt: '2025-03-13T00:00:00.000Z',
      }),
      makeTx({ id: 't7', type: 'expense', amount: 40000, date: '2025-03-20', accountId: 'card-1' }),
    ];

    const stmt = getCardStatement(card, txs, '2025-03');
    expect(stmt.periodStart).toBe('2025-02-16');
    expect(stmt.periodEnd).toBe('2025-03-15');
    expect(stmt.dueDate).toBe('2025-03-25');
    expect(stmt.previousBalance).toBe(150000);
    expect(stmt.periodExpenses).toBe(100000);
    expect(stmt.periodPayments).toBe(130000);
    expect(stmt.statementDebt).toBe(120000);
    expect(stmt.totalDebt).toBe(160000);
    expect(stmt.availableLimit).toBe(840000);
  });

  it('clamps cutoffDay 31 in February and handles January year rollover', () => {
    const card = makeCard({
      credit: { limit: 500000, cutoffDay: 31, dueOffsetDays: 10 },
    });

    const febNonLeap = getCardStatement(card, [], '2025-02');
    expect(febNonLeap.periodStart).toBe('2025-02-01');
    expect(febNonLeap.periodEnd).toBe('2025-02-28');

    const febLeap = getCardStatement(card, [], '2024-02');
    expect(febLeap.periodStart).toBe('2024-02-01');
    expect(febLeap.periodEnd).toBe('2024-02-29');

    const jan = getCardStatement(card, [], '2025-01');
    expect(jan.periodStart).toBe('2025-01-01');
    expect(jan.periodEnd).toBe('2025-01-31');
    expect(Object.is(jan.previousBalance, 0)).toBe(true);
  });

  it('handles overpayment (negative balance) without negative debt', () => {
    const card = makeCard({ openingBalance: 0 });
    const txs: Transaction[] = [
      makeTx({ id: 't1', type: 'expense', amount: 50000, date: '2025-04-01', accountId: 'card-1' }),
      makeTx({
        id: 't2',
        type: 'transfer',
        amount: 80000,
        date: '2025-04-05',
        accountId: 'bank-1',
        toAccountId: 'card-1',
      }),
    ];

    const april = getCardStatement(card, txs, '2025-04');
    expect(april.statementDebt).toBe(0);
    expect(april.totalDebt).toBe(0);
    expect(april.availableLimit).toBe(1000000);

    const may = getCardStatement(card, txs, '2025-05');
    expect(may.previousBalance).toBe(-30000);
    expect(may.statementDebt).toBe(0);
  });

  it('shifts dueDate across weekends and TR holidays', () => {
    const card = makeCard({
      credit: { limit: 500000, cutoffDay: 27, dueOffsetDays: 10 },
    });
    const stmt = getCardStatement(card, [], '2025-05');
    expect(stmt.periodEnd).toBe('2025-05-27');
    expect(stmt.dueDate).toBe('2025-06-10');

    const customHolidays = new Set(['2025-06-10']);
    const stmtCustom = getCardStatement(card, [], '2025-05', customHolidays);
    expect(stmtCustom.dueDate).toBe('2025-06-11');
  });

  it('throws on non-credit account or invalid yearMonth', () => {
    const bank: Account = {
      id: 'bank-1',
      name: 'Banka',
      type: 'bank',
      currency: 'TRY',
      openingBalance: 0,
    };
    expect(() => getCardStatement(bank, [], '2025-05')).toThrow();
    expect(() => getCardStatement(makeCard(), [], '2025-13')).toThrow(RangeError);
    expect(() => getCardStatement(makeCard(), [], 'invalid')).toThrow(RangeError);
  });
});
