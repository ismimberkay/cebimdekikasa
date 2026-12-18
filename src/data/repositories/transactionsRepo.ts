import { addMonthsClamped, compareISODate } from '../../core/dates';
import { createId } from '../../core/ids';
import { splitInstallments } from '../../core/money';
import { TransactionSchema } from '../../core/schema';
import type {
  ISODate,
  InstallmentInfo,
  Money,
  Transaction,
  TransactionType,
} from '../../core/types';
import type { CebimdekiKasaDB } from '../db';

export interface TransactionFilter {
  includeDeleted?: boolean;
  onlyDeleted?: boolean;
  startDate?: ISODate;
  endDate?: ISODate;
  accountId?: string;
  categoryId?: string;
  type?: TransactionType;
  search?: string;
}

export interface CreateTransactionInput {
  id?: string;
  type: TransactionType;
  amount: Money;
  date: ISODate;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  payee?: string;
  note?: string;
  tags?: string[];
  installment?: InstallmentInfo;
  recurringId?: string;
  assetTradeId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateInstallmentsInput {
  totalAmount: Money;
  count: number;
  startDate: ISODate;
  accountId: string;
  categoryId?: string;
  payee?: string;
  note?: string;
  tags?: string[];
  groupId?: string;
  nowIso?: string;
}

export interface UpdateTransactionPatch {
  type?: TransactionType;
  amount?: Money;
  date?: ISODate;
  accountId?: string;
  toAccountId?: string;
  categoryId?: string;
  payee?: string;
  note?: string;
  tags?: string[];
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export async function listTransactions(
  db: CebimdekiKasaDB,
  filter: TransactionFilter = {},
): Promise<Transaction[]> {
  const all = await db.transactions.toArray();
  const normalizedSearch = filter.search?.trim().toLocaleLowerCase('tr-TR');

  const filtered = all.filter((tx) => {
    const isDeleted = tx.deletedAt !== undefined;
    if (filter.onlyDeleted) {
      if (!isDeleted) {
        return false;
      }
    } else if (!filter.includeDeleted && isDeleted) {
      return false;
    }

    if (filter.type !== undefined && tx.type !== filter.type) {
      return false;
    }

    if (filter.accountId !== undefined) {
      if (tx.accountId !== filter.accountId && tx.toAccountId !== filter.accountId) {
        return false;
      }
    }

    if (filter.categoryId !== undefined && tx.categoryId !== filter.categoryId) {
      return false;
    }

    if (filter.startDate !== undefined && compareISODate(tx.date, filter.startDate) < 0) {
      return false;
    }

    if (filter.endDate !== undefined && compareISODate(tx.date, filter.endDate) > 0) {
      return false;
    }

    if (normalizedSearch && normalizedSearch.length > 0) {
      const haystack = [tx.payee ?? '', tx.note ?? '', ...(tx.tags ?? [])]
        .join(' ')
        .toLocaleLowerCase('tr-TR');
      if (!haystack.includes(normalizedSearch)) {
        return false;
      }
    }

    return true;
  });

  return filtered.sort((a, b) => {
    const dateCmp = compareISODate(b.date, a.date);
    if (dateCmp !== 0) {
      return dateCmp;
    }
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export async function getTransaction(
  db: CebimdekiKasaDB,
  id: string,
): Promise<Transaction | undefined> {
  return db.transactions.get(id);
}

export async function createTransaction(
  db: CebimdekiKasaDB,
  input: CreateTransactionInput,
): Promise<Transaction> {
  const now = new Date().toISOString();
  const candidate: Transaction = {
    id: input.id ?? createId(),
    type: input.type,
    amount: input.amount,
    date: input.date,
    accountId: input.accountId,
    ...(input.toAccountId !== undefined ? { toAccountId: input.toAccountId } : {}),
    ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
    ...(input.payee !== undefined ? { payee: input.payee } : {}),
    ...(input.note !== undefined ? { note: input.note } : {}),
    ...(input.tags !== undefined ? { tags: input.tags } : {}),
    ...(input.installment !== undefined ? { installment: input.installment } : {}),
    ...(input.recurringId !== undefined ? { recurringId: input.recurringId } : {}),
    ...(input.assetTradeId !== undefined ? { assetTradeId: input.assetTradeId } : {}),
    createdAt: input.createdAt ?? now,
    updatedAt: input.updatedAt ?? now,
  };

  const validated = TransactionSchema.parse(candidate);
  await db.transactions.add(validated);
  return validated;
}

export async function createInstallments(
  db: CebimdekiKasaDB,
  input: CreateInstallmentsInput,
): Promise<Transaction[]> {
  if (!Number.isInteger(input.count) || input.count < 1) {
    throw new RangeError(`Installment count must be a positive integer: ${input.count}`);
  }
  const parts = splitInstallments(input.totalAmount, input.count);
  const groupId = input.groupId ?? createId();
  const now = input.nowIso ?? new Date().toISOString();

  const records: Transaction[] = parts.map((amount, idx) => {
    const candidate: Transaction = {
      id: createId(),
      type: 'expense',
      amount,
      date: addMonthsClamped(input.startDate, idx),
      accountId: input.accountId,
      ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
      ...(input.payee !== undefined ? { payee: input.payee } : {}),
      ...(input.note !== undefined ? { note: input.note } : {}),
      ...(input.tags !== undefined ? { tags: input.tags } : {}),
      installment: {
        groupId,
        index: idx + 1,
        count: input.count,
      },
      createdAt: now,
      updatedAt: now,
    };
    return TransactionSchema.parse(candidate);
  });

  await db.transaction('rw', db.transactions, async () => {
    await db.transactions.bulkAdd(records);
  });

  return records;
}

export async function updateTransaction(
  db: CebimdekiKasaDB,
  id: string,
  patch: UpdateTransactionPatch,
): Promise<Transaction> {
  return db.transaction('rw', db.transactions, async () => {
    const current = await db.transactions.get(id);
    if (!current) {
      throw new Error(`Transaction not found: ${id}`);
    }

    const candidate: Transaction = {
      ...current,
      ...patch,
      id: current.id,
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString(),
    };

    const validated = TransactionSchema.parse(candidate);
    await db.transactions.put(validated);
    return validated;
  });
}

export async function softDeleteTransaction(
  db: CebimdekiKasaDB,
  id: string,
  nowIso: string = new Date().toISOString(),
): Promise<Transaction> {
  return db.transaction('rw', db.transactions, async () => {
    const current = await db.transactions.get(id);
    if (!current) {
      throw new Error(`Transaction not found: ${id}`);
    }
    const updated: Transaction = {
      ...current,
      deletedAt: nowIso,
      updatedAt: nowIso,
    };
    await db.transactions.put(updated);
    return updated;
  });
}

export async function restoreFromTrash(db: CebimdekiKasaDB, id: string): Promise<Transaction> {
  return db.transaction('rw', db.transactions, async () => {
    const current = await db.transactions.get(id);
    if (!current) {
      throw new Error(`Transaction not found: ${id}`);
    }
    const restored: Transaction = {
      ...current,
      updatedAt: new Date().toISOString(),
    };
    delete restored.deletedAt;
    await db.transactions.put(restored);
    return restored;
  });
}

export async function purgeExpiredTrash(
  db: CebimdekiKasaDB,
  retentionDays: number = 30,
  nowMs: number = Date.now(),
): Promise<number> {
  const cutoffMs = nowMs - retentionDays * MS_PER_DAY;
  return db.transaction('rw', db.transactions, async () => {
    const all = await db.transactions.toArray();
    const expiredIds: string[] = [];
    for (const tx of all) {
      if (tx.deletedAt === undefined) {
        continue;
      }
      const deletedMs = Date.parse(tx.deletedAt);
      if (Number.isFinite(deletedMs) && deletedMs <= cutoffMs) {
        expiredIds.push(tx.id);
      }
    }
    if (expiredIds.length > 0) {
      await db.transactions.bulkDelete(expiredIds);
    }
    return expiredIds.length;
  });
}

export async function hardDeleteTransaction(db: CebimdekiKasaDB, id: string): Promise<void> {
  await db.transactions.delete(id);
}
