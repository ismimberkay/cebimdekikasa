import { createId } from '../../core/ids';
import { BudgetSchema } from '../../core/schema';
import type { Budget, Money } from '../../core/types';
import type { CebimdekiKasaDB } from '../db';

export interface UpsertBudgetInput {
  id?: string;
  period?: 'monthly';
  categoryId?: string;
  limit: Money;
}

export async function listBudgets(db: CebimdekiKasaDB): Promise<Budget[]> {
  return db.budgets.toArray();
}

export async function upsertBudget(
  db: CebimdekiKasaDB,
  input: UpsertBudgetInput,
): Promise<Budget> {
  return db.transaction('rw', db.budgets, async () => {
    const all = await db.budgets.toArray();
    const existing =
      input.id !== undefined
        ? all.find((b) => b.id === input.id)
        : all.find((b) => b.categoryId === input.categoryId);

    const candidate: Budget = {
      id: existing?.id ?? input.id ?? createId(),
      period: input.period ?? 'monthly',
      ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
      limit: input.limit,
    };

    const validated = BudgetSchema.parse(candidate);
    await db.budgets.put(validated);
    return validated;
  });
}

export async function removeBudget(db: CebimdekiKasaDB, id: string): Promise<void> {
  await db.budgets.delete(id);
}
