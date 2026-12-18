import { describe, expect, it } from 'vitest';
import type { Budget, Transaction } from '../core/types';
import { evaluateBudgets } from './budget';

const NOW = '2025-05-01T00:00:00.000Z';

function makeTx(
  overrides: Partial<Transaction> & Pick<Transaction, 'id' | 'type' | 'amount' | 'date' | 'accountId'>,
): Transaction {
  return {
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe('evaluateBudgets', () => {
  it('evaluates category and general budgets while excluding transfer, income, deleted, and other months', () => {
    const budgets: Budget[] = [
      { id: 'b-food', period: 'monthly', categoryId: 'food', limit: 100000 },
      { id: 'b-general', period: 'monthly', limit: 200000 },
      { id: 'b-empty', period: 'monthly', categoryId: 'travel', limit: 50000 },
    ];

    const txs: Transaction[] = [
      makeTx({ id: 't1', type: 'expense', amount: 40000, date: '2025-05-05', accountId: 'a1', categoryId: 'food' }),
      makeTx({ id: 't2', type: 'expense', amount: 30000, date: '2025-05-10', accountId: 'a1', categoryId: 'bills' }),
      makeTx({ id: 't3', type: 'expense', amount: 10000, date: '2025-05-11', accountId: 'a1' }),
      makeTx({ id: 't4', type: 'income', amount: 90000, date: '2025-05-12', accountId: 'a1', categoryId: 'food' }),
      makeTx({
        id: 't5',
        type: 'transfer',
        amount: 80000,
        date: '2025-05-13',
        accountId: 'a1',
        toAccountId: 'a2',
        categoryId: 'food',
      }),
      makeTx({
        id: 't6',
        type: 'expense',
        amount: 50000,
        date: '2025-05-14',
        accountId: 'a1',
        categoryId: 'food',
        deletedAt: '2025-05-15T00:00:00.000Z',
      }),
      makeTx({ id: 't7', type: 'expense', amount: 60000, date: '2025-04-28', accountId: 'a1', categoryId: 'food' }),
    ];

    const result = evaluateBudgets(budgets, txs, '2025-05');
    expect(result).toEqual([
      {
        budgetId: 'b-food',
        categoryId: 'food',
        yearMonth: '2025-05',
        limit: 100000,
        spent: 40000,
        remaining: 60000,
        ratio: 0.4,
        status: 'ok',
      },
      {
        budgetId: 'b-general',
        categoryId: undefined,
        yearMonth: '2025-05',
        limit: 200000,
        spent: 80000,
        remaining: 120000,
        ratio: 0.4,
        status: 'ok',
      },
      {
        budgetId: 'b-empty',
        categoryId: 'travel',
        yearMonth: '2025-05',
        limit: 50000,
        spent: 0,
        remaining: 50000,
        ratio: 0,
        status: 'ok',
      },
    ]);
  });

  it('classifies 79% ok, 80% warning, and 100%+ exceeded thresholds', () => {
    const budgets: Budget[] = [
      { id: 'b-ok', period: 'monthly', categoryId: 'c1', limit: 10000 },
      { id: 'b-warn', period: 'monthly', categoryId: 'c2', limit: 10000 },
      { id: 'b-exact', period: 'monthly', categoryId: 'c3', limit: 10000 },
      { id: 'b-over', period: 'monthly', categoryId: 'c4', limit: 10000 },
    ];

    const txs: Transaction[] = [
      makeTx({ id: '1', type: 'expense', amount: 7900, date: '2025-05-01', accountId: 'a1', categoryId: 'c1' }),
      makeTx({ id: '2', type: 'expense', amount: 8000, date: '2025-05-01', accountId: 'a1', categoryId: 'c2' }),
      makeTx({ id: '3', type: 'expense', amount: 10000, date: '2025-05-01', accountId: 'a1', categoryId: 'c3' }),
      makeTx({ id: '4', type: 'expense', amount: 12500, date: '2025-05-01', accountId: 'a1', categoryId: 'c4' }),
    ];

    const res = evaluateBudgets(budgets, txs, '2025-05');
    expect(res[0]).toMatchObject({ ratio: 0.79, status: 'ok', remaining: 2100 });
    expect(res[1]).toMatchObject({ ratio: 0.8, status: 'warning', remaining: 2000 });
    expect(res[2]).toMatchObject({ ratio: 1, status: 'exceeded', remaining: 0 });
    expect(res[3]).toMatchObject({ ratio: 1.25, status: 'exceeded', remaining: -2500 });
  });

  it('handles limit=0 edge case for zero and positive spending', () => {
    const budgets: Budget[] = [
      { id: 'b-zero-ok', period: 'monthly', categoryId: 'c1', limit: 0 },
      { id: 'b-zero-over', period: 'monthly', categoryId: 'c2', limit: 0 },
    ];

    const txs: Transaction[] = [
      makeTx({ id: '1', type: 'expense', amount: 500, date: '2025-05-01', accountId: 'a1', categoryId: 'c2' }),
    ];

    const res = evaluateBudgets(budgets, txs, '2025-05');
    expect(res[0]).toMatchObject({ spent: 0, remaining: 0, ratio: 0, status: 'ok' });
    expect(res[1]).toMatchObject({
      spent: 500,
      remaining: -500,
      ratio: Number.POSITIVE_INFINITY,
      status: 'exceeded',
    });
  });

  it('excludes asset trade transactions (assetTradeId) from budget spending', () => {
    const budgets: Budget[] = [
      { id: 'b-general', period: 'monthly', limit: 100000 },
      { id: 'b-inv', period: 'monthly', categoryId: 'invest', limit: 50000 },
    ];

    const txs: Transaction[] = [
      makeTx({ id: '1', type: 'expense', amount: 20000, date: '2025-05-05', accountId: 'a1', categoryId: 'invest' }),
      makeTx({
        id: '2',
        type: 'expense',
        amount: 45000,
        date: '2025-05-10',
        accountId: 'a1',
        categoryId: 'invest',
        assetTradeId: 'trade-1',
      }),
      makeTx({
        id: '3',
        type: 'income',
        amount: 60000,
        date: '2025-05-15',
        accountId: 'a1',
        categoryId: 'invest',
        assetTradeId: 'trade-2',
      }),
    ];

    const res = evaluateBudgets(budgets, txs, '2025-05');
    expect(res[0]).toMatchObject({ spent: 20000, remaining: 80000, ratio: 0.2, status: 'ok' });
    expect(res[1]).toMatchObject({ spent: 20000, remaining: 30000, ratio: 0.4, status: 'ok' });
  });
});
