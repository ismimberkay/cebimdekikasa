import { describe, expect, it } from 'vitest';
import type { Account, Transaction } from '../core/types';
import {
  calculateAccountBalance,
  calculateNetWorth,
  calculatePeriodCashflow,
} from './ledger';

const NOW = '2025-05-01T10:00:00.000Z';

function makeTx(
  overrides: Partial<Transaction> & Pick<Transaction, 'id' | 'type' | 'amount' | 'date' | 'accountId'>,
): Transaction {
  return {
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

const cashAccount: Account = {
  id: 'acc-cash',
  name: 'Nakit',
  type: 'cash',
  currency: 'TRY',
  openingBalance: 100000,
};

const bankAccount: Account = {
  id: 'acc-bank',
  name: 'Banka',
  type: 'bank',
  currency: 'TRY',
  openingBalance: 500000,
};

const cardAccount: Account = {
  id: 'acc-card',
  name: 'Kredi Kartı',
  type: 'credit',
  currency: 'TRY',
  openingBalance: -50000,
  credit: {
    limit: 500000,
    cutoffDay: 15,
    dueOffsetDays: 10,
  },
};

describe('calculateAccountBalance', () => {
  it('applies openingBalance, income, expense, and symmetric transfer', () => {
    const txs: Transaction[] = [
      makeTx({ id: 't1', type: 'income', amount: 25000, date: '2025-05-02', accountId: 'acc-cash' }),
      makeTx({ id: 't2', type: 'expense', amount: 15000, date: '2025-05-03', accountId: 'acc-cash' }),
      makeTx({
        id: 't3',
        type: 'transfer',
        amount: 40000,
        date: '2025-05-04',
        accountId: 'acc-bank',
        toAccountId: 'acc-cash',
      }),
    ];

    expect(calculateAccountBalance(cashAccount, txs)).toBe(150000);
    expect(calculateAccountBalance(bankAccount, txs)).toBe(460000);
  });

  it('excludes soft-deleted transactions and filters by upToDate', () => {
    const txs: Transaction[] = [
      makeTx({ id: 't1', type: 'expense', amount: 10000, date: '2025-05-01', accountId: 'acc-cash' }),
      makeTx({
        id: 't2',
        type: 'expense',
        amount: 20000,
        date: '2025-05-02',
        accountId: 'acc-cash',
        deletedAt: '2025-05-03T00:00:00.000Z',
      }),
      makeTx({ id: 't3', type: 'income', amount: 30000, date: '2025-05-10', accountId: 'acc-cash' }),
    ];

    expect(calculateAccountBalance(cashAccount, txs, '2025-05-05')).toBe(90000);
    expect(calculateAccountBalance(cashAccount, txs, '2025-05-10')).toBe(120000);
    expect(calculateAccountBalance(cashAccount, txs)).toBe(120000);
  });
});

describe('calculateNetWorth', () => {
  it('sums all account balances with and without asset valuation', () => {
    const txs: Transaction[] = [
      makeTx({ id: 't1', type: 'expense', amount: 25000, date: '2025-05-02', accountId: 'acc-card' }),
      makeTx({
        id: 't2',
        type: 'transfer',
        amount: 30000,
        date: '2025-05-05',
        accountId: 'acc-bank',
        toAccountId: 'acc-card',
      }),
      makeTx({ id: 't3', type: 'income', amount: 50000, date: '2025-05-15', accountId: 'acc-bank' }),
    ];
    const accounts = [cashAccount, bankAccount, cardAccount];

    expect(calculateNetWorth(accounts, txs)).toBe(575000);
    expect(calculateNetWorth(accounts, txs, 200000)).toBe(775000);
    expect(calculateNetWorth(accounts, txs, 200000, '2025-05-10')).toBe(725000);
  });
});

describe('calculatePeriodCashflow', () => {
  it('never counts transfers or credit card debt payments as expense or income (Y6)', () => {
    const txs: Transaction[] = [
      makeTx({ id: 't1', type: 'income', amount: 100000, date: '2025-05-01', accountId: 'acc-bank' }),
      makeTx({ id: 't2', type: 'expense', amount: 35000, date: '2025-05-05', accountId: 'acc-card' }),
      makeTx({
        id: 't3',
        type: 'transfer',
        amount: 35000,
        date: '2025-05-10',
        accountId: 'acc-bank',
        toAccountId: 'acc-card',
      }),
      makeTx({
        id: 't4',
        type: 'transfer',
        amount: 20000,
        date: '2025-05-12',
        accountId: 'acc-bank',
        toAccountId: 'acc-cash',
      }),
      makeTx({
        id: 't5',
        type: 'expense',
        amount: 15000,
        date: '2025-05-15',
        accountId: 'acc-cash',
        deletedAt: '2025-05-16T00:00:00.000Z',
      }),
      makeTx({ id: 't6', type: 'expense', amount: 9000, date: '2025-04-30', accountId: 'acc-cash' }),
      makeTx({ id: 't7', type: 'income', amount: 8000, date: '2025-06-01', accountId: 'acc-bank' }),
    ];

    expect(calculatePeriodCashflow(txs, '2025-05-01', '2025-05-31')).toEqual({
      income: 100000,
      expense: 35000,
      net: 65000,
    });
  });

  it('excludes asset trade cash legs (assetTradeId) from period cashflow', () => {
    const txs: Transaction[] = [
      makeTx({ id: 't1', type: 'income', amount: 100000, date: '2025-05-01', accountId: 'acc-bank' }),
      makeTx({ id: 't2', type: 'expense', amount: 25000, date: '2025-05-05', accountId: 'acc-bank' }),
      makeTx({
        id: 't3',
        type: 'expense',
        amount: 50000,
        date: '2025-05-10',
        accountId: 'acc-bank',
        assetTradeId: 'trade-1',
      }),
      makeTx({
        id: 't4',
        type: 'income',
        amount: 60000,
        date: '2025-05-20',
        accountId: 'acc-bank',
        assetTradeId: 'trade-2',
      }),
    ];

    expect(calculatePeriodCashflow(txs, '2025-05-01', '2025-05-31')).toEqual({
      income: 100000,
      expense: 25000,
      net: 75000,
    });
  });
});
