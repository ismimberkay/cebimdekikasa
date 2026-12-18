import { createId } from '../../core/ids';
import { RecurringRuleSchema, TransactionSchema } from '../../core/schema';
import type {
  CashbackConfig,
  CategoryKind,
  ISODate,
  Money,
  RecurringRule,
  Transaction,
  YearMonth,
} from '../../core/types';
import { getDueOccurrences } from '../../domain/scheduler';
import type { CebimdekiKasaDB } from '../db';

export interface ListRecurringOptions {
  activeOnly?: boolean;
  kind?: CategoryKind;
}

export interface CreateRecurringRuleInput {
  id?: string;
  kind: CategoryKind;
  name: string;
  amount: Money;
  dayOfMonth: number;
  accountId: string;
  categoryId?: string;
  autoPost: boolean;
  active?: boolean;
  cashback?: CashbackConfig;
  startDate: ISODate;
  lastPostedPeriod?: YearMonth;
}

export interface UpdateRecurringRulePatch {
  kind?: CategoryKind;
  name?: string;
  amount?: Money;
  dayOfMonth?: number;
  accountId?: string;
  categoryId?: string;
  autoPost?: boolean;
  active?: boolean;
  cashback?: CashbackConfig;
  startDate?: ISODate;
  lastPostedPeriod?: YearMonth;
}

export interface ProcessDueRulesOptions {
  includeManual?: boolean;
  nowIso?: string;
}

export async function listRecurringRules(
  db: CebimdekiKasaDB,
  options: ListRecurringOptions = {},
): Promise<RecurringRule[]> {
  const all = await db.recurringRules.toArray();
  return all.filter((rule) => {
    if (options.activeOnly && !rule.active) {
      return false;
    }
    if (options.kind !== undefined && rule.kind !== options.kind) {
      return false;
    }
    return true;
  });
}

export async function createRecurringRule(
  db: CebimdekiKasaDB,
  input: CreateRecurringRuleInput,
): Promise<RecurringRule> {
  const candidate: RecurringRule = {
    id: input.id ?? createId(),
    kind: input.kind,
    name: input.name.trim(),
    amount: input.amount,
    dayOfMonth: input.dayOfMonth,
    accountId: input.accountId,
    ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
    autoPost: input.autoPost,
    active: input.active ?? true,
    ...(input.cashback !== undefined ? { cashback: input.cashback } : {}),
    startDate: input.startDate,
    ...(input.lastPostedPeriod !== undefined ? { lastPostedPeriod: input.lastPostedPeriod } : {}),
  };

  const validated = RecurringRuleSchema.parse(candidate);
  await db.recurringRules.add(validated);
  return validated;
}

export async function updateRecurringRule(
  db: CebimdekiKasaDB,
  id: string,
  patch: UpdateRecurringRulePatch,
): Promise<RecurringRule> {
  return db.transaction('rw', db.recurringRules, async () => {
    const current = await db.recurringRules.get(id);
    if (!current) {
      throw new Error(`Recurring rule not found: ${id}`);
    }

    const candidate: RecurringRule = {
      ...current,
      ...patch,
      id: current.id,
      name: patch.name !== undefined ? patch.name.trim() : current.name,
    };

    const validated = RecurringRuleSchema.parse(candidate);
    await db.recurringRules.put(validated);
    return validated;
  });
}

export async function toggleRecurringActive(
  db: CebimdekiKasaDB,
  id: string,
  active?: boolean,
): Promise<RecurringRule> {
  return db.transaction('rw', db.recurringRules, async () => {
    const current = await db.recurringRules.get(id);
    if (!current) {
      throw new Error(`Recurring rule not found: ${id}`);
    }
    const nextActive = active !== undefined ? active : !current.active;
    const updated: RecurringRule = {
      ...current,
      active: nextActive,
    };
    await db.recurringRules.put(updated);
    return updated;
  });
}

export async function removeRecurringRule(db: CebimdekiKasaDB, id: string): Promise<void> {
  await db.recurringRules.delete(id);
}

export async function processDueRules(
  db: CebimdekiKasaDB,
  upToDate: ISODate,
  options: ProcessDueRulesOptions = {},
): Promise<Transaction[]> {
  const nowIso = options.nowIso ?? new Date().toISOString();
  const includeManual = options.includeManual ?? false;

  return db.transaction('rw', [db.recurringRules, db.transactions], async () => {
    const rules = await db.recurringRules.toArray();
    const createdTransactions: Transaction[] = [];

    for (const rule of rules) {
      if (!rule.active) {
        continue;
      }
      if (!includeManual && !rule.autoPost) {
        continue;
      }

      const occurrences = getDueOccurrences(rule, upToDate);
      if (occurrences.length === 0) {
        continue;
      }

      let lastPeriod = rule.lastPostedPeriod;

      for (const occ of occurrences) {
        const txCandidate: Transaction = {
          id: createId(),
          type: rule.kind,
          amount: occ.netAmount,
          date: occ.date,
          accountId: rule.accountId,
          ...(rule.categoryId !== undefined ? { categoryId: rule.categoryId } : {}),
          payee: rule.name,
          recurringId: rule.id,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const validatedTx = TransactionSchema.parse(txCandidate);
        createdTransactions.push(validatedTx);
        lastPeriod = occ.period;
      }

      if (lastPeriod !== rule.lastPostedPeriod) {
        await db.recurringRules.put({
          ...rule,
          lastPostedPeriod: lastPeriod,
        });
      }
    }

    if (createdTransactions.length > 0) {
      await db.transactions.bulkAdd(createdTransactions);
    }

    return createdTransactions;
  });
}
