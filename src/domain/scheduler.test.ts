import { describe, expect, it } from 'vitest';
import type { RecurringRule } from '../core/types';
import { getDueOccurrences } from './scheduler';

function makeRule(overrides?: Partial<RecurringRule>): RecurringRule {
  return {
    id: 'rule-1',
    kind: 'expense',
    name: 'Netflix',
    amount: 30000,
    dayOfMonth: 15,
    accountId: 'card-1',
    autoPost: true,
    active: true,
    startDate: '2025-01-10',
    ...overrides,
  };
}

describe('getDueOccurrences', () => {
  it('includes creation month when dayOfMonth >= startDate day, excludes when earlier (Y1)', () => {
    const included = getDueOccurrences(
      makeRule({ startDate: '2025-01-15', dayOfMonth: 15 }),
      '2025-01-31',
    );
    expect(included).toHaveLength(1);
    expect(included[0]?.date).toBe('2025-01-15');
    expect(included[0]?.period).toBe('2025-01');

    const excluded = getDueOccurrences(
      makeRule({ startDate: '2025-01-16', dayOfMonth: 15 }),
      '2025-02-20',
    );
    expect(excluded).toHaveLength(1);
    expect(excluded[0]?.date).toBe('2025-02-15');
    expect(excluded[0]?.period).toBe('2025-02');
  });

  it('backfills multiple months including year rollover and respects lastPostedPeriod (O12)', () => {
    const rule = makeRule({
      startDate: '2025-01-01',
      dayOfMonth: 10,
      lastPostedPeriod: '2025-10',
    });
    const occ = getDueOccurrences(rule, '2026-02-15');
    expect(occ.map((o) => o.date)).toEqual([
      '2025-11-10',
      '2025-12-10',
      '2026-01-10',
      '2026-02-10',
    ]);
  });

  it('respects maxMonths limit and returns empty for inactive rules', () => {
    const limited = getDueOccurrences(
      makeRule({ startDate: '2025-01-01', dayOfMonth: 5 }),
      '2025-12-31',
      3,
    );
    expect(limited).toHaveLength(3);
    expect(limited.map((o) => o.period)).toEqual(['2025-01', '2025-02', '2025-03']);

    expect(getDueOccurrences(makeRule({ active: false }), '2025-12-31')).toEqual([]);
    expect(getDueOccurrences(makeRule(), '2025-12-31', 0)).toEqual([]);
  });

  it('clamps dayOfMonth 29-31 in shorter months and leap February', () => {
    const occ2025 = getDueOccurrences(
      makeRule({ startDate: '2025-01-01', dayOfMonth: 31 }),
      '2025-04-30',
    );
    expect(occ2025.map((o) => o.date)).toEqual([
      '2025-01-31',
      '2025-02-28',
      '2025-03-31',
      '2025-04-30',
    ]);

    const occ2024 = getDueOccurrences(
      makeRule({ startDate: '2024-01-01', dayOfMonth: 30 }),
      '2024-03-31',
    );
    expect(occ2024.map((o) => o.date)).toEqual(['2024-01-30', '2024-02-29', '2024-03-30']);
  });

  it('supports both income and expense rules and enforces cashback.until boundary (O7)', () => {
    const expenseWithCashback = makeRule({
      kind: 'expense',
      amount: 20000,
      startDate: '2025-01-01',
      dayOfMonth: 15,
      cashback: { type: 'percent', value: 50, until: '2025-02-15' },
    });

    const occ = getDueOccurrences(expenseWithCashback, '2025-03-20');
    expect(occ).toHaveLength(3);
    expect(occ[0]).toMatchObject({ date: '2025-01-15', grossAmount: 20000, cashbackAmount: 10000, netAmount: 10000 });
    expect(occ[1]).toMatchObject({ date: '2025-02-15', grossAmount: 20000, cashbackAmount: 10000, netAmount: 10000 });
    expect(occ[2]).toMatchObject({ date: '2025-03-15', grossAmount: 20000, cashbackAmount: 0, netAmount: 20000 });

    const dayAfterUntil = makeRule({
      kind: 'expense',
      amount: 20000,
      startDate: '2025-02-01',
      dayOfMonth: 16,
      cashback: { type: 'fixed', value: 5000, until: '2025-02-15' },
    });
    const nextDayOcc = getDueOccurrences(dayAfterUntil, '2025-02-28');
    expect(nextDayOcc[0]?.cashbackAmount).toBe(0);
    expect(nextDayOcc[0]?.netAmount).toBe(20000);

    const incomeRule = makeRule({
      id: 'salary',
      kind: 'income',
      name: 'Maaş',
      amount: 5000000,
      startDate: '2025-01-01',
      dayOfMonth: 1,
      cashback: { type: 'percent', value: 10 },
    });
    const salaryOcc = getDueOccurrences(incomeRule, '2025-02-01');
    expect(salaryOcc).toHaveLength(2);
    expect(salaryOcc[0]).toMatchObject({ ruleId: 'salary', grossAmount: 5000000, cashbackAmount: 0, netAmount: 5000000 });
    expect(salaryOcc[1]).toMatchObject({ ruleId: 'salary', grossAmount: 5000000, cashbackAmount: 0, netAmount: 5000000 });
  });

  it('throws RangeError on invalid lastPostedPeriod', () => {
    expect(() =>
      getDueOccurrences(makeRule({ lastPostedPeriod: '2025-13' }), '2025-12-31'),
    ).toThrow(RangeError);
    expect(() =>
      getDueOccurrences(makeRule({ lastPostedPeriod: 'bad' }), '2025-12-31'),
    ).toThrow(RangeError);
  });
});
