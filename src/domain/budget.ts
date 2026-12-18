import { getYearMonth } from '../core/dates';
import type { Budget, Money, Transaction, YearMonth } from '../core/types';

export type BudgetStatus = 'ok' | 'warning' | 'exceeded';

export interface BudgetEvaluation {
  budgetId: string;
  categoryId?: string;
  yearMonth: YearMonth;
  limit: Money;
  spent: Money;
  remaining: Money;
  ratio: number;
  status: BudgetStatus;
}

const WARNING_THRESHOLD = 0.8;
const EXCEEDED_THRESHOLD = 1;

export function evaluateBudgets(
  budgets: readonly Budget[],
  transactions: readonly Transaction[],
  yearMonth: YearMonth,
): BudgetEvaluation[] {
  let totalSpent = 0;
  const spentByCategory = new Map<string, Money>();

  for (const tx of transactions) {
    if (tx.deletedAt !== undefined) {
      continue;
    }
    if (tx.type !== 'expense') {
      continue;
    }
    if (tx.assetTradeId !== undefined) {
      continue;
    }
    if (getYearMonth(tx.date) !== yearMonth) {
      continue;
    }
    totalSpent += tx.amount;
    if (tx.categoryId !== undefined) {
      spentByCategory.set(tx.categoryId, (spentByCategory.get(tx.categoryId) ?? 0) + tx.amount);
    }
  }

  return budgets.map((budget) => {
    const spent =
      budget.categoryId === undefined
        ? totalSpent
        : (spentByCategory.get(budget.categoryId) ?? 0);
    const remaining = budget.limit - spent;
    const ratio =
      budget.limit > 0
        ? spent / budget.limit
        : spent > 0
          ? Number.POSITIVE_INFINITY
          : 0;
    const status: BudgetStatus =
      ratio >= EXCEEDED_THRESHOLD
        ? 'exceeded'
        : ratio >= WARNING_THRESHOLD
          ? 'warning'
          : 'ok';

    return {
      budgetId: budget.id,
      categoryId: budget.categoryId,
      yearMonth,
      limit: budget.limit,
      spent,
      remaining,
      ratio,
      status,
    };
  });
}
